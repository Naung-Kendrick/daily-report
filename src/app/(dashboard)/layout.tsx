import React from 'react';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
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

  return (
    <AppShell profile={session.profile} email={session.email}>
      {children}
    </AppShell>
  );
}
