import { DEFAULT_MASTER_TOWNSHIPS } from '@/constants/reportData';
import {
  CACHE_KEYS,
  getOrFetchCached,
  invalidateCachedKeys,
} from '@/lib/clientCache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { MasterTownship } from '@/types/report';

const LOCAL_MASTER_KEY = 'taang_master_townships_v1';

function getDefaultList(): MasterTownship[] {
  return DEFAULT_MASTER_TOWNSHIPS.map((t) => ({ ...t }));
}

function readLocalCache(): MasterTownship[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_MASTER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as MasterTownship[];
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function writeLocalCache(list: MasterTownship[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_MASTER_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function normalizeTownshipName(name: string | null | undefined): string {
  return (name || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

/**
 * Fetches standardized master townships from Supabase (with offline localStorage cache)
 * or localStorage in Local Test Mode.
 */
export async function fetchMasterTownships(
  includeInactive = false
): Promise<MasterTownship[]> {
  const filterList = (list: MasterTownship[]) =>
    includeInactive ? list : list.filter((t) => t.is_active);

  if (!isSupabaseConfigured()) {
    const cached = readLocalCache();
    const list = cached || getDefaultList();
    if (!cached) writeLocalCache(list);
    return filterList(list).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return filterList(readLocalCache() || getDefaultList());
  }

  const cacheKey = includeInactive
    ? CACHE_KEYS.MASTER_TOWNSHIPS_ALL
    : CACHE_KEYS.MASTER_TOWNSHIPS_ACTIVE;

  return getOrFetchCached<MasterTownship[]>(cacheKey, async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('master_townships')
        .select('id, name, is_reporting_office, sort_order, is_active, created_at')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error || !data || data.length === 0) {
        throw new Error(error?.message || 'Empty master_townships');
      }

      const list: MasterTownship[] = (data as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        is_reporting_office: Boolean(r.is_reporting_office),
        sort_order: Number(r.sort_order ?? 100),
        is_active: Boolean(r.is_active ?? true),
        created_at: r.created_at ? String(r.created_at) : undefined,
      }));
      writeLocalCache(list);
      return filterList(list);
    } catch {
      return filterList(readLocalCache() || getDefaultList());
    }
  });
}

export async function addMasterTownship(rawName: string): Promise<MasterTownship> {
  invalidateCachedKeys(CACHE_KEYS.MASTER_TOWNSHIPS_ACTIVE, CACHE_KEYS.MASTER_TOWNSHIPS_ALL);
  const name = normalizeTownshipName(rawName);
  if (!name) throw new Error('မြို့နယ်အမည် ထည့်သွင်းပါ');

  if (!isSupabaseConfigured()) {
    const list = readLocalCache() || getDefaultList();
    if (list.some((t) => normalizeTownshipName(t.name) === name)) {
      throw new Error('ဤမြို့နယ်အမည်သည် စာရင်းထဲတွင် ရှိပြီးဖြစ်ပါသည်');
    }
    const maxOrder = list.reduce((m, t) => Math.max(m, t.sort_order), 20);
    const created: MasterTownship = {
      id: `custom-${Date.now()}`,
      name,
      is_reporting_office: false,
      sort_order: maxOrder + 1,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    writeLocalCache([...list, created]);
    return created;
  }

  const supabase = createClient();
  const { data, error } = await supabase
    .from('master_townships')
    .insert({
      name,
      is_reporting_office: false,
      sort_order: 100,
      is_active: true,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('ဤမြို့နယ်အမည်သည် စာရင်းထဲတွင် ရှိပြီးဖြစ်ပါသည်');
    }
    throw new Error(error.message);
  }

  const created = data as MasterTownship;
  const cached = readLocalCache();
  if (cached) writeLocalCache([...cached, created]);
  return created;
}

export async function toggleMasterTownshipActive(
  id: string,
  nextActive: boolean
): Promise<MasterTownship> {
  invalidateCachedKeys(CACHE_KEYS.MASTER_TOWNSHIPS_ACTIVE, CACHE_KEYS.MASTER_TOWNSHIPS_ALL);
  if (!isSupabaseConfigured()) {
    const list = readLocalCache() || getDefaultList();
    const target = list.find((t) => t.id === id);
    if (!target) throw new Error('မြို့နယ် မတွေ့ရှိပါ');
    if (target.is_reporting_office && !nextActive) {
      throw new Error('အဓိက ရုံး (၇) ခုကို ပိတ်ထား၍ မရပါ');
    }
    const updated = { ...target, is_active: nextActive };
    writeLocalCache(list.map((t) => (t.id === id ? updated : t)));
    return updated;
  }

  const supabase = createClient();
  const { data, error } = await supabase
    .from('master_townships')
    .update({ is_active: nextActive })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  const updated = data as MasterTownship;
  const cached = readLocalCache();
  if (cached) {
    writeLocalCache(cached.map((t) => (t.id === id ? updated : t)));
  }
  return updated;
}
