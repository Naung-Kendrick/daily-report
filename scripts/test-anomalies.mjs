import assert from 'node:assert/strict';

// Pure mirror of ANOMALY_THRESHOLDS & detectReportAnomalies rules for fast Node.js verification
const ANOMALY_THRESHOLDS = {
  MAX_AVG_POP_PER_HH: 15,
  SPIKE_MULTIPLIER: 3,
  MIN_BASELINE_REPORTS: 5,
  MIN_SPIKE_FLOOR: { households: 50, population: 200, smartCards: 50 },
  STATIC_FALLBACK_MAX: { households: 300, population: 1500, smartCards: 300 },
};

function norm(s) {
  return (s || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

function makeKey(r) {
  const w = norm(r.ward);
  const vt = norm(r.village_tract);
  const v = norm(r.village);
  return !w && !vt && !v ? '' : `${w}||${vt}||${v}`;
}

function detectReportAnomalies({ entries, scTotal, baseline }) {
  const rowWarnings = {};
  const reportWarnings = [];
  const pushRow = (i, w) => {
    if (!rowWarnings[i]) rowWarnings[i] = [];
    rowWarnings[i].push(w);
  };

  // 1. Duplicate location
  const locMap = new Map();
  entries.forEach((r, idx) => {
    const k = makeKey(r);
    if (!k) return;
    const arr = locMap.get(k) || [];
    arr.push(idx);
    locMap.set(k, arr);
  });
  for (const idxs of locMap.values()) {
    if (idxs.length < 2) continue;
    for (const idx of idxs) {
      pushRow(idx, { code: 'DUPLICATE_LOCATION', rowIndex: idx });
    }
  }

  // 2 & 3. Household ratios
  let totalHH = 0;
  let totalPop = 0;
  entries.forEach((r, idx) => {
    const hh = r.households || 0;
    const pop = (r.pop_male || 0) + (r.pop_female || 0);
    totalHH += hh;
    totalPop += pop;
    if (hh > 0 && pop / hh > ANOMALY_THRESHOLDS.MAX_AVG_POP_PER_HH) {
      pushRow(idx, { code: 'HIGH_POP_PER_HH', rowIndex: idx });
    }
    if (hh === 0 && pop > 0) {
      pushRow(idx, { code: 'POP_WITHOUT_HH', rowIndex: idx });
    }
    if (hh > 0 && hh > pop) {
      pushRow(idx, { code: 'HH_EXCEEDS_POP', rowIndex: idx });
    }
  });

  // 4. Spike check
  const metrics = [
    { key: 'households', val: totalHH, avg: baseline?.avgHouseholds || 0 },
    { key: 'population', val: totalPop, avg: baseline?.avgPopulation || 0 },
    { key: 'smartCards', val: scTotal || 0, avg: baseline?.avgSmartCards || 0 },
  ];
  const hasDyn = baseline && baseline.reportCount >= ANOMALY_THRESHOLDS.MIN_BASELINE_REPORTS;
  for (const m of metrics) {
    if (hasDyn && m.avg > 0) {
      if (m.val > m.avg * ANOMALY_THRESHOLDS.SPIKE_MULTIPLIER && m.val >= ANOMALY_THRESHOLDS.MIN_SPIKE_FLOOR[m.key]) {
        reportWarnings.push({ code: 'DAILY_VOLUME_SPIKE', metric: m.key });
      }
    } else if (m.val > ANOMALY_THRESHOLDS.STATIC_FALLBACK_MAX[m.key]) {
      reportWarnings.push({ code: 'DAILY_VOLUME_SPIKE', metric: m.key });
    }
  }

  return { rowWarnings, reportWarnings };
}

// Test 1: Normal realistic rows -> ZERO false positives
{
  const res = detectReportAnomalies({
    entries: [
      { ward: 'ရပ်ကွက် (၁)', village_tract: '', village: '', households: 10, pop_male: 24, pop_female: 26 },
      { ward: '', village_tract: 'မန်လွယ်အုပ်စု', village: 'မန်လွယ်ကျေးရွာ', households: 8, pop_male: 18, pop_female: 22 },
    ],
    scTotal: 40,
    baseline: { reportCount: 10, avgHouseholds: 15, avgPopulation: 80, avgSmartCards: 35 },
  });
  assert.equal(Object.keys(res.rowWarnings).length, 0);
  assert.equal(res.reportWarnings.length, 0);
  console.log('PASS 1: Zero false positives on normal realistic rows');
}

// Test 2: Duplicate normalized Myanmar location (with extra spaces)
{
  const res = detectReportAnomalies({
    entries: [
      { ward: ' ရပ်ကွက်  (၁) ', village_tract: '', village: '', households: 5, pop_male: 10, pop_female: 10 },
      { ward: 'ရပ်ကွက် (၁)', village_tract: '', village: '', households: 4, pop_male: 8, pop_female: 8 },
    ],
    scTotal: 10,
    baseline: null,
  });
  assert.equal(res.rowWarnings[0]?.[0]?.code, 'DUPLICATE_LOCATION');
  assert.equal(res.rowWarnings[1]?.[0]?.code, 'DUPLICATE_LOCATION');
  console.log('PASS 2: Duplicate normalized Myanmar locations detected');
}

// Test 3: High avg pop per HH (> 15), POP_WITHOUT_HH, HH_EXCEEDS_POP
{
  const res = detectReportAnomalies({
    entries: [
      { ward: 'A', households: 2, pop_male: 20, pop_female: 20 }, // 40/2 = 20 > 15
      { ward: 'B', households: 0, pop_male: 5, pop_female: 5 },   // hh=0 & pop>0
      { ward: 'C', households: 12, pop_male: 5, pop_female: 5 },  // 12 > 10
    ],
    scTotal: 10,
    baseline: null,
  });
  assert.ok(res.rowWarnings[0].some((w) => w.code === 'HIGH_POP_PER_HH'));
  assert.ok(res.rowWarnings[1].some((w) => w.code === 'POP_WITHOUT_HH'));
  assert.ok(res.rowWarnings[2].some((w) => w.code === 'HH_EXCEEDS_POP'));
  console.log('PASS 3: HIGH_POP_PER_HH, POP_WITHOUT_HH, and HH_EXCEEDS_POP detected');
}

// Test 4: Dynamic 3x spike with MIN_SPIKE_FLOOR protection (tiny numbers 2 vs 7 do NOT alert)
{
  const tiny = detectReportAnomalies({
    entries: [{ ward: 'A', households: 7, pop_male: 15, pop_female: 15 }],
    scTotal: 10,
    baseline: { reportCount: 10, avgHouseholds: 2, avgPopulation: 8, avgSmartCards: 3 },
  });
  assert.equal(tiny.reportWarnings.length, 0, 'Tiny numbers below floor should not trigger spike');

  const big = detectReportAnomalies({
    entries: [{ ward: 'A', households: 80, pop_male: 150, pop_female: 150 }],
    scTotal: 120,
    baseline: { reportCount: 10, avgHouseholds: 20, avgPopulation: 80, avgSmartCards: 30 },
  });
  assert.equal(big.reportWarnings.length, 3);
  console.log('PASS 4: Dynamic 3x spike + MIN_SPIKE_FLOOR verified');
}

// Test 5: Static fallback when fewer than 5 prior reports exist
{
  const res = detectReportAnomalies({
    entries: [{ ward: 'A', households: 350, pop_male: 900, pop_female: 900 }],
    scTotal: 400,
    baseline: { reportCount: 2, avgHouseholds: 10, avgPopulation: 50, avgSmartCards: 20 },
  });
  assert.equal(res.reportWarnings.length, 3);
  console.log('PASS 5: Static fallback threshold verified when baseline < 5 reports');
}

console.log('\nAll 5 anomaly detection test suites passed!');
