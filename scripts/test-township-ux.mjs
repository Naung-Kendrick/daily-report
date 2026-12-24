import assert from 'node:assert/strict';

const MYANMAR_DIGITS = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];

function normalizeMyanmarDigits(raw) {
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

function toMyanmarDigits(input) {
  return String(input ?? '').replace(/[0-9]/g, (d) => MYANMAR_DIGITS[Number(d)] ?? d);
}

function formatNumberByScript(value, useMyanmarDigits = true) {
  const formatted = new Intl.NumberFormat('en-US').format(value);
  return useMyanmarDigits ? toMyanmarDigits(formatted) : formatted;
}

function formatDisplayDateDDMMYYYY(ymd) {
  const [y, m, d] = ymd.split('-');
  return `${d}.${m}.${y}`;
}

function formatTownshipTelegramSummary(report, entries, useMyanmarDigits = true) {
  const households = entries.reduce((s, e) => s + (e.households || 0), 0) || report.households_completed || 0;
  const popMale = entries.reduce((s, e) => s + (e.pop_male || 0), 0);
  const popFemale = entries.reduce((s, e) => s + (e.pop_female || 0), 0);
  const popTotal = popMale + popFemale;

  const scMale = report.sc_male || 0;
  const scFemale = report.sc_female || 0;
  const scTotal = report.sc_total || scMale + scFemale;
  const hhBagQty = report.hh_bag_qty || 0;
  const scBagQty = report.sc_bag_qty || 0;
  const grandTotalFee = report.grand_total_fee || 0;

  const dateText = formatDisplayDateDDMMYYYY(report.report_date);
  const formattedDate = useMyanmarDigits ? toMyanmarDigits(dateText) : dateText;
  const fmt = (n) => formatNumberByScript(n, useMyanmarDigits);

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

// 1. Test Myanmar digit normalization
assert.equal(normalizeMyanmarDigits('၁၂,၃၄၅'), '12345');
assert.equal(normalizeMyanmarDigits('1,250'), '1250');
assert.equal(normalizeMyanmarDigits('၁,၂၅၀ ဦး'), '1250');
assert.equal(normalizeMyanmarDigits('၀၁၂၃၄၅၆၇၈၉'), '0123456789');
assert.equal(normalizeMyanmarDigits('abc'), '');

// 2. Test English -> Myanmar digit conversion
assert.equal(toMyanmarDigits('720,000'), '၇၂၀,၀၀၀');
assert.equal(toMyanmarDigits('24.12.2026'), '၂၄.၁၂.၂၀၂၆');

// 3. Test Telegram/Viber Summary (Normal day - Myanmar digits)
const normalSummaryMm = formatTownshipTelegramSummary(
  {
    township_name: 'နမ့်ဆန်မြို့နယ်',
    report_date: '2026-12-24',
    households_completed: 25,
    sc_male: 15,
    sc_female: 20,
    sc_total: 35,
    hh_bag_qty: 25,
    sc_bag_qty: 35,
    grand_total_fee: 720000,
  },
  [{ households: 25, pop_male: 55, pop_female: 60 }],
  true
);
assert.ok(normalSummaryMm.includes('နမ့်ဆန်မြို့နယ် — ၂၄.၁၂.၂၀၂၆ နေ့စဉ်စာရင်းအချုပ်'));
assert.ok(normalSummaryMm.includes('• အထစ - ၂၅ စု | လူဦးရေ - ၁၁၅ ဦး (ကျား ၅၅ / မ ၆၀)'));
assert.ok(normalSummaryMm.includes('• Smart Card - ၃၅ ကတ် (ကျား ၁၅ / မ ၂၀)'));
assert.ok(normalSummaryMm.includes('• အထစအိတ် - ၂၅ ခု | SC အိတ် - ၃၅ ခု'));
assert.ok(normalSummaryMm.includes('• စုစုပေါင်းကောက်ခံငွေ - ၇၂၀,၀၀၀ ကျပ်'));

// 4. Test Telegram/Viber Summary (Smart Card-only day)
const scOnlySummary = formatTownshipTelegramSummary(
  {
    township_name: 'မန်တုံမြို့နယ်',
    report_date: '2026-12-24',
    households_completed: 0,
    sc_male: 10,
    sc_female: 12,
    sc_total: 22,
    hh_bag_qty: 0,
    sc_bag_qty: 22,
    grand_total_fee: 264000,
  },
  [],
  true
);
assert.ok(scOnlySummary.includes('• အထစ - ၀ စု | လူဦးရေ - ၀ ဦး (Smart Card သီးသန့်)'));
assert.ok(scOnlySummary.includes('• Smart Card - ၂၂ ကတ် (ကျား ၁၀ / မ ၁၂)'));
assert.ok(scOnlySummary.includes('• စုစုပေါင်းကောက်ခံငွေ - ၂၆၄,၀၀၀ ကျပ်'));

// 5. Test English digit mode
const normalSummaryEn = formatTownshipTelegramSummary(
  {
    township_name: 'နမ့်ဆန်မြို့နယ်',
    report_date: '2026-12-24',
    households_completed: 10,
    sc_male: 5,
    sc_female: 5,
    sc_total: 10,
    hh_bag_qty: 10,
    sc_bag_qty: 10,
    grand_total_fee: 240000,
  },
  [{ households: 10, pop_male: 20, pop_female: 22 }],
  false
);
assert.ok(normalSummaryEn.includes('24.12.2026'));
assert.ok(normalSummaryEn.includes('240,000 ကျပ်'));

console.log('✅ All Township UX unit tests passed (Myanmar digits, toMyanmarDigits, Telegram/Viber normal & Smart Card-only summaries).');
