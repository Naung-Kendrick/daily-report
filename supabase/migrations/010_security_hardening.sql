-- =============================================================================
-- Migration 010: Pre-Deployment Security Hardening (OWASP ASVS Aligned)
-- Idempotent — safe to run multiple times in Supabase SQL Editor.
--
-- Hardens:
--   1. Explicit RLS enforcement + zero `anon` grants across all public tables.
--   2. Removes direct PostgREST INSERT/UPDATE/DELETE policies for `township_user`
--      on `daily_reports` & `population_entries` so all township writes flow
--      exclusively through `save_daily_report_atomic(...)`.
--   3. Server-side validation inside `save_daily_report_atomic(...)`:
--      - Explicit rejection of negative numbers (`INVALID_NEGATIVE_VALUE`)
--      - Server-side 5-point demographic reconciliation on `submitted` reports
--        (`VALIDATION_MISMATCH`) while keeping drafts & Smart Card-only days valid
--      - Input length caps (`INVALID_LENGTH`) & row count cap (`TOO_MANY_ENTRIES`)
--   4. Hardens all `SECURITY DEFINER` functions with `SET search_path = public, pg_temp`
--      and explicit `REVOKE ALL ... FROM PUBLIC, anon`.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. ENSURE RLS IS ENABLED ON EVERY PUBLIC TABLE & REVOKE ANON ACCESS
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.population_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_townships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locked_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profiles FROM anon;
REVOKE ALL ON TABLE public.fee_settings FROM anon;
REVOKE ALL ON TABLE public.daily_reports FROM anon;
REVOKE ALL ON TABLE public.population_entries FROM anon;
REVOKE ALL ON TABLE public.master_townships FROM anon;
REVOKE ALL ON TABLE public.locked_periods FROM anon;
REVOKE ALL ON TABLE public.audit_logs FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- -----------------------------------------------------------------------------
-- 2. REMOVE DIRECT PostgREST WRITE POLICIES FOR township_user
--    All township report creates/updates MUST pass through `save_daily_report_atomic`
--    so server-side fee rates, month-end locks, optimistic locking, 5-point
--    demographic validation, and audit logging cannot be bypassed via direct API.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Township users can insert own township daily_reports" ON public.daily_reports;
DROP POLICY IF EXISTS "Township users can update draft or returned daily_reports" ON public.daily_reports;
DROP POLICY IF EXISTS "Township users can delete own draft or returned daily_reports" ON public.daily_reports;

DROP POLICY IF EXISTS "Township users can insert own population_entries" ON public.population_entries;
DROP POLICY IF EXISTS "Township users can update own population_entries" ON public.population_entries;
DROP POLICY IF EXISTS "Township users can delete own population_entries" ON public.population_entries;

-- Keep & tighten township_user SELECT policy on population_entries
DROP POLICY IF EXISTS "Township users can view own population_entries" ON public.population_entries;
CREATE POLICY "Township users can view own population_entries"
  ON public.population_entries FOR SELECT TO authenticated
  USING (
    COALESCE(public.current_user_role(), '') = 'township_user'
    AND EXISTS (
      SELECT 1 FROM public.daily_reports dr
      WHERE dr.id = population_entries.daily_report_id
        AND dr.township_name = public.current_user_township()
    )
  );

