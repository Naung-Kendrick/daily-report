import { toMyanmarDigits } from '@/lib/numberUtils';

export type LocationFieldType = 'ward' | 'village_tract' | 'village' | 'entry_township';

const VILLAGE_COMPOUND_SUFFIXES = [
  'ရွာသစ်',
  'ရွာမ',
  'ရွာဟောင်း',
  'ရွာလယ်',
  'ရွာကြီး',
  'ရွာငယ်',
  'ရွာတန်းရှည်',
  'ရွာဦး',
  'ရွာတောင်',
  'ရွာမြောက်',
] as const;

const MYANMAR_LETTER_OR_MARK = /[\u1000-\u103F\u104C-\u109F]/;
const DIGIT_CHAR = /[0-9\u1040-\u1049]/;

/**
 * Replaces Myanmar digit zero (၀ \u1040) with letter Wa (ဝ \u101D) whenever it
 * appears as part of a Myanmar word (adjacent to Myanmar letters/marks, and NOT
 * adjacent to numeric digits so numbers like ၁၀ or ၁၀ရပ်ကွက် stay digits).
 */
function fixMyanmarZeroToWaInWords(input: string): string {
  const chars = Array.from(input);
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] !== '\u1040') continue;
    const prev = i > 0 ? chars[i - 1] : '';
    const next = i + 1 < chars.length ? chars[i + 1] : '';
    const adjacentToDigit = DIGIT_CHAR.test(prev) || DIGIT_CHAR.test(next);
    if (adjacentToDigit) continue;
    if (MYANMAR_LETTER_OR_MARK.test(prev) || MYANMAR_LETTER_OR_MARK.test(next)) {
      chars[i] = '\u101D';
    }
  }
  return chars.join('');
}

/**
 * Base Myanmar location text sanitizer:
 * 1. Strips invisible zero-width / BOM chars (\u200B, \u200C, \u200D, \uFEFF)
 * 2. Normalizes Unicode NFC & fixes common vowel/asat order swaps (\u1037\u103A -> \u103A\u1037)
 * 3. Converts Myanmar zero (၀) -> Wa (ဝ) inside Myanmar words (e.g. မိုင်း၀ီး -> မိုင်းဝီး)
 * 4. Collapses repeated whitespace and trims
 */
