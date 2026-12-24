import { getTownshipSlug } from '@/constants/reportData';
import { getPreviewReports } from '@/lib/mockStore';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { PopulationEntry } from '@/types/report';

export interface LocationItem {
  entry_township: string;
  ward: string;
  village_tract: string;
  village: string;
}

export interface PreviousLocationsResult {
  sourceDate: string | null;
  locations: LocationItem[];
  fromOfflineCache: boolean;
}

export function normalizeLocationPart(value: string | null | undefined): string {
  return (value || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

export function makeLocationKey(loc: Partial<LocationItem>): string {
  const et = normalizeLocationPart(loc.entry_township);
  const w = normalizeLocationPart(loc.ward);
  const vt = normalizeLocationPart(loc.village_tract);
  const v = normalizeLocationPart(loc.village);
  if (!et && !w && !vt && !v) return '';
  return `${et}||${w}||${vt}||${v}`;
}

export function dedupeLocations(
  rows: Array<Partial<LocationItem>>,
  fallbackTownship = ''
): LocationItem[] {
  const seen = new Set<string>();
  const result: LocationItem[] = [];
  for (const row of rows) {
    const entry_township = normalizeLocationPart(row.entry_township || fallbackTownship);
    const ward = normalizeLocationPart(row.ward);
    const village_tract = normalizeLocationPart(row.village_tract);
    const village = normalizeLocationPart(row.village);
    const key = makeLocationKey({ entry_township, ward, village_tract, village });
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({ entry_township, ward, village_tract, village });
  }
  return result;
}

function getLocationsCacheKey(townshipName: string): string {
  return `last_locations_${getTownshipSlug(townshipName)}`;
}

/**
 * Caches unique non-empty locations for a township in localStorage for offline fallback.
 */
export function cacheTownshipLocations(
  townshipName: string,
  sourceDate: string,
  entries: Array<Partial<LocationItem>>
): void {
  if (typeof window === 'undefined') return;
  const locations = dedupeLocations(entries, townshipName);
  if (locations.length === 0) return;
  try {
    window.localStorage.setItem(
      getLocationsCacheKey(townshipName),
      JSON.stringify({ sourceDate, locations })
    );
  } catch {
    // ignore storage quota errors
  }
}

function readCachedLocations(townshipName: string): PreviousLocationsResult | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getLocationsCacheKey(townshipName));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { sourceDate?: string; locations?: LocationItem[] };
    const locations = dedupeLocations(parsed.locations || [], townshipName);
    if (locations.length === 0) return null;
    return {
      sourceDate: parsed.sourceDate || null,
      locations,
      fromOfflineCache: true,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches locations ONLY (ward, village_tract, village) from the most recent prior report
 * for this township where report_date < currentReportDate, with offline localStorage fallback.
 */
export async function fetchPreviousDayLocations(
  townshipName: string,
  currentReportDate: string
): Promise<PreviousLocationsResult> {
  // Local Test Mode (Supabase closed)
  if (!isSupabaseConfigured()) {
    const prior = getPreviewReports()
      .filter((r) => r.township_name === townshipName && r.report_date < currentReportDate)
      .sort((a, b) => b.report_date.localeCompare(a.report_date))[0];

    if (prior) {
      const sortedEntries = [...prior.population_entries].sort(
        (a, b) => (a.row_order ?? 0) - (b.row_order ?? 0)
      );
      const locations = dedupeLocations(sortedEntries, townshipName);
      if (locations.length > 0) {
        return { sourceDate: prior.report_date, locations, fromOfflineCache: false };
      }
    }

    const cached = readCachedLocations(townshipName);
    if (cached) return cached;
    return { sourceDate: null, locations: [], fromOfflineCache: false };
  }

  // Offline shortcut
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = readCachedLocations(townshipName);
    if (cached) return cached;
    return { sourceDate: null, locations: [], fromOfflineCache: true };
  }

  // Production Supabase query: most recent prior report before currentReportDate
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('daily_reports')
      .select('report_date, population_entries (row_order, entry_township, ward, village_tract, village)')
      .eq('township_name', townshipName)
      .lt('report_date', currentReportDate)
      .order('report_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);

    if (data) {
      const rawEntries = (data.population_entries as Array<Partial<PopulationEntry>>) || [];
      const sorted = [...rawEntries].sort((a, b) => Number(a.row_order ?? 0) - Number(b.row_order ?? 0));
      const locations = dedupeLocations(sorted, townshipName);
      if (locations.length > 0) {
        const sourceDate = String(data.report_date);
        cacheTownshipLocations(townshipName, sourceDate, locations);
        return { sourceDate, locations, fromOfflineCache: false };
      }
    }

    const cached = readCachedLocations(townshipName);
    if (cached && (!cached.sourceDate || cached.sourceDate < currentReportDate)) {
      return cached;
    }
    return { sourceDate: null, locations: [], fromOfflineCache: false };
  } catch {
    const cached = readCachedLocations(townshipName);
    if (cached) return cached;
    return { sourceDate: null, locations: [], fromOfflineCache: true };
  }
}
