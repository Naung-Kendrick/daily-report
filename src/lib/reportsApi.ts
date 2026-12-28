import { FEE_RATES, getTownshipSlug } from '@/constants/reportData';
import {
  CACHE_KEYS,
  getOrFetchCached,
  invalidateCachedKeys,
} from '@/lib/clientCache';
import { sanitizeClientErrorMessage } from '@/lib/errorSanitizer';
import {
  normalizeTownshipOrDistrict,
  normalizeVillage,
  normalizeVillageTract,
  normalizeWard,
} from '@/lib/locationNormalizer';
import {
  getPreviewFeeSettings,
  getPreviewReports,
  setPreviewFeeSettings,
  setPreviewReports,
  upsertPreviewReport,
} from '@/lib/mockStore';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { fetchAllPaginated } from '@/lib/supabasePagination';
import { cleanEthnicities, filterActivePopulationRows } from '@/lib/validation';
import type {
  DailyReport,
  DailyReportWithEntries,
  FeeSettings,
  HqOriginTownshipRow,
  LocationSuggestions,
  PopulationEntry,
  ReportStatus,
  UserRole,
} from '@/types/report';

export type ConflictCode =
  | 'CONFLICT_ALREADY_SUBMITTED'
  | 'CONFLICT_STALE_VERSION'
  | 'ERROR_PERIOD_LOCKED';

export class ConflictError extends Error {
  code: ConflictCode;
  constructor(code: ConflictCode, message?: string) {
    super(message || code);
    this.name = 'ConflictError';
    this.code = code;
  }
}

export interface HqPeriodSummaryRpcRow {
  township_name: string;
  report_count: number;
  late_count: number;
  entry_count: number;
  households: number;
  pop_male: number;
  pop_female: number;
  pop_total: number;
  u16_male: number;
  u16_female: number;
  a16_60_male: number;
  a16_60_female: number;
  o60_male: number;
  o60_female: number;
  rel_buddhist: number;
  rel_christian: number;
  rel_islam: number;
  rel_hindu: number;
  rel_animist: number;
  households_completed: number;
  household_fee: number;
  sc_male: number;
  sc_female: number;
  sc_total: number;
  sc_fee: number;
  hh_bag_qty: number;
  hh_bag_fee: number;
  sc_bag_qty: number;
  sc_bag_fee: number;
  grand_total_fee: number;
  foreigner_6m_male: number;
  foreigner_6m_female: number;
  foreigner_6m_total: number;
  foreigner_6m_mmk: number;
  foreigner_6m_cny: number;
  foreigner_1y_male: number;
  foreigner_1y_female: number;
  foreigner_1y_total: number;
  foreigner_1y_mmk: number;
  foreigner_1y_cny: number;
  foreigner_total: number;
  foreigner_total_mmk: number;
  foreigner_total_cny: number;
}

export interface HqEthnicitySummaryRpcRow {
  township_name: string;
  ethnicity_key: string;
  total_count: number;
}

export interface HqMonthlyTrendRpcRow {
  month_key: string;
  total_households: number;
  total_population: number;
  total_sc: number;
  total_revenue: number;
}

function normalizeEntries(
  rows: Record<string, unknown>[] | null | undefined,
  fallbackTownship = ''
): PopulationEntry[] {
  if (!rows) return [];
  return [...rows]
    .sort((a, b) => Number(a.row_order ?? 0) - Number(b.row_order ?? 0))
    .map((r, idx) => ({
      id: typeof r.id === 'string' ? r.id : undefined,
      clientKey: typeof r.id === 'string' ? r.id : `entry-${idx}-${Date.now()}`,
      daily_report_id: typeof r.daily_report_id === 'string' ? r.daily_report_id : undefined,
      row_order: Number(r.row_order ?? idx),
      entry_township: String(r.entry_township ?? '').trim() || fallbackTownship,
      ward: String(r.ward ?? ''),
      village_tract: String(r.village_tract ?? ''),
      village: String(r.village ?? ''),
      households: Number(r.households ?? 0),
      pop_male: Number(r.pop_male ?? 0),
      pop_female: Number(r.pop_female ?? 0),
      pop_total: Number(r.pop_total ?? Number(r.pop_male ?? 0) + Number(r.pop_female ?? 0)),
      u16_male: Number(r.u16_male ?? 0),
      u16_female: Number(r.u16_female ?? 0),
      a16_60_male: Number(r.a16_60_male ?? 0),
      a16_60_female: Number(r.a16_60_female ?? 0),
      o60_male: Number(r.o60_male ?? 0),
      o60_female: Number(r.o60_female ?? 0),
      rel_buddhist: Number(r.rel_buddhist ?? 0),
      rel_christian: Number(r.rel_christian ?? 0),
      rel_islam: Number(r.rel_islam ?? 0),
      rel_hindu: Number(r.rel_hindu ?? 0),
      rel_animist: Number(r.rel_animist ?? 0),
      ethnicities:
        r.ethnicities && typeof r.ethnicities === 'object'
          ? (r.ethnicities as Record<string, number>)
          : {},
      remarks: String(r.remarks ?? ''),
    }));
}

