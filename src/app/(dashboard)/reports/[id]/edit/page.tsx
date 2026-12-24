import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { PreviewReportClient } from '@/components/PreviewReportLoader';
import { TownshipEntryForm } from '@/components/TownshipEntryForm';
import {
  createServerSupabaseClient,
  getCurrentUserAndProfile,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';
import type { DailyReportWithEntries, PopulationEntry } from '@/types/report';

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

  const entries: PopulationEntry[] = ((data.population_entries as Record<string, unknown>[]) || [])
    .sort((a, b) => Number(a.row_order ?? 0) - Number(b.row_order ?? 0))
    .map((r, idx) => ({
      id: String(r.id),
      clientKey: String(r.id || `entry-${idx}`),
      daily_report_id: String(r.daily_report_id),
      row_order: Number(r.row_order ?? idx),
      ward: String(r.ward ?? ''),
      village_tract: String(r.village_tract ?? ''),
      village: String(r.village ?? ''),
      households: Number(r.households ?? 0),
      pop_male: Number(r.pop_male ?? 0),
      pop_female: Number(r.pop_female ?? 0),
      pop_total: Number(r.pop_total ?? 0),
      u16_male: Number(r.u16_male ?? 0),
      u16_female: Number(r.u16_female ?? 0),
      a16_60_male: Number(r.a16_60_male ?? 0),
      a16_60_female: Number(r.a16_60_female ?? 0),
      o60_male: Number(r.o60_male ?? 0),
      o60_female: Number(r.o60_female ?? 0),
      rel_buddhist: Number(r.rel_buddhist ?? 0),
      rel_christian: Number(r.rel_christian ?? 0),
      rel_islam: Number(r.rel_islam ?? 0),
      rel_hindu: Number(r.rel_hindu ?? 0),
      rel_animist: Number(r.rel_animist ?? 0),
      ethnicities: (r.ethnicities as Record<string, number>) || {},
      remarks: String(r.remarks ?? ''),
    }));

  const report: DailyReportWithEntries = {
    ...(data as Omit<DailyReportWithEntries, 'population_entries'>),
    population_entries: entries,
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
