import { FEE_RATES, getTownshipSlug } from '@/constants/reportData';
import { calculateSection3Fees, cleanEthnicities, sumPopulationEntries } from '@/lib/validation';
import { addDaysYMD, getTodayYangon, isLateSubmission } from '@/lib/yangonDate';
import type {
  DailyReport,
  DailyReportWithEntries,
  FeeSettings,
  PopulationEntry,
  Profile,
} from '@/types/report';

export const PREVIEW_HQ_PROFILE: Profile = {
  id: '00000000-0000-0000-0000-000000000001',
  full_name: 'ရုံးချုပ် စီမံခန့်ခွဲသူ (Preview Mode)',
  role: 'hq_admin',
  township_name: 'ရုံးချုပ်',
  township_slug: 'HQ',
};

const REPORTS_STORAGE_KEY = 'taang_preview_reports_v2';
const FEES_STORAGE_KEY = 'taang_preview_fees_v2';

export function buildSeedPreviewReports(): DailyReportWithEntries[] {
  const today = getTodayYangon();
  const yesterday = addDaysYMD(today, -1);
  const twoDaysAgo = addDaysYMD(today, -2);

  const makeEntry = (
    id: string,
    reportId: string,
    order: number,
    ward: string,
    vt: string,
    village: string,
    hh: number,
    u16m: number,
    u16f: number,
    a16m: number,
    a16f: number,
    o60m: number,
    o60f: number,
    rel: [number, number, number, number, number],
    eth: Record<string, number>,
    remarks = ''
  ): PopulationEntry => {
    const pm = u16m + a16m + o60m;
    const pf = u16f + a16f + o60f;
    return {
      id,
      clientKey: id,
      daily_report_id: reportId,
      row_order: order,
      ward,
      village_tract: vt,
      village,
      households: hh,
      pop_male: pm,
      pop_female: pf,
      pop_total: pm + pf,
      u16_male: u16m,
      u16_female: u16f,
      a16_60_male: a16m,
      a16_60_female: a16f,
      o60_male: o60m,
      o60_female: o60f,
      rel_buddhist: rel[0],
      rel_christian: rel[1],
      rel_islam: rel[2],
      rel_hindu: rel[3],
      rel_animist: rel[4],
      ethnicities: eth,
      remarks,
    };
  };

  const makeReport = (
    id: string,
    date: string,
    township: string,
    status: DailyReport['status'],
    isLate: boolean,
    scM: number,
    scF: number,
    hhBag: number,
    scBag: number,
    entries: PopulationEntry[],
    remarks = '',
    hqNote = ''
  ): DailyReportWithEntries => {
    const sums = sumPopulationEntries(entries);
    const fees = calculateSection3Fees({
      households_completed: sums.households,
      sc_male: scM,
      sc_female: scF,
      hh_bag_qty: hhBag,
      sc_bag_qty: scBag,
    });
    return {
      id,
      report_date: date,
      township_name: township,
      township_slug: getTownshipSlug(township),
      status,
      is_late: isLate,
      ...fees,
      foreigner_6m_male: 0,
      foreigner_6m_female: 0,
      foreigner_6m_mmk: 0,
      foreigner_6m_cny: 0,
      foreigner_1y_male: 0,
      foreigner_1y_female: 0,
      foreigner_1y_mmk: 0,
      foreigner_1y_cny: 0,
      remarks,
      hq_note: hqNote,
      submitted_by: PREVIEW_HQ_PROFILE.id,
      submitted_at: status === 'submitted' || status === 'approved' ? new Date().toISOString() : null,
      approved_at: status === 'approved' ? new Date().toISOString() : null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      population_entries: entries,
      submitter: { id: PREVIEW_HQ_PROFILE.id, full_name: `${township} စာရင်းပြုစုသူ` },
    };
  };

  return [
    makeReport(
      'preview-namhsan-today',
      today,
      'နမ့်ဆန်မြို့နယ်',
      'approved',
      false,
      28,
      32,
      14,
      55,
      [
        makeEntry(
          'pe-1',
          'preview-namhsan-today',
          0,
          'ရပ်ကွက် (၁)',
          '',
          '',
          10,
          8,
          7,
          18,
          20,
          4,
          5,
          [58, 4, 0, 0, 0],
          { တအာင်း: 48, ရှမ်း: 10, ဗမာ: 4 },
          'ပုံမှန်ဆောင်ရွက်ပြီး'
        ),
        makeEntry(
          'pe-2',
          'preview-namhsan-today',
          1,
          '',
          'မန်လွယ်အုပ်စု',
          'မန်လွယ်ကျေးရွာ',
          8,
          6,
          8,
          14,
          15,
          3,
          2,
          [48, 0, 0, 0, 0],
          { တအာင်း: 44, ရှမ်း: 4 }
        ),
      ],
      'နမ့်ဆန်မြို့နယ် နေ့စဉ်စာရင်း အတည်ပြုပြီး'
    ),
    makeReport(
      'preview-manton-today',
      today,
      'မန်တုံမြို့နယ်',
      'submitted',
      false,
      19,
      21,
      12,
      38,
      [
        makeEntry(
          'pe-3',
          'preview-manton-today',
          0,
          'မြို့မရပ်ကွက်',
          '',
          '',
          12,
          9,
          8,
          20,
          22,
          3,
          4,
          [56, 8, 2, 0, 0],
          { တအာင်း: 45, ရှမ်း: 9, လီဆူ: 6, တရုတ်: 6 }
        ),
      ]
    ),
    makeReport(
      'preview-namtu-today',
      today,
      'နမ္မတူမြို့နယ်',
      'submitted',
      true,
      24,
      20,
      11,
      40,
      [
        makeEntry(
          'pe-4',
          'preview-namtu-today',
          0,
          'ရပ်ကွက် (၃)',
          '',
          '',
          11,
          7,
          6,
          17,
          16,
          2,
          3,
          [38, 7, 3, 3, 0],
          { ရှမ်း: 22, တအာင်း: 15, ဗမာ: 8, ဂေါ်ရခါး: 6 },
          'မီးပြတ်သဖြင့် နောက်ကျပေးပို့'
        ),
      ],
      'အင်တာနက်ပြတ်တောက်မှုကြောင့် နောက်ကျပေးပို့'
    ),
    makeReport(
      'preview-namkham-today',
      today,
      'နမ့်ခမ်းမြို့နယ်',
      'returned',
      false,
      15,
      18,
      9,
      30,
      [
        makeEntry(
          'pe-5',
          'preview-namkham-today',
          0,
          'ဟိုကတ်ရပ်ကွက်',
          '',
          '',
          9,
          5,
          6,
          14,
          15,
          2,
          2,
          [36, 4, 2, 2, 0],
          { ရှမ်း: 24, တအာင်း: 12, ကချင်: 4, တရုတ်: 4 }
        ),
      ],
      '',
      'Smart Card ထည့်အိတ် အရေအတွက် ပြန်လည်စစ်ဆေးပေးပါ။'
    ),
    makeReport(
      'preview-mongwee-today',
      today,
      'မိုင်းဝီးမြို့နယ်',
      'draft',
      false,
      10,
      12,
      6,
      20,
      [
        makeEntry(
          'pe-6',
          'preview-mongwee-today',
          0,
          '',
          'မိုင်းဝီးအုပ်စု',
          'မိုင်းဝီးကျေးရွာ',
          6,
          4,
          5,
          11,
          10,
          2,
          1,
          [31, 2, 0, 0, 0],
          { တအာင်း: 23, ရှမ်း: 10 }
        ),
      ]
    ),
    makeReport(
      'preview-namhsan-yest',
      yesterday,
      'နမ့်ဆန်မြို့နယ်',
      'approved',
      false,
      22,
      25,
      10,
      45,
      [
        makeEntry(
          'pe-7',
          'preview-namhsan-yest',
          0,
          'ရပ်ကွက် (၂)',
          '',
          '',
          10,
          7,
          6,
          16,
          18,
          3,
          4,
          [52, 2, 0, 0, 0],
          { တအာင်း: 46, ရှမ်း: 8 }
        ),
      ]
    ),
    makeReport(
      'preview-manton-2d',
      twoDaysAgo,
      'မန်တုံမြို့နယ်',
      'approved',
      true,
      16,
      14,
      8,
      28,
      [
        makeEntry(
          'pe-8',
          'preview-manton-2d',
          0,
          'မြို့မရပ်ကွက်',
          '',
          '',
          8,
          5,
          4,
          12,
          13,
          2,
          2,
          [35, 3, 0, 0, 0],
          { တအာင်း: 30, ရှမ်း: 5, လီဆူ: 3 }
        ),
      ]
    ),
  ];
}