export function sanitizeMyanmarLocationText(raw: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
    .normalize('NFC')
    // Canonical order for Asat (\u103A) + Dot Below (\u1037) -> ့်
    .replace(/\u1037\u103A/g, '\u103A\u1037')
    // Canonical order for Anusvara (\u1036) + Dot Below (\u1037) -> ံ့
    .replace(/\u1037\u1036/g, '\u1036\u1037')
    .normalize('NFC');

  text = fixMyanmarZeroToWaInWords(text);
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Normalizes a Village (ကျေးရွာ) name:
 * - Strips trailing ကျေးရွာ / ရွာ (with optional preceding spaces)
 * - Protects compound village names ending with ရွာသစ်, ရွာမ, ရွာဟောင်း, etc.
 *   so they never get a duplicate ရွာ appended (e.g. မန်စပ် ရွာသစ် -> မန်စပ်ရွာသစ်)
 * - Appends ရွာ with no space otherwise (e.g. ခေးခင် -> ခေးခင်ရွာ)
 */
export function normalizeVillage(raw: string): string {
  const s = sanitizeMyanmarLocationText(raw);
  if (!s) return '';

  // Check if input already ends with a protected compound suffix (e.g. မန်စပ် ရွာသစ်)
  const checkCompound = (candidate: string): string | null => {
    for (const suffix of VILLAGE_COMPOUND_SUFFIXES) {
      if (candidate.endsWith(suffix)) {
        const prefix = candidate.slice(0, candidate.length - suffix.length).trim();
        return `${prefix}${suffix}`;
      }
    }
    return null;
  };

  const directCompound = checkCompound(s);
  if (directCompound) return directCompound;

  // Strip trailing ကျေးရွာ or ရွာ (with or without spaces)
  const stripped = s.replace(/(?:\s*ကျေးရွာ|\s*ရွာ)+$/u, '').trim();
  if (!stripped) {
    return s.replace(/\s+/g, '');
  }

  // Re-check compound protection after stripping redundant trailing ရွာ / ကျေးရွာ
  // (e.g. မန်စပ် ရွာသစ် ကျေးရွာ -> မန်စပ်ရွာသစ်)
  const strippedCompound = checkCompound(stripped);
  if (strippedCompound) return strippedCompound;

  return `${stripped}ရွာ`;
}

/**
 * Normalizes a Village Tract (အုပ်စု) name:
 * - Removes trailing ကျေးရွာအုပ်စု, ကျေးရွာ အုပ်စု, အုပ်စု (with optional spaces)
 * - Appends အုပ်စု with no space (e.g. မန်စပ် -> မန်စပ်အုပ်စု)
 */
export function normalizeVillageTract(raw: string): string {
  const s = sanitizeMyanmarLocationText(raw);
  if (!s) return '';

  const stripped = s.replace(/(?:\s*ကျေးရွာ\s*အုပ်စု|\s*အုပ်စု)+$/u, '').trim();
  if (!stripped) {
    return s.replace(/\s+/g, '');
  }
  return `${stripped}အုပ်စု`;
}

/**
 * Normalizes a Ward (ရပ်ကွက်) name:
 * - Auto-fixes typo ရက်ကွက် -> ရပ်ကွက် first
 * - Numbered wards (e.g., ၈, 8, ရပ်ကွက် ၈, ရပ်ကွက်-၈, ရပ်ကွက်(8), ရက်ကွက် ၈,
 *   (၈) ရပ်ကွက်, ၈ ရပ်ကွက်, အမှတ်(၈)ရပ်ကွက်, အမှတ် ၈ ရပ်ကွက်, ၈-က, ရပ်ကွက် 8-က)
 *   are canonically formatted as `ရပ်ကွက် (၈)` or `ရပ်ကွက် (၈-က)` with Myanmar numerals.
 * - Named wards (e.g., မြို့သစ်, မြို့သစ် ရပ်ကွက်, မြို့သစ် ရက်ကွက်) -> `မြို့သစ်ရပ်ကွက်`.
 */
export function normalizeWard(raw: string): string {
  const sanitized = sanitizeMyanmarLocationText(raw);
  if (!sanitized) return '';

  // Fix common Burmese typo ရက်ကွက် -> ရပ်ကွက်
  const s = sanitized.replace(/ရက်ကွက်/g, 'ရပ်ကွက်');

  // Unwrap optional leading/trailing ward labels and parentheses to detect numbered wards
  let core = s
    .replace(/^ရပ်ကွက်[\s\-:.]*/u, '')
    .replace(/^အမှတ်[\s\-:.]*/u, '')
    .replace(/[\s\-:.]*ရပ်ကွက်$/u, '')
    .trim();

  // Strip surrounding parentheses (supports nested or spaced parens like ( ၈ ))
  while (core.startsWith('(') && core.endsWith(')')) {
    core = core.slice(1, -1).trim();
  }

  // Match numbered ward with optional sub-ward letter (e.g., 8, ၈, 8-က, ၈-က, 8/က, ၈ က)
  const numberedMatch = core.match(
    /^([0-9\u1040-\u1049]+)(?:\s*(?:[-/]\s*|\s+)([\u1000-\u1021]|[A-Za-z]))?$/u
  );
  if (numberedMatch) {
    const numMm = toMyanmarDigits(numberedMatch[1]);
    const sub = numberedMatch[2] ? `-${numberedMatch[2]}` : '';
    return `ရပ်ကွက် (${numMm}${sub})`;
  }

  // Named ward: strip trailing ရပ်ကွက် (with optional space) and append with no space
  const namedBase = s.replace(/(?:\s*ရပ်ကွက်)+$/u, '').trim();
  if (!namedBase) {
    return 'ရပ်ကွက်';
  }
  return `${namedBase}ရပ်ကွက်`;
}

/**
 * Normalizes a Township or District (မြို့နယ် / ခရိုင်) name:
 * - Preserves `...ခရိုင်` (collapsing space before ခရိုင်)
 * - Strips trailing မြို့နယ် or မြို့ and appends မြို့နယ် with no space
 */
export function normalizeTownshipOrDistrict(raw: string): string {
  const s = sanitizeMyanmarLocationText(raw);
  if (!s) return '';

  if (/\s*ခရိုင်$/u.test(s)) {
    return s.replace(/\s+ခရိုင်$/u, 'ခရိုင်');
  }

  const stripped = s.replace(/(?:\s*မြို့နယ်|\s*မြို့)+$/u, '').trim();
  if (!stripped) {
    return s.replace(/\s+/g, '');
  }
  return `${stripped}မြို့နယ်`;
}

/**
 * Dispatches normalization by field type.
 */
export function normalizeLocationByField(field: LocationFieldType, raw: string): string {
  switch (field) {
    case 'ward':
      return normalizeWard(raw);
    case 'village_tract':
      return normalizeVillageTract(raw);
    case 'village':
      return normalizeVillage(raw);
    case 'entry_township':
      return normalizeTownshipOrDistrict(raw);
  }
}
