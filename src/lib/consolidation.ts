import { getTownshipSlug, OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import { buildMergedEthnicityList, normalizeEthnicityKey } from '@/lib/ethnicityUtils';
import {
  calculateSection3Fees,
  sumPopulationEntries,
  validateReportEntries,
} from '@/lib/validation';
import type {
  DailyReportWithEntries,
  EthnicityCounts,
  ReportStatus,
  TownshipConsolidatedRow,
} from '@/types/report';

export interface HqConsolidationResult {
  townshipRows: TownshipConsolidatedRow[];
  grandTotals: {
    submittedTownshipCount: number;
    approvedTownshipCount: number;
    returnedTownshipCount: number;
    draftTownshipCount: number;
    totalReportsCount: number;
    entry_count: number;
    households: number;
    pop_male: number;
    pop_female: number;
    pop_total: number;
    u16_male: number;
    u16_female: number;
    a16_60_male: number;
    a16_60_female: number;
    o60_male: number;
    o60_female: number;
    rel_buddhist: number;
    rel_christian: number;
    rel_islam: number;
    rel_hindu: number;
    rel_animist: number;
    ethnicities: EthnicityCounts;
    households_completed: number;
    household_fee: number;
    sc_male: number;
    sc_female: number;
    sc_total: number;
    sc_fee: number;
    hh_bag_qty: number;
    hh_bag_fee: number;
    sc_bag_qty: number;
    sc_bag_fee: number;
    grand_total_fee: number;
    foreigner_6m_male: number;
    foreigner_6m_female: number;
    foreigner_6m_total: number;
    foreigner_6m_mmk: number;
    foreigner_6m_cny: number;
    foreigner_1y_male: number;
    foreigner_1y_female: number;
    foreigner_1y_total: number;
    foreigner_1y_mmk: number;
    foreigner_1y_cny: number;
    foreigner_total: number;
    foreigner_total_mmk: number;
    foreigner_total_cny: number;
    allValid: boolean;
  };
  allEthnicitiesOrder: string[];
  nonZeroEthnicities: string[];
}

export function buildHqConsolidation(reports: DailyReportWithEntries[]): HqConsolidationResult {
  const byTownship = new Map<string, DailyReportWithEntries[]>();
  for (const township of OFFICIAL_TOWNSHIPS) {
    byTownship.set(township, []);
  }
  for (const report of reports) {
    const list = byTownship.get(report.township_name) || [];
    list.push(report);
    byTownship.set(report.township_name, list);
  }

  const observedEthnicities = new Set<string>();
  const grandEthnicities: EthnicityCounts = {};

  const townshipRows: TownshipConsolidatedRow[] = OFFICIAL_TOWNSHIPS.map((township) => {
    const tReports = byTownship.get(township) || [];
    const allEntries = tReports.flatMap((r) => r.population_entries || []);
    const popSums = sumPopulationEntries(allEntries);
    const validation = validateReportEntries(allEntries);

    const scMale = tReports.reduce((s, r) => s + (Number(r.sc_male) || 0), 0);
    const scFemale = tReports.reduce((s, r) => s + (Number(r.sc_female) || 0), 0);
    const hhBagQty = tReports.reduce((s, r) => s + (Number(r.hh_bag_qty) || 0), 0);
    const scBagQty = tReports.reduce((s, r) => s + (Number(r.sc_bag_qty) || 0), 0);
    const hhCompleted = tReports.reduce(
      (s, r) => s + (Number(r.households_completed) || 0),
      0
    );
    const foreigner_6m_male = tReports.reduce((s, r) => s + (Number(r.foreigner_6m_male) || 0), 0);
    const foreigner_6m_female = tReports.reduce((s, r) => s + (Number(r.foreigner_6m_female) || 0), 0);
    const foreigner_6m_mmk = tReports.reduce((s, r) => s + (Number(r.foreigner_6m_mmk) || 0), 0);
    const foreigner_6m_cny = tReports.reduce((s, r) => s + (Number(r.foreigner_6m_cny) || 0), 0);
    const foreigner_1y_male = tReports.reduce((s, r) => s + (Number(r.foreigner_1y_male) || 0), 0);
    const foreigner_1y_female = tReports.reduce((s, r) => s + (Number(r.foreigner_1y_female) || 0), 0);
    const foreigner_1y_mmk = tReports.reduce((s, r) => s + (Number(r.foreigner_1y_mmk) || 0), 0);
    const foreigner_1y_cny = tReports.reduce((s, r) => s + (Number(r.foreigner_1y_cny) || 0), 0);
    const foreigner_6m_total = foreigner_6m_male + foreigner_6m_female;
    const foreigner_1y_total = foreigner_1y_male + foreigner_1y_female;
    const foreigner_total = foreigner_6m_total + foreigner_1y_total;
    const foreigner_total_mmk = foreigner_6m_mmk + foreigner_1y_mmk;
    const foreigner_total_cny = foreigner_6m_cny + foreigner_1y_cny;

    // Sum per-report snapshot fees so historical rate changes stay 100% accurate
    const household_fee = tReports.reduce((s, r) => {
      const f = calculateSection3Fees({
        households_completed: r.households_completed,
        sc_male: r.sc_male,
        sc_female: r.sc_female,
        hh_bag_qty: r.hh_bag_qty,
        sc_bag_qty: r.sc_bag_qty,
        rate_hh: r.rate_hh,
        rate_sc: r.rate_sc,
        rate_hh_bag: r.rate_hh_bag,
        rate_sc_bag: r.rate_sc_bag,
      });
      return s + (Number(r.household_fee) || f.household_fee);
    }, 0);
    const sc_fee = tReports.reduce((s, r) => {
      const f = calculateSection3Fees({
        households_completed: r.households_completed,
        sc_male: r.sc_male,
        sc_female: r.sc_female,
        hh_bag_qty: r.hh_bag_qty,
        sc_bag_qty: r.sc_bag_qty,
        rate_hh: r.rate_hh,
        rate_sc: r.rate_sc,
        rate_hh_bag: r.rate_hh_bag,
        rate_sc_bag: r.rate_sc_bag,
      });
      return s + (Number(r.sc_fee) || f.sc_fee);
    }, 0);
    const hh_bag_fee = tReports.reduce((s, r) => {
      const f = calculateSection3Fees({
        households_completed: r.households_completed,
        sc_male: r.sc_male,
        sc_female: r.sc_female,
        hh_bag_qty: r.hh_bag_qty,
        sc_bag_qty: r.sc_bag_qty,
        rate_hh: r.rate_hh,
        rate_sc: r.rate_sc,
        rate_hh_bag: r.rate_hh_bag,
        rate_sc_bag: r.rate_sc_bag,
      });
      return s + (Number(r.hh_bag_fee) || f.hh_bag_fee);
    }, 0);
    const sc_bag_fee = tReports.reduce((s, r) => {
      const f = calculateSection3Fees({
        households_completed: r.households_completed,
        sc_male: r.sc_male,
        sc_female: r.sc_female,
        hh_bag_qty: r.hh_bag_qty,
        sc_bag_qty: r.sc_bag_qty,
        rate_hh: r.rate_hh,
        rate_sc: r.rate_sc,
        rate_hh_bag: r.rate_hh_bag,
        rate_sc_bag: r.rate_sc_bag,
      });
      return s + (Number(r.sc_bag_fee) || f.sc_bag_fee);
    }, 0);

    const fees = {
      households_completed: hhCompleted || popSums.households,
      household_fee,
      sc_male: scMale,
      sc_female: scFemale,
      sc_total: scMale + scFemale,
      sc_fee,
      hh_bag_qty: hhBagQty,
      hh_bag_fee,
      sc_bag_qty: scBagQty,
      sc_bag_fee,
      grand_total_fee: household_fee + sc_fee + hh_bag_fee + sc_bag_fee,
    };

    const late_count = tReports.filter((r) => r.is_late).length;
    const has_late = late_count > 0;
    const zero_report_count = tReports.filter((r) => Boolean(r.is_zero_report)).length;
    const has_zero_report = zero_report_count > 0;

    const statuses = tReports.map((r) => r.status);
    let latest_status: ReportStatus | 'pending' = 'pending';
    if (tReports.length > 0) {
      if (statuses.every((s) => s === 'approved')) {
        latest_status = 'approved';
      } else if (statuses.some((s) => s === 'returned')) {
        latest_status = 'returned';
      } else if (statuses.some((s) => s === 'submitted' || s === 'approved')) {
        latest_status = 'submitted';
      } else {
        latest_status = 'draft';
      }
    }

    for (const [rawEth, count] of Object.entries(popSums.ethnicities)) {
      const eth = normalizeEthnicityKey(rawEth);
      if (eth && count > 0) {
        grandEthnicities[eth] = (grandEthnicities[eth] || 0) + count;
        observedEthnicities.add(eth);
      }
    }

    const remarksJoined = tReports
      .map((r) => (r.remarks || '').trim())
      .filter(Boolean)
      .join(' | ');

    const hqNoteJoined = tReports
      .map((r) => (r.hq_note || '').trim())
      .filter(Boolean)
      .join(' | ');

    return {
      township_name: township,
      township_slug: getTownshipSlug(township),
      report_ids: tReports.map((r) => r.id),
      report_count: tReports.length,
      latest_status,
      statuses,
      has_late,
      late_count,
      has_zero_report,
      zero_report_count,
      hq_note: hqNoteJoined,
      entry_count: allEntries.length,
      households: popSums.households,
      pop_male: popSums.pop_male,
      pop_female: popSums.pop_female,
      pop_total: popSums.pop_total,
      u16_male: popSums.u16_male,
      u16_female: popSums.u16_female,
      a16_60_male: popSums.a16_60_male,
      a16_60_female: popSums.a16_60_female,
      o60_male: popSums.o60_male,
      o60_female: popSums.o60_female,
      rel_buddhist: popSums.rel_buddhist,
      rel_christian: popSums.rel_christian,
      rel_islam: popSums.rel_islam,
      rel_hindu: popSums.rel_hindu,
      rel_animist: popSums.rel_animist,
      ethnicities: popSums.ethnicities,
      households_completed: fees.households_completed,
      household_fee: fees.household_fee,
      sc_male: fees.sc_male,
      sc_female: fees.sc_female,
      sc_total: fees.sc_total,
      sc_fee: fees.sc_fee,
      hh_bag_qty: fees.hh_bag_qty,
      hh_bag_fee: fees.hh_bag_fee,
      sc_bag_qty: fees.sc_bag_qty,
      sc_bag_fee: fees.sc_bag_fee,
      grand_total_fee: fees.grand_total_fee,
      foreigner_6m_male,
      foreigner_6m_female,
      foreigner_6m_total,
      foreigner_6m_mmk,
      foreigner_6m_cny,
      foreigner_1y_male,
      foreigner_1y_female,
      foreigner_1y_total,
      foreigner_1y_mmk,
      foreigner_1y_cny,
      foreigner_total,
      foreigner_total_mmk,
      foreigner_total_cny,
      isValid: validation.isValid,
      errorCount: validation.errorRowCount,
      remarks: remarksJoined,
    };
  });

  const allEthnicitiesOrder = buildMergedEthnicityList(Array.from(observedEthnicities));

  const nonZeroEthnicities = allEthnicitiesOrder.filter(
    (eth) => (grandEthnicities[eth] || 0) > 0
  );

  const submittedTownshipCount = townshipRows.filter(
    (r) => r.latest_status === 'submitted' || r.latest_status === 'approved'
  ).length;
  const approvedTownshipCount = townshipRows.filter(
    (r) => r.latest_status === 'approved'
  ).length;
  const returnedTownshipCount = townshipRows.filter(
    (r) => r.latest_status === 'returned'
  ).length;
  const draftTownshipCount = townshipRows.filter(
    (r) => r.latest_status === 'draft'
  ).length;

  const grandTotals = {
    submittedTownshipCount,
    approvedTownshipCount,
    returnedTownshipCount,
    draftTownshipCount,
    totalReportsCount: reports.length,
    entry_count: townshipRows.reduce((s, r) => s + r.entry_count, 0),
    households: townshipRows.reduce((s, r) => s + r.households, 0),
    pop_male: townshipRows.reduce((s, r) => s + r.pop_male, 0),
    pop_female: townshipRows.reduce((s, r) => s + r.pop_female, 0),
    pop_total: townshipRows.reduce((s, r) => s + r.pop_total, 0),
    u16_male: townshipRows.reduce((s, r) => s + r.u16_male, 0),
    u16_female: townshipRows.reduce((s, r) => s + r.u16_female, 0),
    a16_60_male: townshipRows.reduce((s, r) => s + r.a16_60_male, 0),
    a16_60_female: townshipRows.reduce((s, r) => s + r.a16_60_female, 0),
    o60_male: townshipRows.reduce((s, r) => s + r.o60_male, 0),
    o60_female: townshipRows.reduce((s, r) => s + r.o60_female, 0),
    rel_buddhist: townshipRows.reduce((s, r) => s + r.rel_buddhist, 0),
    rel_christian: townshipRows.reduce((s, r) => s + r.rel_christian, 0),
    rel_islam: townshipRows.reduce((s, r) => s + r.rel_islam, 0),
    rel_hindu: townshipRows.reduce((s, r) => s + r.rel_hindu, 0),
    rel_animist: townshipRows.reduce((s, r) => s + r.rel_animist, 0),
    ethnicities: grandEthnicities,
    households_completed: townshipRows.reduce((s, r) => s + r.households_completed, 0),
    household_fee: townshipRows.reduce((s, r) => s + r.household_fee, 0),
    sc_male: townshipRows.reduce((s, r) => s + r.sc_male, 0),
    sc_female: townshipRows.reduce((s, r) => s + r.sc_female, 0),
    sc_total: townshipRows.reduce((s, r) => s + r.sc_total, 0),
    sc_fee: townshipRows.reduce((s, r) => s + r.sc_fee, 0),
    hh_bag_qty: townshipRows.reduce((s, r) => s + r.hh_bag_qty, 0),
    hh_bag_fee: townshipRows.reduce((s, r) => s + r.hh_bag_fee, 0),
    sc_bag_qty: townshipRows.reduce((s, r) => s + r.sc_bag_qty, 0),
    sc_bag_fee: townshipRows.reduce((s, r) => s + r.sc_bag_fee, 0),
    grand_total_fee: townshipRows.reduce((s, r) => s + r.grand_total_fee, 0),
    foreigner_6m_male: townshipRows.reduce((s, r) => s + r.foreigner_6m_male, 0),
    foreigner_6m_female: townshipRows.reduce((s, r) => s + r.foreigner_6m_female, 0),
    foreigner_6m_total: townshipRows.reduce((s, r) => s + r.foreigner_6m_total, 0),
    foreigner_6m_mmk: townshipRows.reduce((s, r) => s + r.foreigner_6m_mmk, 0),
    foreigner_6m_cny: townshipRows.reduce((s, r) => s + r.foreigner_6m_cny, 0),
    foreigner_1y_male: townshipRows.reduce((s, r) => s + r.foreigner_1y_male, 0),
    foreigner_1y_female: townshipRows.reduce((s, r) => s + r.foreigner_1y_female, 0),
    foreigner_1y_total: townshipRows.reduce((s, r) => s + r.foreigner_1y_total, 0),
    foreigner_1y_mmk: townshipRows.reduce((s, r) => s + r.foreigner_1y_mmk, 0),
    foreigner_1y_cny: townshipRows.reduce((s, r) => s + r.foreigner_1y_cny, 0),
    foreigner_total: townshipRows.reduce((s, r) => s + r.foreigner_total, 0),
    foreigner_total_mmk: townshipRows.reduce((s, r) => s + r.foreigner_total_mmk, 0),
    foreigner_total_cny: townshipRows.reduce((s, r) => s + r.foreigner_total_cny, 0),
    allValid: townshipRows.every((r) => r.isValid),
  };

  return {
    townshipRows,
    grandTotals,
    allEthnicitiesOrder,
    nonZeroEthnicities,
  };
}
