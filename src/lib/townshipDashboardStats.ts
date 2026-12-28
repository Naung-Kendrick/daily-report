import { buildMergedEthnicityList, normalizeEthnicityKey } from '@/lib/ethnicityUtils';
import { makeLocationKey } from '@/lib/previousLocations';
import type { DailyReportWithEntries, EthnicityCounts } from '@/types/report';

export interface TownshipVillageSummaryRow {
  key: string;
  entry_township: string;
  ward: string;
  village_tract: string;
  village: string;
  days_worked: number;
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
}

export interface TownshipDailyTrendPoint {
  date: string;
  label: string;
  households: number;
  population: number;
  smartCards: number;
  revenue: number;
}

export interface TownshipPeriodAnalytics {
  submittedDays: number;
  distinctVillagesCount: number;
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
  ethnicities: EthnicityCounts;
  allEthnicitiesOrder: string[];
  nonZeroEthnicities: string[];
  villageRows: TownshipVillageSummaryRow[];
  dailyTrend: TownshipDailyTrendPoint[];
}

export function computeTownshipPeriodAnalytics(
  reports: DailyReportWithEntries[]
): TownshipPeriodAnalytics {
  const villageMap = new Map<
    string,
    TownshipVillageSummaryRow & { _dates: Set<string> }
  >();
  const ethnicities: EthnicityCounts = {};
  const dailyMap = new Map<string, TownshipDailyTrendPoint>();

  let households = 0;
  let pop_male = 0;
  let pop_female = 0;
  let u16_male = 0;
  let u16_female = 0;
  let a16_60_male = 0;
  let a16_60_female = 0;
  let o60_male = 0;
  let o60_female = 0;
  let rel_buddhist = 0;
  let rel_christian = 0;
  let rel_islam = 0;
  let rel_hindu = 0;
  let rel_animist = 0;

  let households_completed = 0;
  let household_fee = 0;
  let sc_male = 0;
  let sc_female = 0;
  let sc_total = 0;
  let sc_fee = 0;
  let hh_bag_qty = 0;
  let hh_bag_fee = 0;
  let sc_bag_qty = 0;
  let sc_bag_fee = 0;
  let grand_total_fee = 0;
  let foreigner_6m_male = 0;
  let foreigner_6m_female = 0;
  let foreigner_6m_mmk = 0;
  let foreigner_6m_cny = 0;
  let foreigner_1y_male = 0;
  let foreigner_1y_female = 0;
  let foreigner_1y_mmk = 0;
  let foreigner_1y_cny = 0;

  const submittedDates = new Set<string>();

  for (const rep of reports) {
    submittedDates.add(rep.report_date);

    households_completed += rep.households_completed || 0;
    household_fee += rep.household_fee || 0;
    sc_male += rep.sc_male || 0;
    sc_female += rep.sc_female || 0;
    sc_total += rep.sc_total || (rep.sc_male || 0) + (rep.sc_female || 0);
    sc_fee += rep.sc_fee || 0;
    hh_bag_qty += rep.hh_bag_qty || 0;
    hh_bag_fee += rep.hh_bag_fee || 0;
    sc_bag_qty += rep.sc_bag_qty || 0;
    sc_bag_fee += rep.sc_bag_fee || 0;
    grand_total_fee += rep.grand_total_fee || 0;
    foreigner_6m_male += Number(rep.foreigner_6m_male) || 0;
    foreigner_6m_female += Number(rep.foreigner_6m_female) || 0;
    foreigner_6m_mmk += Number(rep.foreigner_6m_mmk) || 0;
    foreigner_6m_cny += Number(rep.foreigner_6m_cny) || 0;
    foreigner_1y_male += Number(rep.foreigner_1y_male) || 0;
    foreigner_1y_female += Number(rep.foreigner_1y_female) || 0;
    foreigner_1y_mmk += Number(rep.foreigner_1y_mmk) || 0;
    foreigner_1y_cny += Number(rep.foreigner_1y_cny) || 0;

    let dayHh = 0;
    let dayPop = 0;

    for (const entry of rep.population_entries) {
      const eHh = entry.households || 0;
      const ePm = entry.pop_male || 0;
      const ePf = entry.pop_female || 0;
      const ePt = ePm + ePf;

      dayHh += eHh;
      dayPop += ePt;

      households += eHh;
      pop_male += ePm;
      pop_female += ePf;
      u16_male += entry.u16_male || 0;
      u16_female += entry.u16_female || 0;
      a16_60_male += entry.a16_60_male || 0;
      a16_60_female += entry.a16_60_female || 0;
      o60_male += entry.o60_male || 0;
      o60_female += entry.o60_female || 0;
      rel_buddhist += entry.rel_buddhist || 0;
      rel_christian += entry.rel_christian || 0;
      rel_islam += entry.rel_islam || 0;
      rel_hindu += entry.rel_hindu || 0;
      rel_animist += entry.rel_animist || 0;

      for (const [rawKey, rawVal] of Object.entries(entry.ethnicities || {})) {
        const key = normalizeEthnicityKey(rawKey);
        const val = Number(rawVal) || 0;
        if (key && val > 0) {
          ethnicities[key] = (ethnicities[key] || 0) + val;
        }
      }

      const entryTownship =
        (entry.entry_township || '').normalize('NFC').trim() || rep.township_name;
      const locKey = makeLocationKey({
        entry_township: entryTownship,
        ward: entry.ward,
        village_tract: entry.village_tract,
        village: entry.village,
      });
      const effectiveKey = locKey || '__unlabeled__';
      let vRow = villageMap.get(effectiveKey);
      if (!vRow) {
        vRow = {
          key: effectiveKey,
          entry_township: entryTownship,
          ward: (entry.ward || '').trim(),
          village_tract: (entry.village_tract || '').trim(),
          village: (entry.village || '').trim(),
          days_worked: 0,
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
          _dates: new Set<string>(),
        };
        villageMap.set(effectiveKey, vRow);
      }

      vRow._dates.add(rep.report_date);
      vRow.days_worked = vRow._dates.size;
      vRow.households += eHh;
      vRow.pop_male += ePm;
      vRow.pop_female += ePf;
      vRow.pop_total += ePt;
      vRow.u16_male += entry.u16_male || 0;
      vRow.u16_female += entry.u16_female || 0;
      vRow.a16_60_male += entry.a16_60_male || 0;
      vRow.a16_60_female += entry.a16_60_female || 0;
      vRow.o60_male += entry.o60_male || 0;
      vRow.o60_female += entry.o60_female || 0;
      vRow.rel_buddhist += entry.rel_buddhist || 0;
      vRow.rel_christian += entry.rel_christian || 0;
      vRow.rel_islam += entry.rel_islam || 0;
      vRow.rel_hindu += entry.rel_hindu || 0;
      vRow.rel_animist += entry.rel_animist || 0;
    }

    const existingDay = dailyMap.get(rep.report_date) || {
      date: rep.report_date,
      label: rep.report_date.slice(8, 10) + '/' + rep.report_date.slice(5, 7),
      households: 0,
      population: 0,
      smartCards: 0,
      revenue: 0,
    };
    existingDay.households += dayHh;
    existingDay.population += dayPop;
    existingDay.smartCards += rep.sc_total || (rep.sc_male || 0) + (rep.sc_female || 0);
    existingDay.revenue += rep.grand_total_fee || 0;
    dailyMap.set(rep.report_date, existingDay);
  }

  const villageRows: TownshipVillageSummaryRow[] = Array.from(villageMap.values())
    .map(({ _dates: _ignored, ...rest }) => {
      void _ignored;
      return rest;
    })
    .sort((a, b) => b.pop_total - a.pop_total || a.ward.localeCompare(b.ward));

  const dailyTrend = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const allEthnicitiesOrder = buildMergedEthnicityList(Object.keys(ethnicities));
  const nonZeroEthnicities = allEthnicitiesOrder.filter((k) => (ethnicities[k] || 0) > 0);

  return {
    submittedDays: submittedDates.size,
    distinctVillagesCount: villageRows.filter((v) => v.key !== '__unlabeled__').length,
    households,
    pop_male,
    pop_female,
    pop_total: pop_male + pop_female,
    u16_male,
    u16_female,
    a16_60_male,
    a16_60_female,
    o60_male,
    o60_female,
    rel_buddhist,
    rel_christian,
    rel_islam,
    rel_hindu,
    rel_animist,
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
    foreigner_6m_male,
    foreigner_6m_female,
    foreigner_6m_total: foreigner_6m_male + foreigner_6m_female,
    foreigner_6m_mmk,
    foreigner_6m_cny,
    foreigner_1y_male,
    foreigner_1y_female,
    foreigner_1y_total: foreigner_1y_male + foreigner_1y_female,
    foreigner_1y_mmk,
    foreigner_1y_cny,
    foreigner_total:
      foreigner_6m_male + foreigner_6m_female + foreigner_1y_male + foreigner_1y_female,
    foreigner_total_mmk: foreigner_6m_mmk + foreigner_1y_mmk,
    foreigner_total_cny: foreigner_6m_cny + foreigner_1y_cny,
    ethnicities,
    allEthnicitiesOrder,
    nonZeroEthnicities,
    villageRows,
    dailyTrend,
  };
}
