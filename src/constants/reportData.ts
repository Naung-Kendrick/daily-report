export const DEPARTMENT_NAME_MM =
  'တအာင်းပြည်အစိုးရ လူဝင်မှုကြီးကြပ်ရေးနှင့် မှတ်ပုံတင်စိစစ်ထုတ်ပေးရေးဌာန';

export const DEPARTMENT_NAME_EN =
  "Ta'ang Land Immigration & Registration Verification Department";

export const TOWNSHIP_DIRECTORY = [
  { name: 'နမ့်ဆန်မြို့နယ်', slug: 'Namhsan' },
  { name: 'မန်တုံမြို့နယ်', slug: 'Manton' },
  { name: 'နမ္မတူမြို့နယ်', slug: 'Namtu' },
  { name: 'နမ့်ခမ်းမြို့နယ်', slug: 'Namkham' },
  { name: 'မိုင်းဝီးမြို့နယ်', slug: 'Mongwee' },
  { name: 'မိုင်းဘော်မြို့နယ်', slug: 'Mongbaw' },
  { name: 'မိုင်းငေါ့မြို့နယ်', slug: 'Mongngawt' },
] as const;

export const OFFICIAL_TOWNSHIPS = [
  'နမ့်ဆန်မြို့နယ်',
  'မန်တုံမြို့နယ်',
  'နမ္မတူမြို့နယ်',
  'နမ့်ခမ်းမြို့နယ်',
  'မိုင်းဝီးမြို့နယ်',
  'မိုင်းဘော်မြို့နယ်',
  'မိုင်းငေါ့မြို့နယ်',
] as const;

export const ADDITIONAL_ORIGIN_TOWNSHIPS = [
  'ကျောက်မဲမြို့နယ်',
  'ကွတ်ခိုင်မြို့နယ်',
  'မိုင်းလုံမြို့နယ်',
  'မိုးကုတ်မြို့နယ်',
  'နမ့်ဖက်ကာမြို့နယ်',
  'မိုင်းယော်မြို့နယ်',
  'သီပေါမြို့နယ်',
  'လားရှိုးမြို့နယ်',
  'မူဆယ်မြို့နယ်',
  'နောင်ချိုမြို့နယ်',
  'မန်ဟီးရိုးမြို့နယ်',
  'တန့်ယန်းမြို့နယ်',
] as const;

export const DEFAULT_MASTER_TOWNSHIPS = [
  ...OFFICIAL_TOWNSHIPS.map((name, idx) => ({
    id: `core-${idx + 1}`,
    name,
    is_reporting_office: true,
    sort_order: idx + 1,
    is_active: true,
  })),
  ...ADDITIONAL_ORIGIN_TOWNSHIPS.map((name, idx) => ({
    id: `extra-${idx + 1}`,
    name,
    is_reporting_office: false,
    sort_order: 10 + idx,
    is_active: true,
  })),
] as const;

export type OfficialTownship = (typeof OFFICIAL_TOWNSHIPS)[number];

export const TOWNSHIP_NAME_TO_SLUG: Record<string, string> = {
  'နမ့်ဆန်မြို့နယ်': 'Namhsan',
  'မန်တုံမြို့နယ်': 'Manton',
  'နမ္မတူမြို့နယ်': 'Namtu',
  'နမ့်ခမ်းမြို့နယ်': 'Namkham',
  'မိုင်းဝီးမြို့နယ်': 'Mongwee',
  'မိုင်းဘော်မြို့နယ်': 'Mongbaw',
  'မိုင်းငေါ့မြို့နယ်': 'Mongngawt',
  'ရုံးချုပ်': 'HQ',
};

export function getTownshipSlug(townshipName: string): string {
  return TOWNSHIP_NAME_TO_SLUG[townshipName] || 'Township';
}

export const DEFAULT_ETHNICITIES = [
  'တအာင်း',
  'ရှမ်း',
  'တရုတ်',
  'ချင်း',
  'လီဆူ',
  'ခိုလုံလီရှော',
  'ဘင်္ဂလီ',
  'ဗမာ',
  'အိန္ဒိယ',
  'ကရင်',
  'ကချင်',
  'ပါကစ္စတန်',
  'ဓနု',
  'ဘင်္ဂလားဒေ့ရှ်',
  'မွန်',
  'မုန်းဝန်း',
  'ကိုးကန့်',
  'ဝ',
  'ဂေါ်ရခါး',
  'နီပေါလ်',
  'ဟိန္ဒူ',
  'ပအိုဝ်း',
  'ရခိုင်',
  'လွယ်လ',
  'လားဟူ',
  'ယင်းဘော်',
  'ကယန်း',
  'ရိုယာ',
  'ကယား',
  'ကယော',
  'အင်း',
  'မိုင်းသား',
] as const;

export const ADDITIONAL_ETHNICITIES = [
  'အာခါ',
  'တောင်ရိုး',
  'အင်းသား',
  'ယင်းနက်',
  'ယင်းကြား',
  'ကဒူး',
  'ကနန်း',
  'နာဂ',
  'မရမာကြီး',
  'သက်',
  'မြို',
  'ဒိုင်းနက်',
  'ခမီ',
  'ရှမ်းနီ',
  'ခန္တီးရှမ်း',
  'ကော်',
  'မုံးဝန်းဗမာ',
  'အခြား',
] as const;

export const ALL_MASTER_ETHNICITIES: readonly string[] = [
  ...DEFAULT_ETHNICITIES,
  ...ADDITIONAL_ETHNICITIES,
];

export const COMPACT_STARTER_ETHNICITIES = [
  'တအာင်း',
  'ရှမ်း',
  'တရုတ်',
  'ဗမာ',
  'လီဆူ',
  'ကချင်',
  'ဂေါ်ရခါး',
  'ကိုးကန့်',
] as const;

export const FEE_RATES = {
  HOUSEHOLD_MMK: 10000,
  SMART_CARD_MMK: 10000,
  HH_BAG_MMK: 2000,
  SC_BAG_MMK: 2000,
} as const;

export const STATUS_LABELS: Record<
  'draft' | 'submitted' | 'approved' | 'returned' | 'pending',
  { mm: string; en: string }
> = {
  draft: { mm: 'မူကြမ်း', en: 'Draft' },
  submitted: { mm: 'ပေးပို့ပြီး', en: 'Submitted' },
  approved: { mm: 'အတည်ပြုပြီး', en: 'Approved' },
  returned: { mm: 'ပြန်ပြင်ခိုင်းထား', en: 'Returned' },
  pending: { mm: 'မပေးပို့ရသေး', en: 'Pending' },
};

export const RELIGION_COLUMNS = [
  { key: 'rel_buddhist', mm: 'ဗုဒ္ဓ', en: 'Buddhist' },
  { key: 'rel_christian', mm: 'ခရစ်ယာန်', en: 'Christian' },
  { key: 'rel_islam', mm: 'အစ္စလာမ်', en: 'Islam' },
  { key: 'rel_hindu', mm: 'ဟိန္ဒူ', en: 'Hindu' },
  { key: 'rel_animist', mm: 'နတ်', en: 'Animist' },
] as const;
