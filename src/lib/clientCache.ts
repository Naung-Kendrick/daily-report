/**
 * Lightweight in-memory + sessionStorage TTL cache for rarely changing
 * read-only metadata lookups (master_townships, fee_settings, location_suggestions).
 * Automatically invalidated when HQ updates fees, townships, or merges locations.
 */

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SESSION_PREFIX = 'tidr_cache_v1_';

interface CacheEnvelope<T> {
  value: T;
  expiresAt: number;
}

const memoryStore = new Map<string, CacheEnvelope<unknown>>();

export const CACHE_KEYS = {
  FEE_SETTINGS: 'fee_settings',
  MASTER_TOWNSHIPS_ACTIVE: 'master_townships_active',
  MASTER_TOWNSHIPS_ALL: 'master_townships_all',
  LOCATION_SUGGESTIONS: 'location_suggestions',
} as const;

export function getCachedValue<T>(key: string): T | null {
  const now = Date.now();
  const mem = memoryStore.get(key);
  if (mem) {
    if (mem.expiresAt > now) {
      return mem.value as T;
    }
    memoryStore.delete(key);
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(`${SESSION_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEnvelope<T>;
        if (parsed && typeof parsed.expiresAt === 'number' && parsed.expiresAt > now) {
          memoryStore.set(key, parsed);
          return parsed.value;
        }
        window.sessionStorage.removeItem(`${SESSION_PREFIX}${key}`);
      }
    } catch {
      // Ignore sessionStorage errors (e.g. private browsing)
    }
  }

  return null;
}

export function setCachedValue<T>(key: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
  const envelope: CacheEnvelope<T> = {
    value,
    expiresAt: Date.now() + ttlMs,
  };
  memoryStore.set(key, envelope);

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(`${SESSION_PREFIX}${key}`, JSON.stringify(envelope));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function invalidateCachedKeys(...keys: string[]): void {
  for (const key of keys) {
    memoryStore.delete(key);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(`${SESSION_PREFIX}${key}`);
      } catch {
        // Ignore
      }
    }
  }
}

/**
 * Purges all in-memory, sessionStorage, and non-draft localStorage caches on sign-out
 * to prevent cached department data from bleeding across shared-PC logins.
 */
export function clearAllClientCaches(): void {
  memoryStore.clear();
  inflight.clear();
  if (typeof window === 'undefined') return;

  try {
    const sessionKeys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(SESSION_PREFIX)) {
        sessionKeys.push(k);
      }
    }
    for (const k of sessionKeys) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore
  }

  try {
    const localKeysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k === 'location_suggestions_cache_v1' ||
          k === 'taang_master_townships_v1' ||
          k.startsWith('taang_loc_suggestions_') ||
          k.startsWith('last_locations_'))
      ) {
        localKeysToRemove.push(k);
      }
    }
    for (const k of localKeysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore
  }
}

/**
 * Deduplicates concurrent in-flight promises for the same cache key while
 * serving cached values immediately when within TTL.
 */
const inflight = new Map<string, Promise<unknown>>();

export async function getOrFetchCached<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS
): Promise<T> {
  const hit = getCachedValue<T>(key);
  if (hit !== null) return hit;

  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;

  const promise = fetcher()
    .then((val) => {
      setCachedValue(key, val, ttlMs);
      return val;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}
