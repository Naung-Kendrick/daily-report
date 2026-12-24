import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { findLocalTestAccount, LOCAL_ACCOUNT_COOKIE } from '@/lib/localAccounts';
import type { Profile } from '@/types/report';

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

export async function getCurrentUserAndProfile(): Promise<{
  userId: string;
  email: string;
  profile: Profile;
} | null> {
  if (!isServerSupabaseConfigured()) {
    // Local Test Mode (Supabase closed): authenticate via local test account cookie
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
}
