import assert from 'node:assert/strict';

const DEFAULT_32 = [
  'တအာင်း', 'ရှမ်း', 'တရုတ်', 'ချင်း', 'လီဆူ', 'ခိုလုံလီရှော', 'ဘင်္ဂလီ', 'ဗမာ',
  'အိန္ဒိယ', 'ကရင်', 'ကချင်', 'ပါကစ္စတန်', 'ဓနု', 'ဘင်္ဂလားဒေ့ရှ်', 'မွန်', 'မုန်းဝန်း',
  'ကိုးကန့်', 'ဝ', 'ဂေါ်ရခါး', 'နီပေါလ်', 'ဟိန္ဒူ', 'ပအိုဝ်း', 'ရခိုင်', 'လွယ်လ',
  'လားဟူ', 'ယင်းဘော်', 'ကယန်း', 'ရိုယာ', 'ကယား', 'ကယော', 'အင်း', 'မိုင်းသား',
];
const ADDITIONAL_18 = [
  'အာခါ', 'တောင်ရိုး', 'အင်းသား', 'ယင်းနက်', 'ယင်းကြား', 'ကဒူး', 'ကနန်း', 'နာဂ',
  'မရမာကြီး', 'သက်', 'မြို', 'ဒိုင်းနက်', 'ခမီ', 'ရှမ်းနီ', 'ခန္တီးရှမ်း', 'ကော်',
  'မုံးဝန်းဗမာ', 'အခြား',
];
const ALL_50 = [...DEFAULT_32, ...ADDITIONAL_18];
const MASTER_SET = new Set(ALL_50.map((e) => e.normalize('NFC').trim()));

function normalizeEthnicityKey(raw) {
  return (raw || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

function buildMergedEthnicityList(observedKeys) {
  const customSet = new Set();
  for (const raw of observedKeys) {
    const n = normalizeEthnicityKey(raw);
    if (!n) continue;
    if (!MASTER_SET.has(n)) customSet.add(n);
  }
  return [...ALL_50, ...Array.from(customSet).sort((a, b) => a.localeCompare(b))];
}

function isBlankRow(r) {
  const hasText = Boolean((r.ward || '').trim() || (r.village_tract || '').trim() || (r.village || '').trim());
  const hasNum =
    (r.households || 0) > 0 ||
    (r.pop_male || 0) > 0 ||
    (r.pop_female || 0) > 0 ||
    Object.values(r.ethnicities || {}).some((v) => Number(v) > 0);
  return !hasText && !hasNum;
}

function hasAnyReportActivity({ entries, sc_male, sc_female, hh_bag_qty, sc_bag_qty }) {
  const activeRows = entries.filter((r) => !isBlankRow(r));
  return activeRows.length > 0 || sc_male > 0 || sc_female > 0 || hh_bag_qty > 0 || sc_bag_qty > 0;
}

// Test 1: buildMergedEthnicityList preserves all 50 master ethnicities + appends unique NFC custom keys
{
  const merged = buildMergedEthnicityList([
    ' တအာင်း ',
    'ပလောင်အထူး',
    '  ပလောင်အထူး',
    'ကရင်နီ',
    '',
  ]);
  assert.equal(merged.length, 52);
  assert.deepEqual(merged.slice(0, 50), ALL_50);
  assert.ok(merged.includes('ပလောင်အထူး'));
  assert.ok(merged.includes('ကရင်နီ'));
  console.log('PASS 1: buildMergedEthnicityList preserves 50 master + unique custom ethnicities');
}

// Test 2: Smart Card-only day (entries = [], sc_male = 5) is allowed
{
  const ok = hasAnyReportActivity({
    entries: [],
    sc_male: 5,
    sc_female: 0,
    hh_bag_qty: 0,
    sc_bag_qty: 0,
  });
  assert.equal(ok, true);
  console.log('PASS 2: Smart Card-only day (entries=[], sc_male=5) passes activity check');
}

// Test 3: Completely empty report (blank placeholder row + all Section 3 zeros) is blocked
{
  const ok = hasAnyReportActivity({
    entries: [{ ward: '', village_tract: '', village: '', households: 0, pop_male: 0, pop_female: 0, ethnicities: {} }],
    sc_male: 0,
    sc_female: 0,
    hh_bag_qty: 0,
    sc_bag_qty: 0,
  });
  assert.equal(ok, false);
  console.log('PASS 3: Completely empty report is blocked');
}

console.log('\nAll stability & data-integrity unit tests passed!');
