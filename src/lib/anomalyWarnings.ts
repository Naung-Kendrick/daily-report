import { getTownshipSlug } from '@/constants/reportData';
import { getPreviewReports } from '@/lib/mockStore';
import { makeLocationKey } from '@/lib/previousLocations';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { sumPopulationEntries } from '@/lib/validation';
import type { PopulationEntry } from '@/types/report';

export const ANOMALY_THRESHOLDS = {
  MAX_AVG_POP_PER_HH: 15,
  SPIKE_MULTIPLIER: 3,
  MIN_BASELINE_REPORTS: 5,
  MIN_SPIKE_FLOOR: {
    households: 50,
    population: 200,
    smartCards: 50,
  },
  STATIC_FALLBACK_MAX: {
    households: 300,
    population: 1500,
    smartCards: 300,
  },
} as const;

export type AnomalyWarningCode =
  | 'DUPLICATE_LOCATION'
  | 'HIGH_POP_PER_HH'
  | 'POP_WITHOUT_HH'
  | 'HH_EXCEEDS_POP'
  | 'DAILY_VOLUME_SPIKE';

export interface AnomalyWarning {
  code: AnomalyWarningCode;
  scope: 'row' | 'report';
  rowIndex?: number; // 0-based index for row-level warnings
  metric?: 'households' | 'population' | 'smartCards';
  message: string;
}

export interface TownshipBaselineStats {
  reportCount: number;
  avgHouseholds: number;
  avgPopulation: number;
  avgSmartCards: number;
}

export interface AnomalyDetectionResult {
  allWarnings: AnomalyWarning[];
  rowWarnings: Record<number, AnomalyWarning[]>;
  reportWarnings: AnomalyWarning[];
  warningCount: number;
}

function getBaselineCacheKey(townshipName: string): string {
  return `baseline_stats_${getTownshipSlug(townshipName)}`;
}

/**
 * Pure, unit-testable Soft Anomaly / Typo Warning detector (non-blocking Amber warnings).
 */
