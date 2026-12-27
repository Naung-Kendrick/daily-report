import React from 'react';
import { redirect } from 'next/navigation';
import { ExecutiveViewerClient } from '@/components/ExecutiveViewerClient';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ViewerDashboardPage() {
  const session = await getCurrentUserAndProfile();
  if (!session) {
    redirect('/login');
  }

  if (session.profile.role !== 'viewer' && session.profile.role !== 'hq_admin') {
    redirect('/township/entry');
  }

  return <ExecutiveViewerClient profile={session.profile} email={session.email} />;
}
