-- =============================================================================
-- Migration 005: Add Read-Only 'viewer' Role (HQ-like Read Access, No Edits)
-- Idempotent — safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. UPDATE profiles ROLE CHECK & TOWNSHIP CONSTRAINT
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('hq_admin', 'viewer', 'township_user'));

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_township_required_for_township_user;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_township_required_for_township_user
  CHECK (
    (role = 'hq_admin' AND township_slug = 'HQ') OR
    (role = 'viewer' AND (township_slug IS NULL OR township_slug = 'HQ')) OR
    (role = 'township_user' AND township_name IS NOT NULL AND township_slug <> 'HQ')
  );

-- -----------------------------------------------------------------------------
-- 2. READ-ONLY (SELECT ONLY) RLS POLICIES FOR 'viewer'
--    Instant visibility on submitted & approved reports; drafts/returned hidden.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_viewer" ON public.profiles;
CREATE POLICY "profiles_select_viewer"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (COALESCE(public.current_user_role(), '') = 'viewer');

DROP POLICY IF EXISTS "daily_reports_select_viewer" ON public.daily_reports;
CREATE POLICY "daily_reports_select_viewer"
  ON public.daily_reports FOR SELECT
  TO authenticated
  USING (
    COALESCE(public.current_user_role(), '') = 'viewer'
    AND status IN ('submitted', 'approved')
  );

DROP POLICY IF EXISTS "population_entries_select_viewer" ON public.population_entries;
CREATE POLICY "population_entries_select_viewer"
  ON public.population_entries FOR SELECT
  TO authenticated
  USING (
    COALESCE(public.current_user_role(), '') = 'viewer'
    AND EXISTS (
      SELECT 1 FROM public.daily_reports dr
      WHERE dr.id = population_entries.daily_report_id
        AND dr.status IN ('submitted', 'approved')
    )
  );

-- Note: No INSERT, UPDATE, or DELETE policies are granted to 'viewer' on any table.
-- fee_settings and master_townships already allow SELECT for authenticated users only.

-- -----------------------------------------------------------------------------
-- 3. ALLOW 'viewer' TO CALL READ-ONLY HQ AGGREGATION RPCs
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
  IF COALESCE(public.current_user_role(), '') NOT IN ('hq_admin', 'viewer') THEN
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
  IF COALESCE(public.current_user_role(), '') NOT IN ('hq_admin', 'viewer') THEN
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

-- -----------------------------------------------------------------------------
-- 4. ACCOUNT CREATION GUIDE (Department Head / Executive Viewer)
-- -----------------------------------------------------------------------------
-- Step 1: Create the user in Supabase Dashboard -> Authentication -> Users -> Add User
--         (e.g., director@centraloffice.com or viewer@centraloffice.com, Auto Confirm = ON)
--
-- Step 2: Run this SQL snippet (replace the email with the newly created user's email):
--
-- INSERT INTO public.profiles (id, full_name, role, township_name, township_slug)
-- SELECT
--   u.id,
--   'ဌာနမှူး',
--   'viewer',
--   NULL,
--   'HQ'
-- FROM auth.users u
-- WHERE lower(u.email) = lower('viewer@centraloffice.com')
-- ON CONFLICT (id) DO UPDATE SET
--   full_name = EXCLUDED.full_name,
--   role = 'viewer',
--   township_name = NULL,
--   township_slug = 'HQ';
