-- =============================================================================
-- Migration 006: Location Standardization RPCs (Shared Auto-Suggest & HQ Merge)
-- Idempotent — safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. get_location_suggestions()
--    Returns distinct (entry_township, ward, village_tract, village, usage_count)
--    across all historical population_entries, ordered by usage_count DESC.
--    Accessible to any authenticated user (used for cross-device auto-suggest).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_location_suggestions()
RETURNS TABLE (
  entry_township TEXT,
  ward TEXT,
  village_tract TEXT,
  village TEXT,
  usage_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE(NULLIF(BTRIM(pe.entry_township), ''), dr.township_name) AS entry_township,
    BTRIM(COALESCE(pe.ward, '')) AS ward,
    BTRIM(COALESCE(pe.village_tract, '')) AS village_tract,
    BTRIM(COALESCE(pe.village, '')) AS village,
    COUNT(*)::BIGINT AS usage_count
  FROM public.population_entries pe
  JOIN public.daily_reports dr ON dr.id = pe.daily_report_id
  WHERE
    BTRIM(COALESCE(pe.ward, '')) <> ''
    OR BTRIM(COALESCE(pe.village_tract, '')) <> ''
    OR BTRIM(COALESCE(pe.village, '')) <> ''
  GROUP BY 1, 2, 3, 4
  ORDER BY usage_count DESC, 1 ASC, 2 ASC, 3 ASC, 4 ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_location_suggestions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_location_suggestions() TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. merge_location_values(p_field, p_entry_township, p_old_value, p_new_value)
--    Strictly restricted to role = 'hq_admin'.
--    Atomically renames all matching location values in population_entries
--    (scoped by entry_township when p_field <> 'entry_township').
--    Returns JSONB: { "updated_count": INT }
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
  v_role TEXT;
  v_old TEXT := BTRIM(COALESCE(p_old_value, ''));
  v_new TEXT := BTRIM(COALESCE(p_new_value, ''));
  v_tw  TEXT := BTRIM(COALESCE(p_entry_township, ''));
  v_count INT := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();
  IF COALESCE(v_role, '') <> 'hq_admin' THEN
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

  RETURN jsonb_build_object('updated_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.merge_location_values(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_location_values(TEXT, TEXT, TEXT, TEXT) TO authenticated;
