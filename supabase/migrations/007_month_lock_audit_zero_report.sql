-- =============================================================================
-- Migration 007: Month-End Lock, Emergency Unlock, Append-Only Audit Log,
--                Zero-Activity Reports & HQ Override Township Support
-- Idempotent — safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A. ZERO-ACTIVITY REPORT COLUMN ON daily_reports
-- -----------------------------------------------------------------------------
ALTER TABLE public.daily_reports
  ADD COLUMN IF NOT EXISTS is_zero_report BOOLEAN NOT NULL DEFAULT FALSE;

-- -----------------------------------------------------------------------------
-- B. MONTH-END LOCK TABLE (locked_periods)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.locked_periods (
  period_key TEXT PRIMARY KEY CHECK (period_key ~ '^\d{4}-\d{2}$'),
  is_locked BOOLEAN NOT NULL DEFAULT TRUE,
  locked_at TIMESTAMPTZ,
  locked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  last_action_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.locked_periods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "locked_periods_select_authenticated" ON public.locked_periods;
CREATE POLICY "locked_periods_select_authenticated"
  ON public.locked_periods
  FOR SELECT
  TO authenticated
  USING (TRUE);

-- Writes occur strictly via SECURITY DEFINER RPCs (no client INSERT/UPDATE/DELETE policies)

-- -----------------------------------------------------------------------------
-- C. APPEND-ONLY AUDIT LOG TABLE (audit_logs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs (created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_logs_select_hq_admin" ON public.audit_logs;
CREATE POLICY "audit_logs_select_hq_admin"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (COALESCE(public.current_user_role(), '') = 'hq_admin');

-- Strictly append-only via SECURITY DEFINER RPCs / triggers (no client write policies)

-- -----------------------------------------------------------------------------
-- HELPER: ENFORCE LOCKED PERIOD ON DIRECT daily_reports UPDATES/DELETES
-- Prevents HQ Approve/Return or any mutation on a locked YYYY-MM period.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_locked_period_on_daily_reports()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period_key TEXT;
  v_is_locked BOOLEAN := FALSE;
BEGIN
  v_period_key := to_char(COALESCE(NEW.report_date, OLD.report_date), 'YYYY-MM');

  SELECT lp.is_locked INTO v_is_locked
  FROM public.locked_periods lp
  WHERE lp.period_key = v_period_key;

  IF COALESCE(v_is_locked, FALSE) = TRUE THEN
    RAISE EXCEPTION 'ERROR_PERIOD_LOCKED';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_locked_period_daily_reports ON public.daily_reports;
CREATE TRIGGER trg_enforce_locked_period_daily_reports
  BEFORE INSERT OR UPDATE OR DELETE ON public.daily_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_locked_period_on_daily_reports();

-- -----------------------------------------------------------------------------
-- HELPER: AUTOMATIC AUDIT LOGGING FOR APPROVE / RETURN & FEE RATE CHANGES
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.audit_daily_report_review_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status IN ('approved', 'returned') THEN
    SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
    INSERT INTO public.audit_logs (
      actor_id, actor_name, actor_role, action, target_type, target_id, reason, metadata
    ) VALUES (
      v_uid,
      COALESCE(NULLIF(btrim(v_profile.full_name), ''), 'HQ Admin'),
      COALESCE(v_profile.role, 'hq_admin'),
      CASE WHEN NEW.status = 'approved' THEN 'REPORT_APPROVED' ELSE 'REPORT_RETURNED' END,
      'daily_report',
      NEW.id::TEXT,
      NULLIF(btrim(COALESCE(NEW.hq_note, '')), ''),
      jsonb_build_object(
        'report_date', NEW.report_date,
        'township_name', NEW.township_name,
        'previous_status', OLD.status,
        'new_status', NEW.status
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_daily_report_review ON public.daily_reports;
CREATE TRIGGER trg_audit_daily_report_review
  AFTER UPDATE OF status ON public.daily_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_daily_report_review_change();

CREATE OR REPLACE FUNCTION public.audit_fee_settings_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs (
    actor_id, actor_name, actor_role, action, target_type, target_id, reason, metadata
  ) VALUES (
    v_uid,
    COALESCE(NULLIF(btrim(v_profile.full_name), ''), 'HQ Admin'),
    COALESCE(v_profile.role, 'hq_admin'),
    'RATE_UPDATED',
    'fee_settings',
    '1',
    'ကောက်ခံငွေနှုန်းထားများ ပြင်ဆင်သတ်မှတ်ခြင်း',
    jsonb_build_object(
      'rate_hh', NEW.rate_hh,
      'rate_sc', NEW.rate_sc,
      'rate_hh_bag', NEW.rate_hh_bag,
      'rate_sc_bag', NEW.rate_sc_bag
    )
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_fee_settings ON public.fee_settings;
CREATE TRIGGER trg_audit_fee_settings
  AFTER UPDATE ON public.fee_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_fee_settings_change();

-- -----------------------------------------------------------------------------
-- D1. UPDATE save_daily_report_atomic(...)
--     Adds p_is_zero_report, p_override_township, Month-End Lock check & Audit Log
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.save_daily_report_atomic(
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT
);
DROP FUNCTION IF EXISTS public.save_daily_report_atomic(
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT, BOOLEAN, TEXT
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
  p_override_township TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
  v_sc_male INT := CASE WHEN COALESCE(p_is_zero_report, FALSE) THEN 0 ELSE GREATEST(0, COALESCE(p_sc_male, 0)) END;
  v_sc_female INT := CASE WHEN COALESCE(p_is_zero_report, FALSE) THEN 0 ELSE GREATEST(0, COALESCE(p_sc_female, 0)) END;
  v_hh_bag_qty INT := CASE WHEN COALESCE(p_is_zero_report, FALSE) THEN 0 ELSE GREATEST(0, COALESCE(p_hh_bag_qty, 0)) END;
  v_sc_bag_qty INT := CASE WHEN COALESCE(p_is_zero_report, FALSE) THEN 0 ELSE GREATEST(0, COALESCE(p_sc_bag_qty, 0)) END;
  v_households_sum INT := 0;
  v_remarks TEXT;
  v_submitted_at TIMESTAMPTZ;
  v_is_late BOOLEAN := FALSE;
  v_report_id UUID;
  v_saved public.daily_reports%ROWTYPE;
  v_entry JSONB;
  v_entry_township TEXT;
  v_idx INT := 0;
  v_clean_eth JSONB;
  v_eth_key TEXT;
  v_eth_val INT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF v_effective_status NOT IN ('draft', 'submitted') THEN
    RAISE EXCEPTION 'INVALID_STATUS';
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

  IF v_profile.role = 'township_user' THEN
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
    IF p_entries IS NOT NULL AND jsonb_typeof(p_entries) = 'array' THEN
      SELECT COALESCE(SUM(GREATEST(0, COALESCE((elem ->> 'households')::INT, 0))), 0)::INT
      INTO v_households_sum
      FROM jsonb_array_elements(p_entries) AS elem;
    END IF;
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
          SELECT btrim(k), CASE WHEN v ~ '^[0-9]+$' THEN v::INT ELSE 0 END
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
        GREATEST(0, COALESCE((v_entry ->> 'households')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'pop_male')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'pop_female')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'u16_male')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'u16_female')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'a16_60_male')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'a16_60_female')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'o60_male')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'o60_female')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'rel_buddhist')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'rel_christian')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'rel_islam')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'rel_hindu')::INT, 0)),
        GREATEST(0, COALESCE((v_entry ->> 'rel_animist')::INT, 0)),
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
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT, BOOLEAN, TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_daily_report_atomic(
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT, BOOLEAN, TEXT
) TO authenticated;

