import { getTownshipSlug } from '@/constants/reportData';
import type { HqPeriodType } from '@/types/report';

export type ExportExt = 'xlsx' | 'pdf';

function sanitizeDate(isoDate: string): string {
  return (isoDate || '').replace(/[^0-9-]/g, '').slice(0, 10) || '0000-00-00';
}

function sanitizeSlug(slugOrName: string): string {
  const mapped = getTownshipSlug(slugOrName);
  const candidate = mapped !== 'Township' ? mapped : slugOrName;
  const cleaned = candidate.replace(/[^A-Za-z0-9_-]/g, '');
  return cleaned || 'Township';
}

/**
 * Township Daily Report filename:
 * DR_{YYYY-MM-DD}_{TownshipSlug}.{xlsx|pdf}
 */
export function buildTownshipReportFilename(
  reportDate: string,
  townshipSlugOrName: string,
  ext: ExportExt
): string {
  const datePart = sanitizeDate(reportDate);
  const slugPart = sanitizeSlug(townshipSlugOrName);
  return `DR_${datePart}_${slugPart}.${ext}`;
}

/**
 * HQ Single-Day Consolidated filename:
 * HQ_Daily_{YYYY-MM-DD}_All7Townships.{xlsx|pdf}
 */
export function buildHqDailyFilename(reportDate: string, ext: ExportExt): string {
  const datePart = sanitizeDate(reportDate);
  return `HQ_Daily_${datePart}_All7Townships.${ext}`;
}

const PERIOD_PREFIX: Record<HqPeriodType, string> = {
  daily: 'HQ_Daily',
  monthly: 'HQ_Monthly',
  quarterly: 'HQ_Quarterly',
  semiannual: 'HQ_SemiAnnual',
  annual: 'HQ_Annual',
  custom: 'HQ_Custom',
};

/**
 * HQ Period Consolidated filename:
 * - Daily: HQ_Daily_{YYYY-MM-DD}_All7Townships.{xlsx|pdf}
 * - Monthly: HQ_Monthly_{from}_to_{to}.{xlsx|pdf}
 * - Quarterly: HQ_Quarterly_{from}_to_{to}.{xlsx|pdf}
 * - Semi-Annual: HQ_SemiAnnual_{from}_to_{to}.{xlsx|pdf}
 * - Annual: HQ_Annual_{from}_to_{to}.{xlsx|pdf}
 * - Custom: HQ_Custom_{from}_to_{to}.{xlsx|pdf}
 */
export function buildHqPeriodFilename(
  periodType: HqPeriodType,
  fromDate: string,
  toDate: string,
  ext: ExportExt,
  detailed = false
): string {
  const fromPart = sanitizeDate(fromDate);
  const toPart = sanitizeDate(toDate);
  const suffix = detailed ? '_Full' : '';
  if (periodType === 'daily' || fromPart === toPart) {
    return `HQ_Daily_${fromPart}_All7Townships${suffix}.${ext}`;
  }
  const prefix = PERIOD_PREFIX[periodType] || 'HQ_Custom';
  return `${prefix}_${fromPart}_to_${toPart}${suffix}.${ext}`;
}

/**
 * HQ Missing Submission Log filename:
 * HQ_MissingLog_{Year}_{MonthOrAll}.xlsx
 */
export function buildMissingLogFilename(year: number, monthOrAll: string): string {
  const cleanMonth = monthOrAll.replace(/[^A-Za-z0-9_-]/g, '') || 'All';
  return `HQ_MissingLog_${year}_${cleanMonth}.xlsx`;
}

export type TownshipPeriodType =
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'annual'
  | 'custom';

const TS_PERIOD_TOKEN: Record<TownshipPeriodType, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  semiannual: 'SemiAnnual',
  annual: 'Annual',
  custom: 'Custom',
};

/**
 * Township Period Summary filename:
 * - Monthly: TS_Monthly_{YYYY-MM}_{TownshipSlug}.{xlsx|pdf}
 * - Others:  TS_{Period}_{YYYY-MM-DD}_to_{YYYY-MM-DD}_{TownshipSlug}.{xlsx|pdf}
 */
export function buildTownshipPeriodFilename(
  periodType: TownshipPeriodType,
  fromDate: string,
  toDate: string,
  townshipSlugOrName: string,
  ext: ExportExt,
  detailed = false
): string {
  const fromPart = sanitizeDate(fromDate);
  const toPart = sanitizeDate(toDate);
  const slugPart = sanitizeSlug(townshipSlugOrName);
  const suffix = detailed ? '_Full' : '';
  if (periodType === 'monthly') {
    const ym = fromPart.slice(0, 7);
    return `TS_Monthly_${ym}_${slugPart}${suffix}.${ext}`;
  }
  const periodToken = TS_PERIOD_TOKEN[periodType] || 'Custom';
  return `TS_${periodToken}_${fromPart}_to_${toPart}_${slugPart}${suffix}.${ext}`;
}

export type ExecutivePeriodType = 'daily' | 'monthly' | 'quarterly' | 'annual';

const EXEC_PERIOD_TOKEN: Record<ExecutivePeriodType, string> = {
  daily: 'Daily',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Annual',
};

/**
 * Executive Viewer Briefing PDF filename:
 * - Daily:  Exec_Brief_{YYYY-MM-DD}.pdf
 * - Period: Exec_Brief_{Period}_{YYYY-MM-DD}_to_{YYYY-MM-DD}.pdf
 */
export function buildExecutiveBriefFilename(
  periodType: ExecutivePeriodType,
  fromDate: string,
  toDate: string
): string {
  const fromPart = sanitizeDate(fromDate);
  const toPart = sanitizeDate(toDate);
  if (periodType === 'daily' || fromPart === toPart) {
    return `Exec_Brief_${fromPart}.pdf`;
  }
  const token = EXEC_PERIOD_TOKEN[periodType] || 'Period';
  return `Exec_Brief_${token}_${fromPart}_to_${toPart}.pdf`;
}
