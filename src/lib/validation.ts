import { FEE_RATES } from '@/constants/reportData';
import { normalizeEthnicityKey } from '@/lib/ethnicityUtils';
import type {
  EthnicityCounts,
  PopulationEntry,
  ReportValidationSummary,
  RowValidationIssue,
  RowValidationResult,
} from '@/types/report';

export function sumEthnicities(ethnicities: EthnicityCounts | null | undefined): number {
  if (!ethnicities) return 0;
  return Object.values(ethnicities).reduce((acc, val) => {
    const n = Number(val);
    return acc + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  }, 0);
}

export function cleanEthnicities(ethnicities: EthnicityCounts | null | undefined): EthnicityCounts {
  const result: EthnicityCounts = {};
  if (!ethnicities) return result;
  for (const [key, val] of Object.entries(ethnicities)) {
    const normalized = normalizeEthnicityKey(key);
    const num = Math.floor(Number(val) || 0);
    if (normalized && num > 0) {
      result[normalized] = (result[normalized] || 0) + num;
    }
  }
  return result;
}

export function isBlankPopulationRow(row: PopulationEntry): boolean {
  const hasLocation = Boolean(
    (row.ward || '').trim() ||
      (row.village_tract || '').trim() ||
      (row.village || '').trim() ||
      (row.remarks || '').trim()
  );
  const hasNumbers =
    (Number(row.households) || 0) > 0 ||
    (Number(row.pop_male) || 0) > 0 ||
    (Number(row.pop_female) || 0) > 0 ||
    (Number(row.u16_male) || 0) > 0 ||
    (Number(row.u16_female) || 0) > 0 ||
    (Number(row.a16_60_male) || 0) > 0 ||
    (Number(row.a16_60_female) || 0) > 0 ||
    (Number(row.o60_male) || 0) > 0 ||
    (Number(row.o60_female) || 0) > 0 ||
    (Number(row.rel_buddhist) || 0) > 0 ||
    (Number(row.rel_christian) || 0) > 0 ||
    (Number(row.rel_islam) || 0) > 0 ||
    (Number(row.rel_hindu) || 0) > 0 ||
    (Number(row.rel_animist) || 0) > 0 ||
    sumEthnicities(row.ethnicities) > 0;

  return !hasLocation && !hasNumbers;
}

export function filterActivePopulationRows(entries: PopulationEntry[]): PopulationEntry[] {
  return entries.filter((row) => !isBlankPopulationRow(row));
}

export interface ForeignerPermitFields {
  foreigner_6m_male?: number;
  foreigner_6m_female?: number;
  foreigner_6m_mmk?: number;
  foreigner_6m_cny?: number;
  foreigner_1y_male?: number;
  foreigner_1y_female?: number;
  foreigner_1y_mmk?: number;
  foreigner_1y_cny?: number;
}

export function summarizeForeignerPermits(input?: ForeignerPermitFields | null) {
  const m6Male = Math.max(0, Math.floor(Number(input?.foreigner_6m_male) || 0));
  const m6Female = Math.max(0, Math.floor(Number(input?.foreigner_6m_female) || 0));
  const m6Total = m6Male + m6Female;
  const m6Mmk = Math.max(0, Math.floor(Number(input?.foreigner_6m_mmk) || 0));
  const m6Cny = Math.max(0, Math.floor(Number(input?.foreigner_6m_cny) || 0));

  const y1Male = Math.max(0, Math.floor(Number(input?.foreigner_1y_male) || 0));
  const y1Female = Math.max(0, Math.floor(Number(input?.foreigner_1y_female) || 0));
  const y1Total = y1Male + y1Female;
  const y1Mmk = Math.max(0, Math.floor(Number(input?.foreigner_1y_mmk) || 0));
  const y1Cny = Math.max(0, Math.floor(Number(input?.foreigner_1y_cny) || 0));

  return {
    foreigner_6m_male: m6Male,
    foreigner_6m_female: m6Female,
    foreigner_6m_total: m6Total,
    foreigner_6m_mmk: m6Mmk,
    foreigner_6m_cny: m6Cny,
    foreigner_1y_male: y1Male,
    foreigner_1y_female: y1Female,
    foreigner_1y_total: y1Total,
    foreigner_1y_mmk: y1Mmk,
    foreigner_1y_cny: y1Cny,
    foreigner_male_total: m6Male + y1Male,
    foreigner_female_total: m6Female + y1Female,
    foreigner_total: m6Total + y1Total,
    foreigner_total_mmk: m6Mmk + y1Mmk,
    foreigner_total_cny: m6Cny + y1Cny,
  };
}

