-- =============================================================================
-- Ta'ang Land Immigration & Registration Daily Reporting System (V2)
-- တအာင်းပြည်အစိုးရ လူဝင်မှုကြီးကြပ်ရေးနှင့် မှတ်ပုံတင်စိစစ်ထုတ်ပေးရေးဌာန
-- 7 Townships + 1 HQ Office | Fee Settings | Late Detection | Strict RLS
-- Run this script in Supabase Dashboard -> SQL Editor
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. PROFILES TABLE (7 Townships + 1 HQ Admin)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'township_user'
    CHECK (role IN ('hq_admin', 'township_user')),
  township_name TEXT
    CHECK (
      township_name IS NULL OR township_name IN (
        'နမ့်ဆန်မြို့နယ်',
        'မန်တုံမြို့နယ်',
        'နမ္မတူမြို့နယ်',
        'နမ့်ခမ်းမြို့နယ်',
        'မိုင်းဝီးမြို့နယ်',
        'မိုင်းဘော်မြို့နယ်',
        'မိုင်းငေါ့မြို့နယ်',
        'ရုံးချုပ်'
      )
    ),
  township_slug TEXT NOT NULL DEFAULT 'HQ'
    CHECK (
      township_slug IN (
        'Namhsan',
        'Manton',
        'Namtu',
        'Namkham',
        'Mongwee',
        'Mongbaw',
        'Mongngawt',
        'HQ'
      )
    ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT profiles_township_required_for_township_user CHECK (
    (role = 'hq_admin' AND township_slug = 'HQ') OR
    (role = 'township_user' AND township_name IS NOT NULL AND township_slug <> 'HQ')
  )
);

-- -----------------------------------------------------------------------------
-- 2. FEE SETTINGS TABLE (Single-row global configuration, HQ Admin editable)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fee_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  rate_hh INT NOT NULL DEFAULT 10000 CHECK (rate_hh >= 0),       -- အထစ နှုန်းထား
  rate_sc INT NOT NULL DEFAULT 10000 CHECK (rate_sc >= 0),       -- Smart Card နှုန်းထား
  rate_hh_bag INT NOT NULL DEFAULT 2000 CHECK (rate_hh_bag >= 0),-- အထစအိတ် နှုန်းထား
  rate_sc_bag INT NOT NULL DEFAULT 2000 CHECK (rate_sc_bag >= 0),-- SC အိတ် နှုန်းထား
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

