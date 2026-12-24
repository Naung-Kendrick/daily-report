import type { Profile } from '@/types/report';

export const LOCAL_ACCOUNT_COOKIE = 'taang_local_account';
export const LOCAL_TEST_PASSWORD = '123456';

export interface LocalTestAccount {
  email: string;
  password: string;
  profile: Profile;
}

export const LOCAL_TEST_ACCOUNTS: LocalTestAccount[] = [
  {
    email: 'hq@taang-immigration.gov',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000001',
      full_name: 'ရုံးချုပ် စီမံခန့်ခွဲသူ (HQ Admin)',
      role: 'hq_admin',
      township_name: 'ရုံးချုပ်',
      township_slug: 'HQ',
    },
  },
  {
    email: 'namhsan@taang-immigration.gov',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000002',
      full_name: 'နမ့်ဆန်မြို့နယ် စာရင်းပြုစုသူ',
      role: 'township_user',
      township_name: 'နမ့်ဆန်မြို့နယ်',
      township_slug: 'Namhsan',
    },
  },
  {
    email: 'manton@taang-immigration.gov',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000003',
      full_name: 'မန်တုံမြို့နယ် စာရင်းပြုစုသူ',
      role: 'township_user',
      township_name: 'မန်တုံမြို့နယ်',
      township_slug: 'Manton',
    },
  },
  {
    email: 'namtu@taang-immigration.gov',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000004',
      full_name: 'နမ္မတူမြို့နယ် စာရင်းပြုစုသူ',
      role: 'township_user',
      township_name: 'နမ္မတူမြို့နယ်',
      township_slug: 'Namtu',
    },
  },
  {
    email: 'namkham@taang-immigration.gov',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000005',
      full_name: 'နမ့်ခမ်းမြို့နယ် စာရင်းပြုစုသူ',
      role: 'township_user',
      township_name: 'နမ့်ခမ်းမြို့နယ်',
      township_slug: 'Namkham',
    },
  },
  {
    email: 'mongwee@taang-immigration.gov',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000006',
      full_name: 'မိုင်းဝီးမြို့နယ် စာရင်းပြုစုသူ',
      role: 'township_user',
      township_name: 'မိုင်းဝီးမြို့နယ်',
      township_slug: 'Mongwee',
    },
  },
  {
    email: 'mongbaw@taang-immigration.gov',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000007',
      full_name: 'မိုင်းဘော်မြို့နယ် စာရင်းပြုစုသူ',
      role: 'township_user',
      township_name: 'မိုင်းဘော်မြို့နယ်',
      township_slug: 'Mongbaw',
    },
  },
  {
    email: 'mongngawt@taang-immigration.gov',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000008',
      full_name: 'မိုင်းငေါ့မြို့နယ် စာရင်းပြုစုသူ',
      role: 'township_user',
      township_name: 'မိုင်းငေါ့မြို့နယ်',
      township_slug: 'Mongngawt',
    },
  },
];

export function findLocalTestAccount(email: string | undefined | null): LocalTestAccount | null {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  return LOCAL_TEST_ACCOUNTS.find((a) => a.email.toLowerCase() === normalized) || null;
}

export function setLocalAccountCookie(email: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${LOCAL_ACCOUNT_COOKIE}=${encodeURIComponent(email)}; path=/; max-age=86400; SameSite=Lax`;
}

export function clearLocalAccountCookie(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${LOCAL_ACCOUNT_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}
