import type { Profile } from '@/types/report';

export const LOCAL_ACCOUNT_COOKIE = 'taang_local_account';
export const LOCAL_TEST_PASSWORD = '12345678';

/**
 * Allows easy login shorthand (e.g. "centraloffice.com" -> "hq@centraloffice.com",
 * "namtu.com" -> "user@namtu.com", or just "namtu" -> "user@namtu.com")
 * while keeping full email addresses working normally for Supabase Auth.
 */
export function normalizeLoginEmail(raw: string): string {
  const input = raw.trim().toLowerCase();
  if (!input) return '';
  if (input.includes('@')) return input;
  if (input === 'centraloffice.com' || input === 'centraloffice' || input === 'hq') {
    return 'hq@centraloffice.com';
  }
  if (input === 'viewer.com' || input === 'viewer') {
    return 'viewer@centraloffice.com';
  }
  if (input.endsWith('.com')) {
    return `user@${input}`;
  }
  return `user@${input}.com`;
}

export interface LocalTestAccount {
  email: string;
  password: string;
  profile: Profile;
}

export const LOCAL_TEST_ACCOUNTS: LocalTestAccount[] = [
  {
    email: 'hq@centraloffice.com',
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
    email: 'viewer@centraloffice.com',
    password: LOCAL_TEST_PASSWORD,
    profile: {
      id: '00000000-0000-0000-0000-000000000009',
      full_name: 'ရုံးချုပ် ကြည့်ရှုသူ (Viewer)',
      role: 'viewer',
      township_name: 'ရုံးချုပ်',
      township_slug: 'HQ',
    },
  },
  {
    email: 'user@namhsan.com',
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
    email: 'user@manton.com',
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
    email: 'user@namtu.com',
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
    email: 'user@namkham.com',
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
    email: 'user@mongwee.com',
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
    email: 'user@mongbaw.com',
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
    email: 'user@mongngawt.com',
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
  const normalized = normalizeLoginEmail(email);
  return LOCAL_TEST_ACCOUNTS.find((a) => a.email.toLowerCase() === normalized) || null;
}

export function setLocalAccountCookie(email: string): void {
  if (typeof document === 'undefined') return;
  const secureAttr =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${LOCAL_ACCOUNT_COOKIE}=${encodeURIComponent(email)}; path=/; max-age=86400; SameSite=Lax${secureAttr}`;
}

export function clearLocalAccountCookie(): void {
  if (typeof document === 'undefined') return;
  const secureAttr =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${LOCAL_ACCOUNT_COOKIE}=; path=/; max-age=0; SameSite=Lax${secureAttr}`;
}