function normalizeReport(raw: Record<string, unknown>): DailyReportWithEntries {
  const townshipName = String(raw.township_name ?? '');
  const entries = normalizeEntries(
    raw.population_entries as Record<string, unknown>[] | undefined,
    townshipName
  );
  const submitterRaw = raw.submitter as Record<string, unknown> | null | undefined;

  return {
    id: String(raw.id),
    report_date: String(raw.report_date),
    township_name: townshipName,
    township_slug: String(raw.township_slug || getTownshipSlug(townshipName)),
    status: raw.status as ReportStatus,
    is_late: Boolean(raw.is_late),
    is_zero_report: Boolean(raw.is_zero_report),
    rate_hh: Number(raw.rate_hh ?? FEE_RATES.HOUSEHOLD_MMK),
    rate_sc: Number(raw.rate_sc ?? FEE_RATES.SMART_CARD_MMK),
    rate_hh_bag: Number(raw.rate_hh_bag ?? FEE_RATES.HH_BAG_MMK),
    rate_sc_bag: Number(raw.rate_sc_bag ?? FEE_RATES.SC_BAG_MMK),
    households_completed: Number(raw.households_completed ?? 0),
    household_fee: Number(raw.household_fee ?? 0),
    sc_male: Number(raw.sc_male ?? 0),
    sc_female: Number(raw.sc_female ?? 0),
    sc_total: Number(raw.sc_total ?? 0),
    sc_fee: Number(raw.sc_fee ?? 0),
    hh_bag_qty: Number(raw.hh_bag_qty ?? 0),
    hh_bag_fee: Number(raw.hh_bag_fee ?? 0),
    sc_bag_qty: Number(raw.sc_bag_qty ?? 0),
    sc_bag_fee: Number(raw.sc_bag_fee ?? 0),
    grand_total_fee: Number(raw.grand_total_fee ?? 0),
    foreigner_6m_male: Number(raw.foreigner_6m_male ?? 0),
    foreigner_6m_female: Number(raw.foreigner_6m_female ?? 0),
    foreigner_6m_mmk: Number(raw.foreigner_6m_mmk ?? 0),
    foreigner_6m_cny: Number(raw.foreigner_6m_cny ?? 0),
    foreigner_1y_male: Number(raw.foreigner_1y_male ?? 0),
    foreigner_1y_female: Number(raw.foreigner_1y_female ?? 0),
    foreigner_1y_mmk: Number(raw.foreigner_1y_mmk ?? 0),
    foreigner_1y_cny: Number(raw.foreigner_1y_cny ?? 0),
    remarks: String(raw.remarks ?? ''),
    hq_note: String(raw.hq_note ?? ''),
    submitted_by: raw.submitted_by ? String(raw.submitted_by) : null,
    submitted_at: raw.submitted_at ? String(raw.submitted_at) : null,
    approved_by: raw.approved_by ? String(raw.approved_by) : null,
    approved_at: raw.approved_at ? String(raw.approved_at) : null,
    created_at: String(raw.created_at ?? ''),
    updated_at: String(raw.updated_at ?? ''),
    population_entries: entries,
    submitter: submitterRaw
      ? { id: String(submitterRaw.id), full_name: String(submitterRaw.full_name ?? '') }
      : null,
  };
}

export async function fetchFeeSettings(): Promise<FeeSettings> {
  if (!isSupabaseConfigured()) {
    return getPreviewFeeSettings();
  }
  const fallback: FeeSettings = {
    id: 1,
    rate_hh: FEE_RATES.HOUSEHOLD_MMK,
    rate_sc: FEE_RATES.SMART_CARD_MMK,
    rate_hh_bag: FEE_RATES.HH_BAG_MMK,
    rate_sc_bag: FEE_RATES.SC_BAG_MMK,
  };

  return getOrFetchCached<FeeSettings>(CACHE_KEYS.FEE_SETTINGS, async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('fee_settings')
        .select('id, rate_hh, rate_sc, rate_hh_bag, rate_sc_bag, updated_at, updated_by')
        .eq('id', 1)
        .maybeSingle();

      if (error || !data) return fallback;
      return {
        id: 1,
        rate_hh: Number(data.rate_hh ?? fallback.rate_hh),
        rate_sc: Number(data.rate_sc ?? fallback.rate_sc),
        rate_hh_bag: Number(data.rate_hh_bag ?? fallback.rate_hh_bag),
        rate_sc_bag: Number(data.rate_sc_bag ?? fallback.rate_sc_bag),
        updated_at: data.updated_at ? String(data.updated_at) : undefined,
        updated_by: data.updated_by ? String(data.updated_by) : null,
      };
    } catch {
      return fallback;
    }
  });
}

