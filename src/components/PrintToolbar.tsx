'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import type { DailyReportWithEntries, HqPeriodType } from '@/types/report';

interface PrintToolbarProps {
  backHref: string;
  title: string;
  mode: 'township' | 'hq';
  townshipReport?: DailyReportWithEntries;
  hqData?: {
    dateLabel: string;
    fromDate: string;
    toDate: string;
    periodType?: HqPeriodType;
    reports: DailyReportWithEntries[];
  };
}

export function PrintToolbar({
  backHref,
  title,
  mode,
  townshipReport,
  hqData,
}: PrintToolbarProps) {
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const { exportHqConsolidatedExcel, exportTownshipReportExcel } = await import(
        '@/lib/excelExport'
      );
      if (mode === 'township' && townshipReport) {
        await exportTownshipReportExcel(townshipReport, townshipReport.population_entries);
      } else if (mode === 'hq' && hqData) {
        await exportHqConsolidatedExcel(hqData);
      }
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const { exportHqConsolidatedPdf, exportTownshipReportPdf } = await import(
        '@/lib/pdfExport'
      );
      if (mode === 'township' && townshipReport) {
        await exportTownshipReportPdf(townshipReport, townshipReport.population_entries);
      } else if (mode === 'hq' && hqData) {
        await exportHqConsolidatedPdf(hqData);
      }
    } catch (err) {
      window.alert(
        err instanceof Error ? `PDF Export Error: ${err.message}` : 'PDF ထုတ်ယူရာတွင် အမှားဖြစ်ပွားပါသည်။'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="sticky top-0 z-20 border-b border-slate-200 bg-navy-700 px-4 py-3 text-white shadow-sm print:hidden">
      <div className="mx-auto flex max-w-[297mm] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>ပြန်သွားမည်</span>
          </Link>
          <span className="text-xs font-semibold text-navy-100">{title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            <span>{exportingPdf ? 'Generating...' : 'Download PDF (.pdf)'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exportingExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-300" />
            <span>{exportingExcel ? 'Exporting...' : 'Export Excel (.xlsx)'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 shadow transition hover:bg-amber-300"
          >
            <Printer className="h-4 w-4" />
            <span>Print A4 Landscape</span>
          </button>
        </div>
      </div>
    </div>
  );
}