export function detectReportAnomalies(params: {
  entries: PopulationEntry[];
  scTotal: number;
  baseline?: TownshipBaselineStats | null;
}): AnomalyDetectionResult {
  const { entries, scTotal, baseline } = params;
  const rowWarnings: Record<number, AnomalyWarning[]> = {};
  const reportWarnings: AnomalyWarning[] = [];

  const pushRowWarning = (rowIndex: number, warning: AnomalyWarning) => {
    if (!rowWarnings[rowIndex]) rowWarnings[rowIndex] = [];
    rowWarnings[rowIndex].push(warning);
  };

  // 1. Duplicate Origin Township / Village / Ward on Same Day (normalized 4-tuple NFC)
  const locationMap = new Map<string, number[]>();
  entries.forEach((row, idx) => {
    const key = makeLocationKey(row);
    if (!key) return;
    const list = locationMap.get(key) || [];
    list.push(idx);
    locationMap.set(key, list);
  });

  for (const indices of locationMap.values()) {
    if (indices.length < 2) continue;
    for (const idx of indices) {
      const row = entries[idx];
      const otherRows = indices.filter((i) => i !== idx).map((i) => i + 1);
      const isTownshipOnly =
        !(row.ward || '').trim() &&
        !(row.village_tract || '').trim() &&
        !(row.village || '').trim();
      pushRowWarning(idx, {
        code: 'DUPLICATE_LOCATION',
        scope: 'row',
        rowIndex: idx,
        message: isTownshipOnly
          ? `ဤမြို့နယ် (${(row.entry_township || '').trim()}) ကို ယနေ့စာရင်းတွင် ထပ်မံထည့်သွင်းထားပါသည် (အတန်း #${otherRows.join(', #')} နှင့် တူနေသည်)`
          : `ဤရပ်ကွက်/ကျေးရွာကို ယနေ့စာရင်းတွင် ထပ်မံထည့်သွင်းထားပါသည် (အတန်း #${otherRows.join(', #')} နှင့် တူနေသည်)`,
      });
    }
  }

  // 2 & 3. Household-to-Population Ratio Checks per row
  entries.forEach((row, idx) => {
    const households = Math.max(0, Number(row.households) || 0);
    const popTotal =
      Math.max(0, Number(row.pop_male) || 0) + Math.max(0, Number(row.pop_female) || 0);

    if (households > 0 && popTotal / households > ANOMALY_THRESHOLDS.MAX_AVG_POP_PER_HH) {
      pushRowWarning(idx, {
        code: 'HIGH_POP_PER_HH',
        scope: 'row',
        rowIndex: idx,
        message: `အထစ (၁) ခုလျှင် ပျမ်းမျှ ${(popTotal / households).toFixed(1)} ဦး ဖြစ်နေပါသည် (၁၅ ဦးထက် ကျော်လွန်နေ — သုညပိုရိုက်မိခြင်း ရှိ/မရှိ စစ်ဆေးပါ)`,
      });
    }

    if (households === 0 && popTotal > 0) {
      pushRowWarning(idx, {
        code: 'POP_WITHOUT_HH',
        scope: 'row',
        rowIndex: idx,
        message: `လူဦးရေ ${popTotal.toLocaleString('en-US')} ဦး ထည့်ထားသော်လည်း အထစ အရေအတွက် ၀ ဖြစ်နေပါသည်`,
      });
    }

    if (households > 0 && households > popTotal) {
      pushRowWarning(idx, {
        code: 'HH_EXCEEDS_POP',
        scope: 'row',
        rowIndex: idx,
        message: `အထစ အရေအတွက် (${households.toLocaleString('en-US')}) သည် စုစုပေါင်း လူဦးရေ (${popTotal.toLocaleString('en-US')}) ထက် ပိုများနေပါသည်`,
      });
    }
  });

  // 4. Abnormal Daily Volume Spike (Report-Level)
  const sums = sumPopulationEntries(entries);
  const metrics: Array<{
    key: 'households' | 'population' | 'smartCards';
    label: string;
    todayTotal: number;
    baselineAvg: number;
  }> = [
    {
      key: 'households',
      label: 'အထစ',
      todayTotal: sums.households,
      baselineAvg: baseline?.avgHouseholds ?? 0,
    },
    {
      key: 'population',
      label: 'လူဦးရေ',
      todayTotal: sums.pop_total,
      baselineAvg: baseline?.avgPopulation ?? 0,
    },
    {
      key: 'smartCards',
      label: 'Smart Card',
      todayTotal: Math.max(0, Number(scTotal) || 0),
      baselineAvg: baseline?.avgSmartCards ?? 0,
    },
  ];

  const hasDynamicBaseline =
    Boolean(baseline) && (baseline?.reportCount ?? 0) >= ANOMALY_THRESHOLDS.MIN_BASELINE_REPORTS;

  for (const m of metrics) {
    if (hasDynamicBaseline && m.baselineAvg > 0) {
      if (
        m.todayTotal > m.baselineAvg * ANOMALY_THRESHOLDS.SPIKE_MULTIPLIER &&
        m.todayTotal >= ANOMALY_THRESHOLDS.MIN_SPIKE_FLOOR[m.key]
      ) {
        reportWarnings.push({
          code: 'DAILY_VOLUME_SPIKE',
          scope: 'report',
          metric: m.key,
          message: `ယနေ့ စုစုပေါင်း ${m.label} (${m.todayTotal.toLocaleString('en-US')}) သည် ပုံမှန်တစ်နေ့တာ ပျမ်းမျှ (${Math.round(m.baselineAvg).toLocaleString('en-US')}) ထက် ၃ ဆကျော် များနေပါသည် — ဂဏန်းမှန်/မမှန် ပြန်စစ်ပါ`,
        });
      }
    } else if (m.todayTotal > ANOMALY_THRESHOLDS.STATIC_FALLBACK_MAX[m.key]) {
      reportWarnings.push({
        code: 'DAILY_VOLUME_SPIKE',
        scope: 'report',
        metric: m.key,
        message: `ယနေ့ စုစုပေါင်း ${m.label} (${m.todayTotal.toLocaleString('en-US')}) သည် ပုံမှန်တစ်နေ့တာ ပမာဏထက် အလွန်များနေပါသည် — သုညပိုရိုက်မိခြင်း ရှိ/မရှိ ပြန်စစ်ပါ`,
      });
    }
  }

  const allWarnings: AnomalyWarning[] = [
    ...Object.keys(rowWarnings)
      .map(Number)
      .sort((a, b) => a - b)
      .flatMap((idx) => rowWarnings[idx]),
    ...reportWarnings,
  ];

  return {
    allWarnings,
    rowWarnings,
    reportWarnings,
    warningCount: allWarnings.length,
  };
}

