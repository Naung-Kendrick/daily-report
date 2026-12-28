import {
  sanitizeMyanmarLocationText,
  type LocationFieldType,
} from '@/lib/locationNormalizer';

export interface LocationCandidate {
  name: string;
  count: number;
}

export interface FuzzyLocationMatch {
  suggestedName: string;
  usageCount: number;
  distance: number;
}

/**
 * Extracts the root name of a location by removing its standard suffix
 * so Levenshtein distance compares the meaningful stem rather than suffix noise.
 */
export function extractLocationRoot(value: string, field: LocationFieldType): string {
  const s = sanitizeMyanmarLocationText(value);
  if (!s) return '';

  switch (field) {
    case 'village':
      return s.replace(/(?:\s*ကျေးရွာ|\s*ရွာ)+$/u, '').trim();
    case 'village_tract':
      return s.replace(/(?:\s*ကျေးရွာ\s*အုပ်စု|\s*အုပ်စု)+$/u, '').trim();
    case 'ward':
      return s
        .replace(/ရက်ကွက်/g, 'ရပ်ကွက်')
        .replace(/^ရပ်ကွက်\s*/u, '')
        .replace(/\s*ရပ်ကွက်$/u, '')
        .replace(/^အမှတ်\s*/u, '')
        .replace(/[()\s]/g, '')
        .trim();
    case 'entry_township':
      return s.replace(/(?:\s*မြို့နယ်|\s*မြို့|\s*ခရိုင်)+$/u, '').trim();
  }
}

/**
 * Computes standard Levenshtein edit distance over Unicode code points.
 */
export function levenshteinDistance(a: string, b: string): number {
  const arrA = Array.from(a);
  const arrB = Array.from(b);
  const m = arrA.length;
  const n = arrB.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const chA = arrA[i - 1];
    for (let j = 1; j <= n; j++) {
      const cost = chA === arrB[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function isNumberedWardValue(value: string): boolean {
  return /^ရပ်ကွက်\s*\([0-9\u1040-\u1049]+/u.test(value.trim());
}

/**
 * Finds the best near-duplicate spelling suggestion (edit distance 1 or 2 on root
 * names with length >= 3) among existing known names in the same township.
 * Returns null if the input matches an existing name exactly or is too short.
 */
export function findFuzzyLocationSuggestion(params: {
  field: LocationFieldType;
  value: string;
  candidates: LocationCandidate[];
}): FuzzyLocationMatch | null {
  const { field, value, candidates } = params;
  const cleaned = sanitizeMyanmarLocationText(value);
  if (!cleaned || candidates.length === 0) return null;

  // Never suggest another ward number for numbered wards like ရပ်ကွက် (၁) vs ရပ်ကွက် (၂)
  if (field === 'ward' && isNumberedWardValue(cleaned)) {
    return null;
  }

  // Exact match exists -> no spelling warning needed
  if (candidates.some((c) => sanitizeMyanmarLocationText(c.name) === cleaned)) {
    return null;
  }

  const targetRoot = extractLocationRoot(cleaned, field);
  const targetLen = Array.from(targetRoot).length;
  if (targetLen < 3) return null;

  let best: FuzzyLocationMatch | null = null;

  for (const cand of candidates) {
    const candName = sanitizeMyanmarLocationText(cand.name);
    if (!candName || candName === cleaned) continue;
    if (field === 'ward' && isNumberedWardValue(candName)) continue;

    const candRoot = extractLocationRoot(candName, field);
    if (Array.from(candRoot).length < 3) continue;

    const dist = levenshteinDistance(targetRoot, candRoot);
    if (dist < 1 || dist > 2) continue;

    if (
      !best ||
      dist < best.distance ||
      (dist === best.distance && cand.count > best.usageCount)
    ) {
      best = {
        suggestedName: candName,
        usageCount: cand.count,
        distance: dist,
      };
    }
  }

  return best;
}

/**
 * Identifies all names in a township list that have at least one near-duplicate
 * sibling (root edit distance 1 or 2, root length >= 3), used to highlight
 * candidate spelling typos in the HQ Location Merge Tool.
 */
export function findNearDuplicateLocationNames(
  items: LocationCandidate[],
  field: LocationFieldType
): Set<string> {
  const flagged = new Set<string>();
  const prepared = items
    .map((item) => {
      const name = sanitizeMyanmarLocationText(item.name);
      const root = extractLocationRoot(name, field);
      return {
        name,
        root,
        rootLen: Array.from(root).length,
        isNumberedWard: field === 'ward' && isNumberedWardValue(name),
      };
    })
    .filter((x) => x.name && !x.isNumberedWard && x.rootLen >= 3);

  for (let i = 0; i < prepared.length; i++) {
    for (let j = i + 1; j < prepared.length; j++) {
      if (prepared[i].name === prepared[j].name) continue;
      const dist = levenshteinDistance(prepared[i].root, prepared[j].root);
      if (dist >= 1 && dist <= 2) {
        flagged.add(prepared[i].name);
        flagged.add(prepared[j].name);
      }
    }
  }
  return flagged;
}
