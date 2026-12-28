import React from 'react';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AuthProvider } from '@/components/AuthProvider';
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
    <AuthProvider profile={session.profile} email={session.email}>
      <AppShell profile={session.profile} email={session.email}>
        {children}
      </AppShell>
    </AuthProvider>
  );
}
