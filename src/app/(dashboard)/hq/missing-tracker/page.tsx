import React from 'react';
import { redirect } from 'next/navigation';
import { MissingTrackerClient } from '@/components/MissingTrackerClient';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function MissingTrackerPage() {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');
  if (session.profile.role === 'viewer') {
    redirect('/viewer/dashboard');
  }
  if (session.profile.role !== 'hq_admin') {
    redirect('/township/entry');
  }

  return <MissingTrackerClient />;
}