-- -----------------------------------------------------------------------------
-- 3. HARDEN save_daily_report_atomic(...)
--    - `SET search_path = public, pg_temp`
--    - Explicit rejection of negative numbers (no silent clamping)
--    - Server-side 5-point demographic reconciliation on `submitted` non-zero reports
--    - String length caps & max 500 entries per report
--    - Strict role & township binding (no spoofing, no viewer writes)
--    - Server-authoritative fee_settings snapshot (never trusts client rates/fees)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_daily_report_atomic(
  p_report_date DATE,
  p_target_status TEXT,
  p_sc_male INT,
  p_sc_female INT,
  p_hh_bag_qty INT,
  p_sc_bag_qty INT,
  p_remarks TEXT,
  p_entries JSONB,
  p_expected_updated_at TIMESTAMPTZ DEFAULT NULL,
  p_township_name TEXT DEFAULT NULL,
  p_is_zero_report BOOLEAN DEFAULT FALSE,
  p_override_township TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_requested_township TEXT;
  v_township_name TEXT;
  v_township_slug TEXT;
  v_period_key TEXT := to_char(p_report_date, 'YYYY-MM');
  v_period_locked BOOLEAN := FALSE;
  v_is_zero BOOLEAN := COALESCE(p_is_zero_report, FALSE);
  v_effective_status TEXT := CASE WHEN COALESCE(p_is_zero_report, FALSE) THEN 'submitted' ELSE p_target_status END;
  v_existing public.daily_reports%ROWTYPE;
  v_has_existing BOOLEAN := FALSE;
  v_fees public.fee_settings%ROWTYPE;
  v_rate_hh INT;
  v_rate_sc INT;
  v_rate_hh_bag INT;
  v_rate_sc_bag INT;
  v_sc_male INT;
  v_sc_female INT;
  v_hh_bag_qty INT;
  v_sc_bag_qty INT;
  v_households_sum INT := 0;
  v_remarks TEXT;
  v_submitted_at TIMESTAMPTZ;
  v_is_late BOOLEAN := FALSE;
  v_report_id UUID;
  v_saved public.daily_reports%ROWTYPE;
  v_entry JSONB;
  v_entry_township TEXT;
  v_ward TEXT;
  v_village_tract TEXT;
  v_village TEXT;
  v_entry_remarks TEXT;
  v_idx INT := 0;
  v_households INT;
  v_pop_male INT;
  v_pop_female INT;
  v_u16_male INT;
  v_u16_female INT;
  v_a16_60_male INT;
  v_a16_60_female INT;
  v_o60_male INT;
  v_o60_female INT;
  v_rel_buddhist INT;
  v_rel_christian INT;
  v_rel_islam INT;
  v_rel_hindu INT;
  v_rel_animist INT;
  v_eth_sum INT;
  v_clean_eth JSONB;
  v_eth_key TEXT;
  v_eth_raw TEXT;
  v_eth_val INT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_report_date IS NULL THEN
    RAISE EXCEPTION 'INVALID_DATE';
  END IF;

  IF v_effective_status NOT IN ('draft', 'submitted') THEN
    RAISE EXCEPTION 'INVALID_STATUS';
  END IF;

  -- Reject excessive top-level remarks length
  IF length(btrim(COALESCE(p_remarks, ''))) > 1000 THEN
    RAISE EXCEPTION 'INVALID_LENGTH';
  END IF;

  -- Reject negative Section 3 numbers explicitly
  IF NOT v_is_zero THEN
    IF COALESCE(p_sc_male, 0) < 0
       OR COALESCE(p_sc_female, 0) < 0
       OR COALESCE(p_hh_bag_qty, 0) < 0
       OR COALESCE(p_sc_bag_qty, 0) < 0 THEN
      RAISE EXCEPTION 'INVALID_NEGATIVE_VALUE';
    END IF;
    v_sc_male := COALESCE(p_sc_male, 0);
    v_sc_female := COALESCE(p_sc_female, 0);
    v_hh_bag_qty := COALESCE(p_hh_bag_qty, 0);
    v_sc_bag_qty := COALESCE(p_sc_bag_qty, 0);
  ELSE
    v_sc_male := 0;
    v_sc_female := 0;
    v_hh_bag_qty := 0;
    v_sc_bag_qty := 0;
  END IF;

  -- Server-side Month-End Lock enforcement (blocks online & stale offline drafts)
  SELECT lp.is_locked INTO v_period_locked
  FROM public.locked_periods lp
  WHERE lp.period_key = v_period_key;

  IF COALESCE(v_period_locked, FALSE) = TRUE THEN
    RAISE EXCEPTION 'ERROR_PERIOD_LOCKED';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  -- Strict role & township binding (township_user cannot spoof another office; viewer is rejected)
  IF v_profile.role = 'township_user' THEN
    IF v_profile.township_name IS NULL OR btrim(v_profile.township_name) = '' THEN
      RAISE EXCEPTION 'UNAUTHORIZED';
    END IF;
    v_township_name := v_profile.township_name;
    v_township_slug := v_profile.township_slug;
  ELSIF v_profile.role = 'hq_admin' THEN
    v_requested_township := COALESCE(
      NULLIF(btrim(COALESCE(p_override_township, '')), ''),
      NULLIF(btrim(COALESCE(p_township_name, '')), '')
    );
    IF v_requested_township IS NULL OR v_requested_township NOT IN (
      'နမ့်ဆန်မြို့နယ်',
      'မန်တုံမြို့နယ်',
      'နမ္မတူမြို့နယ်',
      'နမ့်ခမ်းမြို့နယ်',
      'မိုင်းဝီးမြို့နယ်',
      'မိုင်းဘော်မြို့နယ်',
      'မိုင်းငေါ့မြို့နယ်'
    ) THEN
      RAISE EXCEPTION 'INVALID_TOWNSHIP';
    END IF;
    v_township_name := v_requested_township;
    v_township_slug := CASE v_requested_township
      WHEN 'နမ့်ဆန်မြို့နယ်' THEN 'Namhsan'
      WHEN 'မန်တုံမြို့နယ်' THEN 'Manton'
      WHEN 'နမ္မတူမြို့နယ်' THEN 'Namtu'
      WHEN 'နမ့်ခမ်းမြို့နယ်' THEN 'Namkham'
      WHEN 'မိုင်းဝီးမြို့နယ်' THEN 'Mongwee'
      WHEN 'မိုင်းဘော်မြို့နယ်' THEN 'Mongbaw'
      WHEN 'မိုင်းငေါ့မြို့နယ်' THEN 'Mongngawt'
      ELSE 'Township'
    END;
  ELSE
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  -- Validate entries payload BEFORE mutating any table
  IF NOT v_is_zero AND p_entries IS NOT NULL THEN
    IF jsonb_typeof(p_entries) <> 'array' THEN
      RAISE EXCEPTION 'INVALID_ENTRIES';
    END IF;
    IF jsonb_array_length(p_entries) > 500 THEN
      RAISE EXCEPTION 'TOO_MANY_ENTRIES';
    END IF;

    FOR v_entry IN SELECT * FROM jsonb_array_elements(p_entries)
    LOOP
      IF jsonb_typeof(v_entry) <> 'object' THEN
        RAISE EXCEPTION 'INVALID_ENTRIES';
      END IF;

      v_entry_township := btrim(COALESCE(v_entry ->> 'entry_township', ''));
      v_ward := btrim(COALESCE(v_entry ->> 'ward', ''));
      v_village_tract := btrim(COALESCE(v_entry ->> 'village_tract', ''));
      v_village := btrim(COALESCE(v_entry ->> 'village', ''));
      v_entry_remarks := btrim(COALESCE(v_entry ->> 'remarks', ''));

      IF length(v_entry_township) > 120
         OR length(v_ward) > 150
         OR length(v_village_tract) > 150
         OR length(v_village) > 150
         OR length(v_entry_remarks) > 1000 THEN
        RAISE EXCEPTION 'INVALID_LENGTH';
      END IF;

      v_households := COALESCE((v_entry ->> 'households')::INT, 0);
      v_pop_male := COALESCE((v_entry ->> 'pop_male')::INT, 0);
      v_pop_female := COALESCE((v_entry ->> 'pop_female')::INT, 0);
      v_u16_male := COALESCE((v_entry ->> 'u16_male')::INT, 0);
      v_u16_female := COALESCE((v_entry ->> 'u16_female')::INT, 0);
      v_a16_60_male := COALESCE((v_entry ->> 'a16_60_male')::INT, 0);
      v_a16_60_female := COALESCE((v_entry ->> 'a16_60_female')::INT, 0);
      v_o60_male := COALESCE((v_entry ->> 'o60_male')::INT, 0);
      v_o60_female := COALESCE((v_entry ->> 'o60_female')::INT, 0);
      v_rel_buddhist := COALESCE((v_entry ->> 'rel_buddhist')::INT, 0);
      v_rel_christian := COALESCE((v_entry ->> 'rel_christian')::INT, 0);
      v_rel_islam := COALESCE((v_entry ->> 'rel_islam')::INT, 0);
      v_rel_hindu := COALESCE((v_entry ->> 'rel_hindu')::INT, 0);
      v_rel_animist := COALESCE((v_entry ->> 'rel_animist')::INT, 0);

      IF v_households < 0
         OR v_pop_male < 0 OR v_pop_female < 0
         OR v_u16_male < 0 OR v_u16_female < 0
         OR v_a16_60_male < 0 OR v_a16_60_female < 0
         OR v_o60_male < 0 OR v_o60_female < 0
         OR v_rel_buddhist < 0 OR v_rel_christian < 0
         OR v_rel_islam < 0 OR v_rel_hindu < 0 OR v_rel_animist < 0 THEN
        RAISE EXCEPTION 'INVALID_NEGATIVE_VALUE';
      END IF;

      v_eth_sum := 0;
      IF v_entry ? 'ethnicities' AND jsonb_typeof(v_entry -> 'ethnicities') = 'object' THEN
        FOR v_eth_key, v_eth_raw IN
          SELECT btrim(k), btrim(v)
          FROM jsonb_each_text(v_entry -> 'ethnicities') AS t(k, v)
        LOOP
          IF length(v_eth_key) > 80 THEN
            RAISE EXCEPTION 'INVALID_LENGTH';
          END IF;
          IF v_eth_raw ~ '^-[0-9]+' THEN
            RAISE EXCEPTION 'INVALID_NEGATIVE_VALUE';
          END IF;
          IF v_eth_key <> '' AND v_eth_raw ~ '^[0-9]+$' THEN
            v_eth_sum := v_eth_sum + v_eth_raw::INT;
          END IF;
        END LOOP;
      END IF;

      -- Enforce 5-point demographic reconciliation on final submission
      IF v_effective_status = 'submitted' THEN
        IF v_pop_male <> (v_u16_male + v_a16_60_male + v_o60_male)
           OR v_pop_female <> (v_u16_female + v_a16_60_female + v_o60_female)
           OR (v_pop_male + v_pop_female) <> (
                v_rel_buddhist + v_rel_christian + v_rel_islam + v_rel_hindu + v_rel_animist
              )
           OR (v_pop_male + v_pop_female) <> v_eth_sum THEN
          RAISE EXCEPTION 'VALIDATION_MISMATCH';
        END IF;
      END IF;

      v_households_sum := v_households_sum + v_households;
    END LOOP;
  END IF;

  SELECT * INTO v_existing
  FROM public.daily_reports
  WHERE report_date = p_report_date
    AND township_name = v_township_name
  FOR UPDATE;

  v_has_existing := FOUND;

  IF v_has_existing THEN
    IF v_profile.role = 'township_user' AND v_existing.status IN ('submitted', 'approved') THEN
      RAISE EXCEPTION 'CONFLICT_ALREADY_SUBMITTED';
    END IF;

    IF p_expected_updated_at IS NULL OR date_trunc('milliseconds', v_existing.updated_at) <> date_trunc('milliseconds', p_expected_updated_at) THEN
      RAISE EXCEPTION 'CONFLICT_STALE_VERSION';
    END IF;
  END IF;

  -- Server-authoritative fee rates (never trusts client-submitted rates/fees)
  SELECT * INTO v_fees FROM public.fee_settings WHERE id = 1;
  IF v_has_existing AND v_existing.status = 'returned' THEN
    v_rate_hh := v_existing.rate_hh;
    v_rate_sc := v_existing.rate_sc;
    v_rate_hh_bag := v_existing.rate_hh_bag;
    v_rate_sc_bag := v_existing.rate_sc_bag;
  ELSE
    v_rate_hh := COALESCE(v_fees.rate_hh, 10000);
    v_rate_sc := COALESCE(v_fees.rate_sc, 10000);
    v_rate_hh_bag := COALESCE(v_fees.rate_hh_bag, 2000);
    v_rate_sc_bag := COALESCE(v_fees.rate_sc_bag, 2000);
  END IF;

  IF v_is_zero THEN
    v_households_sum := 0;
    v_remarks := COALESCE(
      NULLIF(btrim(COALESCE(p_remarks, '')), ''),
      'ယနေ့ လုပ်ငန်းဆောင်ရွက်မှု မရှိပါ'
    );
  ELSE
    v_remarks := btrim(COALESCE(p_remarks, ''));
  END IF;

  IF v_effective_status = 'submitted' THEN
    v_submitted_at := NOW();
    v_is_late := ((v_submitted_at AT TIME ZONE 'Asia/Yangon')::date > p_report_date);
  ELSE
    v_submitted_at := NULL;
    v_is_late := FALSE;
  END IF;

  IF v_has_existing THEN
    UPDATE public.daily_reports
    SET
      status = v_effective_status,
      is_zero_report = v_is_zero,
      rate_hh = v_rate_hh,
      rate_sc = v_rate_sc,
      rate_hh_bag = v_rate_hh_bag,
      rate_sc_bag = v_rate_sc_bag,
      households_completed = v_households_sum,
      sc_male = v_sc_male,
      sc_female = v_sc_female,
      hh_bag_qty = v_hh_bag_qty,
      sc_bag_qty = v_sc_bag_qty,
      remarks = v_remarks,
      hq_note = CASE WHEN v_effective_status = 'submitted' THEN '' ELSE hq_note END,
      submitted_by = v_uid,
      submitted_at = v_submitted_at,
      is_late = v_is_late
    WHERE id = v_existing.id
    RETURNING id INTO v_report_id;
  ELSE
    INSERT INTO public.daily_reports (
      report_date,
      township_name,
      township_slug,
      status,
      is_zero_report,
      rate_hh,
      rate_sc,
      rate_hh_bag,
      rate_sc_bag,
      households_completed,
      sc_male,
      sc_female,
      hh_bag_qty,
      sc_bag_qty,
      remarks,
      hq_note,
      submitted_by,
      submitted_at,
      is_late
    )
    VALUES (
      p_report_date,
      v_township_name,
      v_township_slug,
      v_effective_status,
      v_is_zero,
      v_rate_hh,
      v_rate_sc,
      v_rate_hh_bag,
      v_rate_sc_bag,
      v_households_sum,
      v_sc_male,
      v_sc_female,
      v_hh_bag_qty,
      v_sc_bag_qty,
      v_remarks,
      '',
      v_uid,
      v_submitted_at,
      v_is_late
    )
    RETURNING id INTO v_report_id;
  END IF;

  DELETE FROM public.population_entries WHERE daily_report_id = v_report_id;

  IF NOT v_is_zero AND p_entries IS NOT NULL AND jsonb_typeof(p_entries) = 'array' THEN
    FOR v_entry IN SELECT * FROM jsonb_array_elements(p_entries)
    LOOP
      v_clean_eth := '{}'::jsonb;
      IF v_entry ? 'ethnicities' AND jsonb_typeof(v_entry -> 'ethnicities') = 'object' THEN
        FOR v_eth_key, v_eth_val IN
          SELECT btrim(k), CASE WHEN btrim(v) ~ '^[0-9]+$' THEN btrim(v)::INT ELSE 0 END
          FROM jsonb_each_text(v_entry -> 'ethnicities') AS t(k, v)
        LOOP
          IF v_eth_key <> '' AND v_eth_val > 0 THEN
            v_clean_eth := v_clean_eth || jsonb_build_object(v_eth_key, v_eth_val);
          END IF;
        END LOOP;
      END IF;

      v_entry_township := btrim(COALESCE(v_entry ->> 'entry_township', ''));
      IF v_entry_township = '' THEN
        v_entry_township := v_township_name;
      END IF;

      INSERT INTO public.population_entries (
        daily_report_id,
        row_order,
        entry_township,
        ward,
        village_tract,
        village,
        households,
        pop_male,
        pop_female,
        u16_male,
        u16_female,
        a16_60_male,
        a16_60_female,
        o60_male,
        o60_female,
        rel_buddhist,
        rel_christian,
        rel_islam,
        rel_hindu,
        rel_animist,
        ethnicities,
        remarks
      )
      VALUES (
        v_report_id,
        v_idx,
        v_entry_township,
        btrim(COALESCE(v_entry ->> 'ward', '')),
        btrim(COALESCE(v_entry ->> 'village_tract', '')),
        btrim(COALESCE(v_entry ->> 'village', '')),
        COALESCE((v_entry ->> 'households')::INT, 0),
        COALESCE((v_entry ->> 'pop_male')::INT, 0),
        COALESCE((v_entry ->> 'pop_female')::INT, 0),
        COALESCE((v_entry ->> 'u16_male')::INT, 0),
        COALESCE((v_entry ->> 'u16_female')::INT, 0),
        COALESCE((v_entry ->> 'a16_60_male')::INT, 0),
        COALESCE((v_entry ->> 'a16_60_female')::INT, 0),
        COALESCE((v_entry ->> 'o60_male')::INT, 0),
        COALESCE((v_entry ->> 'o60_female')::INT, 0),
        COALESCE((v_entry ->> 'rel_buddhist')::INT, 0),
        COALESCE((v_entry ->> 'rel_christian')::INT, 0),
        COALESCE((v_entry ->> 'rel_islam')::INT, 0),
        COALESCE((v_entry ->> 'rel_hindu')::INT, 0),
        COALESCE((v_entry ->> 'rel_animist')::INT, 0),
        v_clean_eth,
        btrim(COALESCE(v_entry ->> 'remarks', ''))
      );
      v_idx := v_idx + 1;
    END LOOP;
  END IF;

  IF v_is_zero THEN
    INSERT INTO public.audit_logs (
      actor_id, actor_name, actor_role, action, target_type, target_id, reason, metadata
    ) VALUES (
      v_uid,
      COALESCE(NULLIF(btrim(v_profile.full_name), ''), v_township_name),
      v_profile.role,
      'ZERO_REPORT_SUBMITTED',
      'daily_report',
      v_report_id::TEXT,
      v_remarks,
      jsonb_build_object(
        'report_date', p_report_date,
        'township_name', v_township_name
      )
    );
  END IF;

  SELECT * INTO v_saved FROM public.daily_reports WHERE id = v_report_id;

  RETURN jsonb_build_object(
    'report_id', v_saved.id,
    'status', v_saved.status,
    'is_zero_report', v_saved.is_zero_report,
    'is_late', v_saved.is_late,
    'updated_at', v_saved.updated_at,
    'grand_total_fee', v_saved.grand_total_fee
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. HARDEN ALL SECURITY DEFINER FUNCTIONS:
--    - Pin `search_path = public, pg_temp` (prevents pg_temp object shadowing)
--    - Revoke EXECUTE from PUBLIC & anon on all RPCs & trigger functions
--    - Grant EXECUTE only to `authenticated` on client-callable RPCs
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT
      p.oid::regprocedure AS sig,
      p.proname AS name,
      pg_get_function_result(p.oid) AS ret_type
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef = TRUE
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', fn.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', fn.sig);
    IF fn.ret_type <> 'trigger' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', fn.sig);
    END IF;
  END LOOP;
END;
$$;