export async function updateFeeSettings(
  rates: Pick<FeeSettings, 'rate_hh' | 'rate_sc' | 'rate_hh_bag' | 'rate_sc_bag'>,
  adminUserId: string
): Promise<FeeSettings> {
  invalidateCachedKeys(CACHE_KEYS.FEE_SETTINGS);
  if (!isSupabaseConfigured()) {
    return setPreviewFeeSettings({ ...rates, updated_by: adminUserId });
  }
  const supabase = createClient();
  const payload = {
    id: 1,
    rate_hh: Math.max(0, Math.floor(rates.rate_hh)),
    rate_sc: Math.max(0, Math.floor(rates.rate_sc)),
    rate_hh_bag: Math.max(0, Math.floor(rates.rate_hh_bag)),
    rate_sc_bag: Math.max(0, Math.floor(rates.rate_sc_bag)),
    updated_by: adminUserId,
  };

  const { data, error } = await supabase
    .from('fee_settings')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(
      sanitizeClientErrorMessage(error, 'ကောက်ခံငွေနှုန်းထားများ ပြင်ဆင်သိမ်းဆည်း၍မရပါ။')
    );
  }
  return data as FeeSettings;
}

export async function fetchTownshipLocationSuggestions(
  townshipName: string
): Promise<LocationSuggestions> {
  if (!isSupabaseConfigured()) {
    const reports = getPreviewReports().filter((r) => r.township_name === townshipName);
    const wards = new Set<string>();
    const villageTracts = new Set<string>();
    const villages = new Set<string>();
    for (const r of reports) {
      for (const e of r.population_entries) {
        if (e.ward?.trim()) wards.add(e.ward.trim());
        if (e.village_tract?.trim()) villageTracts.add(e.village_tract.trim());
        if (e.village?.trim()) villages.add(e.village.trim());
      }
    }
    return {
      wards: Array.from(wards).sort(),
      villageTracts: Array.from(villageTracts).sort(),
      villages: Array.from(villages).sort(),
    };
  }
  const cacheKey = `taang_loc_suggestions_${getTownshipSlug(townshipName)}`;
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('population_entries')
      .select('ward, village_tract, village, daily_reports!inner(township_name)')
      .eq('daily_reports.township_name', townshipName)
      .limit(1500);

    if (error || !data) {
      throw new Error(error?.message || 'Unable to fetch location suggestions');
    }

    const wards = new Set<string>();
    const villageTracts = new Set<string>();
    const villages = new Set<string>();

    for (const row of data as Array<{
      ward?: string;
      village_tract?: string;
      village?: string;
    }>) {
      if (row.ward?.trim()) wards.add(row.ward.trim());
      if (row.village_tract?.trim()) villageTracts.add(row.village_tract.trim());
      if (row.village?.trim()) villages.add(row.village.trim());
    }

    const result: LocationSuggestions = {
      wards: Array.from(wards).sort(),
      villageTracts: Array.from(villageTracts).sort(),
      villages: Array.from(villages).sort(),
    };

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(cacheKey, JSON.stringify(result));
    }
    return result;
  } catch {
    if (typeof window !== 'undefined') {
      try {
        const cached = window.localStorage.getItem(cacheKey);
        if (cached) return JSON.parse(cached) as LocationSuggestions;
      } catch {
        // ignore cache parse errors
      }
    }
    return { wards: [], villageTracts: [], villages: [] };
  }
}

export async function fetchReportById(id: string): Promise<DailyReportWithEntries | null> {
  if (!isSupabaseConfigured()) {
    return getPreviewReports().find((r) => r.id === id) || null;
  }
  const supabase = createClient();
  const { data, error } = await supabase
    .from('daily_reports')
    .select(
      `
      *,
      population_entries (*),
      submitter:profiles!daily_reports_submitted_by_fkey (id, full_name)
    `
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(sanitizeClientErrorMessage(error, 'စာရင်းအချက်အလက် ဖတ်ရှု၍မရပါ။'));
  }
  if (!data) return null;
  return normalizeReport(data as Record<string, unknown>);
}

export async function fetchReportByDateAndTownship(
  reportDate: string,
  townshipName: string
): Promise<DailyReportWithEntries | null> {
  if (!isSupabaseConfigured()) {
    return (
      getPreviewReports().find(
        (r) => r.report_date === reportDate && r.township_name === townshipName
      ) || null
    );
  }
  const supabase = createClient();
  const { data, error } = await supabase
    .from('daily_reports')
    .select(
      `
      *,
      population_entries (*),
      submitter:profiles!daily_reports_submitted_by_fkey (id, full_name)
    `
    )
    .eq('report_date', reportDate)
    .eq('township_name', townshipName)
    .maybeSingle();

  if (error) {
    throw new Error(sanitizeClientErrorMessage(error, 'စာရင်းအချက်အလက် ဖတ်ရှု၍မရပါ။'));
  }
  if (!data) return null;
  return normalizeReport(data as Record<string, unknown>);
}

