import {
  CACHE_KEYS,
  getOrFetchCached,
  invalidateCachedKeys,
} from '@/lib/clientCache';
import { sanitizeClientErrorMessage } from '@/lib/errorSanitizer';
import type { LocationCandidate } from '@/lib/locationFuzzy';
import {
  normalizeLocationByField,
  sanitizeMyanmarLocationText,
  type LocationFieldType,
} from '@/lib/locationNormalizer';
import { getPreviewReports, setPreviewReports } from '@/lib/mockStore';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';

export const LOCATION_SUGGESTIONS_CACHE_KEY = 'location_suggestions_cache_v1';

export interface LocationSuggestionRecord {
  entry_township: string;
  ward: string;
  village_tract: string;
  village: string;
  usage_count: number;
}

export interface TownshipLocationIndex {
  wards: LocationCandidate[];
  villageTracts: LocationCandidate[];
  villages: LocationCandidate[];
  /** Maps normalized village_tract -> prioritized villages (sorted by usage_count DESC) */
  villagesByTract: Map<string, LocationCandidate[]>;
  /**
   * Maps normalized village -> unique village_tract when that village belongs
   * unambiguously to exactly 1 distinct village_tract within this township.
   */
  uniqueTractByVillage: Map<string, string>;
}

function readCachedSuggestions(): LocationSuggestionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCATION_SUGGESTIONS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x === 'object')
      .map((x) => ({
        entry_township: String(x.entry_township ?? '').trim(),
        ward: String(x.ward ?? '').trim(),
        village_tract: String(x.village_tract ?? '').trim(),
        village: String(x.village ?? '').trim(),
        usage_count: Number(x.usage_count ?? 1),
      }));
  } catch {
    return [];
  }
}

