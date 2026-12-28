'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { History, Loader2, RefreshCw } from 'lucide-react';
import { fetchRecentAuditLogs, type AuditLogRow } from '@/lib/governanceApi';
import { formatYangonDateTime } from '@/lib/yangonDate';

const ACTION_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  PERIOD_LOCKED: {
    label: 'လချုပ်ပိတ်သိမ်း',
    cls: 'border-navy-300 bg-navy-50 text-navy-800 dark:border-navy-700 dark:bg-navy-950/60 dark:text-blue-200',
  },
  PERIOD_UNLOCKED: {
    label: 'အရေးပေါ်ပြန်ဖွင့်',
    cls: 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300',
  },
  ZERO_REPORT_SUBMITTED: {
    label: 'လုပ်ငန်းမရှိ (Zero)',
    cls: 'border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300',
  },
  REPORT_APPROVED: {
    label: 'အတည်ပြုပြီး',
    cls: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  REPORT_RETURNED: {
    label: 'ပြန်ပြင်ခိုင်း',
    cls: 'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950/50 dark:text-orange-300',
  },
  RATE_UPDATED: {
    label: 'နှုန်းထားပြင်ဆင်',
    cls: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  },
  LOCATION_MERGED: {
    label: 'စာလုံးပေါင်းပေါင်းစည်း',
    cls: 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  },
};

export function HqAuditLogCard({ refreshSignal = 0 }: { refreshSignal?: number }) {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchRecentAuditLogs(50);
      setLogs(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, refreshSignal]);

  const formatTargetDisplay = (row: AuditLogRow): string => {
    if (row.target_type === 'period') return `လချုပ် ${row.target_id}`;
    if (row.target_type === 'daily_report') {
      const tw = row.metadata?.township_name ? String(row.metadata.township_name) : '';
      const dt = row.metadata?.report_date ? String(row.metadata.report_date) : '';
      if (tw || dt) return `${tw} (${dt})`.trim();
      return row.target_id.slice(0, 8);
    }
    if (row.target_type === 'fee_settings') return 'ကောက်ခံငွေ နှုန်းထား';
    if (row.target_type === 'location') return row.target_id;
    return row.target_id;
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-navy-700 dark:text-blue-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              ပြင်ဆင်မှုနှင့် ပိတ်သိမ်းမှု မှတ်တမ်း (Audit Log Viewer)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              နောက်ဆုံး လုပ်ဆောင်ချက် (၅၀) ခု — ပြင်ဆင်ဖျက်သိမ်း၍မရသော လုံခြုံရေးမှတ်တမ်း
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
              <th className="border-b border-slate-200 px-3 py-2.5 text-left font-semibold dark:border-slate-700">
                အချိန် (MMT)
              </th>
              <th className="border-b border-slate-200 px-3 py-2.5 text-left font-semibold dark:border-slate-700">
                ဆောင်ရွက်သူ
              </th>
              <th className="border-b border-slate-200 px-3 py-2.5 text-center font-semibold dark:border-slate-700">
                လုပ်ဆောင်ချက်
              </th>
              <th className="border-b border-slate-200 px-3 py-2.5 text-left font-semibold dark:border-slate-700">
                ပစ်မှတ် (Target)
              </th>
              <th className="border-b border-slate-200 px-3 py-2.5 text-left font-semibold dark:border-slate-700">
                အကြောင်းရင်း / မှတ်ချက်
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                  <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                  မှတ်တမ်းများ ဖတ်ရှုနေပါသည်...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                  မှတ်တမ်း မရှိသေးပါ
                </td>
              </tr>
            ) : (
              logs.map((row) => {
                const badge = ACTION_BADGE_MAP[row.action] || {
                  label: row.action,
                  cls: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
                };
                return (
                  <tr
                    key={row.id}
                    className="border-b border-slate-100 last:border-b-0 odd:bg-white even:bg-slate-50/50 dark:border-slate-800 dark:odd:bg-transparent dark:even:bg-slate-900/30"
                  >
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-600 dark:text-slate-400">
                      {formatYangonDateTime(row.created_at)}
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {row.actor_name}
                      </span>
                      <span className="ml-1.5 text-[10px] text-slate-500">
                        ({row.actor_role})
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                      {formatTargetDisplay(row)}
                    </td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                      {row.reason || '-'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
