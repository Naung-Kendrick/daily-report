'use client';

import React, { useState } from 'react';
import { FileDown, Printer, Type } from 'lucide-react';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';

const QA_SAMPLES = [
  'ခိုလုံလီရှော',
  'ဘင်္ဂလားဒေ့ရှ်',
  'ဂေါ်ရခါး',
  'မုံးဝန်းဗမာ',
  'ရှမ်းနီ',
  'ခန္တီးရှမ်း',
  'ယင်းဘော်',
  'ကျေးရွာ',
  'ကောက်ခံရရှိငွေ',
];

export function BurmesePrintQaCard() {
  const [testingPdf, setTestingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTestPdf = async () => {
    setTestingPdf(true);
    setError(null);
    try {
      const { exportBurmeseGlyphQaPdf } = await import('@/lib/pdfExport');
      await exportBurmeseGlyphQaPdf();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'QA PDF ထုတ်ယူ၍မရပါ။');
    } finally {
      setTestingPdf(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-50 text-navy-700 dark:bg-navy-900/60 dark:text-navy-200">
            <Type className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              မြန်မာဖောင့်နှင့် PDF/Print စမ်းသပ်စစ်ဆေးချက် (Burmese Glyph & Print QA)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Pyidaungsu / Noto Sans Myanmar ပါဌ်ဆင့်နှင့် ဂဏန်းများ ပြတ်တောက်မှုမရှိကြောင်း စမ်းသပ်ရန်
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleTestPdf}
            disabled={testingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{testingPdf ? 'Generating...' : 'Test QA PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Test Print</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4 text-black">
        <p className="text-center text-sm font-bold leading-relaxed text-[#1b365d]">
          {DEPARTMENT_NAME_MM}
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs leading-relaxed">
          {QA_SAMPLES.map((word) => (
            <span
              key={word}
              className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 font-medium"
            >
              {word}
            </span>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs tabular-nums">
          <span>
            <strong>Comma Number:</strong> 12,345,678
          </span>
          <span>
            <strong>Burmese Numerals:</strong> ၁၆ • ၆၀ • ၁၀,၀၀၀ • ၂,၀၀၀
          </span>
        </div>
      </div>
    </div>
  );
}
