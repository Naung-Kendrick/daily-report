import { cache } from 'react';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { findLocalTestAccount, LOCAL_ACCOUNT_COOKIE } from '@/lib/localAccounts';
import type { PopulationEntry, Profile } from '@/types/report';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(id: string): boolean {
  return UUID_REGEX.test(id);
}

export function mapServerPopulationEntries(
  rawEntries: unknown,
  fallbackTownshipName: string
): PopulationEntry[] {
  return ((rawEntries as Record<string, unknown>[]) || [])
    .sort((a, b) => Number(a.row_order ?? 0) - Number(b.row_order ?? 0))
    .map((r, idx) => ({
      id: String(r.id),
      clientKey: String(r.id || `entry-${idx}`),
      daily_report_id: String(r.daily_report_id),
      row_order: Number(r.row_order ?? idx),
      entry_township: String(r.entry_township ?? '').trim() || fallbackTownshipName,
      ward: String(r.ward ?? ''),
      village_tract: String(r.village_tract ?? ''),
      village: String(r.village ?? ''),
      households: Number(r.households ?? 0),
      pop_male: Number(r.pop_male ?? 0),
      pop_female: Number(r.pop_female ?? 0),
      pop_total: Number(r.pop_total ?? 0),
      u16_male: Number(r.u16_male ?? 0),
      u16_female: Number(r.u16_female ?? 0),
      a16_60_male: Number(r.a16_60_male ?? 0),
      a16_60_female: Number(r.a16_60_female ?? 0),
      o60_male: Number(r.o60_male ?? 0),
      o60_female: Number(r.o60_female ?? 0),
      rel_buddhist: Number(r.rel_buddhist ?? 0),
      rel_christian: Number(r.rel_christian ?? 0),
      rel_islam: Number(r.rel_islam ?? 0),
      rel_hindu: Number(r.rel_hindu ?? 0),
      rel_animist: Number(r.rel_animist ?? 0),
      ethnicities: (r.ethnicities as Record<string, number>) || {},
      remarks: String(r.remarks ?? ''),
    }));
}

export function isServerSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      url.startsWith('http') &&
      !url.includes('your-project-id') &&
      !key.includes('your-supabase-anon-key')
  );
}

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key';

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where setting cookies is ignored.
          // Middleware handles session refresh.
        }
      },
    },
  });
}

/**
 * Per-request memoized server session & profile loader.
 * Using React `cache()` guarantees layout.tsx + nested layout/page.tsx within
 * the same SSR request execute `getUser()` and `profiles` SELECT at most ONCE.
 */
export const getCurrentUserAndProfile = cache(async (): Promise<{
  userId: string;
  email: string;
  profile: Profile;
} | null> => {
  if (!isServerSupabaseConfigured()) {
    // Security: Fail closed in production — never trust unsigned local test cookies in prod
    // unless explicitly enabled via ALLOW_LOCAL_TEST_MODE=true.
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ALLOW_LOCAL_TEST_MODE !== 'true'
    ) {
      return null;
    }

    // Local Test Mode (development only): authenticate via local test account cookie
    const cookieStore = await cookies();
    const rawEmail = cookieStore.get(LOCAL_ACCOUNT_COOKIE)?.value;
    const decodedEmail = rawEmail ? decodeURIComponent(rawEmail) : null;
    const account = findLocalTestAccount(decodedEmail);
    if (!account) {
      return null;
    }
    return {
      userId: account.profile.id,
      email: account.email,
      profile: account.profile,
    };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, township_name, township_slug, created_at, updated_at')
    .eq('id', user.id)
    .single();

  if (profileError || !profile) {
    return null;
  }

  return {
    userId: user.id,
    email: user.email || '',
    profile: profile as Profile,
  };
});
