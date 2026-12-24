-- =============================================================================
-- SEED SCRIPT: Assign Roles, Township Names & Slugs (7 Townships + 1 HQ Admin)
-- =============================================================================
-- STEP 1: Create 8 users in Supabase Dashboard -> Authentication -> Users -> Add user
--         (Enable "Auto Confirm User" for each account, Password: 12345678):
--
--   1. hq@centraloffice.com     (or just type "centraloffice.com") -> ရုံးချုပ် / HQ Admin
--   2. viewer@centraloffice.com (or just type "viewer.com")        -> ရုံးချုပ် / Viewer (Read-Only)
--   3. user@namhsan.com         (or just type "namhsan.com")       -> နမ့်ဆန်မြို့နယ် / Namhsan
--   4. user@manton.com          (or just type "manton.com")        -> မန်တုံမြို့နယ် / Manton
--   5. user@namtu.com           (or just type "namtu.com")         -> နမ္မတူမြို့နယ် / Namtu
--   6. user@namkham.com         (or just type "namkham.com")       -> နမ့်ခမ်းမြို့နယ် / Namkham
--   7. user@mongwee.com         (or just type "mongwee.com")       -> မိုင်းဝီးမြို့နယ် / Mongwee
--   8. user@mongbaw.com         (or just type "mongbaw.com")       -> မိုင်းဘော်မြို့နယ် / Mongbaw
--   9. user@mongngawt.com       (or just type "mongngawt.com")     -> မိုင်းငေါ့မြို့နယ် / Mongngawt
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
    ('hq@centraloffice.com',     'ရုံးချုပ် စီမံခန့်ခွဲသူ (HQ Admin)',  'hq_admin',      'ရုံးချုပ်',          'HQ'),
    ('viewer@centraloffice.com', 'ရုံးချုပ် ကြည့်ရှုသူ (Viewer)',        'viewer',        'ရုံးချုပ်',          'HQ'),
    ('user@namhsan.com',         'နမ့်ဆန်မြို့နယ် စာရင်းပြုစုသူ',        'township_user', 'နမ့်ဆန်မြို့နယ်',  'Namhsan'),
    ('user@manton.com',       'မန်တုံမြို့နယ် စာရင်းပြုစုသူ',         'township_user', 'မန်တုံမြို့နယ်',   'Manton'),
    ('user@namtu.com',        'နမ္မတူမြို့နယ် စာရင်းပြုစုသူ',         'township_user', 'နမ္မတူမြို့နယ်',   'Namtu'),
    ('user@namkham.com',      'နမ့်ခမ်းမြို့နယ် စာရင်းပြုစုသူ',        'township_user', 'နမ့်ခမ်းမြို့နယ်',  'Namkham'),
    ('user@mongwee.com',      'မိုင်းဝီးမြို့နယ် စာရင်းပြုစုသူ',       'township_user', 'မိုင်းဝီးမြို့နယ်', 'Mongwee'),
    ('user@mongbaw.com',      'မိုင်းဘော်မြို့နယ် စာရင်းပြုစုသူ',      'township_user', 'မိုင်းဘော်မြို့နယ်','Mongbaw'),
    ('user@mongngawt.com',    'မိုင်းငေါ့မြို့နယ် စာရင်းပြုစုသူ',      'township_user', 'မိုင်းငေါ့မြို့နယ်','Mongngawt')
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