export async function fetchReportsByDateRange(params: {
  fromDate: string;
  toDate: string;
  township?: string;
  status?: ReportStatus | 'all';
}): Promise<DailyReportWithEntries[]> {
  if (!isSupabaseConfigured()) {
    return getPreviewReports()
      .filter((r) => {
        if (r.report_date < params.fromDate || r.report_date > params.toDate) return false;
        if (params.township && params.township !== 'all' && r.township_name !== params.township) {
          return false;
        }
        if (params.status && params.status !== 'all' && r.status !== params.status) return false;
        return true;
      })
      .sort((a, b) => b.report_date.localeCompare(a.report_date));
  }
  const supabase = createClient();
  let query = supabase
    .from('daily_reports')
    .select(
      `
      *,
      population_entries (*),
      submitter:profiles!daily_reports_submitted_by_fkey (id, full_name)
    `
    )
    .gte('report_date', params.fromDate)
    .lte('report_date', params.toDate)
    .order('report_date', { ascending: false })
    .order('township_name', { ascending: true });

  if (params.township && params.township !== 'all') {
    query = query.eq('township_name', params.township);
  }
  if (params.status && params.status !== 'all') {
    query = query.eq('status', params.status);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(sanitizeClientErrorMessage(error, 'စာရင်းများ ရယူရာတွင် အမှားဖြစ်ပွားပါသည်။'));
  }
  return (data || []).map((row) => normalizeReport(row as Record<string, unknown>));
}

export interface TrackerSubmissionStub {
  id: string;
  report_date: string;
  township_name: string;
  status: ReportStatus;
  is_late: boolean;
  is_zero_report: boolean;
  submitted_at: string | null;
}

export async function fetchYearSubmissionsForTracker(
  year: number
): Promise<TrackerSubmissionStub[]> {
  if (!isSupabaseConfigured()) {
    const prefix = `${year}-`;
    return getPreviewReports()
      .filter((r) => r.report_date.startsWith(prefix))
      .map((r) => ({
        id: r.id,
        report_date: r.report_date,
        township_name: r.township_name,
        status: r.status,
        is_late: r.is_late,
        is_zero_report: Boolean(r.is_zero_report),
        submitted_at: r.submitted_at || null,
      }));
  }
  const supabase = createClient();
  const rows = await fetchAllPaginated<Record<string, unknown>>(async (from, to) => {
    const res = await supabase
      .from('daily_reports')
      .select('id, report_date, township_name, status, is_late, is_zero_report, submitted_at')
      .gte('report_date', `${year}-01-01`)
      .lte('report_date', `${year}-12-31`)
      .order('report_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
    return { data: res.data as Record<string, unknown>[] | null, error: res.error };
  });

  return rows.map((r) => ({
    id: String(r.id),
    report_date: String(r.report_date),
    township_name: String(r.township_name),
    status: r.status as ReportStatus,
    is_late: Boolean(r.is_late),
    is_zero_report: Boolean(r.is_zero_report),
    submitted_at: r.submitted_at ? String(r.submitted_at) : null,
  }));
}

export async function fetchHqPeriodSummaryRpc(
  startDate: string,
  endDate: string
): Promise<HqPeriodSummaryRpcRow[] | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createClient();
  const { data, error } = await supabase.rpc('get_hq_period_summary', {
    p_start_date: startDate,
    p_end_date: endDate,
  });
  if (error) {
    console.warn('[reportsApi] get_hq_period_summary RPC unavailable, falling back:', error.message);
    return null;
  }
  return (data || []).map((r: Record<string, unknown>) => ({
    township_name: String(r.township_name),
    report_count: Number(r.report_count ?? 0),
    late_count: Number(r.late_count ?? 0),
    entry_count: Number(r.entry_count ?? 0),
    households: Number(r.households ?? 0),
    pop_male: Number(r.pop_male ?? 0),
    pop_female: Number(r.pop_female ?? 0),
    pop_total: Number(r.pop_total ?? 0),
    u16_male: Number(r.u16_male ?? 0),
    u16_female: Number(r.u16_female ?? 0),
    a16_60_male: Number(r.a16_60_male ?? 0),
    a16_60_female: Number(r.a16_60_female ?? 0),
    o60_male: Number(r.o60_male ?? 0),
    o60_female: Number(r.o60_female ?? 0),
    rel_buddhist: Number(r.rel_buddhist ?? 0),
    rel_christian: Number(r.rel_christian ?? 0),
    rel_islam: Number(r.rel_islam ?? 0),
    rel_hindu: Number(r.rel_hindu ?? 0),
    rel_animist: Number(r.rel_animist ?? 0),
    households_completed: Number(r.households_completed ?? 0),
    household_fee: Number(r.household_fee ?? 0),
    sc_male: Number(r.sc_male ?? 0),
    sc_female: Number(r.sc_female ?? 0),
    sc_total: Number(r.sc_total ?? 0),
    sc_fee: Number(r.sc_fee ?? 0),
    hh_bag_qty: Number(r.hh_bag_qty ?? 0),
    hh_bag_fee: Number(r.hh_bag_fee ?? 0),
    sc_bag_qty: Number(r.sc_bag_qty ?? 0),
    sc_bag_fee: Number(r.sc_bag_fee ?? 0),
    grand_total_fee: Number(r.grand_total_fee ?? 0),
    foreigner_6m_male: Number(r.foreigner_6m_male ?? 0),
    foreigner_6m_female: Number(r.foreigner_6m_female ?? 0),
    foreigner_6m_total: Number(r.foreigner_6m_total ?? 0),
    foreigner_6m_mmk: Number(r.foreigner_6m_mmk ?? 0),
    foreigner_6m_cny: Number(r.foreigner_6m_cny ?? 0),
    foreigner_1y_male: Number(r.foreigner_1y_male ?? 0),
    foreigner_1y_female: Number(r.foreigner_1y_female ?? 0),
    foreigner_1y_total: Number(r.foreigner_1y_total ?? 0),
    foreigner_1y_mmk: Number(r.foreigner_1y_mmk ?? 0),
    foreigner_1y_cny: Number(r.foreigner_1y_cny ?? 0),
    foreigner_total: Number(r.foreigner_total ?? 0),
    foreigner_total_mmk: Number(r.foreigner_total_mmk ?? 0),
    foreigner_total_cny: Number(r.foreigner_total_cny ?? 0),
  }));
}

