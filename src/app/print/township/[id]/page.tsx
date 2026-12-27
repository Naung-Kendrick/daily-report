import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { TownshipPrintSheet } from '@/components/TownshipPrintSheet';
import {
  createServerSupabaseClient,
  getCurrentUserAndProfile,
  isServerSupabaseConfigured,
  isValidUuid,
  mapServerPopulationEntries,
} from '@/lib/supabase/server';
import type { DailyReportWithEntries } from '@/types/report';

export const dynamic = 'force-dynamic';

export default async function PrintTownshipReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');
  if (session.profile.role === 'viewer') redirect('/viewer/dashboard');

  const { id } = await params;

  if (!isServerSupabaseConfigured()) {
    return <TownshipPrintSheet reportId={id} initialReport={null} useLocalStore={true} />;
  }

  if (!isValidUuid(id)) notFound();

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('daily_reports')
    .select(
      `
      *,
      population_entries (*)
    `
    )
    .eq('id', id)
    .maybeSingle();

  if (error || !data) notFound();

  // Defense-in-depth ownership check alongside Supabase RLS
  if (
    session.profile.role === 'township_user' &&
    data.township_name !== session.profile.township_name
  ) {
    notFound();
  }

  const report: DailyReportWithEntries = {
    ...(data as Omit<DailyReportWithEntries, 'population_entries'>),
    population_entries: mapServerPopulationEntries(
      data.population_entries,
      String(data.township_name ?? '')
    ),
  };

  return <TownshipPrintSheet reportId={id} initialReport={report} useLocalStore={false} />;
}
