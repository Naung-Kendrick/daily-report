import { ALL_MASTER_ETHNICITIES } from '@/constants/reportData';

const MASTER_SET = new Set<string>(
  ALL_MASTER_ETHNICITIES.map((e) => e.normalize('NFC').trim())
);

/**
 * Normalizes an ethnicity key using Unicode NFC + trim + collapsed internal spaces.
 */
export function normalizeEthnicityKey(raw: string | null | undefined): string {
  return (raw || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

export function isMasterEthnicity(key: string): boolean {
  return MASTER_SET.has(normalizeEthnicityKey(key));
}

/**
 * Returns the exact 50 Master Ethnicities (32 Default + 18 Dropdown) in canonical order,
 * followed by any observed custom ethnicity keys sorted alphabetically without duplicates.
 */
export function buildMergedEthnicityList(observedKeys: string[]): string[] {
  const customSet = new Set<string>();
  for (const raw of observedKeys) {
    const normalized = normalizeEthnicityKey(raw);
    if (!normalized) continue;
    if (!MASTER_SET.has(normalized)) {
      customSet.add(normalized);
    }
  }
  const sortedCustom = Array.from(customSet).sort((a, b) => a.localeCompare(b));
  return [...ALL_MASTER_ETHNICITIES, ...sortedCustom];
}
