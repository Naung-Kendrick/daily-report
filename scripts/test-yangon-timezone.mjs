import assert from 'node:assert/strict';

const YANGON_TZ = 'Asia/Yangon';

function getYangonDateString(input) {
  const date = input instanceof Date ? input : new Date(input);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: YANGON_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getYangonTimeString(input) {
  const date = input instanceof Date ? input : new Date(input);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: YANGON_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

function isLateSubmission(reportDateYMD, submittedAtIso) {
  return getYangonDateString(submittedAtIso) > reportDateYMD;
}

const cases = [
  {
    label: '2026-12-23T17:30:00Z (= 2026-12-24 00:00 MMT)',
    utc: '2026-12-23T17:30:00Z',
    expectedDate: '2026-12-24',
    expectedTime: '00:00:00',
    lateDec24: false,
    lateDec23: true,
  },
  {
    label: '2026-12-23T17:31:00Z (= 2026-12-24 00:01 MMT)',
    utc: '2026-12-23T17:31:00Z',
    expectedDate: '2026-12-24',
    expectedTime: '00:01:00',
    lateDec24: false,
    lateDec23: true,
  },
  {
    label: '2026-12-23T23:59:00Z (= 2026-12-24 06:29 MMT)',
    utc: '2026-12-23T23:59:00Z',
    expectedDate: '2026-12-24',
    expectedTime: '06:29:00',
    lateDec24: false,
    lateDec23: true,
  },
  {
    label: '2026-12-24T00:00:00Z (= 2026-12-24 06:30 MMT)',
    utc: '2026-12-24T00:00:00Z',
    expectedDate: '2026-12-24',
    expectedTime: '06:30:00',
    lateDec24: false,
    lateDec23: true,
  },
  {
    label: '2026-12-24T17:29:00Z (= 2026-12-24 23:59 MMT)',
    utc: '2026-12-24T17:29:00Z',
    expectedDate: '2026-12-24',
    expectedTime: '23:59:00',
    lateDec24: false,
    lateDec23: true,
  },
];

for (const c of cases) {
  const actualDate = getYangonDateString(c.utc);
  const actualTime = getYangonTimeString(c.utc);
  const actualLate24 = isLateSubmission('2026-12-24', c.utc);
  const actualLate23 = isLateSubmission('2026-12-23', c.utc);

  assert.equal(actualDate, c.expectedDate, `Date mismatch for ${c.label}`);
  assert.equal(actualTime, c.expectedTime, `Time mismatch for ${c.label}`);
  assert.equal(actualLate24, c.lateDec24, `is_late(2026-12-24) mismatch for ${c.label}`);
  assert.equal(actualLate23, c.lateDec23, `is_late(2026-12-23) mismatch for ${c.label}`);
  console.log(`PASS: ${c.label} -> ${actualDate} ${actualTime} MMT`);
}

console.log('\nAll 5 Asia/Yangon UTC boundary assertions passed!');