export function hasAnyReportActivity(input: {
  entries: PopulationEntry[];
  sc_male: number;
  sc_female: number;
  hh_bag_qty: number;
  sc_bag_qty: number;
  foreigner_6m_male?: number;
  foreigner_6m_female?: number;
  foreigner_1y_male?: number;
  foreigner_1y_female?: number;
}): boolean {
  const activeRows = filterActivePopulationRows(input.entries);
  return (
    activeRows.length > 0 ||
    (Number(input.sc_male) || 0) > 0 ||
    (Number(input.sc_female) || 0) > 0 ||
    (Number(input.hh_bag_qty) || 0) > 0 ||
    (Number(input.sc_bag_qty) || 0) > 0 ||
    (Number(input.foreigner_6m_male) || 0) > 0 ||
    (Number(input.foreigner_6m_female) || 0) > 0 ||
    (Number(input.foreigner_1y_male) || 0) > 0 ||
    (Number(input.foreigner_1y_female) || 0) > 0
  );
}

export function validatePopulationRow(row: PopulationEntry): RowValidationResult {
  const popMale = Number(row.pop_male) || 0;
  const popFemale = Number(row.pop_female) || 0;
  const popTotal = popMale + popFemale;

  const u16Male = Number(row.u16_male) || 0;
  const u16Female = Number(row.u16_female) || 0;
  const a1660Male = Number(row.a16_60_male) || 0;
  const a1660Female = Number(row.a16_60_female) || 0;
  const o60Male = Number(row.o60_male) || 0;
  const o60Female = Number(row.o60_female) || 0;

  const ageMaleSum = u16Male + a1660Male + o60Male;
  const ageFemaleSum = u16Female + a1660Female + o60Female;
  const ageTotalSum = ageMaleSum + ageFemaleSum;

  const religionSum =
    (Number(row.rel_buddhist) || 0) +
    (Number(row.rel_christian) || 0) +
    (Number(row.rel_islam) || 0) +
    (Number(row.rel_hindu) || 0) +
    (Number(row.rel_animist) || 0);

  const ethnicitySum = sumEthnicities(row.ethnicities);

  const issues: RowValidationIssue[] = [];

  if (popMale !== ageMaleSum) {
    const diff = ageMaleSum - popMale;
    issues.push({
      code: 'age_male',
      message: `ကျား အသက်အုပ်စုပေါင်း ${Math.abs(diff)} ဦး ${diff > 0 ? 'ပိုနေသည်' : 'လိုနေသည်'} (လူဦးရေ ကျား: ${popMale}, အသက်အုပ်စု ကျား: ${ageMaleSum})`,
      expected: popMale,
      actual: ageMaleSum,
      diff,
    });
  }

  if (popFemale !== ageFemaleSum) {
    const diff = ageFemaleSum - popFemale;
    issues.push({
      code: 'age_female',
      message: `မ အသက်အုပ်စုပေါင်း ${Math.abs(diff)} ဦး ${diff > 0 ? 'ပိုနေသည်' : 'လိုနေသည်'} (လူဦးရေ မ: ${popFemale}, အသက်အုပ်စု မ: ${ageFemaleSum})`,
      expected: popFemale,
      actual: ageFemaleSum,
      diff,
    });
  }

  if (popTotal !== ageTotalSum) {
    const diff = ageTotalSum - popTotal;
    issues.push({
      code: 'age_total',
      message: `အသက်အုပ်စု စုစုပေါင်း ${Math.abs(diff)} ဦး ကွာဟနေသည်`,
      expected: popTotal,
      actual: ageTotalSum,
      diff,
    });
  }

  if (popTotal !== religionSum) {
    const diff = religionSum - popTotal;
    issues.push({
      code: 'religion_total',
      message: `ဘာသာပေါင်း ${Math.abs(diff)} ဦး ကွာဟနေသည် (လူဦးရေ: ${popTotal}, ဘာသာပေါင်း: ${religionSum})`,
      expected: popTotal,
      actual: religionSum,
      diff,
    });
  }

  if (popTotal !== ethnicitySum) {
    const diff = ethnicitySum - popTotal;
    issues.push({
      code: 'ethnicity_total',
      message: `လူမျိုးပေါင်း ${Math.abs(diff)} ဦး ကွာဟနေသည် (လူဦးရေ: ${popTotal}, လူမျိုးပေါင်း: ${ethnicitySum})`,
      expected: popTotal,
      actual: ethnicitySum,
      diff,
    });
  }

  return {
    isValid: issues.length === 0,
    popTotal,
    ageMaleSum,
    ageFemaleSum,
    ageTotalSum,
    religionSum,
    ethnicitySum,
    issues,
  };
}

export function validateReportEntries(entries: PopulationEntry[]): ReportValidationSummary {
  const rowResults = entries.map(validatePopulationRow);
  const errorRowCount = rowResults.filter((r) => !r.isValid).length;
  const totalIssues = rowResults.reduce((acc, r) => acc + r.issues.length, 0);

  return {
    isValid: errorRowCount === 0,
    rowResults,
    errorRowCount,
    totalIssues,
  };
}

