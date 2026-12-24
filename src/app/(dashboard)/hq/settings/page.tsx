import React from 'react';
import { redirect } from 'next/navigation';
import { HqFeeSettingsClient } from '@/components/HqFeeSettingsClient';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HqSettingsPage() {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');
  if (session.profile.role !== 'hq_admin') redirect('/township/entry');

  return <HqFeeSettingsClient profile={session.profile} />;
}