-- -----------------------------------------------------------------------------
-- D2. get_period_lock_checklist(p_year INT, p_month INT) (hq_admin only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_period_lock_checklist(
  p_year INT,
  p_month INT
)
RETURNS TABLE (
  township_name TEXT,
  submitted_count INT,
  approved_count INT,
  zero_report_count INT,
  draft_count INT,
  returned_count INT,
  is_locked BOOLEAN,
  last_action_reason TEXT,
  locked_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_period_key TEXT;
  v_start_date DATE;
  v_end_date DATE;
  v_is_locked BOOLEAN := FALSE;
  v_reason TEXT := NULL;
  v_locked_at TIMESTAMPTZ := NULL;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();
  IF COALESCE(v_role, '') <> 'hq_admin' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_month < 1 OR p_month > 12 OR p_year < 2000 OR p_year > 2100 THEN
    RAISE EXCEPTION 'INVALID_PERIOD';
  END IF;

  v_period_key := lpad(p_year::TEXT, 4, '0') || '-' || lpad(p_month::TEXT, 2, '0');
  v_start_date := make_date(p_year, p_month, 1);
  v_end_date := (v_start_date + INTERVAL '1 month - 1 day')::DATE;

  SELECT lp.is_locked, lp.last_action_reason, lp.locked_at
  INTO v_is_locked, v_reason, v_locked_at
  FROM public.locked_periods lp
  WHERE lp.period_key = v_period_key;

  RETURN QUERY
  WITH townships(sort_ord, tw_name) AS (
    VALUES
      (1, 'နမ့်ဆန်မြို့နယ်'),
      (2, 'မန်တုံမြို့နယ်'),
      (3, 'နမ္မတူမြို့နယ်'),
      (4, 'နမ့်ခမ်းမြို့နယ်'),
      (5, 'မိုင်းဝီးမြို့နယ်'),
      (6, 'မိုင်းဘော်မြို့နယ်'),
      (7, 'မိုင်းငေါ့မြို့နယ်')
  )
  SELECT
    t.tw_name AS township_name,
    COUNT(dr.id) FILTER (WHERE dr.status = 'submitted')::INT AS submitted_count,
    COUNT(dr.id) FILTER (WHERE dr.status = 'approved')::INT AS approved_count,
    COUNT(dr.id) FILTER (WHERE dr.is_zero_report = TRUE AND dr.status IN ('submitted', 'approved'))::INT AS zero_report_count,
    COUNT(dr.id) FILTER (WHERE dr.status = 'draft')::INT AS draft_count,
    COUNT(dr.id) FILTER (WHERE dr.status = 'returned')::INT AS returned_count,
    COALESCE(v_is_locked, FALSE) AS is_locked,
    v_reason AS last_action_reason,
    v_locked_at AS locked_at
  FROM townships t
  LEFT JOIN public.daily_reports dr
    ON dr.township_name = t.tw_name
   AND dr.report_date BETWEEN v_start_date AND v_end_date
  GROUP BY t.sort_ord, t.tw_name
  ORDER BY t.sort_ord;
END;
$$;

REVOKE ALL ON FUNCTION public.get_period_lock_checklist(INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_period_lock_checklist(INT, INT) TO authenticated;

-- -----------------------------------------------------------------------------
-- D3. toggle_period_lock(p_period_key TEXT, p_lock BOOLEAN, p_reason TEXT) (hq_admin only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.toggle_period_lock(
  p_period_key TEXT,
  p_lock BOOLEAN,
  p_reason TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_reason TEXT := btrim(COALESCE(p_reason, ''));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.role <> 'hq_admin' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_period_key IS NULL OR p_period_key !~ '^\d{4}-\d{2}$' THEN
    RAISE EXCEPTION 'INVALID_PERIOD_KEY';
  END IF;

  IF NOT p_lock AND length(v_reason) < 5 THEN
    RAISE EXCEPTION 'REASON_REQUIRED';
  END IF;

  IF p_lock AND v_reason = '' THEN
    v_reason := 'လချုပ်စာရင်း စစ်ဆေးအတည်ပြုပြီး ပိတ်သိမ်းခြင်း';
  END IF;

  INSERT INTO public.locked_periods (
    period_key, is_locked, locked_at, locked_by, last_action_reason, updated_at
  ) VALUES (
    p_period_key,
    p_lock,
    CASE WHEN p_lock THEN NOW() ELSE NULL END,
    v_uid,
    v_reason,
    NOW()
  )
  ON CONFLICT (period_key) DO UPDATE SET
    is_locked = EXCLUDED.is_locked,
    locked_at = CASE WHEN EXCLUDED.is_locked THEN NOW() ELSE locked_periods.locked_at END,
    locked_by = EXCLUDED.locked_by,
    last_action_reason = EXCLUDED.last_action_reason,
    updated_at = NOW();

  INSERT INTO public.audit_logs (
    actor_id, actor_name, actor_role, action, target_type, target_id, reason, metadata
  ) VALUES (
    v_uid,
    COALESCE(NULLIF(btrim(v_profile.full_name), ''), 'HQ Admin'),
    v_profile.role,
    CASE WHEN p_lock THEN 'PERIOD_LOCKED' ELSE 'PERIOD_UNLOCKED' END,
    'period',
    p_period_key,
    v_reason,
    jsonb_build_object('is_locked', p_lock)
  );

  RETURN jsonb_build_object(
    'period_key', p_period_key,
    'is_locked', p_lock,
    'last_action_reason', v_reason
  );
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_period_lock(TEXT, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.toggle_period_lock(TEXT, BOOLEAN, TEXT) TO authenticated;

-- -----------------------------------------------------------------------------
-- D4. ENHANCE merge_location_values TO LOG LOCATION_MERGED INTO audit_logs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.merge_location_values(
  p_field TEXT,
  p_entry_township TEXT,
  p_old_value TEXT,
  p_new_value TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_old TEXT := BTRIM(COALESCE(p_old_value, ''));
  v_new TEXT := BTRIM(COALESCE(p_new_value, ''));
  v_tw  TEXT := BTRIM(COALESCE(p_entry_township, ''));
  v_count INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.role <> 'hq_admin' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_field NOT IN ('ward', 'village_tract', 'village', 'entry_township') THEN
    RAISE EXCEPTION 'INVALID_FIELD: %', COALESCE(p_field, '');
  END IF;

  IF v_old = '' OR v_new = '' THEN
    RAISE EXCEPTION 'INVALID_VALUE: old and new values must be non-empty';
  END IF;

  IF v_old = v_new THEN
    RETURN jsonb_build_object('updated_count', 0);
  END IF;

  IF p_field = 'entry_township' THEN
    UPDATE public.population_entries
    SET entry_township = v_new
    WHERE BTRIM(COALESCE(entry_township, '')) = v_old;
    GET DIAGNOSTICS v_count = ROW_COUNT;
  ELSE
    IF v_tw = '' THEN
      RAISE EXCEPTION 'INVALID_TOWNSHIP: entry_township is required';
    END IF;

    IF p_field = 'ward' THEN
      UPDATE public.population_entries pe
      SET ward = v_new
      FROM public.daily_reports dr
      WHERE dr.id = pe.daily_report_id
        AND COALESCE(NULLIF(BTRIM(pe.entry_township), ''), dr.township_name) = v_tw
        AND BTRIM(COALESCE(pe.ward, '')) = v_old;
      GET DIAGNOSTICS v_count = ROW_COUNT;

    ELSIF p_field = 'village_tract' THEN
      UPDATE public.population_entries pe
      SET village_tract = v_new
      FROM public.daily_reports dr
      WHERE dr.id = pe.daily_report_id
        AND COALESCE(NULLIF(BTRIM(pe.entry_township), ''), dr.township_name) = v_tw
        AND BTRIM(COALESCE(pe.village_tract, '')) = v_old;
      GET DIAGNOSTICS v_count = ROW_COUNT;

    ELSIF p_field = 'village' THEN
      UPDATE public.population_entries pe
      SET village = v_new
      FROM public.daily_reports dr
      WHERE dr.id = pe.daily_report_id
        AND COALESCE(NULLIF(BTRIM(pe.entry_township), ''), dr.township_name) = v_tw
        AND BTRIM(COALESCE(pe.village, '')) = v_old;
      GET DIAGNOSTICS v_count = ROW_COUNT;
    END IF;
  END IF;

  IF v_count > 0 THEN
    INSERT INTO public.audit_logs (
      actor_id, actor_name, actor_role, action, target_type, target_id, reason, metadata
    ) VALUES (
      v_uid,
      COALESCE(NULLIF(btrim(v_profile.full_name), ''), 'HQ Admin'),
      v_profile.role,
      'LOCATION_MERGED',
      'location',
      v_tw || ':' || p_field,
      v_old || ' → ' || v_new,
      jsonb_build_object(
        'field', p_field,
        'entry_township', v_tw,
        'old_value', v_old,
        'new_value', v_new,
        'updated_count', v_count
      )
    );
  END IF;

  RETURN jsonb_build_object('updated_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.merge_location_values(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_location_values(TEXT, TEXT, TEXT, TEXT) TO authenticated;