export async function fetchHqEthnicitySummaryRpc(
  startDate: string,
  endDate: string
): Promise<HqEthnicitySummaryRpcRow[] | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createClient();
  const { data, error } = await supabase.rpc('get_hq_ethnicity_summary', {
    p_start_date: startDate,
    p_end_date: endDate,
  });
  if (error) {
    console.warn('[reportsApi] get_hq_ethnicity_summary RPC unavailable, falling back:', error.message);
    return null;
  }
  return (data || []).map((r: Record<string, unknown>) => ({
    township_name: String(r.township_name),
    ethnicity_key: String(r.ethnicity_key),
    total_count: Number(r.total_count ?? 0),
  }));
}

export async function fetchHqMonthlyTrendRpc(
  startDate: string,
  endDate: string
): Promise<HqMonthlyTrendRpcRow[] | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createClient();
  const { data, error } = await supabase.rpc('get_hq_monthly_trend', {
    p_start_date: startDate,
    p_end_date: endDate,
  });
  if (error) {
    console.warn('[reportsApi] get_hq_monthly_trend RPC unavailable, falling back:', error.message);
    return null;
  }
  return (data || []).map((r: Record<string, unknown>) => ({
    month_key: String(r.month_key),
    total_households: Number(r.total_households ?? 0),
    total_population: Number(r.total_population ?? 0),
    total_sc: Number(r.total_sc ?? 0),
    total_revenue: Number(r.total_revenue ?? 0),
  }));
}

/**
 * Fetches ALL daily_reports + population_entries across a date range using deterministic
 * pagination (fetchAllPaginated) so large Quarterly/Annual Excel exports never truncate at 1,000 rows.
 */
