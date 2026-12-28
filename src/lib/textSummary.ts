import { formatNumberByScript, toMyanmarDigits } from '@/lib/numberUtils';
import {
  calculateSection3Fees,
  summarizeForeignerPermits,
  sumPopulationEntries,
} from '@/lib/validation';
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
    | 'foreigner_6m_male'
    | 'foreigner_6m_female'
    | 'foreigner_6m_mmk'
    | 'foreigner_6m_cny'
    | 'foreigner_1y_male'
    | 'foreigner_1y_female'
    | 'foreigner_1y_mmk'
    | 'foreigner_1y_cny'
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

  const fp = summarizeForeignerPermits(report);
  const fmt = (n: number) => formatNumberByScript(n, useMyanmarDigits);

  const isNoDomestic = households === 0 && popTotal === 0;
  const noDomesticTag =
    scTotal === 0 && hhBagQty === 0 && scBagQty === 0 && fp.foreigner_total > 0
      ? 'နိုင်ငံခြားသား သီးသန့်'
      : 'Smart Card သီးသန့်';

  const linePop = isNoDomestic
    ? `• အထစ - ${fmt(0)} စု | လူဦးရေ - ${fmt(0)} ဦး (${noDomesticTag})`
    : `• အထစ - ${fmt(households)} စု | လူဦးရေ - ${fmt(popTotal)} ဦး (ကျား ${fmt(popMale)} / မ ${fmt(popFemale)})`;

  const lines = [
    `${report.township_name} — ${formattedDate} နေ့စဉ်စာရင်းအချုပ်`,
    linePop,
    `• Smart Card - ${fmt(scTotal)} ကတ် (ကျား ${fmt(scMale)} / မ ${fmt(scFemale)})`,
    `• အထစအိတ် - ${fmt(hhBagQty)} ခု | SC အိတ် - ${fmt(scBagQty)} ခု`,
    `• စုစုပေါင်းကောက်ခံငွေ - ${fmt(grandTotalFee)} ကျပ်`,
  ];

  if (fp.foreigner_total > 0) {
    lines.push(
      `• နိုင်ငံခြားသား: ${fmt(fp.foreigner_total)} ဦး (၆ လ: ${fmt(fp.foreigner_6m_total)} ဦး၊ ၁ နှစ်: ${fmt(fp.foreigner_1y_total)} ဦး | ကျား ${fmt(fp.foreigner_male_total)} / မ ${fmt(fp.foreigner_female_total)})`,
      `• နိုင်ငံခြားသားငွေ: ${fmt(fp.foreigner_total_mmk)} ကျပ် / ${fmt(fp.foreigner_total_cny)} ယွမ်`
    );
  }

  return lines.join('\n');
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
    foreigner6mMale?: number;
    foreigner6mFemale?: number;
    foreigner6mMmk?: number;
    foreigner6mCny?: number;
    foreigner1yMale?: number;
    foreigner1yFemale?: number;
    foreigner1yMmk?: number;
    foreigner1yCny?: number;
  },
  useMyanmarDigits = true
): string {
  const fmt = (n: number) => formatNumberByScript(n, useMyanmarDigits);
  const label = useMyanmarDigits ? toMyanmarDigits(params.dateLabel) : params.dateLabel;
  const fp = summarizeForeignerPermits({
    foreigner_6m_male: params.foreigner6mMale,
    foreigner_6m_female: params.foreigner6mFemale,
    foreigner_6m_mmk: params.foreigner6mMmk,
    foreigner_6m_cny: params.foreigner6mCny,
    foreigner_1y_male: params.foreigner1yMale,
    foreigner_1y_female: params.foreigner1yFemale,
    foreigner_1y_mmk: params.foreigner1yMmk,
    foreigner_1y_cny: params.foreigner1yCny,
  });

  const lines = [
    `ရုံးချုပ် စုပေါင်းစာရင်းအချုပ် — ${label}`,
    `• ပေးပို့ပြီးမြို့နယ် - ${fmt(params.submittedTownships)} / ${fmt(params.totalTownships)} မြို့နယ်`,
    `• အထစ - ${fmt(params.households)} စု | လူဦးရေ - ${fmt(params.popTotal)} ဦး (ကျား ${fmt(params.popMale)} / မ ${fmt(params.popFemale)})`,
    `• Smart Card - ${fmt(params.scTotal)} ကတ် (ကျား ${fmt(params.scMale)} / မ ${fmt(params.scFemale)})`,
    `• အထစအိတ် - ${fmt(params.hhBagQty)} ခု | SC အိတ် - ${fmt(params.scBagQty)} ခု`,
    `• စုစုပေါင်းကောက်ခံငွေ - ${fmt(params.grandTotalFee)} ကျပ်`,
  ];

  if (fp.foreigner_total > 0) {
    lines.push(
      `• နိုင်ငံခြားသား: ${fmt(fp.foreigner_total)} ဦး (၆ လ: ${fmt(fp.foreigner_6m_total)} ဦး၊ ၁ နှစ်: ${fmt(fp.foreigner_1y_total)} ဦး | ကျား ${fmt(fp.foreigner_male_total)} / မ ${fmt(fp.foreigner_female_total)})`,
      `• နိုင်ငံခြားသားငွေ: ${fmt(fp.foreigner_total_mmk)} ကျပ် / ${fmt(fp.foreigner_total_cny)} ယွမ်`
    );
  }

  return lines.join('\n');
}