INSERT INTO public.fee_settings (id, rate_hh, rate_sc, rate_hh_bag, rate_sc_bag)
VALUES (1, 10000, 10000, 2000, 2000)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. DAILY REPORTS TABLE (1 unique report per report_date + township_name)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_date DATE NOT NULL,
  township_name TEXT NOT NULL
    CHECK (
      township_name IN (
        'နမ့်ဆန်မြို့နယ်',
        'မန်တုံမြို့နယ်',
        'နမ္မတူမြို့နယ်',
        'နမ့်ခမ်းမြို့နယ်',
        'မိုင်းဝီးမြို့နယ်',
        'မိုင်းဘော်မြို့နယ်',
        'မိုင်းငေါ့မြို့နယ်'
      )
    ),
  township_slug TEXT NOT NULL
    CHECK (
      township_slug IN (
        'Namhsan',
        'Manton',
        'Namtu',
        'Namkham',
        'Mongwee',
        'Mongbaw',
        'Mongngawt'
      )
    ),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'returned')),

  -- Backdating & Late Detection (Asia/Yangon)
  submitted_at TIMESTAMPTZ,
  is_late BOOLEAN NOT NULL DEFAULT false,

  -- Snapshot Fee Rates (preserves historical accuracy if HQ changes rates later)
  rate_hh INT NOT NULL DEFAULT 10000 CHECK (rate_hh >= 0),
  rate_sc INT NOT NULL DEFAULT 10000 CHECK (rate_sc >= 0),
  rate_hh_bag INT NOT NULL DEFAULT 2000 CHECK (rate_hh_bag >= 0),
  rate_sc_bag INT NOT NULL DEFAULT 2000 CHECK (rate_sc_bag >= 0),

  -- Section 3: Smart Card & Fee Totals (Calculated using snapshot rates)
  households_completed INT NOT NULL DEFAULT 0 CHECK (households_completed >= 0),
  household_fee BIGINT GENERATED ALWAYS AS (households_completed::bigint * rate_hh::bigint) STORED,

  sc_male INT NOT NULL DEFAULT 0 CHECK (sc_male >= 0),
  sc_female INT NOT NULL DEFAULT 0 CHECK (sc_female >= 0),
  sc_total INT GENERATED ALWAYS AS (sc_male + sc_female) STORED,
  sc_fee BIGINT GENERATED ALWAYS AS ((sc_male + sc_female)::bigint * rate_sc::bigint) STORED,

  hh_bag_qty INT NOT NULL DEFAULT 0 CHECK (hh_bag_qty >= 0),
  hh_bag_fee BIGINT GENERATED ALWAYS AS (hh_bag_qty::bigint * rate_hh_bag::bigint) STORED,

  sc_bag_qty INT NOT NULL DEFAULT 0 CHECK (sc_bag_qty >= 0),
  sc_bag_fee BIGINT GENERATED ALWAYS AS (sc_bag_qty::bigint * rate_sc_bag::bigint) STORED,

  grand_total_fee BIGINT GENERATED ALWAYS AS (
    (households_completed::bigint * rate_hh::bigint) +
    ((sc_male + sc_female)::bigint * rate_sc::bigint) +
    (hh_bag_qty::bigint * rate_hh_bag::bigint) +
    (sc_bag_qty::bigint * rate_sc_bag::bigint)
  ) STORED,

  remarks TEXT NOT NULL DEFAULT '',
  hq_note TEXT NOT NULL DEFAULT '',
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT daily_reports_unique_date_township UNIQUE (report_date, township_name)
);

-- -----------------------------------------------------------------------------
-- 4. POPULATION ENTRIES TABLE (Section 1 & Section 2 combined per location row)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.population_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_report_id UUID NOT NULL REFERENCES public.daily_reports(id) ON DELETE CASCADE,
  row_order INT NOT NULL DEFAULT 0,

  ward TEXT NOT NULL DEFAULT '',           -- ရပ်ကွက်
  village_tract TEXT NOT NULL DEFAULT '',  -- အုပ်စု
  village TEXT NOT NULL DEFAULT '',        -- ကျေးရွာ

  households INT NOT NULL DEFAULT 0 CHECK (households >= 0),

  pop_male INT NOT NULL DEFAULT 0 CHECK (pop_male >= 0),
  pop_female INT NOT NULL DEFAULT 0 CHECK (pop_female >= 0),
  pop_total INT GENERATED ALWAYS AS (pop_male + pop_female) STORED,

  u16_male INT NOT NULL DEFAULT 0 CHECK (u16_male >= 0),
  u16_female INT NOT NULL DEFAULT 0 CHECK (u16_female >= 0),
  a16_60_male INT NOT NULL DEFAULT 0 CHECK (a16_60_male >= 0),
  a16_60_female INT NOT NULL DEFAULT 0 CHECK (a16_60_female >= 0),
  o60_male INT NOT NULL DEFAULT 0 CHECK (o60_male >= 0),
  o60_female INT NOT NULL DEFAULT 0 CHECK (o60_female >= 0),

  rel_buddhist INT NOT NULL DEFAULT 0 CHECK (rel_buddhist >= 0),
  rel_christian INT NOT NULL DEFAULT 0 CHECK (rel_christian >= 0),
  rel_islam INT NOT NULL DEFAULT 0 CHECK (rel_islam >= 0),
  rel_hindu INT NOT NULL DEFAULT 0 CHECK (rel_hindu >= 0),
  rel_animist INT NOT NULL DEFAULT 0 CHECK (rel_animist >= 0),

  ethnicities JSONB NOT NULL DEFAULT '{}'::jsonb,
  remarks TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 5. INDEXES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_daily_reports_report_date
  ON public.daily_reports (report_date DESC);