export async function fetchAllReportsPaginatedForExport(
  fromDate: string,
  toDate: string
): Promise<DailyReportWithEntries[]> {
  if (!isSupabaseConfigured()) {
    return getPreviewReports()
      .filter((r) => r.report_date >= fromDate && r.report_date <= toDate)
      .sort((a, b) => a.report_date.localeCompare(b.report_date));
  }

  const supabase = createClient();
  const reportRows = await fetchAllPaginated<Record<string, unknown>>(async (from, to) => {
    const res = await supabase
      .from('daily_reports')
      .select('*')
      .gte('report_date', fromDate)
      .lte('report_date', toDate)
      .order('report_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
    return { data: res.data as Record<string, unknown>[] | null, error: res.error };
  });

  if (reportRows.length === 0) return [];

  const entryRows = await fetchAllPaginated<Record<string, unknown>>(async (from, to) => {
    const res = await supabase
      .from('population_entries')
      .select('*, daily_reports!inner(report_date)')
      .gte('daily_reports.report_date', fromDate)
      .lte('daily_reports.report_date', toDate)
      .order('daily_report_id', { ascending: true })
      .order('row_order', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
    return { data: res.data as Record<string, unknown>[] | null, error: res.error };
  });

  const byReport = new Map<string, Record<string, unknown>[]>();
  for (const e of entryRows) {
    const rid = String(e.daily_report_id);
    const list = byReport.get(rid) || [];
    list.push(e);
    byReport.set(rid, list);
  }

  return reportRows.map((rep) =>
    normalizeReport({
      ...rep,
      population_entries: byReport.get(String(rep.id)) || [],
    })
  );
}

export interface SaveReportPayload {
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
  callerRole?: UserRole;
  isZeroReport?: boolean;
}

export async function saveDailyReport(payload: SaveReportPayload): Promise<DailyReportWithEntries> {
  const isZero = Boolean(payload.isZeroReport);
  const activeEntries = isZero ? [] : filterActivePopulationRows(payload.entries);

  const normalizedEntries = activeEntries.map((entry) => ({
    ...entry,
    entry_township:
      normalizeTownshipOrDistrict(entry.entry_township || '') || payload.township_name,
    ward: normalizeWard(entry.ward || ''),
    village_tract: normalizeVillageTract(entry.village_tract || ''),
    village: normalizeVillage(entry.village || ''),
  }));

  if (!isSupabaseConfigured()) {
    try {
      return upsertPreviewReport({
        ...payload,
        status: isZero ? 'submitted' : payload.status,
        sc_male: isZero ? 0 : payload.sc_male,
        sc_female: isZero ? 0 : payload.sc_female,
        hh_bag_qty: isZero ? 0 : payload.hh_bag_qty,
        sc_bag_qty: isZero ? 0 : payload.sc_bag_qty,
        foreigner_6m_male: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_6m_male || 0)),
        foreigner_6m_female: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_6m_female || 0)),
        foreigner_6m_mmk: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_6m_mmk || 0)),
        foreigner_6m_cny: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_6m_cny || 0)),
        foreigner_1y_male: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_1y_male || 0)),
        foreigner_1y_female: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_1y_female || 0)),
        foreigner_1y_mmk: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_1y_mmk || 0)),
        foreigner_1y_cny: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_1y_cny || 0)),
        remarks: isZero
          ? (payload.remarks || '').trim() || 'ယနေ့ လုပ်ငန်းဆောင်ရွက်မှု မရှိပါ'
          : payload.remarks,
        isZeroReport: isZero,
        entries: normalizedEntries,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('ERROR_PERIOD_LOCKED')) {
        throw new ConflictError('ERROR_PERIOD_LOCKED');
      }
      if (msg.includes('CONFLICT_ALREADY_SUBMITTED')) {
        throw new ConflictError('CONFLICT_ALREADY_SUBMITTED');
      }
      if (msg.includes('CONFLICT_STALE_VERSION')) {
        throw new ConflictError('CONFLICT_STALE_VERSION');
      }
      throw err;
    }
  }

  const supabase = createClient();

  const serializedEntries = normalizedEntries.map((entry, idx) => ({
    row_order: idx,
    entry_township: entry.entry_township || payload.township_name,
    ward: entry.ward,
    village_tract: entry.village_tract,
    village: entry.village,
    households: Math.max(0, Math.floor(entry.households || 0)),
    pop_male: Math.max(0, Math.floor(entry.pop_male || 0)),
    pop_female: Math.max(0, Math.floor(entry.pop_female || 0)),
    u16_male: Math.max(0, Math.floor(entry.u16_male || 0)),
    u16_female: Math.max(0, Math.floor(entry.u16_female || 0)),
    a16_60_male: Math.max(0, Math.floor(entry.a16_60_male || 0)),
    a16_60_female: Math.max(0, Math.floor(entry.a16_60_female || 0)),
    o60_male: Math.max(0, Math.floor(entry.o60_male || 0)),
    o60_female: Math.max(0, Math.floor(entry.o60_female || 0)),
    rel_buddhist: Math.max(0, Math.floor(entry.rel_buddhist || 0)),
    rel_christian: Math.max(0, Math.floor(entry.rel_christian || 0)),
    rel_islam: Math.max(0, Math.floor(entry.rel_islam || 0)),
    rel_hindu: Math.max(0, Math.floor(entry.rel_hindu || 0)),
    rel_animist: Math.max(0, Math.floor(entry.rel_animist || 0)),
    ethnicities: cleanEthnicities(entry.ethnicities),
    remarks: (entry.remarks || '').trim(),
  }));

  const { data: rpcResult, error: rpcError } = await supabase.rpc('save_daily_report_atomic', {
    p_report_date: payload.report_date,
    p_target_status: isZero ? 'submitted' : payload.status,
    p_sc_male: isZero ? 0 : Math.max(0, Math.floor(payload.sc_male || 0)),
    p_sc_female: isZero ? 0 : Math.max(0, Math.floor(payload.sc_female || 0)),
    p_hh_bag_qty: isZero ? 0 : Math.max(0, Math.floor(payload.hh_bag_qty || 0)),
    p_sc_bag_qty: isZero ? 0 : Math.max(0, Math.floor(payload.sc_bag_qty || 0)),
    p_remarks: isZero
      ? (payload.remarks || '').trim() || 'ယနေ့ လုပ်ငန်းဆောင်ရွက်မှု မရှိပါ'
      : (payload.remarks || '').trim(),
    p_entries: serializedEntries,
    p_expected_updated_at: payload.expectedUpdatedAt ?? null,
    p_township_name: payload.township_name,
    p_is_zero_report: isZero,
    p_override_township: payload.callerRole === 'hq_admin' ? payload.township_name : null,
    p_foreigner_6m_male: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_6m_male || 0)),
    p_foreigner_6m_female: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_6m_female || 0)),
    p_foreigner_6m_mmk: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_6m_mmk || 0)),
    p_foreigner_6m_cny: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_6m_cny || 0)),
    p_foreigner_1y_male: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_1y_male || 0)),
    p_foreigner_1y_female: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_1y_female || 0)),
    p_foreigner_1y_mmk: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_1y_mmk || 0)),
    p_foreigner_1y_cny: isZero ? 0 : Math.max(0, Math.floor(payload.foreigner_1y_cny || 0)),
  });

  if (rpcError) {
    if (rpcError.message.includes('ERROR_PERIOD_LOCKED')) {
      throw new ConflictError('ERROR_PERIOD_LOCKED');
    }
    if (rpcError.message.includes('CONFLICT_ALREADY_SUBMITTED')) {
      throw new ConflictError('CONFLICT_ALREADY_SUBMITTED');
    }
    if (rpcError.message.includes('CONFLICT_STALE_VERSION')) {
      throw new ConflictError('CONFLICT_STALE_VERSION');
    }
    throw new Error(
      sanitizeClientErrorMessage(rpcError, 'စာရင်းသိမ်းဆည်းရာတွင် အမှားဖြစ်ပွားပါသည်။')
    );
  }

  const savedId = (rpcResult as { report_id?: string } | null)?.report_id;
  if (!savedId) {
    throw new Error('သိမ်းဆည်းပြီးနောက် Report ID မရရှိပါ။');
  }

  const refreshed = await fetchReportById(savedId);
  if (!refreshed) throw new Error('သိမ်းဆည်းပြီးနောက် စာရင်းပြန်လည်ဖတ်ရှု၍မရပါ။');
  return refreshed;
}