/**
 * Fetches up to the last 30 submitted/approved reports for a township (excluding currentDate)
 * to compute average daily households, population, and smart cards, with localStorage cache.
 */
export async function fetchTownshipBaselineStats(
  townshipName: string,
  excludeReportDate: string
): Promise<TownshipBaselineStats> {
  const empty: TownshipBaselineStats = {
    reportCount: 0,
    avgHouseholds: 0,
    avgPopulation: 0,
    avgSmartCards: 0,
  };

  const cacheKey = getBaselineCacheKey(townshipName);

  const readCache = (): TownshipBaselineStats => {
    if (typeof window === 'undefined') return empty;
    try {
      const raw = window.localStorage.getItem(cacheKey);
      if (raw) return JSON.parse(raw) as TownshipBaselineStats;
    } catch {
      // ignore
    }
    return empty;
  };

  const writeCache = (stats: TownshipBaselineStats) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(cacheKey, JSON.stringify(stats));
    } catch {
      // ignore
    }
  };

  // Local Test Mode
  if (!isSupabaseConfigured()) {
    const prior = getPreviewReports()
      .filter(
        (r) =>
          r.township_name === townshipName &&
          r.report_date !== excludeReportDate &&
          (r.status === 'submitted' || r.status === 'approved')
      )
      .sort((a, b) => b.report_date.localeCompare(a.report_date))
      .slice(0, 30);

    if (prior.length === 0) return empty;
    const totalHH = prior.reduce((s, r) => s + (Number(r.households_completed) || 0), 0);
    const totalPop = prior.reduce(
      (s, r) => s + sumPopulationEntries(r.population_entries).pop_total,
      0
    );
    const totalSc = prior.reduce((s, r) => s + (Number(r.sc_total) || 0), 0);

    const stats: TownshipBaselineStats = {
      reportCount: prior.length,
      avgHouseholds: totalHH / prior.length,
      avgPopulation: totalPop / prior.length,
      avgSmartCards: totalSc / prior.length,
    };
    writeCache(stats);
    return stats;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return readCache();
  }

  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('daily_reports')
      .select(
        'report_date, households_completed, sc_total, population_entries (pop_male, pop_female)'
      )
      .eq('township_name', townshipName)
      .neq('report_date', excludeReportDate)
      .in('status', ['submitted', 'approved'])
      .order('report_date', { ascending: false })
      .limit(30);

    if (error || !data) throw new Error(error?.message || 'Baseline fetch failed');
    if (data.length === 0) {
      writeCache(empty);
      return empty;
    }

    let totalHH = 0;
    let totalPop = 0;
    let totalSc = 0;

    for (const rep of data as Array<{
      households_completed?: number;
      sc_total?: number;
      population_entries?: Array<{ pop_male?: number; pop_female?: number }>;
    }>) {
      totalHH += Number(rep.households_completed || 0);
      totalSc += Number(rep.sc_total || 0);
      for (const e of rep.population_entries || []) {
        totalPop += (Number(e.pop_male) || 0) + (Number(e.pop_female) || 0);
      }
    }

    const stats: TownshipBaselineStats = {
      reportCount: data.length,
      avgHouseholds: totalHH / data.length,
      avgPopulation: totalPop / data.length,
      avgSmartCards: totalSc / data.length,
    };
    writeCache(stats);
    return stats;
  } catch {
    return readCache();
  }
}
