import React from 'react';
import { redirect } from 'next/navigation';
import { HqPrintSheet } from '@/components/HqPrintSheet';
import { formatDateDDMMYYYY, getTodayIsoDate } from '@/lib/format';
import {
  createServerSupabaseClient,
  getCurrentUserAndProfile,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';
import type { DailyReportWithEntries, HqPeriodType, PopulationEntry } from '@/types/report';

export const dynamic = 'force-dynamic';

export default async function PrintHqConsolidatedPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    from?: string;
    to?: string;
    period?: HqPeriodType;
    view?: string;
  }>;
}) {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');
  if (session.profile.role !== 'hq_admin' && session.profile.role !== 'viewer') {
    redirect('/township/entry');
  }

  const params = await searchParams;
  const viewMode: 'office' | 'origin' = params.view === 'origin' ? 'origin' : 'office';
  const today = getTodayIsoDate();
  const isSingle = Boolean(params.date) || (!params.from && !params.to);
  const fromDate = isSingle ? params.date || today : params.from || today;
  const toDate = isSingle ? params.date || today : params.to || fromDate;

  const dateLabel =
    fromDate === toDate
      ? `${formatDateDDMMYYYY(fromDate)} ရက်နေ့`
      : `${formatDateDDMMYYYY(fromDate)} မှ ${formatDateDDMMYYYY(toDate)} အထိ`;

  const periodType: HqPeriodType = params.period || (fromDate === toDate ? 'daily' : 'custom');

  if (!isServerSupabaseConfigured()) {
    return (
      <HqPrintSheet
        fromDate={fromDate}
        toDate={toDate}
        dateLabel={dateLabel}
        periodType={periodType}
        viewMode={viewMode}
        initialReports={[]}
        useLocalStore={true}
      />
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from('daily_reports')
    .select(
      `
      *,
      population_entries (*)
    `
    )
    .gte('report_date', fromDate)
    .lte('report_date', toDate)
    .order('report_date', { ascending: false })
    .order('township_name', { ascending: true });

  const reports: DailyReportWithEntries[] = (data || []).map((raw) => {
    const entries: PopulationEntry[] = ((raw.population_entries as Record<string, unknown>[]) || [])
      .sort((a, b) => Number(a.row_order ?? 0) - Number(b.row_order ?? 0))
      .map((r, idx) => ({
        id: String(r.id),
        clientKey: String(r.id || `entry-${idx}`),
        daily_report_id: String(r.daily_report_id),
        row_order: Number(r.row_order ?? idx),
        entry_township: String(r.entry_township ?? '').trim() || String(raw.township_name ?? ''),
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

    return {
      ...(raw as Omit<DailyReportWithEntries, 'population_entries'>),
      population_entries: entries,
    };
  });

  return (
    <HqPrintSheet
      fromDate={fromDate}
      toDate={toDate}
      dateLabel={dateLabel}
      periodType={periodType}
      viewMode={viewMode}
      initialReports={reports}
      useLocalStore={false}
    />
  );
}
