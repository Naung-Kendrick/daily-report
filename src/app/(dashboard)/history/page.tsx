import React from 'react';
import { redirect } from 'next/navigation';
import { HistoryArchiveClient } from '@/components/HistoryArchiveClient';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ township?: string; from?: string; to?: string }>;
}) {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');

  const params = await searchParams;

  return (
    <HistoryArchiveClient
      profile={session.profile}
      initialTownship={params.township}
      initialFrom={params.from}
      initialTo={params.to}
    />
  );
}
