-- =============================================================================
-- Migration 002: Asia/Yangon (UTC+06:30) Timezone Hardening for is_late
-- Idempotent — safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.compute_daily_report_is_late()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- When transitioning into 'submitted' (first submit or resubmission from 'returned'),
  -- ensure submitted_at is stamped in UTC TIMESTAMPTZ.
  IF NEW.status = 'submitted' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.submitted_at := COALESCE(NEW.submitted_at, NOW());
    ELSIF OLD.status IS DISTINCT FROM 'submitted' THEN
      -- Preserve original submitted_at if already approved/submitted; refresh when moving from draft/returned
      IF OLD.status IN ('draft', 'returned') THEN
        NEW.submitted_at := COALESCE(NEW.submitted_at, NOW());
      END IF;
    END IF;
  END IF;

  -- Compute is_late strictly in Myanmar Time (Asia/Yangon, UTC+06:30)
  IF NEW.submitted_at IS NOT NULL THEN
    NEW.is_late := ((NEW.submitted_at AT TIME ZONE 'Asia/Yangon')::date > NEW.report_date);
  ELSE
    NEW.is_late := false;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_daily_reports_compute_is_late ON public.daily_reports;
CREATE TRIGGER trg_daily_reports_compute_is_late
  BEFORE INSERT OR UPDATE OF status, submitted_at, report_date ON public.daily_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.compute_daily_report_is_late();

-- Backfill existing rows cleanly in Asia/Yangon
UPDATE public.daily_reports
SET is_late = CASE
  WHEN submitted_at IS NOT NULL THEN ((submitted_at AT TIME ZONE 'Asia/Yangon')::date > report_date)
  ELSE false
END;

-- =============================================================================
-- OPTIONAL SQL VERIFICATION QUERIES (Copy & run in Supabase SQL Editor)
-- =============================================================================
/*
SELECT
  utc_ts,
  (utc_ts AT TIME ZONE 'Asia/Yangon')::date AS yangon_date,
  ((utc_ts AT TIME ZONE 'Asia/Yangon')::date > DATE '2026-12-24') AS is_late_for_dec24,
  ((utc_ts AT TIME ZONE 'Asia/Yangon')::date > DATE '2026-12-23') AS is_late_for_dec23
FROM (
  VALUES
    (TIMESTAMPTZ '2026-12-23 17:30:00+00'), -- 2026-12-24 00:00 MMT -> dec24: false, dec23: true
    (TIMESTAMPTZ '2026-12-23 17:31:00+00'), -- 2026-12-24 00:01 MMT -> dec24: false, dec23: true
    (TIMESTAMPTZ '2026-12-23 23:59:00+00'), -- 2026-12-24 06:29 MMT -> dec24: false, dec23: true
    (TIMESTAMPTZ '2026-12-24 00:00:00+00'), -- 2026-12-24 06:30 MMT -> dec24: false, dec23: true
    (TIMESTAMPTZ '2026-12-24 17:29:00+00')  -- 2026-12-24 23:59 MMT -> dec24: false, dec23: true
) AS t(utc_ts);
*/
