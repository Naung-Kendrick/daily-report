-- =============================================================================
-- Migration 011: Section 4 — Foreigner Temporary Resident Permits
--                (နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့်: 6-Month & 1-Year, Dual-Currency MMK & CNY)
-- Idempotent — safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A. ADD FOREIGNER SUMMARY COLUMNS TO public.daily_reports
--    Kept strictly separate from domestic population & domestic MMK totals.
-- -----------------------------------------------------------------------------
ALTER TABLE public.daily_reports
  ADD COLUMN IF NOT EXISTS foreigner_6m_male INTEGER NOT NULL DEFAULT 0 CHECK (foreigner_6m_male >= 0),
  ADD COLUMN IF NOT EXISTS foreigner_6m_female INTEGER NOT NULL DEFAULT 0 CHECK (foreigner_6m_female >= 0),
  ADD COLUMN IF NOT EXISTS foreigner_6m_mmk BIGINT NOT NULL DEFAULT 0 CHECK (foreigner_6m_mmk >= 0),
  ADD COLUMN IF NOT EXISTS foreigner_6m_cny BIGINT NOT NULL DEFAULT 0 CHECK (foreigner_6m_cny >= 0),
  ADD COLUMN IF NOT EXISTS foreigner_1y_male INTEGER NOT NULL DEFAULT 0 CHECK (foreigner_1y_male >= 0),
  ADD COLUMN IF NOT EXISTS foreigner_1y_female INTEGER NOT NULL DEFAULT 0 CHECK (foreigner_1y_female >= 0),
  ADD COLUMN IF NOT EXISTS foreigner_1y_mmk BIGINT NOT NULL DEFAULT 0 CHECK (foreigner_1y_mmk >= 0),
  ADD COLUMN IF NOT EXISTS foreigner_1y_cny BIGINT NOT NULL DEFAULT 0 CHECK (foreigner_1y_cny >= 0);