export function getPreviewReports(): DailyReportWithEntries[] {
  if (typeof window === 'undefined') {
    return buildSeedPreviewReports();
  }
  try {
    const raw = window.localStorage.getItem(REPORTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyReportWithEntries[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const seeded = buildSeedPreviewReports();
  try {
    window.localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

export function setPreviewReports(reports: DailyReportWithEntries[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(reports));
  } catch {
    // ignore
  }
}

export function getPreviewFeeSettings(): FeeSettings {
  const fallback: FeeSettings = {
    id: 1,
    rate_hh: FEE_RATES.HOUSEHOLD_MMK,
    rate_sc: FEE_RATES.SMART_CARD_MMK,
    rate_hh_bag: FEE_RATES.HH_BAG_MMK,
    rate_sc_bag: FEE_RATES.SC_BAG_MMK,
    updated_at: new Date().toISOString(),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(FEES_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as FeeSettings;
  } catch {
    // ignore
  }
  return fallback;
}

export function setPreviewFeeSettings(settings: FeeSettings): FeeSettings {
  const next = { ...settings, id: 1, updated_at: new Date().toISOString() };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FEES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function upsertPreviewReport(input: {
  reportId?: string;
  report_date: string;
  township_name: string;
  status: 'draft' | 'submitted';
  rate_hh: number;
  rate_sc: number;
  rate_hh_bag: number;
  rate_sc_bag: number;
  sc_male: number;
  sc_female: number;
  hh_bag_qty: number;
  sc_bag_qty: number;
  foreigner_6m_male?: number;
  foreigner_6m_female?: number;
  foreigner_6m_mmk?: number;
  foreigner_6m_cny?: number;
  foreigner_1y_male?: number;
  foreigner_1y_female?: number;
  foreigner_1y_mmk?: number;
  foreigner_1y_cny?: number;
  remarks: string;
  submitted_by: string;
  entries: PopulationEntry[];
  expectedUpdatedAt?: string | null;
  callerRole?: 'hq_admin' | 'viewer' | 'township_user';
  isZeroReport?: boolean;
}): DailyReportWithEntries {
  if (input.callerRole === 'viewer') {
    throw new Error('UNAUTHORIZED: Viewer account is read-only.');
  }
  if (typeof window !== 'undefined') {
    try {
      const locks = JSON.parse(
        window.localStorage.getItem('taang_preview_locked_periods_v1') || '{}'
      ) as Record<string, { is_locked?: boolean }>;
      const periodKey = input.report_date.slice(0, 7);
      if (locks[periodKey]?.is_locked) {
        throw new Error('ERROR_PERIOD_LOCKED');
      }
    } catch (e) {
      if (e instanceof Error && e.message === 'ERROR_PERIOD_LOCKED') throw e;
    }
  }
  const all = getPreviewReports();
  const existingIdx = all.findIndex(
    (r) =>
      (input.reportId && r.id === input.reportId) ||
      (r.report_date === input.report_date && r.township_name === input.township_name)
  );

  if (existingIdx >= 0) {
    const existing = all[existingIdx];
    if (
      input.callerRole === 'township_user' &&
      (existing.status === 'submitted' || existing.status === 'approved')
    ) {
      throw new Error('CONFLICT_ALREADY_SUBMITTED');
    }
    if (
      input.expectedUpdatedAt !== undefined &&
      (input.expectedUpdatedAt === null || existing.updated_at !== input.expectedUpdatedAt)
    ) {
      throw new Error('CONFLICT_STALE_VERSION');
    }
  }

  const id = existingIdx >= 0 ? all[existingIdx].id : `preview-${Date.now()}`;
  const sums = sumPopulationEntries(input.entries);
  const fees = calculateSection3Fees({
    households_completed: sums.households,
    sc_male: input.sc_male,
    sc_female: input.sc_female,
    hh_bag_qty: input.hh_bag_qty,
    sc_bag_qty: input.sc_bag_qty,
    rate_hh: input.rate_hh,
    rate_sc: input.rate_sc,
    rate_hh_bag: input.rate_hh_bag,
    rate_sc_bag: input.rate_sc_bag,
  });

  const submittedAt = input.status === 'submitted' ? new Date().toISOString() : null;
  const isLate = input.status === 'submitted' && isLateSubmission(input.report_date, submittedAt);

  const saved: DailyReportWithEntries = {
    id,
    report_date: input.report_date,
    township_name: input.township_name,
    township_slug: getTownshipSlug(input.township_name),
    status: input.status,
    is_late: isLate,
    is_zero_report: Boolean(input.isZeroReport),
    ...fees,
    foreigner_6m_male: input.isZeroReport ? 0 : Math.max(0, Math.floor(input.foreigner_6m_male || 0)),
    foreigner_6m_female: input.isZeroReport ? 0 : Math.max(0, Math.floor(input.foreigner_6m_female || 0)),
    foreigner_6m_mmk: input.isZeroReport ? 0 : Math.max(0, Math.floor(input.foreigner_6m_mmk || 0)),
    foreigner_6m_cny: input.isZeroReport ? 0 : Math.max(0, Math.floor(input.foreigner_6m_cny || 0)),
    foreigner_1y_male: input.isZeroReport ? 0 : Math.max(0, Math.floor(input.foreigner_1y_male || 0)),
    foreigner_1y_female: input.isZeroReport ? 0 : Math.max(0, Math.floor(input.foreigner_1y_female || 0)),
    foreigner_1y_mmk: input.isZeroReport ? 0 : Math.max(0, Math.floor(input.foreigner_1y_mmk || 0)),
    foreigner_1y_cny: input.isZeroReport ? 0 : Math.max(0, Math.floor(input.foreigner_1y_cny || 0)),
    remarks: input.remarks.trim(),
    hq_note: input.status === 'submitted' ? '' : existingIdx >= 0 ? all[existingIdx].hq_note : '',
    submitted_by: input.submitted_by,
    submitted_at: input.status === 'submitted' ? new Date().toISOString() : null,
    approved_at: null,
    created_at: existingIdx >= 0 ? all[existingIdx].created_at : new Date().toISOString(),
    updated_at: new Date().toISOString(),
    population_entries: input.entries.map((e, i) => ({
      ...e,
      id: e.id || `pe-${Date.now()}-${i}`,
      daily_report_id: id,
      row_order: i,
      pop_total: (e.pop_male || 0) + (e.pop_female || 0),
      ethnicities: cleanEthnicities(e.ethnicities),
    })),
    submitter: { id: input.submitted_by, full_name: `${input.township_name} စာရင်းပြုစုသူ` },
  };

  if (existingIdx >= 0) {
    all[existingIdx] = saved;
  } else {
    all.unshift(saved);
  }
  setPreviewReports(all);
  return saved;
}
