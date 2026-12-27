import React from 'react';
import { redirect } from 'next/navigation';
import { HqPrintSheet } from '@/components/HqPrintSheet';
import { formatDateDDMMYYYY, getTodayIsoDate } from '@/lib/format';
import {
  createServerSupabaseClient,
  getCurrentUserAndProfile,
  isServerSupabaseConfigured,
  mapServerPopulationEntries,
} from '@/lib/supabase/server';
import type { DailyReportWithEntries, HqPeriodType } from '@/types/report';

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
  if (session.profile.role === 'viewer') redirect('/viewer/dashboard');
  if (session.profile.role !== 'hq_admin') {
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

  const reports: DailyReportWithEntries[] = (data || []).map((raw) => ({
    ...(raw as Omit<DailyReportWithEntries, 'population_entries'>),
    population_entries: mapServerPopulationEntries(
      raw.population_entries,
      String(raw.township_name ?? '')
    ),
  }));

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
