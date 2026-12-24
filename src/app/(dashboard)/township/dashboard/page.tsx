import React from 'react';
import { redirect } from 'next/navigation';
import { TownshipDashboardClient } from '@/components/TownshipDashboardClient';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function TownshipDashboardPage() {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');

  return <TownshipDashboardClient profile={session.profile} />;
}
