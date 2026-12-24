-- =============================================================================
-- Migration 004: Separate Reporting Office vs. Entry/Origin Township
-- Idempotent — safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. ADD entry_township TO population_entries + BACKFILL + INDEX
-- -----------------------------------------------------------------------------
ALTER TABLE public.population_entries
  ADD COLUMN IF NOT EXISTS entry_township TEXT NOT NULL DEFAULT '';

-- Backfill existing rows where entry_township is blank from parent daily_reports.township_name
UPDATE public.population_entries pe
SET entry_township = dr.township_name
FROM public.daily_reports dr
WHERE pe.daily_report_id = dr.id
  AND btrim(COALESCE(pe.entry_township, '')) = '';

CREATE INDEX IF NOT EXISTS idx_population_entries_entry_township
  ON public.population_entries (entry_township);

-- -----------------------------------------------------------------------------
-- 2. MASTER TOWNSHIPS TABLE (Standardized Dropdown List + RLS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_townships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  is_reporting_office BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.master_townships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "master_townships_select_authenticated" ON public.master_townships;
CREATE POLICY "master_townships_select_authenticated"
  ON public.master_townships
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "master_townships_insert_hq_admin" ON public.master_townships;
CREATE POLICY "master_townships_insert_hq_admin"
  ON public.master_townships
  FOR INSERT
  TO authenticated
  WITH CHECK (COALESCE(public.current_user_role(), '') = 'hq_admin');

DROP POLICY IF EXISTS "master_townships_update_hq_admin" ON public.master_townships;
CREATE POLICY "master_townships_update_hq_admin"
  ON public.master_townships
  FOR UPDATE
  TO authenticated
  USING (COALESCE(public.current_user_role(), '') = 'hq_admin')
  WITH CHECK (COALESCE(public.current_user_role(), '') = 'hq_admin');

DROP POLICY IF EXISTS "master_townships_delete_hq_admin" ON public.master_townships;
CREATE POLICY "master_townships_delete_hq_admin"
  ON public.master_townships
  FOR DELETE
  TO authenticated
  USING (
    COALESCE(public.current_user_role(), '') = 'hq_admin'
    AND is_reporting_office = FALSE
  );

-- Seed 7 Core Reporting Offices (sort_order 1-7)
INSERT INTO public.master_townships (name, is_reporting_office, sort_order, is_active)
VALUES
  ('နမ့်ဆန်မြို့နယ်', TRUE, 1, TRUE),
  ('မန်တုံမြို့နယ်', TRUE, 2, TRUE),
  ('နမ္မတူမြို့နယ်', TRUE, 3, TRUE),
  ('နမ့်ခမ်းမြို့နယ်', TRUE, 4, TRUE),
  ('မိုင်းဝီးမြို့နယ်', TRUE, 5, TRUE),
  ('မိုင်းဘော်မြို့နယ်', TRUE, 6, TRUE),
  ('မိုင်းငေါ့မြို့နယ်', TRUE, 7, TRUE),
  -- Common Additional Origin Townships (sort_order 10+)
  ('ကျောက်မဲမြို့နယ်', FALSE, 10, TRUE),
  ('ကွတ်ခိုင်မြို့နယ်', FALSE, 11, TRUE),
  ('မိုင်းလုံမြို့နယ်', FALSE, 12, TRUE),
  ('မိုးကုတ်မြို့နယ်', FALSE, 13, TRUE),
  ('နမ့်ဖက်ကာမြို့နယ်', FALSE, 14, TRUE),
  ('မိုင်းယော်မြို့နယ်', FALSE, 15, TRUE),
  ('သီပေါမြို့နယ်', FALSE, 16, TRUE),
  ('လားရှိုးမြို့နယ်', FALSE, 17, TRUE),
  ('မူဆယ်မြို့နယ်', FALSE, 18, TRUE),
  ('နောင်ချိုမြို့နယ်', FALSE, 19, TRUE),
  ('မန်ဟီးရိုးမြို့နယ်', FALSE, 20, TRUE),
  ('တန့်ယန်းမြို့နယ်', FALSE, 21, TRUE)
ON CONFLICT (name) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. UPDATE save_daily_report_atomic(...) TO PERSIST entry_township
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
  v_entry_township TEXT;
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

  DELETE FROM public.population_entries WHERE daily_report_id = v_report_id;

  IF p_entries IS NOT NULL AND jsonb_typeof(p_entries) = 'array' THEN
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

-- -----------------------------------------------------------------------------
-- 4. HQ ORIGIN-TOWNSHIP AGGREGATION RPC (get_hq_origin_township_summary)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_hq_origin_township_summary(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  entry_township TEXT,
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
  entry_count BIGINT,
  reporting_offices TEXT[]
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
    COALESCE(NULLIF(btrim(pe.entry_township), ''), dr.township_name) AS entry_township,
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
    COALESCE(SUM(pe.rel_animist), 0)::BIGINT AS rel_animist,
    COUNT(pe.id)::BIGINT AS entry_count,
    ARRAY_AGG(DISTINCT dr.township_name ORDER BY dr.township_name) AS reporting_offices
  FROM public.population_entries pe
  JOIN public.daily_reports dr ON dr.id = pe.daily_report_id
  WHERE dr.report_date >= p_start_date
    AND dr.report_date <= p_end_date
    AND dr.status IN ('submitted', 'approved')
  GROUP BY COALESCE(NULLIF(btrim(pe.entry_township), ''), dr.township_name)
  ORDER BY pop_total DESC, entry_township ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_hq_origin_township_summary(DATE, DATE) TO authenticated;
