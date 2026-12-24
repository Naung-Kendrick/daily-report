'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { TownshipEntryForm } from '@/components/TownshipEntryForm';
import { TownshipReportViewer } from '@/components/TownshipReportViewer';
import { getPreviewReports } from '@/lib/mockStore';
import type { DailyReportWithEntries, Profile } from '@/types/report';

export function PreviewReportClient({
  id,
  mode,
  profile,
}: {
  id: string;
  mode: 'view' | 'edit';
  profile: Profile;
}) {
  const [report, setReport] = useState<DailyReportWithEntries | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const found = getPreviewReports().find((r) => r.id === id) || null;
    setReport(found);
    setLoaded(true);
  }, [id]);

  if (!loaded) {
    return (
      <div className="p-8 text-center text-xs text-slate-500">
        စာရင်း ဖတ်ရှုနေပါသည်...
      </div>
    );
  }

  if (!report) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-[#111b2e]">
        <p className="text-sm font-bold text-slate-900 dark:text-white">
          အစီရင်ခံစာ မတွေ့ရှိပါ
        </p>
        <Link
          href="/hq/dashboard"
          className="mt-4 inline-block rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-white"
        >
          ပင်မစာမျက်နှာသို့ ပြန်သွားမည်
        </Link>
      </div>
    );
  }

  if (mode === 'edit') {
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
        <TownshipEntryForm profile={profile} initialReport={report} />
      </div>
    );
  }

  return <TownshipReportViewer profile={profile} initialReport={report} />;
}
