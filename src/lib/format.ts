import {
  formatDisplayDateDDMMYYYY,
  getDaysInMonth as getDaysInMonthUtc,
  getTodayYangon,
  getYangonTimeString,
} from '@/lib/yangonDate';

export function formatNumber(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-US');
}

export function formatMmk(value: number | null | undefined): string {
  return `${formatNumber(value)} ကျပ်`;
}

export function formatDateDDMMYYYY(isoDate: string): string {
  return formatDisplayDateDDMMYYYY(isoDate);
}

/**
 * Returns today's date in Myanmar Time (Asia/Yangon, UTC+06:30) as YYYY-MM-DD.
 */
export function getTodayIsoDate(): string {
  return getTodayYangon();
}

export function getMonthStartIsoDate(refDate?: string): string {
  const base = refDate ? refDate.slice(0, 7) : getTodayYangon().slice(0, 7);
  return `${base}-01`;
}

export function getDaysInMonth(year: number, month1To12: number): number {
  return getDaysInMonthUtc(year, month1To12);
}

export function formatTimeHHMMSS(date?: Date): string {
  return getYangonTimeString(date);
}

export function sanitizeInt(raw: string | number): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return 0;
    return Math.floor(raw);
  }
  const cleaned = raw.replace(/[^0-9]/g, '');
  if (!cleaned) return 0;
  const parsed = parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function getLocationLabel(entry: {
  entry_township?: string;
  ward?: string;
  village_tract?: string;
  village?: string;
}): string {
  const subParts = [entry.ward, entry.village_tract, entry.village]
    .map((p) => (p || '').trim())
    .filter(Boolean);
  const ts = (entry.entry_township || '').trim();
  if (subParts.length > 0) {
    return ts ? `${ts} — ${subParts.join(' / ')}` : subParts.join(' / ');
  }
  return ts || 'တည်နေရာမဖြည့်ရသေး';
}