CREATE INDEX IF NOT EXISTS idx_daily_reports_township_date
  ON public.daily_reports (township_name, report_date DESC);

CREATE INDEX IF NOT EXISTS idx_daily_reports_status
  ON public.daily_reports (status);

CREATE INDEX IF NOT EXISTS idx_daily_reports_is_late
  ON public.daily_reports (is_late) WHERE is_late = true;

CREATE INDEX IF NOT EXISTS idx_population_entries_report_order
  ON public.population_entries (daily_report_id, row_order ASC);

CREATE INDEX IF NOT EXISTS idx_population_entries_ethnicities_gin
  ON public.population_entries USING GIN (ethnicities);

-- -----------------------------------------------------------------------------
-- 6. TRIGGERS & FUNCTIONS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_fee_settings_updated_at ON public.fee_settings;
CREATE TRIGGER trg_fee_settings_updated_at
  BEFORE UPDATE ON public.fee_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_daily_reports_updated_at ON public.daily_reports;
CREATE TRIGGER trg_daily_reports_updated_at
  BEFORE UPDATE ON public.daily_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Auto-compute is_late using Myanmar Time (Asia/Yangon) when submitted_at is set
CREATE OR REPLACE FUNCTION public.compute_daily_report_is_late()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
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
  BEFORE INSERT OR UPDATE OF submitted_at, report_date ON public.daily_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.compute_daily_report_is_late();

-- Auto-sync households_completed from SUM(population_entries.households)
CREATE OR REPLACE FUNCTION public.sync_households_completed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_report_id UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_report_id := OLD.daily_report_id;
  ELSE
    v_report_id := NEW.daily_report_id;
  END IF;

  UPDATE public.daily_reports
  SET households_completed = COALESCE(
    (SELECT SUM(households)::int FROM public.population_entries WHERE daily_report_id = v_report_id),
    0
  )
  WHERE id = v_report_id;

  IF TG_OP = 'UPDATE' AND OLD.daily_report_id IS DISTINCT FROM NEW.daily_report_id THEN
    UPDATE public.daily_reports
    SET households_completed = COALESCE(
      (SELECT SUM(households)::int FROM public.population_entries WHERE daily_report_id = OLD.daily_report_id),
      0
    )
    WHERE id = OLD.daily_report_id;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_households_completed ON public.population_entries;
CREATE TRIGGER trg_sync_households_completed
  AFTER INSERT OR UPDATE OR DELETE ON public.population_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_households_completed();

-- -----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.population_entries ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_township()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT township_name FROM public.profiles WHERE id = auth.uid();
$$;

-- ---- PROFILES ----
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS "HQ Admin can view all profiles" ON public.profiles;
CREATE POLICY "HQ Admin can view all profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (public.current_user_role() = 'hq_admin');

DROP POLICY IF EXISTS "HQ Admin can manage profiles" ON public.profiles;
CREATE POLICY "HQ Admin can manage profiles"
  ON public.profiles FOR ALL TO authenticated
  USING (public.current_user_role() = 'hq_admin')
  WITH CHECK (public.current_user_role() = 'hq_admin');

-- ---- FEE SETTINGS ----
DROP POLICY IF EXISTS "Authenticated users can view fee_settings" ON public.fee_settings;
CREATE POLICY "Authenticated users can view fee_settings"
  ON public.fee_settings FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "HQ Admin can update fee_settings" ON public.fee_settings;
CREATE POLICY "HQ Admin can update fee_settings"
  ON public.fee_settings FOR ALL TO authenticated
  USING (public.current_user_role() = 'hq_admin')
  WITH CHECK (public.current_user_role() = 'hq_admin');

