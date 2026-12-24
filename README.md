# တအာင်းပြည်အစိုးရ လူဝင်မှုကြီးကြပ်ရေးနှင့် မှတ်ပုံတင်စိစစ်ထုတ်ပေးရေးဌာန (V2)
## Ta'ang Land Immigration & Registration Daily Reporting System (7 Townships + 1 HQ Office)

Production-ready full-stack web application built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, **Supabase (PostgreSQL + Auth + RLS)**, **ExcelJS**, and **html-to-image + jsPDF**.

---

## 1. Core V2 Features & Workflow (NO Excel Upload/Import)
1. **Direct Entry + Offline Safety (`/township/entry`):**
   - Auto-saves every 2 seconds to `localStorage` (`draft_{township_slug}_{report_date}`) with Online/Offline indicator and automatic power-cut/crash recovery.
   - Myanmar Time (`Asia/Yangon`) default date, future dates disabled, backdating allowed with automatic late-submission warning (`နောက်ကျပေးပို့မှု`).
   - Location autocomplete (`ward`, `village_tract`, `village`) from previously entered township records to prevent spelling variants.
   - Real-time 5-point cross-validation engine (`OK` / `စစ်ဆေးရန်`) + dynamic snapshot fee rates from `fee_settings`.
2. **Mandatory Pre-Submit Preview & Verification:**
   - Forced Light-Mode A4 Landscape preview showing Section 1, Section 2 (only non-zero ethnicities), Section 3 (fees & grand total), and exact row validation checks.
   - Submitting locks the report (`status = 'submitted'`) at both UI and PostgreSQL RLS levels, and displays instant **Download Excel**, **Download PDF**, and **Print A4** buttons.
3. **Township History (`/township/history`):**
   - Full submission archive with status badges, `နောက်ကျပေးပို့မှု` late badge, and quick View / Print / Excel / PDF actions.
4. **HQ Consolidation & Analytics (`/hq/dashboard`):**
   - One-click period selector: **နေ့စဉ် (Daily)** | **လချုပ် (Monthly)** | **၃ လချုပ် (Quarterly)** | **၆ လချုပ် (Semi-Annual)** | **နှစ်ချုပ် (Annual)** | **ရက်ပိုင်းရွေးရန် (Custom)**.
   - Interactive `recharts` analytics (7-Township Comparison Bar Chart, Revenue & Smart Card Trend Line Chart, Religion & Top Ethnicities Donut Charts).
   - 3 Consolidated Tables + HQ **Approve & Lock** (`approved`) & **Return for Correction** (`returned` + Burmese `hq_note`).
5. **Annual Missing Submission Tracker (`/hq/missing-tracker`):**
   - 7 Townships × Days `1..31` color-coded monthly matrix (`✓` On Time, `⏰` Late, `✗` Missing, `-` Future) + Annual/Monthly exact missed dates table + Excel export (`HQ_MissingLog_{Year}_{MonthOrAll}.xlsx`).
6. **HQ Fee Rate Settings (`/hq/settings`):**
   - HQ-only editable rates (`rate_hh`, `rate_sc`, `rate_hh_bag`, `rate_sc_bag`) with historical snapshot preservation on existing reports.

---

## 2. Standardized File Naming System (`src/lib/fileNaming.ts`)
- **Township Daily Report:** `DR_{YYYY-MM-DD}_{TownshipSlug}.{xlsx|pdf}`
- **HQ Daily Consolidated:** `HQ_Daily_{YYYY-MM-DD}_All7Townships.{xlsx|pdf}`
- **HQ Period Consolidated:** `HQ_{Monthly|Quarterly|SemiAnnual|Annual|Custom}_{From}_to_{To}.{xlsx|pdf}`
- **HQ Missing Submission Log:** `HQ_MissingLog_{Year}_{MonthOrAll}.xlsx`

---

## 3. Supabase Setup & Vercel Deployment
1. Run `supabase/schema.sql` in **Supabase Dashboard → SQL Editor** (creates `profiles`, `fee_settings` with default seed row, `daily_reports` with `is_late` trigger & snapshot fee columns, `population_entries`, and strict RLS policies).
2. Create the 8 accounts in **Authentication → Users** (1 HQ Admin + 7 Townships) and run `supabase/seed.sql`.
3. Copy `.env.local.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Deploy to **Vercel** (Next.js preset) with those 2 environment variables, and add your Vercel URL to **Supabase → Authentication → URL Configuration**.
