import { formatNumberByScript, toMyanmarDigits } from '@/lib/numberUtils';
import { calculateSection3Fees, sumPopulationEntries } from '@/lib/validation';
import { formatDisplayDateDDMMYYYY } from '@/lib/yangonDate';
import type { DailyReport, PopulationEntry } from '@/types/report';

/**
 * Formats a clean Burmese daily summary ready to paste into Telegram or Viber groups.
 */
export function formatTownshipTelegramSummary(
  report: Pick<
    DailyReport,
    | 'township_name'
    | 'report_date'
    | 'is_zero_report'
    | 'households_completed'
    | 'sc_male'
    | 'sc_female'
    | 'sc_total'
    | 'hh_bag_qty'
    | 'sc_bag_qty'
    | 'grand_total_fee'
    | 'rate_hh'
    | 'rate_sc'
    | 'rate_hh_bag'
    | 'rate_sc_bag'
  >,
  entries: PopulationEntry[],
  useMyanmarDigits = true
): string {
  const dateText = formatDisplayDateDDMMYYYY(report.report_date);
  const formattedDate = useMyanmarDigits ? toMyanmarDigits(dateText) : dateText;

  if (report.is_zero_report) {
    return [
      `${report.township_name} — ${formattedDate} နေ့စဉ်စာရင်းအချုပ်`,
      '• ယနေ့ လုပ်ငန်းဆောင်ရွက်မှု မရှိပါ (Zero Report)',
    ].join('\n');
  }

  const sums = sumPopulationEntries(entries);
  const households = sums.households || report.households_completed || 0;
  const popTotal = sums.pop_total || 0;
  const popMale = sums.pop_male || 0;
  const popFemale = sums.pop_female || 0;

  const scMale = report.sc_male || 0;
  const scFemale = report.sc_female || 0;
  const scTotal = report.sc_total || scMale + scFemale;
  const hhBagQty = report.hh_bag_qty || 0;
  const scBagQty = report.sc_bag_qty || 0;

  const computedFees = calculateSection3Fees({
    households_completed: households,
    sc_male: scMale,
    sc_female: scFemale,
    hh_bag_qty: hhBagQty,
    sc_bag_qty: scBagQty,
    rate_hh: report.rate_hh,
    rate_sc: report.rate_sc,
    rate_hh_bag: report.rate_hh_bag,
    rate_sc_bag: report.rate_sc_bag,
  });

  const grandTotalFee =
    report.grand_total_fee > 0 ? report.grand_total_fee : computedFees.grand_total_fee;

  const fmt = (n: number) => formatNumberByScript(n, useMyanmarDigits);

  const isSmartCardOnly = households === 0 && popTotal === 0;

  const linePop = isSmartCardOnly
    ? `• အထစ - ${fmt(0)} စု | လူဦးရေ - ${fmt(0)} ဦး (Smart Card သီးသန့်)`
    : `• အထစ - ${fmt(households)} စု | လူဦးရေ - ${fmt(popTotal)} ဦး (ကျား ${fmt(popMale)} / မ ${fmt(popFemale)})`;

  return [
    `${report.township_name} — ${formattedDate} နေ့စဉ်စာရင်းအချုပ်`,
    linePop,
    `• Smart Card - ${fmt(scTotal)} ကတ် (ကျား ${fmt(scMale)} / မ ${fmt(scFemale)})`,
    `• အထစအိတ် - ${fmt(hhBagQty)} ခု | SC အိတ် - ${fmt(scBagQty)} ခု`,
    `• စုစုပေါင်းကောက်ခံငွေ - ${fmt(grandTotalFee)} ကျပ်`,
  ].join('\n');
}

/**
 * Formats an HQ Consolidated Summary for Telegram / Viber sharing.
 */
export function formatHqTelegramSummary(
  params: {
    dateLabel: string;
    submittedTownships: number;
    totalTownships: number;
    households: number;
    popMale: number;
    popFemale: number;
    popTotal: number;
    scMale: number;
    scFemale: number;
    scTotal: number;
    hhBagQty: number;
    scBagQty: number;
    grandTotalFee: number;
  },
  useMyanmarDigits = true
): string {
  const fmt = (n: number) => formatNumberByScript(n, useMyanmarDigits);
  const label = useMyanmarDigits ? toMyanmarDigits(params.dateLabel) : params.dateLabel;

  return [
    `ရုံးချုပ် စုပေါင်းစာရင်းအချုပ် — ${label}`,
    `• ပေးပို့ပြီးမြို့နယ် - ${fmt(params.submittedTownships)} / ${fmt(params.totalTownships)} မြို့နယ်`,
    `• အထစ - ${fmt(params.households)} စု | လူဦးရေ - ${fmt(params.popTotal)} ဦး (ကျား ${fmt(params.popMale)} / မ ${fmt(params.popFemale)})`,
    `• Smart Card - ${fmt(params.scTotal)} ကတ် (ကျား ${fmt(params.scMale)} / မ ${fmt(params.scFemale)})`,
    `• အထစအိတ် - ${fmt(params.hhBagQty)} ခု | SC အိတ် - ${fmt(params.scBagQty)} ခု`,
    `• စုစုပေါင်းကောက်ခံငွေ - ${fmt(params.grandTotalFee)} ကျပ်`,
  ].join('\n');
}
