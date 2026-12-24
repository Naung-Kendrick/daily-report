const MYANMAR_DIGITS = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'] as const;

/**
 * Converts Myanmar Unicode digits (၀-၉, U+1040..U+1049) to ASCII digits (0-9)
 * and strips commas, spaces, and any non-digit characters.
 * Example: "၁၂,၃၄၅" -> "12345", "1,250" -> "1250"
 */
export function normalizeMyanmarDigits(raw: string): string {
  if (!raw) return '';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 0x1040 && code <= 0x1049) {
      out += String(code - 0x1040);
    } else if (code >= 0x30 && code <= 0x39) {
      out += raw[i];
    }
  }
  return out;
}

/**
 * Parses a raw string containing English or Myanmar digits (and optional commas)
 * into a non-negative integer. Returns 0 for empty or invalid input.
 */
export function parseMyanmarInt(raw: string): number {
  const normalized = normalizeMyanmarDigits(raw);
  if (!normalized) return 0;
  const parsed = Number.parseInt(normalized, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

/**
 * Converts ASCII digits ('0'-'9') in a string or number to Myanmar digits ('၀'-'၉').
 * Example: "720,000" -> "၇၂၀,၀၀၀"
 */
export function toMyanmarDigits(input: string | number): string {
  const str = String(input ?? '');
  return str.replace(/[0-9]/g, (d) => MYANMAR_DIGITS[Number(d)] ?? d);
}

/**
 * Formats a number with thousand separators and optionally converts digits to Myanmar.
 */
export function formatNumberByScript(value: number, useMyanmarDigits = true): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat('en-US').format(safe);
  return useMyanmarDigits ? toMyanmarDigits(formatted) : formatted;
}
