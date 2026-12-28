import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  findFuzzyLocationSuggestion,
  findNearDuplicateLocationNames,
} from '@/lib/locationFuzzy';
import {
  normalizeTownshipOrDistrict,
  normalizeVillage,
  normalizeVillageTract,
  normalizeWard,
  sanitizeMyanmarLocationText,
} from '@/lib/locationNormalizer';

describe('sanitizeMyanmarLocationText', () => {
  it('converts Myanmar zero (၀) to letter Wa (ဝ) inside words while keeping numeric zeros intact', () => {
    assert.equal(sanitizeMyanmarLocationText('မိုင်း၀ီး'), 'မိုင်းဝီး');
    assert.equal(sanitizeMyanmarLocationText('၀ါးလော်'), 'ဝါးလော်');
    assert.equal(sanitizeMyanmarLocationText('ရပ်ကွက် ၁၀'), 'ရပ်ကွက် ၁၀');
    assert.equal(sanitizeMyanmarLocationText('၁၀ရပ်ကွက်'), '၁၀ရပ်ကွက်');
  });

  it('strips zero-width invisible characters, collapses spaces, and normalizes vowel/asat order consistently', () => {
    assert.equal(
      sanitizeMyanmarLocationText('  ခေး\u200Bခင်   ရွာ\uFEFF '),
      'ခေးခင် ရွာ'
    );
    // Both keyboard orders (\u1037\u103A and \u103A\u1037) must converge to identical canonical NFC matching OFFICIAL_TOWNSHIPS
    const orderA = sanitizeMyanmarLocationText('နမ\u1037\u103Aဆန်');
    const orderB = sanitizeMyanmarLocationText('နမ\u103A\u1037ဆန်');
    assert.equal(orderA, orderB);
    assert.equal(orderA, 'နမ့်ဆန်'.normalize('NFC'));
  });
});

describe('normalizeVillage', () => {
  it('standardizes all village suffix variants to single-word ...ရွာ', () => {
    assert.equal(normalizeVillage(''), '');
    assert.equal(normalizeVillage('   '), '');
    assert.equal(normalizeVillage('ခေးခင်'), 'ခေးခင်ရွာ');
    assert.equal(normalizeVillage('ခေးခင် ကျေးရွာ'), 'ခေးခင်ရွာ');
    assert.equal(normalizeVillage('ခေးခင် ရွာ'), 'ခေးခင်ရွာ');
    assert.equal(normalizeVillage('ခေးခင်ကျေးရွာ'), 'ခေးခင်ရွာ');
  });

  it('protects compound village suffixes from getting a duplicate ရွာ appended', () => {
    assert.equal(normalizeVillage('မန်စပ် ရွာသစ်'), 'မန်စပ်ရွာသစ်');
    assert.equal(normalizeVillage('မန်စပ်ရွာသစ်'), 'မန်စပ်ရွာသစ်');
    assert.equal(normalizeVillage('မန်စပ် ရွာဟောင်း ကျေးရွာ'), 'မန်စပ်ရွာဟောင်း');
    assert.equal(normalizeVillage('ပန်လုံ ရွာမ'), 'ပန်လုံရွာမ');
    assert.equal(normalizeVillage('ရွာလယ်'), 'ရွာလယ်');
  });
});

describe('normalizeVillageTract', () => {
  it('standardizes all village tract variants to ...အုပ်စု', () => {
    assert.equal(normalizeVillageTract(''), '');
    assert.equal(normalizeVillageTract('မန်စပ်'), 'မန်စပ်အုပ်စု');
    assert.equal(normalizeVillageTract('မန်စပ် အုပ်စု'), 'မန်စပ်အုပ်စု');
    assert.equal(normalizeVillageTract('မန်စပ်ကျေးရွာအုပ်စု'), 'မန်စပ်အုပ်စု');
    assert.equal(normalizeVillageTract('မန်စပ် ကျေးရွာ အုပ်စု'), 'မန်စပ်အုပ်စု');
  });
});