-- -----------------------------------------------------------------------------
-- B. UPDATE save_daily_report_atomic(...)
--    - Adds 8 optional foreigner parameters (default 0 for backward compatibility)
--    - Rejects any negative values (< 0)
--    - Forces all 8 foreigner fields to 0 on Zero Reports (p_is_zero_report = TRUE)
--    - Supports Foreigner-only days (p_entries = '[]', SC = 0, foreigner > 0)
--    - Preserves Month-End Lock, 5-point reconciliation, length caps & search_path
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.save_daily_report_atomic(
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT, BOOLEAN, TEXT
);
DROP FUNCTION IF EXISTS public.save_daily_report_atomic(
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT, BOOLEAN, TEXT,
  INT, INT, BIGINT, BIGINT, INT, INT, BIGINT, BIGINT
);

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
  p_override_township TEXT DEFAULT NULL,
  p_foreigner_6m_male INT DEFAULT 0,
  p_foreigner_6m_female INT DEFAULT 0,
  p_foreigner_6m_mmk BIGINT DEFAULT 0,
  p_foreigner_6m_cny BIGINT DEFAULT 0,
  p_foreigner_1y_male INT DEFAULT 0,
  p_foreigner_1y_female INT DEFAULT 0,
  p_foreigner_1y_mmk BIGINT DEFAULT 0,
  p_foreigner_1y_cny BIGINT DEFAULT 0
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
  v_f6m_male INT;
  v_f6m_female INT;
  v_f6m_mmk BIGINT;
  v_f6m_cny BIGINT;
  v_f1y_male INT;
  v_f1y_female INT;
  v_f1y_mmk BIGINT;
  v_f1y_cny BIGINT;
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

  IF length(btrim(COALESCE(p_remarks, ''))) > 1000 THEN
    RAISE EXCEPTION 'INVALID_LENGTH';
  END IF;

  -- Reject negative Section 3 & Section 4 numbers explicitly
  IF NOT v_is_zero THEN
    IF COALESCE(p_sc_male, 0) < 0
       OR COALESCE(p_sc_female, 0) < 0
       OR COALESCE(p_hh_bag_qty, 0) < 0
       OR COALESCE(p_sc_bag_qty, 0) < 0
       OR COALESCE(p_foreigner_6m_male, 0) < 0
       OR COALESCE(p_foreigner_6m_female, 0) < 0
       OR COALESCE(p_foreigner_6m_mmk, 0) < 0
       OR COALESCE(p_foreigner_6m_cny, 0) < 0
       OR COALESCE(p_foreigner_1y_male, 0) < 0
       OR COALESCE(p_foreigner_1y_female, 0) < 0
       OR COALESCE(p_foreigner_1y_mmk, 0) < 0
       OR COALESCE(p_foreigner_1y_cny, 0) < 0 THEN
      RAISE EXCEPTION 'INVALID_NEGATIVE_VALUE';
    END IF;
    v_sc_male := COALESCE(p_sc_male, 0);
    v_sc_female := COALESCE(p_sc_female, 0);
    v_hh_bag_qty := COALESCE(p_hh_bag_qty, 0);
    v_sc_bag_qty := COALESCE(p_sc_bag_qty, 0);
    v_f6m_male := COALESCE(p_foreigner_6m_male, 0);
    v_f6m_female := COALESCE(p_foreigner_6m_female, 0);
    v_f6m_mmk := COALESCE(p_foreigner_6m_mmk, 0);
    v_f6m_cny := COALESCE(p_foreigner_6m_cny, 0);
    v_f1y_male := COALESCE(p_foreigner_1y_male, 0);
    v_f1y_female := COALESCE(p_foreigner_1y_female, 0);
    v_f1y_mmk := COALESCE(p_foreigner_1y_mmk, 0);
    v_f1y_cny := COALESCE(p_foreigner_1y_cny, 0);
  ELSE
    v_sc_male := 0;
    v_sc_female := 0;
    v_hh_bag_qty := 0;
    v_sc_bag_qty := 0;
    v_f6m_male := 0;
    v_f6m_female := 0;
    v_f6m_mmk := 0;
    v_f6m_cny := 0;
    v_f1y_male := 0;
    v_f1y_female := 0;
    v_f1y_mmk := 0;
    v_f1y_cny := 0;
  END IF;

  -- Server-side Month-End Lock enforcement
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

  -- Validate domestic entries payload BEFORE mutating any table
  -- Empty p_entries ('[]') is permitted for Smart Card-only or Foreigner-only days.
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

  -- Server-authoritative domestic fee rates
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
      foreigner_6m_male = v_f6m_male,
      foreigner_6m_female = v_f6m_female,
      foreigner_6m_mmk = v_f6m_mmk,
      foreigner_6m_cny = v_f6m_cny,
      foreigner_1y_male = v_f1y_male,
      foreigner_1y_female = v_f1y_female,
      foreigner_1y_mmk = v_f1y_mmk,
      foreigner_1y_cny = v_f1y_cny,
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
      foreigner_6m_male,
      foreigner_6m_female,
      foreigner_6m_mmk,
      foreigner_6m_cny,
      foreigner_1y_male,
      foreigner_1y_female,
      foreigner_1y_mmk,
      foreigner_1y_cny,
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
      v_f6m_male,
      v_f6m_female,
      v_f6m_mmk,
      v_f6m_cny,
      v_f1y_male,
      v_f1y_female,
      v_f1y_mmk,
      v_f1y_cny,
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