export async function updateReportReviewStatus(
  reportId: string,
  nextStatus: 'approved' | 'returned' | 'submitted',
  adminUserId: string,
  hqNote?: string
): Promise<DailyReport> {
  if (!isSupabaseConfigured()) {
    const all = getPreviewReports();
    const idx = all.findIndex((r) => r.id === reportId);
    if (idx < 0) throw new Error('Report not found');
    all[idx] = {
      ...all[idx],
      status: nextStatus,
      hq_note: (hqNote ?? all[idx].hq_note).trim(),
      approved_by: nextStatus === 'approved' ? adminUserId : null,
      approved_at: nextStatus === 'approved' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    };
    setPreviewReports(all);
    return all[idx];
  }
  const supabase = createClient();
  const updateBody =
    nextStatus === 'approved'
      ? {
          status: 'approved',
          approved_by: adminUserId,
          approved_at: new Date().toISOString(),
          hq_note: (hqNote || '').trim(),
        }
      : nextStatus === 'returned'
        ? {
            status: 'returned',
            approved_by: null,
            approved_at: null,
            hq_note: (hqNote || '').trim(),
          }
        : {
            status: 'submitted',
            approved_by: null,
            approved_at: null,
          };

  const { data, error } = await supabase
    .from('daily_reports')
    .update(updateBody)
    .eq('id', reportId)
    .select('*')
    .single();

  if (error) {
    if (error.message.includes('ERROR_PERIOD_LOCKED')) {
      throw new Error(
        'ဤလချုပ်စာရင်းကို ရုံးချုပ်မှ ပိတ်သိမ်းပြီးဖြစ်၍ အခြေအနေပြောင်းလဲ၍မရပါ။ ဦးစွာ HQ Settings မှ ယာယီပြန်ဖွင့်ပေးပါ။'
      );
    }
    throw new Error(
      sanitizeClientErrorMessage(error, 'စာရင်းအခြေအနေ ပြောင်းလဲရာတွင် အမှားဖြစ်ပွားပါသည်။')
    );
  }
  return data as DailyReport;
}

/**
 * Fetches all reports for a single township across a date range using paginated
 * queries so multi-month / annual township analytics never truncate at 1,000 rows.
 * Returns only submitted/approved reports for analytics plus the count of excluded drafts.
 */
