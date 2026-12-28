-- =============================================================================
-- Migration 008: Performance Indexes for Multi-Year Reports & RPC Aggregations
-- Non-breaking, idempotent — safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

-- Speeds up HQ / Viewer / Township period range queries & RPC aggregations
CREATE INDEX IF NOT EXISTS idx_daily_reports_status_date_township
  ON public.daily_reports (status, report_date, township_name);

-- Speeds up Township Dashboard & Missing Tracker filtered by township + date range
CREATE INDEX IF NOT EXISTS idx_daily_reports_township_date
  ON public.daily_reports (township_name, report_date DESC);

-- Speeds up paginated detail exports & ordered population_entries joins
CREATE INDEX IF NOT EXISTS idx_population_entries_report_order
  ON public.population_entries (daily_report_id, row_order, id);

-- Speeds up HQ Origin Township summary & Location Merge Tool queries
CREATE INDEX IF NOT EXISTS idx_population_entries_origin_locations
  ON public.population_entries (entry_township, village_tract, village, ward);