-- ---- DAILY REPORTS ----
DROP POLICY IF EXISTS "HQ Admin full access to daily_reports" ON public.daily_reports;
CREATE POLICY "HQ Admin full access to daily_reports"
  ON public.daily_reports FOR ALL TO authenticated
  USING (public.current_user_role() = 'hq_admin')
  WITH CHECK (public.current_user_role() = 'hq_admin');

DROP POLICY IF EXISTS "Township users can view own township daily_reports" ON public.daily_reports;
CREATE POLICY "Township users can view own township daily_reports"
  ON public.daily_reports FOR SELECT TO authenticated
  USING (
    public.current_user_role() = 'township_user'
    AND township_name = public.current_user_township()
  );

DROP POLICY IF EXISTS "Township users can insert own township daily_reports" ON public.daily_reports;
CREATE POLICY "Township users can insert own township daily_reports"
  ON public.daily_reports FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_role() = 'township_user'
    AND township_name = public.current_user_township()
    AND status IN ('draft', 'submitted')
  );

DROP POLICY IF EXISTS "Township users can update draft or returned daily_reports" ON public.daily_reports;
CREATE POLICY "Township users can update draft or returned daily_reports"
  ON public.daily_reports FOR UPDATE TO authenticated
  USING (
    public.current_user_role() = 'township_user'
    AND township_name = public.current_user_township()
    AND status IN ('draft', 'returned')
  )
  WITH CHECK (
    public.current_user_role() = 'township_user'
    AND township_name = public.current_user_township()
    AND status IN ('draft', 'submitted')
  );

DROP POLICY IF EXISTS "Township users can delete own draft or returned daily_reports" ON public.daily_reports;
CREATE POLICY "Township users can delete own draft or returned daily_reports"
  ON public.daily_reports FOR DELETE TO authenticated
  USING (
    public.current_user_role() = 'township_user'
    AND township_name = public.current_user_township()
    AND status IN ('draft', 'returned')
  );

-- ---- POPULATION ENTRIES ----
DROP POLICY IF EXISTS "HQ Admin full access to population_entries" ON public.population_entries;
CREATE POLICY "HQ Admin full access to population_entries"
  ON public.population_entries FOR ALL TO authenticated
  USING (public.current_user_role() = 'hq_admin')
  WITH CHECK (public.current_user_role() = 'hq_admin');

DROP POLICY IF EXISTS "Township users can view own population_entries" ON public.population_entries;
CREATE POLICY "Township users can view own population_entries"
  ON public.population_entries FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.daily_reports dr
      WHERE dr.id = population_entries.daily_report_id
        AND dr.township_name = public.current_user_township()
    )
  );

DROP POLICY IF EXISTS "Township users can insert own population_entries" ON public.population_entries;
CREATE POLICY "Township users can insert own population_entries"
  ON public.population_entries FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.daily_reports dr
      WHERE dr.id = population_entries.daily_report_id
        AND dr.township_name = public.current_user_township()
        AND dr.status IN ('draft', 'returned')
    )
  );

DROP POLICY IF EXISTS "Township users can update own population_entries" ON public.population_entries;
CREATE POLICY "Township users can update own population_entries"
  ON public.population_entries FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.daily_reports dr
      WHERE dr.id = population_entries.daily_report_id
        AND dr.township_name = public.current_user_township()
        AND dr.status IN ('draft', 'returned')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.daily_reports dr
      WHERE dr.id = population_entries.daily_report_id
        AND dr.township_name = public.current_user_township()
        AND dr.status IN ('draft', 'returned')
    )
  );

DROP POLICY IF EXISTS "Township users can delete own population_entries" ON public.population_entries;
CREATE POLICY "Township users can delete own population_entries"
  ON public.population_entries FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.daily_reports dr
      WHERE dr.id = population_entries.daily_report_id
        AND dr.township_name = public.current_user_township()
        AND dr.status IN ('draft', 'returned')
    )
  );