export function writeCachedSuggestions(records: LocationSuggestionRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCATION_SUGGESTIONS_CACHE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

function aggregateRecordsFromEntries(
  rows: Array<{
    entry_township?: string | null;
    ward?: string | null;
    village_tract?: string | null;
    village?: string | null;
  }>
): LocationSuggestionRecord[] {
  const map = new Map<string, LocationSuggestionRecord>();
  for (const r of rows) {
    const entry_township = sanitizeMyanmarLocationText(String(r.entry_township ?? ''));
    const ward = sanitizeMyanmarLocationText(String(r.ward ?? ''));
    const village_tract = sanitizeMyanmarLocationText(String(r.village_tract ?? ''));
    const village = sanitizeMyanmarLocationText(String(r.village ?? ''));
    if (!ward && !village_tract && !village) continue;
    const key = `${entry_township}|${ward}|${village_tract}|${village}`;
    const existing = map.get(key);
    if (existing) {
      existing.usage_count += 1;
    } else {
      map.set(key, { entry_township, ward, village_tract, village, usage_count: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.usage_count - a.usage_count);
}

/**
 * Fetches shared location suggestions from `get_location_suggestions()` RPC
 * across all historical records & devices, caching locally for offline use.
 * Falls back gracefully to a direct table query or localStorage cache if offline
 * or if migration 006 hasn't been applied yet.
 */
export async function fetchSharedLocationSuggestions(): Promise<LocationSuggestionRecord[]> {
  if (!isSupabaseConfigured()) {
    const reports = getPreviewReports();
    const flat: Array<{
      entry_township: string;
      ward: string;
      village_tract: string;
      village: string;
    }> = [];
    for (const r of reports) {
      for (const e of r.population_entries) {
        flat.push({
          entry_township: (e.entry_township || '').trim() || r.township_name,
          ward: e.ward || '',
          village_tract: e.village_tract || '',
          village: e.village || '',
        });
      }
    }
    const aggregated = aggregateRecordsFromEntries(flat);
    writeCachedSuggestions(aggregated);
    return aggregated;
  }

  if (typeof window !== 'undefined' && !window.navigator.onLine) {
    return readCachedSuggestions();
  }

  return getOrFetchCached<LocationSuggestionRecord[]>(
    CACHE_KEYS.LOCATION_SUGGESTIONS,
    async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc('get_location_suggestions');
        if (!error && Array.isArray(data)) {
          const normalized: LocationSuggestionRecord[] = (
            data as Array<Record<string, unknown>>
          ).map((r) => ({
            entry_township: sanitizeMyanmarLocationText(String(r.entry_township ?? '')),
            ward: sanitizeMyanmarLocationText(String(r.ward ?? '')),
            village_tract: sanitizeMyanmarLocationText(String(r.village_tract ?? '')),
            village: sanitizeMyanmarLocationText(String(r.village ?? '')),
            usage_count: Number(r.usage_count ?? 1),
          }));
          writeCachedSuggestions(normalized);
          return normalized;
        }

        // Graceful fallback if migration 006 RPC is not deployed yet
        const { data: fallbackRows, error: fbErr } = await supabase
          .from('population_entries')
          .select('entry_township, ward, village_tract, village, daily_reports!inner(township_name)')
          .limit(2000);
        if (!fbErr && Array.isArray(fallbackRows)) {
          const mapped = (
            fallbackRows as Array<{
              entry_township?: string | null;
              ward?: string | null;
              village_tract?: string | null;
              village?: string | null;
              daily_reports?: { township_name?: string } | Array<{ township_name?: string }>;
            }>
          ).map((row) => {
            const dr = Array.isArray(row.daily_reports)
              ? row.daily_reports[0]
              : row.daily_reports;
            return {
              entry_township: (row.entry_township || '').trim() || dr?.township_name || '',
              ward: row.ward || '',
              village_tract: row.village_tract || '',
              village: row.village || '',
            };
          });
          const aggregated = aggregateRecordsFromEntries(mapped);
          writeCachedSuggestions(aggregated);
          return aggregated;
        }

        return readCachedSuggestions();
      } catch {
        return readCachedSuggestions();
      }
    }
  );
}

/**
 * Merges an erroneous/duplicate location value into a canonical target name across
 * all historical `population_entries` via the `merge_location_values` RPC (hq_admin only).
 */
export async function mergeLocationValues(params: {
  field: LocationFieldType;
  entryTownship: string;
  oldValue: string;
  newValue: string;
}): Promise<{ updatedCount: number }> {
  invalidateCachedKeys(CACHE_KEYS.LOCATION_SUGGESTIONS);
  const { field, entryTownship } = params;
  const oldVal = sanitizeMyanmarLocationText(params.oldValue);
  const newVal = normalizeLocationByField(field, params.newValue);
  const tw = sanitizeMyanmarLocationText(entryTownship);

  if (!oldVal || !newVal) {
    throw new Error('အမည်အဟောင်းနှင့် အမည်အသစ် နှစ်ခုလုံး ထည့်သွင်းပေးပါ။');
  }
  if (oldVal === newVal) {
    return { updatedCount: 0 };
  }

  if (!isSupabaseConfigured()) {
    const reports = getPreviewReports();
    let updatedCount = 0;
    const nextReports = reports.map((r) => ({
      ...r,
      population_entries: r.population_entries.map((e) => {
        const rowTw = (e.entry_township || '').trim() || r.township_name;
        if (field === 'entry_township') {
          if (rowTw === oldVal) {
            updatedCount++;
            return { ...e, entry_township: newVal };
          }
          return e;
        }
        if (rowTw !== tw) return e;
        if (field === 'ward' && (e.ward || '').trim() === oldVal) {
          updatedCount++;
          return { ...e, ward: newVal };
        }
        if (field === 'village_tract' && (e.village_tract || '').trim() === oldVal) {
          updatedCount++;
          return { ...e, village_tract: newVal };
        }
        if (field === 'village' && (e.village || '').trim() === oldVal) {
          updatedCount++;
          return { ...e, village: newVal };
        }
        return e;
      }),
    }));
    setPreviewReports(nextReports);
    return { updatedCount };
  }

  const supabase = createClient();
  const { data, error } = await supabase.rpc('merge_location_values', {
    p_field: field,
    p_entry_township: tw,
    p_old_value: oldVal,
    p_new_value: newVal,
  });

  if (error) {
    throw new Error(
      sanitizeClientErrorMessage(error, 'တည်နေရာအမည် ပေါင်းစည်းရာတွင် အမှားဖြစ်ပွားပါသည်။')
    );
  }

  const updatedCount = Number((data as { updated_count?: number } | null)?.updated_count ?? 0);
  return { updatedCount };
}

/**
 * Builds fast per-township suggestion indexes for:
 * - Top-down filtering (entry_township -> wards, village_tracts, villages; tract -> villages)
 * - Bottom-up auto-fill (unambiguous village -> single village_tract)
 * - Frequency-ranked fuzzy candidates
 */
export function buildTownshipLocationIndexMap(
  records: LocationSuggestionRecord[]
): Map<string, TownshipLocationIndex> {
  interface MutableAcc {
    wards: Map<string, number>;
    tracts: Map<string, number>;
    villages: Map<string, number>;
    villagesByTract: Map<string, Map<string, number>>;
    tractsByVillage: Map<string, Set<string>>;
  }

  const byTownship = new Map<string, MutableAcc>();

  const getAcc = (tw: string): MutableAcc => {
    let acc = byTownship.get(tw);
    if (!acc) {
      acc = {
        wards: new Map(),
        tracts: new Map(),
        villages: new Map(),
        villagesByTract: new Map(),
        tractsByVillage: new Map(),
      };
      byTownship.set(tw, acc);
    }
    return acc;
  };

  for (const rec of records) {
    const tw = sanitizeMyanmarLocationText(rec.entry_township);
    if (!tw) continue;
    const acc = getAcc(tw);
    const weight = Math.max(1, Number(rec.usage_count || 1));

    const ward = sanitizeMyanmarLocationText(rec.ward);
    const tract = sanitizeMyanmarLocationText(rec.village_tract);
    const village = sanitizeMyanmarLocationText(rec.village);

    if (ward) acc.wards.set(ward, (acc.wards.get(ward) || 0) + weight);
    if (tract) acc.tracts.set(tract, (acc.tracts.get(tract) || 0) + weight);
    if (village) acc.villages.set(village, (acc.villages.get(village) || 0) + weight);

    if (tract && village) {
      let vMap = acc.villagesByTract.get(tract);
      if (!vMap) {
        vMap = new Map();
        acc.villagesByTract.set(tract, vMap);
      }
      vMap.set(village, (vMap.get(village) || 0) + weight);

      let tSet = acc.tractsByVillage.get(village);
      if (!tSet) {
        tSet = new Set();
        acc.tractsByVillage.set(village, tSet);
      }
      tSet.add(tract);
    }
  }

  const toSortedCandidates = (map: Map<string, number>): LocationCandidate[] =>
    Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const result = new Map<string, TownshipLocationIndex>();
  for (const [tw, acc] of byTownship.entries()) {
    const villagesByTract = new Map<string, LocationCandidate[]>();
    for (const [tract, vMap] of acc.villagesByTract.entries()) {
      villagesByTract.set(tract, toSortedCandidates(vMap));
    }

    const uniqueTractByVillage = new Map<string, string>();
    for (const [village, tSet] of acc.tractsByVillage.entries()) {
      if (tSet.size === 1) {
        uniqueTractByVillage.set(village, Array.from(tSet)[0]);
      }
    }

    result.set(tw, {
      wards: toSortedCandidates(acc.wards),
      villageTracts: toSortedCandidates(acc.tracts),
      villages: toSortedCandidates(acc.villages),
      villagesByTract,
      uniqueTractByVillage,
    });
  }

  return result;
}
