import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { PreviewReportClient } from '@/components/PreviewReportLoader';
import { TownshipReportViewer } from '@/components/TownshipReportViewer';
import {
  createServerSupabaseClient,
  getCurrentUserAndProfile,
  isServerSupabaseConfigured,
  isValidUuid,
  mapServerPopulationEntries,
} from '@/lib/supabase/server';
import type { DailyReportWithEntries } from '@/types/report';

export const dynamic = 'force-dynamic';

async function loadReportServer(id: string): Promise<DailyReportWithEntries | null> {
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

  if (error || !data) return null;

  return {
    ...(data as Omit<DailyReportWithEntries, 'population_entries'>),
    population_entries: mapServerPopulationEntries(
      data.population_entries,
      String(data.township_name ?? '')
    ),
  };
}

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');

  const { id } = await params;

  if (!isServerSupabaseConfigured()) {
    return <PreviewReportClient id={id} mode="view" profile={session.profile} />;
  }

  if (!isValidUuid(id)) notFound();

  const report = await loadReportServer(id);
  if (!report) notFound();

  // Defense-in-depth ownership check alongside Supabase RLS
  if (
    session.profile.role === 'township_user' &&
    report.township_name !== session.profile.township_name
  ) {
    notFound();
  }

  return <TownshipReportViewer profile={session.profile} initialReport={report} />;
}
