'use client';

import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { Profile } from '@/types/report';

interface AuthContextValue {
  profile: Profile;
  email: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  profile: Profile;
  email: string;
  children: React.ReactNode;
}

/**
 * Holds the server-verified user profile once per dashboard session so switching
 * between sibling tabs never triggers redundant `profiles` DB queries.
 */
export function AuthProvider({ profile, email, children }: AuthProviderProps) {
  const value = useMemo(() => ({ profile, email }), [profile, email]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth() must be used inside <AuthProvider>');
  }
  return ctx;
}

/**
 * Defense-in-depth client role guard for HQ-only pages (paired with server-side
 * enforcement in `(dashboard)/hq/layout.tsx` and Supabase RLS).
 */
export function RequireHqAdmin({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (profile.role === 'viewer') {
      router.replace('/viewer/dashboard');
    } else if (profile.role !== 'hq_admin') {
      router.replace('/township/entry');
    }
  }, [profile.role, router]);

  if (profile.role !== 'hq_admin') {
    return null;
  }

  return <>{children}</>;
}
