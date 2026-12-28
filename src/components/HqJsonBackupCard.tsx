'use client';

import React, { useState } from 'react';
import { CheckCircle2, Database, Download, Info, Loader2 } from 'lucide-react';
import { downloadFullJsonBackup } from '@/lib/governanceApi';

export function HqJsonBackupCard() {
  const [downloading, setDownloading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [result, setResult] = useState<{
    filename: string;
    counts: Record<string, number>;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleBackup = async () => {
    setDownloading(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const res = await downloadFullJsonBackup((status) => setProgressText(status));
      setResult(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Backup ဒေါင်းလုဒ်ဆွဲရာတွင် အမှားဖြစ်ပွားပါသည်။'
      );
    } finally {
      setDownloading(false);
      setProgressText(null);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-navy-700 dark:text-blue-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              စနစ်တစ်ခုလုံး Backup ဒေါင်းလုဒ်ဆွဲရန် (Full JSON Backup)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              daily_reports, population_entries, fee_settings, master_townships, locked_periods နှင့် audit_logs အားလုံး ပါဝင်သည်
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <span>
            လကုန်တိုင်း Excel/PDF များနှင့်အတူ ဤ JSON Backup ဖိုင်ကို Hard Disk နှင့် Google Drive
            တွင် သိမ်းဆည်းထားပါ
          </span>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {result && (
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Backup ဖိုင် ({result.filename}) ဒေါင်းလုဒ်ဆွဲပြီးပါပြီ</span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] tabular-nums">
              {Object.entries(result.counts).map(([tbl, cnt]) => (
                <span
                  key={tbl}
                  className="rounded border border-emerald-200 bg-white/80 px-2 py-0.5 dark:border-emerald-800 dark:bg-slate-900/60"
                >
                  {tbl}: <strong>{cnt.toLocaleString('en-US')}</strong>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="button"
            disabled={downloading}
            onClick={handleBackup}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-navy-700 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-navy-800 disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{downloading ? progressText || 'Backup စုစည်းနေသည်...' : 'Full Database Backup (.json)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