export function calculateSection3Fees(input: {
  households_completed: number;
  sc_male: number;
  sc_female: number;
  hh_bag_qty: number;
  sc_bag_qty: number;
  rate_hh?: number;
  rate_sc?: number;
  rate_hh_bag?: number;
  rate_sc_bag?: number;
}) {
  const rate_hh = Math.max(0, Math.floor(Number(input.rate_hh ?? FEE_RATES.HOUSEHOLD_MMK)));
  const rate_sc = Math.max(0, Math.floor(Number(input.rate_sc ?? FEE_RATES.SMART_CARD_MMK)));
  const rate_hh_bag = Math.max(0, Math.floor(Number(input.rate_hh_bag ?? FEE_RATES.HH_BAG_MMK)));
  const rate_sc_bag = Math.max(0, Math.floor(Number(input.rate_sc_bag ?? FEE_RATES.SC_BAG_MMK)));

  const households_completed = Math.max(0, Math.floor(Number(input.households_completed) || 0));
  const sc_male = Math.max(0, Math.floor(Number(input.sc_male) || 0));
  const sc_female = Math.max(0, Math.floor(Number(input.sc_female) || 0));
  const hh_bag_qty = Math.max(0, Math.floor(Number(input.hh_bag_qty) || 0));
  const sc_bag_qty = Math.max(0, Math.floor(Number(input.sc_bag_qty) || 0));

  const household_fee = households_completed * rate_hh;
  const sc_total = sc_male + sc_female;
  const sc_fee = sc_total * rate_sc;
  const hh_bag_fee = hh_bag_qty * rate_hh_bag;
  const sc_bag_fee = sc_bag_qty * rate_sc_bag;
  const grand_total_fee = household_fee + sc_fee + hh_bag_fee + sc_bag_fee;

  return {
    rate_hh,
    rate_sc,
    rate_hh_bag,
    rate_sc_bag,
    households_completed,
    household_fee,
    sc_male,
    sc_female,
    sc_total,
    sc_fee,
    hh_bag_qty,
    hh_bag_fee,
    sc_bag_qty,
    sc_bag_fee,
    grand_total_fee,
  };
}

export function createEmptyPopulationEntry(
  rowOrder: number,
  defaultEntryTownship = ''
): PopulationEntry {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  return {
    clientKey: `row-${randomPart}`,
    row_order: rowOrder,
    entry_township: defaultEntryTownship,
    ward: '',
    village_tract: '',
    village: '',
    households: 0,
    pop_male: 0,
    pop_female: 0,
    pop_total: 0,
    u16_male: 0,
    u16_female: 0,
    a16_60_male: 0,
    a16_60_female: 0,
    o60_male: 0,
    o60_female: 0,
    rel_buddhist: 0,
    rel_christian: 0,
    rel_islam: 0,
    rel_hindu: 0,
    rel_animist: 0,
    ethnicities: {},
    remarks: '',
  };
}

export function sumPopulationEntries(entries: PopulationEntry[]) {
  const totals = {
    households: 0,
    pop_male: 0,
    pop_female: 0,
    pop_total: 0,
    u16_male: 0,
    u16_female: 0,
    a16_60_male: 0,
    a16_60_female: 0,
    o60_male: 0,
    o60_female: 0,
    rel_buddhist: 0,
    rel_christian: 0,
    rel_islam: 0,
    rel_hindu: 0,
    rel_animist: 0,
    ethnicities: {} as EthnicityCounts,
  };

  for (const e of entries) {
    const pm = Number(e.pop_male) || 0;
    const pf = Number(e.pop_female) || 0;
    totals.households += Number(e.households) || 0;
    totals.pop_male += pm;
    totals.pop_female += pf;
    totals.pop_total += pm + pf;
    totals.u16_male += Number(e.u16_male) || 0;
    totals.u16_female += Number(e.u16_female) || 0;
    totals.a16_60_male += Number(e.a16_60_male) || 0;
    totals.a16_60_female += Number(e.a16_60_female) || 0;
    totals.o60_male += Number(e.o60_male) || 0;
    totals.o60_female += Number(e.o60_female) || 0;
    totals.rel_buddhist += Number(e.rel_buddhist) || 0;
    totals.rel_christian += Number(e.rel_christian) || 0;
    totals.rel_islam += Number(e.rel_islam) || 0;
    totals.rel_hindu += Number(e.rel_hindu) || 0;
    totals.rel_animist += Number(e.rel_animist) || 0;

    if (e.ethnicities) {
      for (const [eth, count] of Object.entries(e.ethnicities)) {
        const key = normalizeEthnicityKey(eth);
        const val = Number(count) || 0;
        if (key && val > 0) {
          totals.ethnicities[key] = (totals.ethnicities[key] || 0) + val;
        }
      }
    }
  }

  return totals;
}
