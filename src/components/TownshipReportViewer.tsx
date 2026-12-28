'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileDown,
  FileSpreadsheet,
  Lock,
  MessageSquareText,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { LateBadge, ReportStatusBadge, ValidationBadge } from '@/components/StatusBadge';
import { ALL_MASTER_ETHNICITIES } from '@/constants/reportData';
import {
  detectReportAnomalies,
  fetchTownshipBaselineStats,
  type TownshipBaselineStats,
} from '@/lib/anomalyWarnings';
import { formatDateDDMMYYYY, formatNumber, getLocationLabel } from '@/lib/format';
import { updateReportReviewStatus } from '@/lib/reportsApi';
import { formatTownshipTelegramSummary } from '@/lib/textSummary';
import {
  calculateSection3Fees,
  summarizeForeignerPermits,
  sumEthnicities,
  sumPopulationEntries,
  validateReportEntries,
} from '@/lib/validation';
import type { DailyReportWithEntries, Profile } from '@/types/report';

interface TownshipReportViewerProps {
  profile: Profile;
  initialReport: DailyReportWithEntries;
}

export function TownshipReportViewer({ profile, initialReport }: TownshipReportViewerProps) {
  const router = useRouter();
  const [report, setReport] = useState(initialReport);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnNote, setReturnNote] = useState(initialReport.hq_note || '');

  useEffect(() => {
    if (!returnModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !updatingStatus) setReturnModalOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [returnModalOpen, updatingStatus]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [baselineStats, setBaselineStats] = useState<TownshipBaselineStats | null>(null);
  const [warningsExpanded, setWarningsExpanded] = useState(true);
  const [summaryMyanmarDigits, setSummaryMyanmarDigits] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  const isHq = profile.role === 'hq_admin';
  const isViewer = profile.role === 'viewer';
  const canEdit =
    !isViewer && (isHq || report.status === 'draft' || report.status === 'returned');

  useEffect(() => {
    let cancelled = false;
    fetchTownshipBaselineStats(report.township_name, report.report_date).then((stats) => {
      if (!cancelled) setBaselineStats(stats);
    });
    return () => {
      cancelled = true;
    };
  }, [report.township_name, report.report_date]);

  const entries = report.population_entries;
  const validation = useMemo(() => validateReportEntries(entries), [entries]);
  const totals = useMemo(() => sumPopulationEntries(entries), [entries]);
  const anomalies = useMemo(
    () =>
      detectReportAnomalies({
        entries,
        scTotal: report.sc_total || report.sc_male + report.sc_female,
        baseline: baselineStats,
      }),
    [entries, report.sc_total, report.sc_male, report.sc_female, baselineStats]
  );
  const fees = useMemo(
    () =>
      calculateSection3Fees({
        households_completed: report.households_completed || totals.households,
        sc_male: report.sc_male,
        sc_female: report.sc_female,
        hh_bag_qty: report.hh_bag_qty,
        sc_bag_qty: report.sc_bag_qty,
        rate_hh: report.rate_hh,
        rate_sc: report.rate_sc,
        rate_hh_bag: report.rate_hh_bag,
        rate_sc_bag: report.rate_sc_bag,
      }),
    [report, totals.households]
  );

  const activeEthnicities = useMemo(() => {
    const custom = Object.keys(totals.ethnicities).filter(
      (k) => !ALL_MASTER_ETHNICITIES.includes(k) && totals.ethnicities[k] > 0
    );
    const ordered = [...ALL_MASTER_ETHNICITIES, ...custom];
    return ordered.filter((eth) => (totals.ethnicities[eth] || 0) > 0);
  }, [totals.ethnicities]);

  const handleApprove = async () => {
    if (!isHq) return;
    setUpdatingStatus(true);
    setErrorMsg(null);
    try {
      const updated = await updateReportReviewStatus(report.id, 'approved', profile.id);
      setReport((prev) => ({ ...prev, ...updated }));
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'အတည်ပြု၍မရပါ။');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReturn = async () => {
    if (!isHq) return;
    setUpdatingStatus(true);
    setErrorMsg(null);
    try {
      const updated = await updateReportReviewStatus(
        report.id,
        'returned',
        profile.id,
        returnNote
      );
      setReport((prev) => ({ ...prev, ...updated }));
      setReturnModalOpen(false);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ပြန်ပြင်ခိုင်း၍မရပါ။');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const { exportTownshipReportExcel } = await import('@/lib/excelExport');
      await exportTownshipReportExcel(report, entries);
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const { exportTownshipReportPdf } = await import('@/lib/pdfExport');
      await exportTownshipReportPdf(report, entries);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleCopySummary = async () => {
    const text = formatTownshipTelegramSummary(report, entries, summaryMyanmarDigits);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setCopyToast('စာသားကူးယူပြီးပါပြီ — Telegram/Viber တွင် Paste ချနိုင်ပါသည်');
      window.setTimeout(() => {
        setCopiedSummary(false);
        setCopyToast(null);
      }, 2800);
    } catch {
      setErrorMsg('Clipboard သို့ ကူးယူ၍မရပါ။');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Link
              href={isHq || isViewer ? '/hq/dashboard' : '/history'}
              className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                  {report.township_name} — {formatDateDDMMYYYY(report.report_date)}
                </h1>
                <ReportStatusBadge status={report.status} />
                {report.is_late && <LateBadge />}
                <ValidationBadge
                  isValid={validation.isValid}
                  errorCount={validation.errorRowCount}
                />
                {anomalies.warningCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    သတိပြုရန် ({anomalies.warningCount})
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                စာရင်းကြောင်း {entries.length} ကြောင်း • စုစုပေါင်း လူဦးရေ{' '}
                {formatNumber(totals.pop_total)} ဦး • စုစုပေါင်း ကောက်ခံငွေ{' '}
                {formatNumber(fees.grand_total_fee)} ကျပ်
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Link
                href={`/reports/${report.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Edit3 className="h-4 w-4" />
                <span>ပြင်ဆင်မည် (Edit)</span>
              </Link>
            )}

            <div className="inline-flex items-center overflow-hidden rounded-lg border border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/60">
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:text-sky-200 dark:hover:bg-sky-900/60"
              >
                {copiedSummary ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <MessageSquareText className="h-4 w-4" />
                )}
                <span>
                  {copiedSummary ? 'ကူးယူပြီးပါပြီ' : 'Telegram / Viber စာသားကူးမည်'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSummaryMyanmarDigits((v) => !v)}
                title="မြန်မာဂဏန်း (၁၂၃) / အင်္ဂလိပ်ဂဏန်း (123) ပြောင်းရန်"
                className="border-l border-sky-300 px-2 py-2 text-[11px] font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:text-sky-200"
              >
                {summaryMyanmarDigits ? '၁၂၃' : '123'}
              </button>
            </div>

            <Link
              href={`/print/township/${report.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Printer className="h-4 w-4 text-navy-600 dark:text-navy-300" />
              <span>Print A4</span>
            </Link>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
            >
              <FileDown className="h-4 w-4" />
              <span>{exportingPdf ? 'Generating...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
            </button>

            {isHq && (
              <>
                {report.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={handleApprove}
                    disabled={updatingStatus}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Lock className="h-4 w-4" />
                    <span>အတည်ပြုမည် (Approve & Lock)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReturnModalOpen(true)}
                  disabled={updatingStatus}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>ပြန်ပြင်ခိုင်းမည် (Return)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {copyToast && (
          <p className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            {copyToast}
          </p>
        )}

        {errorMsg && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Soft Anomaly Warnings Panel (UI Review Only — Hidden in Print) */}
      {anomalies.warningCount > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 print:hidden dark:border-amber-800/80 dark:bg-amber-950/40">
          <button
            type="button"
            onClick={() => setWarningsExpanded((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                သတိပြုရန် ({anomalies.warningCount}) ချက် — အတည်မပြုမီ ပုံမှန်မဟုတ်သော
                ဂဏန်းများကို စစ်ဆေးပါ
              </span>
            </div>
            {warningsExpanded ? (
              <ChevronUp className="h-4 w-4 text-amber-700 dark:text-amber-300" />
            ) : (
              <ChevronDown className="h-4 w-4 text-amber-700 dark:text-amber-300" />
            )}
          </button>
          {warningsExpanded && (
            <ul className="space-y-1.5 border-t border-amber-200 px-4 py-3 text-xs text-amber-950 dark:border-amber-800/60 dark:text-amber-100">
              {anomalies.allWarnings.map((w, i) => (
                <li key={`${w.code}-${w.rowIndex ?? 'rep'}-${i}`}>
                  {w.scope === 'row' && typeof w.rowIndex === 'number' ? (
                    <>
                      <strong>
                        အမှတ်စဉ် ({w.rowIndex + 1}) [{getLocationLabel(entries[w.rowIndex])}]:
                      </strong>{' '}
                      {w.message}
                    </>
                  ) : (
                    <>
                      <strong>နေ့စဉ်စုစုပေါင်း:</strong> {w.message}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Section 1 Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="bg-navy-700 px-4 py-2.5 text-sm font-bold text-white">
          အပိုင်း (၁) — လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာစာရင်း
        </div>
        <div className="table-scroll overflow-x-auto">
          {entries.length === 0 ? (
            <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
              ယနေ့ အိမ်ထောင်စုလူဦးရေစာရင်း မရှိပါ (Smart Card / အိတ် စာရင်းသီးသန့်)
            </p>
          ) : (
          <table className="w-full min-w-[1250px] border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">စဉ်</th>
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-left dark:border-slate-700">မြို့နယ်</th>
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-left dark:border-slate-700">ရပ်ကွက်</th>
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-left dark:border-slate-700">အုပ်စု</th>
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-left dark:border-slate-700">ကျေးရွာ</th>
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">အထစ</th>
                <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">လူဦးရေပေါင်း</th>
                <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၁၆ နှစ်အောက်</th>
                <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၁၆-၆၀ နှစ်ကြား</th>
                <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၆၀ နှစ်အထက်</th>
                <th colSpan={5} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">ကိုးကွယ်သည့်ဘာသာ</th>
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">စစ်ဆေးချက်</th>
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-left dark:border-slate-700">မှတ်ချက်</th>
              </tr>
              <tr className="bg-slate-100 text-[11px] dark:bg-slate-800/70">
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ကျား</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">မ</th>
                <th className="border border-slate-300 px-2 py-1 font-bold dark:border-slate-700">ပေါင်း</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ကျား</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">မ</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ပေါင်း</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ကျား</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">မ</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ပေါင်း</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ကျား</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">မ</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ပေါင်း</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ဗုဒ္ဓ</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ခရစ်ယာန်</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">အစ္စလာမ်</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">ဟိန္ဒူ</th>
                <th className="border border-slate-300 px-2 py-1 dark:border-slate-700">နတ်</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((row, idx) => {
                const res = validation.rowResults[idx];
                return (
                  <tr key={row.clientKey} className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-transparent dark:even:bg-slate-900/30">
                    <td className="border border-slate-300 px-2 py-1.5 text-center dark:border-slate-700">{idx + 1}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold text-navy-800 dark:border-slate-700 dark:text-navy-200">
                      {(row.entry_township || '').trim() || report.township_name}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">{row.ward || '-'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">{row.village_tract || '-'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">{row.village || '-'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.households)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.pop_male)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.pop_female)}</td>
                    <td className="border border-slate-300 bg-navy-50/60 px-2 py-1.5 text-right font-bold dark:border-slate-700 dark:bg-navy-900/40">
                      {formatNumber(res.popTotal)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.u16_male)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.u16_female)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold dark:border-slate-700">{formatNumber(row.u16_male + row.u16_female)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.a16_60_male)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.a16_60_female)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold dark:border-slate-700">{formatNumber(row.a16_60_male + row.a16_60_female)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.o60_male)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.o60_female)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold dark:border-slate-700">{formatNumber(row.o60_male + row.o60_female)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.rel_buddhist)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.rel_christian)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.rel_islam)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.rel_hindu)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">{formatNumber(row.rel_animist)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center dark:border-slate-700">
                      <ValidationBadge isValid={res.isValid} compact />
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">{row.remarks || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-navy-50 font-bold text-navy-900 dark:bg-navy-900/60 dark:text-white">
                <td colSpan={5} className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">စုစုပေါင်း</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.households)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.pop_male)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.pop_female)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.pop_total)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.u16_male)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.u16_female)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.u16_male + totals.u16_female)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.a16_60_male)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.a16_60_female)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.a16_60_male + totals.a16_60_female)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.o60_male)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.o60_female)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.o60_male + totals.o60_female)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.rel_buddhist)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.rel_christian)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.rel_islam)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.rel_hindu)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">{formatNumber(totals.rel_animist)}</td>
                <td colSpan={2} className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                  <ValidationBadge isValid={validation.isValid} compact />
                </td>
              </tr>
            </tfoot>
          </table>
          )}
        </div>
      </section>

      {/* Section 2: Active Ethnicities */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="bg-navy-700 px-4 py-2.5 text-sm font-bold text-white">
          အပိုင်း (၂) — လူမျိုးအလိုက် စာရင်း ({activeEthnicities.length} မျိုး)
        </div>
        <div className="table-scroll overflow-x-auto">
          {activeEthnicities.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">လူမျိုးစာရင်း ထည့်သွင်းထားခြင်း မရှိသေးပါ။</p>
          ) : (
            <table className="w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                  <th className="border border-slate-300 px-2 py-2 dark:border-slate-700">စဉ်</th>
                  <th className="border border-slate-300 px-3 py-2 text-left dark:border-slate-700">မြို့နယ်</th>
                  <th className="border border-slate-300 px-3 py-2 text-left dark:border-slate-700">ရပ်ကွက်/အုပ်စု/ကျေးရွာ</th>
                  {activeEthnicities.map((eth) => (
                    <th key={eth} className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                      {eth}
                    </th>
                  ))}
                  <th className="border border-slate-300 bg-navy-100/80 px-2 py-2 text-right font-bold dark:border-slate-700 dark:bg-navy-900/50">
                    လူမျိုးပေါင်း
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((row, idx) => (
                  <tr key={row.clientKey} className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-transparent dark:even:bg-slate-900/30">
                    <td className="border border-slate-300 px-2 py-1.5 text-center dark:border-slate-700">{idx + 1}</td>
                    <td className="border border-slate-300 px-3 py-1.5 font-semibold text-navy-800 dark:border-slate-700 dark:text-navy-200">
                      {(row.entry_township || '').trim() || report.township_name}
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5 dark:border-slate-700">
                      {[row.ward, row.village_tract, row.village].filter(Boolean).join(' / ') || '-'}
                    </td>
                    {activeEthnicities.map((eth) => (
                      <td key={eth} className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                        {formatNumber(row.ethnicities?.[eth] || 0)}
                      </td>
                    ))}
                    <td className="border border-slate-300 bg-navy-50/60 px-2 py-1.5 text-right font-bold dark:border-slate-700 dark:bg-navy-900/40">
                      {formatNumber(sumEthnicities(row.ethnicities))}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-navy-50 font-bold text-navy-900 dark:bg-navy-900/60 dark:text-white">
                  <td colSpan={3} className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">စုစုပေါင်း</td>
                  {activeEthnicities.map((eth) => (
                    <td key={eth} className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                      {formatNumber(totals.ethnicities[eth] || 0)}
                    </td>
                  ))}
                  <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                    {formatNumber(sumEthnicities(totals.ethnicities))}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </section>

      {/* Section 3: Smart Card & Fees */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="bg-navy-700 px-4 py-2.5 text-sm font-bold text-white">
          အပိုင်း (၃) — Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (MMK)
        </div>
        <div className="p-4">
          <div className="overflow-x-auto">
            <table className="w-full max-w-4xl border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                  <th className="border border-slate-300 px-3 py-2 text-left dark:border-slate-700">အကြောင်းအရာ</th>
                  <th className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">အရေအတွက်</th>
                  <th className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">နှုန်းထား (ကျပ်)</th>
                  <th className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">ကျသင့်ငွေ (ကျပ်)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-3 py-2 dark:border-slate-700">အိမ်ထောင်စုလူဦးရေစာရင်း (အထစ)</td>
                  <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">-</td>
                  <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">-</td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-semibold dark:border-slate-700">{formatNumber(fees.households_completed)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fees.rate_hh)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-bold dark:border-slate-700">{formatNumber(fees.household_fee)}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-3 py-2 dark:border-slate-700">Smart Card ထုတ်ပေးမှု</td>
                  <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fees.sc_male)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fees.sc_female)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-semibold dark:border-slate-700">{formatNumber(fees.sc_total)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fees.rate_sc)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-bold dark:border-slate-700">{formatNumber(fees.sc_fee)}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-3 py-2 dark:border-slate-700">အိမ်ထောင်စုစာရင်း ထည့်အိတ်</td>
                  <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">-</td>
                  <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">-</td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-semibold dark:border-slate-700">{formatNumber(fees.hh_bag_qty)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fees.rate_hh_bag)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-bold dark:border-slate-700">{formatNumber(fees.hh_bag_fee)}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-3 py-2 dark:border-slate-700">Smart Card ထည့်အိတ်</td>
                  <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">-</td>
                  <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">-</td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-semibold dark:border-slate-700">{formatNumber(fees.sc_bag_qty)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fees.rate_sc_bag)}</td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-bold dark:border-slate-700">{formatNumber(fees.sc_bag_fee)}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="bg-navy-50 text-sm font-bold text-navy-900 dark:bg-navy-900/60 dark:text-amber-300">
                  <td colSpan={5} className="border border-slate-300 px-3 py-2.5 text-right dark:border-slate-700">
                    စုစုပေါင်း ကောက်ခံရရှိငွေ (Grand Total Fee)
                  </td>
                  <td className="border border-slate-300 px-3 py-2.5 text-right dark:border-slate-700">
                    {formatNumber(fees.grand_total_fee)} ကျပ်
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {report.remarks && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/50">
              <span className="font-bold text-slate-700 dark:text-slate-200">မှတ်ချက် — </span>
              <span className="text-slate-600 dark:text-slate-300">{report.remarks}</span>
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Foreigner Temporary Resident Permits */}
      {(() => {
        const fp = summarizeForeignerPermits(report);
        if (fp.foreigner_total === 0 && fp.foreigner_total_mmk === 0 && fp.foreigner_total_cny === 0) {
          return null;
        }
        return (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="bg-navy-700 px-4 py-2.5 text-sm font-bold text-white">
              အပိုင်း (၄) — နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (Foreigner Permits — MMK / CNY)
            </div>
            <div className="overflow-x-auto p-4">
              <table className="w-full max-w-4xl border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                    <th className="border border-slate-300 px-3 py-2 text-left dark:border-slate-700">သက်တမ်းအမျိုးအစား</th>
                    <th className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">ကျား</th>
                    <th className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">မ</th>
                    <th className="border border-slate-300 px-3 py-2 text-center font-bold dark:border-slate-700">ပေါင်း</th>
                    <th className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">ကောက်ခံရရှိငွေ (ကျပ်)</th>
                    <th className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">ကောက်ခံရရှိငွေ (ယွမ်)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-300 px-3 py-2 font-semibold dark:border-slate-700">၆ လသက်တမ်း</td>
                    <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">{formatNumber(fp.foreigner_6m_male)}</td>
                    <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">{formatNumber(fp.foreigner_6m_female)}</td>
                    <td className="border border-slate-300 bg-navy-50/60 px-3 py-2 text-center font-bold dark:border-slate-700 dark:bg-navy-900/40">{formatNumber(fp.foreigner_6m_total)}</td>
                    <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fp.foreigner_6m_mmk)} ကျပ်</td>
                    <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fp.foreigner_6m_cny)} ယွမ်</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-3 py-2 font-semibold dark:border-slate-700">၁ နှစ်သက်တမ်း</td>
                    <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">{formatNumber(fp.foreigner_1y_male)}</td>
                    <td className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">{formatNumber(fp.foreigner_1y_female)}</td>
                    <td className="border border-slate-300 bg-navy-50/60 px-3 py-2 text-center font-bold dark:border-slate-700 dark:bg-navy-900/40">{formatNumber(fp.foreigner_1y_total)}</td>
                    <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fp.foreigner_1y_mmk)} ကျပ်</td>
                    <td className="border border-slate-300 px-3 py-2 text-right dark:border-slate-700">{formatNumber(fp.foreigner_1y_cny)} ယွမ်</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-navy-50 text-sm font-bold text-navy-900 dark:bg-navy-900/60 dark:text-white">
                    <td className="border border-slate-300 px-3 py-2.5 dark:border-slate-700">စုစုပေါင်း</td>
                    <td className="border border-slate-300 px-3 py-2.5 text-center dark:border-slate-700">{formatNumber(fp.foreigner_male_total)}</td>
                    <td className="border border-slate-300 px-3 py-2.5 text-center dark:border-slate-700">{formatNumber(fp.foreigner_female_total)}</td>
                    <td className="border border-slate-300 px-3 py-2.5 text-center dark:border-slate-700">{formatNumber(fp.foreigner_total)} ဦး</td>
                    <td className="border border-slate-300 px-3 py-2.5 text-right text-navy-900 dark:border-slate-700 dark:text-amber-300">{formatNumber(fp.foreigner_total_mmk)} ကျပ်</td>
                    <td className="border border-slate-300 px-3 py-2.5 text-right text-emerald-800 dark:border-slate-700 dark:text-emerald-300">{formatNumber(fp.foreigner_total_cny)} ယွမ်</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        );
      })()}
      {/* Return Modal */}
      {returnModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ပြန်လည်ပြင်ဆင်ခိုင်းမည်"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ပြန်ပြင်ခိုင်းမည် — {report.township_name}
              </h3>
              <button
                type="button"
                onClick={() => setReturnModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                ရုံးချုပ်မှတ်ချက် (ပြင်ဆင်ရန် အကြောင်းအရာ - Optional)
              </label>
              <textarea
                rows={3}
                value={returnNote}
                onChange={(e) => setReturnNote(e.target.value)}
                placeholder="ဥပမာ - လူမျိုးစာရင်းနှင့် Smart Card အရေအတွက် ပြန်လည်စစ်ဆေးပေးပါ..."
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnModalOpen(false)}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                မလုပ်တော့ပါ
              </button>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={handleReturn}
                className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>ပြန်ပြင်ခိုင်းမည် (Return)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
