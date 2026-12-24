-- =============================================================================
-- SEED SCRIPT: Assign Roles, Township Names & Slugs (7 Townships + 1 HQ Admin)
-- =============================================================================
-- STEP 1: Create 8 users in Supabase Dashboard -> Authentication -> Users -> Add user
--         (Enable "Auto Confirm User" for each account):
--   1. hq@taang-immigration.gov          (ရုံးချုပ် / HQ)
--   2. namhsan@taang-immigration.gov     (နမ့်ဆန်မြို့နယ် / Namhsan)
--   3. manton@taang-immigration.gov      (မန်တုံမြို့နယ် / Manton)
--   4. namtu@taang-immigration.gov       (နမ္မတူမြို့နယ် / Namtu)
--   5. namkham@taang-immigration.gov     (နမ့်ခမ်းမြို့နယ် / Namkham)
--   6. mongwee@taang-immigration.gov     (မိုင်းဝီးမြို့နယ် / Mongwee)
--   7. mongbaw@taang-immigration.gov     (မိုင်းဘော်မြို့နယ် / Mongbaw)
--   8. mongngawt@taang-immigration.gov   (မိုင်းငေါ့မြို့နယ် / Mongngawt)
--
-- STEP 2: Run this SQL script in Supabase Dashboard -> SQL Editor:

INSERT INTO public.profiles (id, full_name, role, township_name, township_slug)
SELECT
  u.id,
  v.full_name,
  v.role,
  v.township_name,
  v.township_slug
FROM (
  VALUES
    ('hq@taang-immigration.gov',        'ရုံးချုပ် စီမံခန့်ခွဲသူ (HQ Admin)',  'hq_admin',      'ရုံးချုပ်',          'HQ'),
    ('namhsan@taang-immigration.gov',   'နမ့်ဆန်မြို့နယ် စာရင်းပြုစုသူ',        'township_user', 'နမ့်ဆန်မြို့နယ်',  'Namhsan'),
    ('manton@taang-immigration.gov',    'မန်တုံမြို့နယ် စာရင်းပြုစုသူ',         'township_user', 'မန်တုံမြို့နယ်',   'Manton'),
    ('namtu@taang-immigration.gov',     'နမ္မတူမြို့နယ် စာရင်းပြုစုသူ',         'township_user', 'နမ္မတူမြို့နယ်',   'Namtu'),
    ('namkham@taang-immigration.gov',   'နမ့်ခမ်းမြို့နယ် စာရင်းပြုစုသူ',        'township_user', 'နမ့်ခမ်းမြို့နယ်',  'Namkham'),
    ('mongwee@taang-immigration.gov',   'မိုင်းဝီးမြို့နယ် စာရင်းပြုစုသူ',       'township_user', 'မိုင်းဝီးမြို့နယ်', 'Mongwee'),
    ('mongbaw@taang-immigration.gov',   'မိုင်းဘော်မြို့နယ် စာရင်းပြုစုသူ',      'township_user', 'မိုင်းဘော်မြို့နယ်','Mongbaw'),
    ('mongngawt@taang-immigration.gov', 'မိုင်းငေါ့မြို့နယ် စာရင်းပြုစုသူ',      'township_user', 'မိုင်းငေါ့မြို့နယ်','Mongngawt')
) AS v(email, full_name, role, township_name, township_slug)
JOIN auth.users u ON lower(u.email) = lower(v.email)
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  role = EXCLUDED.role,
  township_name = EXCLUDED.township_name,
  township_slug = EXCLUDED.township_slug;

-- Verify:
SELECT u.email, p.full_name, p.role, p.township_name, p.township_slug
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
ORDER BY p.role ASC, p.township_slug ASC;
