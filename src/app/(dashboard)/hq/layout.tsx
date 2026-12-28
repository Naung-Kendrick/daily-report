import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * Server-side HQ Admin guard mounted once for all `/hq/*` routes.
 * Switching between `/hq/dashboard`, `/hq/missing-tracker`, and `/hq/settings`
 * keeps this layout mounted without re-querying `profiles` on every tab click.
 */
export default async function HqLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentUserAndProfile();
  if (!session) {
    redirect('/login');
  }
  if (session.profile.role === 'viewer') {
    redirect('/viewer/dashboard');
  }
  if (session.profile.role !== 'hq_admin') {
    redirect('/township/entry');
  }

  return <>{children}</>;
}
