-- =============================================================================
-- Migration 003: Data Integrity, Server-Side HQ RPCs, Atomic Save & Optimistic Locking
-- Idempotent (CREATE OR REPLACE FUNCTION) — safe to run in Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. HQ PERIOD SUMMARY RPC (Bypasses PostgREST 1,000-row limit)
-- -----------------------------------------------------------------------------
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
  grand_total_fee BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(public.current_user_role(), '') <> 'hq_admin' THEN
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
      COALESCE(SUM(mr.grand_total_fee), 0)::BIGINT AS grand_total_fee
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
    ra.grand_total_fee
  FROM rep_agg ra
  LEFT JOIN pop_agg pa ON pa.township_name = ra.township_name
  ORDER BY ra.township_name ASC;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. HQ ETHNICITY SUMMARY RPC (Dynamic Custom Ethnicities + Zero Truncation)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_hq_ethnicity_summary(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  township_name TEXT,
  ethnicity_key TEXT,
  total_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(public.current_user_role(), '') <> 'hq_admin' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  RETURN QUERY
  SELECT
    dr.township_name,
    btrim(e.key) AS ethnicity_key,
    SUM(
      CASE
        WHEN e.value ~ '^[0-9]+$' THEN e.value::BIGINT
        ELSE 0
      END
    )::BIGINT AS total_count
  FROM public.daily_reports dr
  JOIN public.population_entries pe ON pe.daily_report_id = dr.id
  CROSS JOIN LATERAL jsonb_each_text(pe.ethnicities) AS e(key, value)
  WHERE dr.report_date >= p_start_date
    AND dr.report_date <= p_end_date
    AND dr.status IN ('submitted', 'approved')
    AND btrim(e.key) <> ''
  GROUP BY dr.township_name, btrim(e.key)
  HAVING SUM(
    CASE
      WHEN e.value ~ '^[0-9]+$' THEN e.value::BIGINT
      ELSE 0
    END
  ) > 0
  ORDER BY dr.township_name ASC, btrim(e.key) ASC;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. HQ MONTHLY TREND RPC (Powers Recharts Line Chart without Raw Row Fetches)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_hq_monthly_trend(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  month_key TEXT,
  total_households BIGINT,
  total_population BIGINT,
  total_sc BIGINT,
  total_revenue BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(public.current_user_role(), '') <> 'hq_admin' THEN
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
  rep_m AS (
    SELECT
      to_char(mr.report_date, 'YYYY-MM') AS month_key,
      COALESCE(SUM(mr.households_completed), 0)::BIGINT AS total_households,
      COALESCE(SUM(mr.sc_total), 0)::BIGINT AS total_sc,
      COALESCE(SUM(mr.grand_total_fee), 0)::BIGINT AS total_revenue
    FROM matched_reports mr
    GROUP BY to_char(mr.report_date, 'YYYY-MM')
  ),
  pop_m AS (
    SELECT
      to_char(mr.report_date, 'YYYY-MM') AS month_key,
      COALESCE(SUM(pe.pop_total), 0)::BIGINT AS total_population
    FROM matched_reports mr
    LEFT JOIN public.population_entries pe ON pe.daily_report_id = mr.id
    GROUP BY to_char(mr.report_date, 'YYYY-MM')
  )
  SELECT
    rm.month_key,
    rm.total_households,
    COALESCE(pm.total_population, 0)::BIGINT AS total_population,
    rm.total_sc,
    rm.total_revenue
  FROM rep_m rm
  LEFT JOIN pop_m pm ON pm.month_key = rm.month_key
  ORDER BY rm.month_key ASC;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. ATOMIC SAVE & SUBMIT RPC WITH OPTIMISTIC LOCKING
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
  p_township_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_township_name TEXT;
  v_township_slug TEXT;
  v_existing public.daily_reports%ROWTYPE;
  v_has_existing BOOLEAN := false;
  v_fees public.fee_settings%ROWTYPE;
  v_rate_hh INT;
  v_rate_sc INT;
  v_rate_hh_bag INT;
  v_rate_sc_bag INT;
  v_sc_male INT := GREATEST(0, COALESCE(p_sc_male, 0));
  v_sc_female INT := GREATEST(0, COALESCE(p_sc_female, 0));
  v_hh_bag_qty INT := GREATEST(0, COALESCE(p_hh_bag_qty, 0));
  v_sc_bag_qty INT := GREATEST(0, COALESCE(p_sc_bag_qty, 0));
  v_households_sum INT := 0;
  v_submitted_at TIMESTAMPTZ;
  v_is_late BOOLEAN := false;
  v_report_id UUID;
  v_saved public.daily_reports%ROWTYPE;
  v_entry JSONB;
  v_idx INT := 0;
  v_clean_eth JSONB;
  v_eth_key TEXT;
  v_eth_val INT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_target_status NOT IN ('draft', 'submitted') THEN
    RAISE EXCEPTION 'INVALID_STATUS';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  -- Strictly derive township from profile for township_user; allow HQ admin to specify township
  IF v_profile.role = 'township_user' THEN
    v_township_name := v_profile.township_name;
    v_township_slug := v_profile.township_slug;
  ELSIF v_profile.role = 'hq_admin' AND p_township_name IS NOT NULL THEN
    v_township_name := p_township_name;
    v_township_slug := CASE p_township_name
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

  -- Row-level lock on existing report for (report_date, township_name)
  SELECT * INTO v_existing
  FROM public.daily_reports
  WHERE report_date = p_report_date
    AND township_name = v_township_name
  FOR UPDATE;

  v_has_existing := FOUND;

  -- Optimistic Concurrency & Edit Lock Checks
  IF v_has_existing THEN
    IF v_profile.role = 'township_user' AND v_existing.status IN ('submitted', 'approved') THEN
      RAISE EXCEPTION 'CONFLICT_ALREADY_SUBMITTED';
    END IF;

    IF p_expected_updated_at IS NULL OR date_trunc('milliseconds', v_existing.updated_at) <> date_trunc('milliseconds', p_expected_updated_at) THEN
      RAISE EXCEPTION 'CONFLICT_STALE_VERSION';
    END IF;
  END IF;

  -- Snapshot Fee Rates: fetch active fee_settings for new/draft reports, preserve on returned/existing if set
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

  -- Compute households_completed server-side from p_entries (supports empty [] for Smart Card-only days)
  IF p_entries IS NOT NULL AND jsonb_typeof(p_entries) = 'array' THEN
    SELECT COALESCE(SUM(GREATEST(0, COALESCE((elem ->> 'households')::INT, 0))), 0)::INT
    INTO v_households_sum
    FROM jsonb_array_elements(p_entries) AS elem;
  END IF;

  IF p_target_status = 'submitted' THEN
    v_submitted_at := NOW();
    v_is_late := ((v_submitted_at AT TIME ZONE 'Asia/Yangon')::date > p_report_date);
  ELSE
    v_submitted_at := NULL;
    v_is_late := false;
  END IF;

  -- Upsert daily_reports header
  IF v_has_existing THEN
    UPDATE public.daily_reports
    SET
      status = p_target_status,
      rate_hh = v_rate_hh,
      rate_sc = v_rate_sc,
      rate_hh_bag = v_rate_hh_bag,
      rate_sc_bag = v_rate_sc_bag,
      households_completed = v_households_sum,
      sc_male = v_sc_male,
      sc_female = v_sc_female,
      hh_bag_qty = v_hh_bag_qty,
      sc_bag_qty = v_sc_bag_qty,
      remarks = btrim(COALESCE(p_remarks, '')),
      hq_note = CASE WHEN p_target_status = 'submitted' THEN '' ELSE hq_note END,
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
      p_target_status,
      v_rate_hh,
      v_rate_sc,
      v_rate_hh_bag,
      v_rate_sc_bag,
      v_households_sum,
      v_sc_male,
      v_sc_female,
      v_hh_bag_qty,
      v_sc_bag_qty,
      btrim(COALESCE(p_remarks, '')),
      '',
      v_uid,
      v_submitted_at,
      v_is_late
    )
    RETURNING id INTO v_report_id;
  END IF;

  -- Atomically replace population_entries
  DELETE FROM public.population_entries WHERE daily_report_id = v_report_id;

  IF p_entries IS NOT NULL AND jsonb_typeof(p_entries) = 'array' THEN
    FOR v_entry IN SELECT * FROM jsonb_array_elements(p_entries)
    LOOP
      -- Normalize trimmed ethnicity keys and strip zero/negative values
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

      INSERT INTO public.population_entries (
        daily_report_id,
        row_order,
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

  -- Fetch final committed snapshot (including updated_at & generated grand_total_fee)
  SELECT * INTO v_saved FROM public.daily_reports WHERE id = v_report_id;

  RETURN jsonb_build_object(
    'report_id', v_saved.id,
    'status', v_saved.status,
    'updated_at', v_saved.updated_at,
    'is_late', v_saved.is_late,
    'grand_total_fee', v_saved.grand_total_fee
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_hq_period_summary(DATE, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_hq_ethnicity_summary(DATE, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_hq_monthly_trend(DATE, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_daily_report_atomic(
  DATE, TEXT, INT, INT, INT, INT, TEXT, JSONB, TIMESTAMPTZ, TEXT
) TO authenticated;
