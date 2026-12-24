export const YANGON_TZ = 'Asia/Yangon';

function toDateObj(input?: Date | string | number): Date {
  if (input === undefined) return new Date();
  return input instanceof Date ? input : new Date(input);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Returns YYYY-MM-DD in Asia/Yangon (UTC+06:30).
 * Never uses toISOString().slice(0, 10) which drifts between 00:00–06:29 MMT.
 */
export function getYangonDateString(input?: Date | string | number): string {
  const date = toDateObj(input);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: YANGON_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Returns HH:MM:SS (24-hour) in Asia/Yangon (UTC+06:30).
 */
export function getYangonTimeString(input?: Date | string | number): string {
  const date = toDateObj(input);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: YANGON_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return formatter.format(date);
}

/**
 * Formats an instant as "DD.MM.YYYY HH:MM:SS (MMT)" in Asia/Yangon.
 */
export function formatYangonDateTime(input: Date | string | number): string {
  const ymd = getYangonDateString(input);
  const hms = getYangonTimeString(input);
  return `${formatDisplayDateDDMMYYYY(ymd)} ${hms} (MMT)`;
}

/**
 * Shortcut for today's YYYY-MM-DD in Asia/Yangon.
 */
export function getTodayYangon(): string {
  return getYangonDateString(new Date());
}

/**
 * Pure string formatter: "2026-12-24" -> "24.12.2026" (zero timezone drift).
 */
export function formatDisplayDateDDMMYYYY(ymd: string): string {
  if (!ymd) return '';
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

/**
 * Pure calendar days-in-month using UTC integer math (never local TZ).
 */
export function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

/**
 * Pure calendar day arithmetic on YYYY-MM-DD using Date.UTC only.
 */
export function addDaysYMD(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getMonthRangeYMD(year: number, month1To12: number): { from: string; to: string } {
  const lastDay = getDaysInMonth(year, month1To12);
  return {
    from: `${year}-${pad2(month1To12)}-01`,
    to: `${year}-${pad2(month1To12)}-${pad2(lastDay)}`,
  };
}

export function getQuarterRangeYMD(year: number, quarter1To4: number): { from: string; to: string } {
  const startMonth = (quarter1To4 - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const lastDay = getDaysInMonth(year, endMonth);
  return {
    from: `${year}-${pad2(startMonth)}-01`,
    to: `${year}-${pad2(endMonth)}-${pad2(lastDay)}`,
  };
}

export function getSemiAnnualRangeYMD(year: number, half: 1 | 2): { from: string; to: string } {
  const startMonth = half === 1 ? 1 : 7;
  const endMonth = half === 1 ? 6 : 12;
  const lastDay = getDaysInMonth(year, endMonth);
  return {
    from: `${year}-${pad2(startMonth)}-01`,
    to: `${year}-${pad2(endMonth)}-${pad2(lastDay)}`,
  };
}

export function getYearRangeYMD(year: number): { from: string; to: string } {
  return {
    from: `${year}-01-01`,
    to: `${year}-12-31`,
  };
}

export function isFutureYangonDate(ymd: string, now?: Date): boolean {
  return ymd > getYangonDateString(now);
}

export function isPastYangonDate(ymd: string, now?: Date): boolean {
  return ymd < getYangonDateString(now);
}

/**
 * Returns true if the submission instant's calendar date in Asia/Yangon
 * is strictly greater than reportDateYMD.
 */
export function isLateSubmission(
  reportDateYMD: string,
  submittedAtIso: Date | string | number | null | undefined
): boolean {
  if (!submittedAtIso) return false;
  const submittedYangonDate = getYangonDateString(submittedAtIso);
  return submittedYangonDate > reportDateYMD;
}
