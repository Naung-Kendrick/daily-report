import assert from 'node:assert/strict';

function normalizeLocationPart(value) {
  return (value || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

function makeLocationKey(loc) {
  const et = normalizeLocationPart(loc.entry_township);
  const w = normalizeLocationPart(loc.ward);
  const vt = normalizeLocationPart(loc.village_tract);
  const v = normalizeLocationPart(loc.village);
  if (!et && !w && !vt && !v) return '';
  return `${et}||${w}||${vt}||${v}`;
}

function detectDuplicates(entries) {
  const map = new Map();
  entries.forEach((row, idx) => {
    const key = makeLocationKey(row);
    if (!key) return;
    const list = map.get(key) || [];
    list.push(idx);
    map.set(key, list);
  });
  const flagged = [];
  for (const indices of map.values()) {
    if (indices.length >= 2) flagged.push(...indices);
  }
  return flagged;
}

function validateTownshipOnlyRow(row) {
  const popTotal = (row.pop_male || 0) + (row.pop_female || 0);
  const ageMale = (row.u16_male || 0) + (row.a16_60_male || 0) + (row.o60_male || 0);
  const ageFemale = (row.u16_female || 0) + (row.a16_60_female || 0) + (row.o60_female || 0);
  const relSum =
    (row.rel_buddhist || 0) +
    (row.rel_christian || 0) +
    (row.rel_islam || 0) +
    (row.rel_hindu || 0) +
    (row.rel_animist || 0);
  const ethSum = Object.values(row.ethnicities || {}).reduce((a, b) => a + b, 0);
  return (
    row.pop_male === ageMale &&
    row.pop_female === ageFemale &&
    popTotal === ageMale + ageFemale &&
    popTotal === relSum &&
    popTotal === ethSum
  );
}

// 1. Same village name in DIFFERENT origin townships -> distinct (no false warning)
const crossTownshipRows = [
  { entry_township: 'မန်တုံမြို့နယ်', ward: '', village_tract: '', village: 'ရွာသစ်' },
  { entry_township: 'ကျောက်မဲမြို့နယ်', ward: '', village_tract: '', village: 'ရွာသစ်' },
];
assert.deepEqual(detectDuplicates(crossTownshipRows), []);

// 2. Duplicate township-only rows (same entry_township, blank sub-locations) -> flagged!
const dupTownshipOnly = [
  { entry_township: 'ကျောက်မဲမြို့နယ်', ward: '', village_tract: '', village: '' },
  { entry_township: 'ကျောက်မဲမြို့နယ်', ward: '', village_tract: '', village: '' },
];
assert.deepEqual(detectDuplicates(dupTownshipOnly), [0, 1]);

// 3. Township-only row (entry_township filled, ward/tract/village empty) passes 5-point validation cleanly
const townshipOnlyEntry = {
  entry_township: 'နမ့်ဖက်ကာမြို့နယ်',
  ward: '',
  village_tract: '',
  village: '',
  households: 10,
  pop_male: 20,
  pop_female: 25,
  u16_male: 5,
  u16_female: 7,
  a16_60_male: 12,
  a16_60_female: 15,
  o60_male: 3,
  o60_female: 3,
  rel_buddhist: 45,
  rel_christian: 0,
  rel_islam: 0,
  rel_hindu: 0,
  rel_animist: 0,
  ethnicities: { 'တအာင်း': 40, 'ရှမ်း': 5 },
};
assert.equal(validateTownshipOnlyRow(townshipOnlyEntry), true);

console.log('✅ All entry_township unit tests passed (cross-township distinctness, duplicate township-only detection, township-only validation).');