REVOKE ALL ON FUNCTION public.save_daily_report_atomic(
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT, BOOLEAN, TEXT,
  INT, INT, BIGINT, BIGINT, INT, INT, BIGINT, BIGINT
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_daily_report_atomic(
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT, BOOLEAN, TEXT,
  INT, INT, BIGINT, BIGINT, INT, INT, BIGINT, BIGINT
) TO authenticated;

-- -----------------------------------------------------------------------------
-- C. UPDATE get_hq_period_summary(DATE, DATE) TO INCLUDE FOREIGNER PERMITS
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_hq_period_summary(DATE, DATE);

CREATE OR REPLACE FUNCTION public.get_hq_period_summary(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  township_name TEXT,
  report_count BIGINT,
  late_count BIGINT,
  entry_count BIGINT,
  households BIGINT,
  pop_male BIGINT,
  pop_female BIGINT,
  pop_total BIGINT,
  u16_male BIGINT,
  u16_female BIGINT,
  a16_60_male BIGINT,
  a16_60_female BIGINT,
  o60_male BIGINT,
  o60_female BIGINT,
  rel_buddhist BIGINT,
  rel_christian BIGINT,
  rel_islam BIGINT,
  rel_hindu BIGINT,
  rel_animist BIGINT,
  households_completed BIGINT,
  household_fee BIGINT,
  sc_male BIGINT,
  sc_female BIGINT,
  sc_total BIGINT,
  sc_fee BIGINT,
  hh_bag_qty BIGINT,
  hh_bag_fee BIGINT,
  sc_bag_qty BIGINT,
  sc_bag_fee BIGINT,
  grand_total_fee BIGINT,
  foreigner_6m_male BIGINT,
  foreigner_6m_female BIGINT,
  foreigner_6m_total BIGINT,
  foreigner_6m_mmk BIGINT,
  foreigner_6m_cny BIGINT,
  foreigner_1y_male BIGINT,
  foreigner_1y_female BIGINT,
  foreigner_1y_total BIGINT,
  foreigner_1y_mmk BIGINT,
  foreigner_1y_cny BIGINT,
  foreigner_total BIGINT,
  foreigner_total_mmk BIGINT,
  foreigner_total_cny BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF COALESCE(public.current_user_role(), '') NOT IN ('hq_admin', 'viewer') THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  RETURN QUERY
  WITH matched_reports AS (
    SELECT dr.*
    FROM public.daily_reports dr
    WHERE dr.report_date >= p_start_date
      AND dr.report_date <= p_end_date
      AND dr.status IN ('submitted', 'approved')
  ),
  rep_agg AS (
    SELECT
      mr.township_name,
      COUNT(*)::BIGINT AS report_count,
      COUNT(*) FILTER (WHERE mr.is_late)::BIGINT AS late_count,
      COALESCE(SUM(mr.households_completed), 0)::BIGINT AS households_completed,
      COALESCE(SUM(mr.household_fee), 0)::BIGINT AS household_fee,
      COALESCE(SUM(mr.sc_male), 0)::BIGINT AS sc_male,
      COALESCE(SUM(mr.sc_female), 0)::BIGINT AS sc_female,
      COALESCE(SUM(mr.sc_total), 0)::BIGINT AS sc_total,
      COALESCE(SUM(mr.sc_fee), 0)::BIGINT AS sc_fee,
      COALESCE(SUM(mr.hh_bag_qty), 0)::BIGINT AS hh_bag_qty,
      COALESCE(SUM(mr.hh_bag_fee), 0)::BIGINT AS hh_bag_fee,
      COALESCE(SUM(mr.sc_bag_qty), 0)::BIGINT AS sc_bag_qty,
      COALESCE(SUM(mr.sc_bag_fee), 0)::BIGINT AS sc_bag_fee,
      COALESCE(SUM(mr.grand_total_fee), 0)::BIGINT AS grand_total_fee,
      COALESCE(SUM(mr.foreigner_6m_male), 0)::BIGINT AS foreigner_6m_male,
      COALESCE(SUM(mr.foreigner_6m_female), 0)::BIGINT AS foreigner_6m_female,
      COALESCE(SUM(mr.foreigner_6m_male + mr.foreigner_6m_female), 0)::BIGINT AS foreigner_6m_total,
      COALESCE(SUM(mr.foreigner_6m_mmk), 0)::BIGINT AS foreigner_6m_mmk,
      COALESCE(SUM(mr.foreigner_6m_cny), 0)::BIGINT AS foreigner_6m_cny,
      COALESCE(SUM(mr.foreigner_1y_male), 0)::BIGINT AS foreigner_1y_male,
      COALESCE(SUM(mr.foreigner_1y_female), 0)::BIGINT AS foreigner_1y_female,
      COALESCE(SUM(mr.foreigner_1y_male + mr.foreigner_1y_female), 0)::BIGINT AS foreigner_1y_total,
      COALESCE(SUM(mr.foreigner_1y_mmk), 0)::BIGINT AS foreigner_1y_mmk,
      COALESCE(SUM(mr.foreigner_1y_cny), 0)::BIGINT AS foreigner_1y_cny,
      COALESCE(SUM(mr.foreigner_6m_male + mr.foreigner_6m_female + mr.foreigner_1y_male + mr.foreigner_1y_female), 0)::BIGINT AS foreigner_total,
      COALESCE(SUM(mr.foreigner_6m_mmk + mr.foreigner_1y_mmk), 0)::BIGINT AS foreigner_total_mmk,
      COALESCE(SUM(mr.foreigner_6m_cny + mr.foreigner_1y_cny), 0)::BIGINT AS foreigner_total_cny
    FROM matched_reports mr
    GROUP BY mr.township_name
  ),
  pop_agg AS (
    SELECT
      mr.township_name,
      COUNT(pe.id)::BIGINT AS entry_count,
      COALESCE(SUM(pe.households), 0)::BIGINT AS households,
      COALESCE(SUM(pe.pop_male), 0)::BIGINT AS pop_male,
      COALESCE(SUM(pe.pop_female), 0)::BIGINT AS pop_female,
      COALESCE(SUM(pe.pop_total), 0)::BIGINT AS pop_total,
      COALESCE(SUM(pe.u16_male), 0)::BIGINT AS u16_male,
      COALESCE(SUM(pe.u16_female), 0)::BIGINT AS u16_female,
      COALESCE(SUM(pe.a16_60_male), 0)::BIGINT AS a16_60_male,
      COALESCE(SUM(pe.a16_60_female), 0)::BIGINT AS a16_60_female,
      COALESCE(SUM(pe.o60_male), 0)::BIGINT AS o60_male,
      COALESCE(SUM(pe.o60_female), 0)::BIGINT AS o60_female,
      COALESCE(SUM(pe.rel_buddhist), 0)::BIGINT AS rel_buddhist,
      COALESCE(SUM(pe.rel_christian), 0)::BIGINT AS rel_christian,
      COALESCE(SUM(pe.rel_islam), 0)::BIGINT AS rel_islam,
      COALESCE(SUM(pe.rel_hindu), 0)::BIGINT AS rel_hindu,
      COALESCE(SUM(pe.rel_animist), 0)::BIGINT AS rel_animist
    FROM matched_reports mr
    LEFT JOIN public.population_entries pe ON pe.daily_report_id = mr.id
    GROUP BY mr.township_name
  )
  SELECT
    ra.township_name,
    ra.report_count,
    ra.late_count,
    COALESCE(pa.entry_count, 0)::BIGINT,
    COALESCE(pa.households, 0)::BIGINT,
    COALESCE(pa.pop_male, 0)::BIGINT,
    COALESCE(pa.pop_female, 0)::BIGINT,
    COALESCE(pa.pop_total, 0)::BIGINT,
    COALESCE(pa.u16_male, 0)::BIGINT,
    COALESCE(pa.u16_female, 0)::BIGINT,
    COALESCE(pa.a16_60_male, 0)::BIGINT,
    COALESCE(pa.a16_60_female, 0)::BIGINT,
    COALESCE(pa.o60_male, 0)::BIGINT,
    COALESCE(pa.o60_female, 0)::BIGINT,
    COALESCE(pa.rel_buddhist, 0)::BIGINT,
    COALESCE(pa.rel_christian, 0)::BIGINT,
    COALESCE(pa.rel_islam, 0)::BIGINT,
    COALESCE(pa.rel_hindu, 0)::BIGINT,
    COALESCE(pa.rel_animist, 0)::BIGINT,
    ra.households_completed,
    ra.household_fee,
    ra.sc_male,
    ra.sc_female,
    ra.sc_total,
    ra.sc_fee,
    ra.hh_bag_qty,
    ra.hh_bag_fee,
    ra.sc_bag_qty,
    ra.sc_bag_fee,
    ra.grand_total_fee,
    ra.foreigner_6m_male,
    ra.foreigner_6m_female,
    ra.foreigner_6m_total,
    ra.foreigner_6m_mmk,
    ra.foreigner_6m_cny,
    ra.foreigner_1y_male,
    ra.foreigner_1y_female,
    ra.foreigner_1y_total,
    ra.foreigner_1y_mmk,
    ra.foreigner_1y_cny,
    ra.foreigner_total,
    ra.foreigner_total_mmk,
    ra.foreigner_total_cny
  FROM rep_agg ra
  LEFT JOIN pop_agg pa ON pa.township_name = ra.township_name
  ORDER BY ra.township_name ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_hq_period_summary(DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_hq_period_summary(DATE, DATE) TO authenticated;