describe('normalizeWard', () => {
  it('normalizes all numbered ward variants strictly into ရပ်ကွက် (X) with Myanmar digits', () => {
    const cases = [
      '၈',
      '8',
      'ရပ်ကွက် ၈',
      'ရပ်ကွက်-၈',
      'ရပ်ကွက်(8)',
      'ရက်ကွက် ၈',
      'ရက်ကွက်(၈)',
      '(၈) ရပ်ကွက်',
      '၈ ရပ်ကွက်',
      'အမှတ်(၈)ရပ်ကွက်',
      'အမှတ် ၈ ရပ်ကွက်',
      'ရပ်ကွက် (၈)',
    ];
    for (const input of cases) {
      assert.equal(normalizeWard(input), 'ရပ်ကွက် (၈)', `Failed on input: "${input}"`);
    }
    assert.equal(normalizeWard('10'), 'ရပ်ကွက် (၁၀)');
    assert.equal(normalizeWard('အမှတ်(၁၀)ရပ်ကွက်'), 'ရပ်ကွက် (၁၀)');
  });

  it('supports optional sub-ward letters in numbered wards', () => {
    assert.equal(normalizeWard('၈-က'), 'ရပ်ကွက် (၈-က)');
    assert.equal(normalizeWard('ရပ်ကွက် 8-က'), 'ရပ်ကွက် (၈-က)');
    assert.equal(normalizeWard('အမှတ် (8-က) ရပ်ကွက်'), 'ရပ်ကွက် (၈-က)');
  });

  it('normalizes named wards and auto-fixes ရက်ကွက် typo', () => {
    assert.equal(normalizeWard(''), '');
    assert.equal(normalizeWard('မြို့သစ်'), 'မြို့သစ်ရပ်ကွက်');
    assert.equal(normalizeWard('မြို့သစ် ရပ်ကွက်'), 'မြို့သစ်ရပ်ကွက်');
    assert.equal(normalizeWard('မြို့သစ် ရက်ကွက်'), 'မြို့သစ်ရပ်ကွက်');
    assert.equal(normalizeWard('မြို့သစ်ရက်ကွက်'), 'မြို့သစ်ရပ်ကွက်');
  });
});

describe('normalizeTownshipOrDistrict', () => {
  it('normalizes township names to ...မြို့နယ် and preserves ...ခရိုင်', () => {
    assert.equal(normalizeTownshipOrDistrict('မန်တုံ'), 'မန်တုံမြို့နယ်');
    assert.equal(normalizeTownshipOrDistrict('မန်တုံမြို့'), 'မန်တုံမြို့နယ်');
    assert.equal(normalizeTownshipOrDistrict('မိုင်း၀ီး'), 'မိုင်းဝီးမြို့နယ်');
    assert.equal(normalizeTownshipOrDistrict('ကျောက်မဲ ခရိုင်'), 'ကျောက်မဲခရိုင်');
  });
});

describe('locationFuzzy', () => {
  it('catches near-duplicate village spellings like ခေးခင်းရွာ when ခေးခင်ရွာ exists', () => {
    const match = findFuzzyLocationSuggestion({
      field: 'village',
      value: 'ခေးခင်းရွာ',
      candidates: [
        { name: 'ခေးခင်ရွာ', count: 14 },
        { name: 'မန်စပ်ရွာ', count: 9 },
      ],
    });
    assert.ok(match, 'Expected a fuzzy suggestion match');
    assert.equal(match.suggestedName, 'ခေးခင်ရွာ');
    assert.equal(match.distance, 1);
  });

  it('does not warn on exact matches or numbered wards', () => {
    assert.equal(
      findFuzzyLocationSuggestion({
        field: 'village',
        value: 'ခေးခင်ရွာ',
        candidates: [{ name: 'ခေးခင်ရွာ', count: 14 }],
      }),
      null
    );
    assert.equal(
      findFuzzyLocationSuggestion({
        field: 'ward',
        value: 'ရပ်ကွက် (၂)',
        candidates: [{ name: 'ရပ်ကွက် (၁)', count: 20 }],
      }),
      null
    );
  });

  it('flags near-duplicate pairs for HQ Merge Tool', () => {
    const flagged = findNearDuplicateLocationNames(
      [
        { name: 'ခေးခင်ရွာ', count: 14 },
        { name: 'ခေးခင်းရွာ', count: 1 },
        { name: 'မန်ကောင်ရွာ', count: 10 },
      ],
      'village'
    );
    assert.equal(flagged.has('ခေးခင်ရွာ'), true);
    assert.equal(flagged.has('ခေးခင်းရွာ'), true);
    assert.equal(flagged.has('မန်ကောင်ရွာ'), false);
  });
});