export async function fetchTownshipReportsPaginated(
  townshipName: string,
  fromDate: string,
  toDate: string
): Promise<{
  reports: DailyReportWithEntries[];
  excludedDraftCount: number;
}> {
  if (!isSupabaseConfigured()) {
    const allInPeriod = getPreviewReports().filter(
      (r) =>
        r.township_name === townshipName &&
        r.report_date >= fromDate &&
        r.report_date <= toDate
    );
    const reports = allInPeriod
      .filter((r) => r.status === 'submitted' || r.status === 'approved')
      .sort((a, b) => a.report_date.localeCompare(b.report_date));
    const excludedDraftCount = allInPeriod.length - reports.length;
    return { reports, excludedDraftCount };
  }

  const supabase = createClient();

  const reportRows = await fetchAllPaginated<Record<string, unknown>>(async (from, to) => {
    const { data, error } = await supabase
      .from('daily_reports')
      .select(
        `
        *,
        submitter:profiles!daily_reports_submitted_by_fkey (id, full_name)
      `
      )
      .eq('township_name', townshipName)
      .gte('report_date', fromDate)
      .lte('report_date', toDate)
      .order('report_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
    return { data: data as Record<string, unknown>[] | null, error };
  });

  const validReportRows = reportRows.filter(
    (r) => r.status === 'submitted' || r.status === 'approved'
  );
  const excludedDraftCount = reportRows.length - validReportRows.length;

  if (validReportRows.length === 0) {
    return { reports: [], excludedDraftCount };
  }

  const reportIds = validReportRows.map((r) => String(r.id));
  const entryRows = await fetchAllPaginated<Record<string, unknown>>(async (from, to) => {
    const { data, error } = await supabase
      .from('population_entries')
      .select('*')
      .in('daily_report_id', reportIds)
      .order('daily_report_id', { ascending: true })
      .order('row_order', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
    return { data: data as Record<string, unknown>[] | null, error };
  });

  const entriesByReport = new Map<string, Record<string, unknown>[]>();
  for (const e of entryRows) {
    const rid = String(e.daily_report_id);
    const list = entriesByReport.get(rid) || [];
    list.push(e);
    entriesByReport.set(rid, list);
  }

  const reports = validReportRows.map((raw) =>
    normalizeReport({
      ...raw,
      population_entries: entriesByReport.get(String(raw.id)) || [],
    })
  );

  return { reports, excludedDraftCount };
}

/**
 * Pure aggregator grouping population entries across submitted/approved reports
 * by resident/origin township (entry_township), tracking which reporting offices
 * processed residents of each origin township.
 */
export function buildOriginTownshipSummary(
  reports: DailyReportWithEntries[]
): HqOriginTownshipRow[] {
  const map = new Map<string, HqOriginTownshipRow & { _offices: Set<string> }>();

  for (const rep of reports) {
    if (rep.status !== 'submitted' && rep.status !== 'approved') continue;
    for (const e of rep.population_entries) {
      const origin = (e.entry_township || '').normalize('NFC').trim() || rep.township_name;
      let row = map.get(origin);
      if (!row) {
        row = {
          entry_township: origin,
          households: 0,
          pop_male: 0,
          pop_female: 0,
          pop_total: 0,
          u16_male: 0,
          u16_female: 0,
          a16_60_male: 0,
          a16_60_female: 0,
          o60_male: 0,
          o60_female: 0,
          rel_buddhist: 0,
          rel_christian: 0,
          rel_islam: 0,
          rel_hindu: 0,
          rel_animist: 0,
          entry_count: 0,
          reporting_offices: [],
          _offices: new Set<string>(),
        };
        map.set(origin, row);
      }
      const pm = Number(e.pop_male) || 0;
      const pf = Number(e.pop_female) || 0;
      row.households += Number(e.households) || 0;
      row.pop_male += pm;
      row.pop_female += pf;
      row.pop_total += pm + pf;
      row.u16_male += Number(e.u16_male) || 0;
      row.u16_female += Number(e.u16_female) || 0;
      row.a16_60_male += Number(e.a16_60_male) || 0;
      row.a16_60_female += Number(e.a16_60_female) || 0;
      row.o60_male += Number(e.o60_male) || 0;
      row.o60_female += Number(e.o60_female) || 0;
      row.rel_buddhist += Number(e.rel_buddhist) || 0;
      row.rel_christian += Number(e.rel_christian) || 0;
      row.rel_islam += Number(e.rel_islam) || 0;
      row.rel_hindu += Number(e.rel_hindu) || 0;
      row.rel_animist += Number(e.rel_animist) || 0;
      row.entry_count += 1;
      row._offices.add(rep.township_name);
    }
  }

  return Array.from(map.values())
    .map(({ _offices, ...rest }) => ({
      ...rest,
      reporting_offices: Array.from(_offices).sort(),
    }))
    .sort((a, b) => b.pop_total - a.pop_total || a.entry_township.localeCompare(b.entry_township));
}

/**
 * Calls PostgreSQL get_hq_origin_township_summary RPC (falls back to null so
 * caller can use buildOriginTownshipSummary in Local Test Mode).
 */
export async function fetchHqOriginTownshipSummaryRpc(
  fromDate: string,
  toDate: string
): Promise<HqOriginTownshipRow[] | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createClient();
  const { data, error } = await supabase.rpc('get_hq_origin_township_summary', {
    p_start_date: fromDate,
    p_end_date: toDate,
  });
  if (error || !Array.isArray(data)) return null;
  return (data as Record<string, unknown>[]).map((r) => ({
    entry_township: String(r.entry_township ?? ''),
    households: Number(r.households ?? 0),
    pop_male: Number(r.pop_male ?? 0),
    pop_female: Number(r.pop_female ?? 0),
    pop_total: Number(r.pop_total ?? 0),
    u16_male: Number(r.u16_male ?? 0),
    u16_female: Number(r.u16_female ?? 0),
    a16_60_male: Number(r.a16_60_male ?? 0),
    a16_60_female: Number(r.a16_60_female ?? 0),
    o60_male: Number(r.o60_male ?? 0),
    o60_female: Number(r.o60_female ?? 0),
    rel_buddhist: Number(r.rel_buddhist ?? 0),
    rel_christian: Number(r.rel_christian ?? 0),
    rel_islam: Number(r.rel_islam ?? 0),
    rel_hindu: Number(r.rel_hindu ?? 0),
    rel_animist: Number(r.rel_animist ?? 0),
    entry_count: Number(r.entry_count ?? 0),
    reporting_offices: Array.isArray(r.reporting_offices)
      ? (r.reporting_offices as unknown[]).map(String)
      : [],
  }));
}
