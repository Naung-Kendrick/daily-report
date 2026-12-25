import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { PreviewReportClient } from '@/components/PreviewReportLoader';
import { TownshipEntryForm } from '@/components/TownshipEntryForm';
import {
  createServerSupabaseClient,
  getCurrentUserAndProfile,
  isServerSupabaseConfigured,
  isValidUuid,
  mapServerPopulationEntries,
} from '@/lib/supabase/server';
import type { DailyReportWithEntries } from '@/types/report';

export const dynamic = 'force-dynamic';

export default async function EditReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');

  const { id } = await params;
  if (session.profile.role === 'viewer') redirect(`/reports/${id}`);

  if (!isServerSupabaseConfigured()) {
    return <PreviewReportClient id={id} mode="edit" profile={session.profile} />;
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

  // Defense-in-depth ownership & edit-lock enforcement alongside Supabase RLS
  if (session.profile.role === 'township_user') {
    if (data.township_name !== session.profile.township_name) {
      notFound();
    }
    if (data.status === 'submitted' || data.status === 'approved') {
      redirect(`/reports/${id}`);
    }
  }

  const report: DailyReportWithEntries = {
    ...(data as Omit<DailyReportWithEntries, 'population_entries'>),
    population_entries: mapServerPopulationEntries(
      data.population_entries,
      String(data.township_name ?? '')
    ),
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          အစီရင်ခံစာ ပြင်ဆင်ရန် — {report.township_name}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Edit Daily Report ({report.report_date})
        </p>
      </div>
      <TownshipEntryForm profile={session.profile} initialReport={report} />
    </div>
  );
}
