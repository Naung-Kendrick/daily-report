'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Edit3,
  Eye,
  FileDown,
  FileSpreadsheet,
  Filter,
  MessageSquareText,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import { LateBadge, ReportStatusBadge, ValidationBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import {
  formatDateDDMMYYYY,
  formatNumber,
  getMonthStartIsoDate,
  getTodayIsoDate,
} from '@/lib/format';
import { fetchReportsByDateRange } from '@/lib/reportsApi';
import { formatTownshipTelegramSummary } from '@/lib/textSummary';
import { sumPopulationEntries, validateReportEntries } from '@/lib/validation';
import type { DailyReportWithEntries, Profile, ReportStatus } from '@/types/report';

interface HistoryArchiveClientProps {
  profile: Profile;
  initialTownship?: string;
  initialFrom?: string;
  initialTo?: string;
}

export function HistoryArchiveClient({
  profile,
  initialTownship,
  initialFrom,
  initialTo,
}: HistoryArchiveClientProps) {
  const isHq = profile.role === 'hq_admin';
  const isViewer = profile.role === 'viewer';
  const canSeeAllTownships = isHq || isViewer;
  const today = getTodayIsoDate();

  const [fromDate, setFromDate] = useState(initialFrom || getMonthStartIsoDate(today));
  const [toDate, setToDate] = useState(initialTo || today);
  const [township, setTownship] = useState(
    canSeeAllTownships ? initialTownship || 'all' : profile.township_name || 'all'
  );
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [reports, setReports] = useState<DailyReportWithEntries[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [summaryMyanmarDigits, setSummaryMyanmarDigits] = useState(true);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchReportsByDateRange({
        fromDate,
        toDate,
        township: canSeeAllTownships ? township : profile.township_name || undefined,
        status: statusFilter,
      });
      setReports(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'မှတ်တမ်းများ ဖတ်ရှု၍မရပါ။');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, township, statusFilter, canSeeAllTownships, profile.township_name]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter((r) => {
      if (r.township_name.toLowerCase().includes(q)) return true;
      if (r.report_date.includes(q)) return true;
      if ((r.remarks || '').toLowerCase().includes(q)) return true;
      return r.population_entries.some(
        (e) =>
          e.ward.toLowerCase().includes(q) ||
          e.village_tract.toLowerCase().includes(q) ||
          e.village.toLowerCase().includes(q)
      );
    });
  }, [reports, searchQuery]);

  const handleRowExport = async (rep: DailyReportWithEntries) => {
    setExportingId(rep.id);
    try {
      const { exportTownshipReportExcel } = await import('@/lib/excelExport');
      await exportTownshipReportExcel(rep, rep.population_entries);
    } finally {
      setExportingId(null);
    }
  };

  const handleRowExportPdf = async (rep: DailyReportWithEntries) => {
    setExportingPdfId(rep.id);
    try {
      const { exportTownshipReportPdf } = await import('@/lib/pdfExport');
      await exportTownshipReportPdf(rep, rep.population_entries);
    } finally {
      setExportingPdfId(null);
    }
  };

  const handleRowCopySummary = async (rep: DailyReportWithEntries) => {
    const text = formatTownshipTelegramSummary(
      rep,
      rep.population_entries,
      summaryMyanmarDigits
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(rep.id);
      setCopyToast('စာသားကူးယူပြီးပါပြီ — Telegram/Viber တွင် Paste ချနိုင်ပါသည်');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === rep.id ? null : prev));
        setCopyToast(null);
      }, 2800);
    } catch {
      setErrorMsg('Clipboard သို့ ကူးယူ၍မရပါ။');
    }
  };

  const hasActiveFilters =
    statusFilter !== 'all' ||
    Boolean(searchQuery.trim()) ||
    (canSeeAllTownships && township !== 'all');

  const handleResetFilters = () => {
    setFromDate(getMonthStartIsoDate(today));
    setToDate(today);
    setStatusFilter('all');
    setSearchQuery('');
    if (canSeeAllTownships) setTownship('all');
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            ပေးပို့မှုမှတ်တမ်းနှင့် မော်ကွန်းတိုက် (Submission History & Archive)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ရက်စွဲ၊ မြို့နယ်၊ အခြေအနေအလိုက် ရှာဖွေကြည့်ရှုခြင်း၊ Print ထုတ်ခြင်းနှင့် Excel Export
          </p>
        </div>
        {!isViewer && (
          <Link
            href="/township/entry"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-700 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-navy-800 dark:bg-navy-600 dark:hover:bg-navy-500"
          >
            <span>+ နေ့စဉ်စာရင်းအသစ် ထည့်မည်</span>
          </Link>
        )}
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              စတင်ရက်စွဲ (From)
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              အဆုံးရက်စွဲ (To)
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              မြို့နယ် (Township)
            </label>
            <select
              value={township}
              disabled={!canSeeAllTownships}
              onChange={(e) => setTownship(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:disabled:bg-slate-800"
            >
              {canSeeAllTownships && <option value="all">မြို့နယ်အားလုံး (All 7)</option>}
              {OFFICIAL_TOWNSHIPS.map((tw) => (
                <option key={tw} value={tw}>
                  {tw}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              အခြေအနေ (Status)
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ReportStatus | 'all')}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">အားလုံး (All)</option>
              <option value="draft">မူကြမ်း (Draft)</option>
              <option value="submitted">ပေးပို့ပြီး (Submitted)</option>
              <option value="returned">ပြန်ပြင်ခိုင်းထား (Returned)</option>
              <option value="approved">အတည်ပြုပြီး (Approved)</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              ရှာဖွေရန် (ရပ်ကွက်/ကျေးရွာ/မှတ်ချက်)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="မြို့နယ်၊ ရပ်ကွက်၊ ကျေးရွာ ရှာရန်..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={loadReports}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-300">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Results Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5" />
            စုစုပေါင်း တွေ့ရှိသော အစီရင်ခံစာ — {filteredReports.length} စောင်
          </span>
          <div className="flex items-center gap-2">
            {copyToast && (
              <span
                role="status"
                aria-live="polite"
                className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                {copyToast}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSummaryMyanmarDigits((v) => !v)}
              title="Telegram/Viber စာသားကူးရာတွင် မြန်မာဂဏန်း / အင်္ဂလိပ်ဂဏန်း ပြောင်းရန်"
              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Telegram ဂဏန်း: {summaryMyanmarDigits ? '၁၂၃' : '123'}
            </button>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : filteredReports.length === 0 ? (
          <EmptyState
            icon={Filter}
            title="အစီရင်ခံစာ မတွေ့ရှိပါ"
            description="ရွေးချယ်ထားသော ရက်စွဲ သို့မဟုတ် စစ်ထုတ်မှုများနှင့် ကိုက်ညီသော စာရင်းမရှိသေးပါ။"
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="btn-secondary"
                >
                  စစ်ထုတ်မှုများ ရှင်းမည် (Reset Filters)
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Mobile Card View (< md) */}
            <div className="divide-y divide-slate-200 md:hidden dark:divide-slate-800">
              {filteredReports.map((rep) => {
                const sums = sumPopulationEntries(rep.population_entries);
                const val = validateReportEntries(rep.population_entries);
                const canEdit =
                  !isViewer && (isHq || rep.status === 'draft' || rep.status === 'returned');

                return (
                  <div key={rep.id} className="space-y-2.5 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-navy-800 dark:text-navy-200">
                          {rep.township_name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDateDDMMYYYY(rep.report_date)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <ReportStatusBadge status={rep.status} />
                        {rep.is_late && <LateBadge />}
                        <ValidationBadge isValid={val.isValid} compact />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 tabular-nums dark:bg-slate-900/50">
                      <div>
                        <span className="text-[11px] text-slate-500">အထစ / လူဦးရေ</span>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {formatNumber(sums.households)} / {formatNumber(sums.pop_total)} ဦး
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-slate-500">ကောက်ခံငွေ</span>
                        <p className="font-bold text-navy-900 dark:text-amber-300">
                          {formatNumber(rep.grand_total_fee)} ကျပ်
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/reports/${rep.id}`}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>View</span>
                      </Link>
                      {canEdit && (
                        <Link
                          href={`/reports/${rep.id}/edit`}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRowCopySummary(rep)}
                        className="inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                      >
                        {copiedId === rep.id ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <MessageSquareText className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === rep.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={exportingPdfId === rep.id}
                        onClick={() => handleRowExportPdf(rep)}
                        className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        disabled={exportingId === rep.id}
                        onClick={() => handleRowExport(rep)}
                        className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        <span>Excel</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="table-scroll hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                    <th className="border-b border-slate-200 px-3 py-2.5 text-left dark:border-slate-700">ရက်စွဲ</th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-left dark:border-slate-700">မြို့နယ်</th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-center dark:border-slate-700">အခြေအနေ</th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-center dark:border-slate-700">စစ်ဆေးချက်</th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-right dark:border-slate-700">အထစ</th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-right dark:border-slate-700">လူဦးရေ</th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-right dark:border-slate-700">Smart Card</th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-right dark:border-slate-700">ကောက်ခံရရှိငွေ (ကျပ်)</th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-center dark:border-slate-700">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredReports.map((rep) => {
                    const sums = sumPopulationEntries(rep.population_entries);
                    const val = validateReportEntries(rep.population_entries);
                    const canEdit =
                      !isViewer && (isHq || rep.status === 'draft' || rep.status === 'returned');

                    return (
                      <tr
                        key={rep.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                          {formatDateDDMMYYYY(rep.report_date)}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-navy-800 dark:text-navy-200">
                          {rep.township_name}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <ReportStatusBadge status={rep.status} />
                            {rep.is_late && <LateBadge />}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <ValidationBadge isValid={val.isValid} compact />
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium">
                          {formatNumber(sums.households)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold">
                          {formatNumber(sums.pop_total)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium">
                          {formatNumber(rep.sc_total)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-navy-900 dark:text-amber-300">
                          {formatNumber(rep.grand_total_fee)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-center gap-1.5">
                            <Link
                              href={`/reports/${rep.id}`}
                              title="View Report"
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View</span>
                            </Link>

                            {canEdit && (
                              <Link
                                href={`/reports/${rep.id}/edit`}
                                title="Edit Report"
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </Link>
                            )}

                            <Link
                              href={`/print/township/${rep.id}`}
                              target="_blank"
                              title="Print A4 Landscape"
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-navy-700 hover:bg-navy-50 dark:border-slate-700 dark:bg-slate-800 dark:text-navy-300"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>A4</span>
                            </Link>

                            <button
                              type="button"
                              onClick={() => handleRowCopySummary(rep)}
                              title="Telegram / Viber ပို့ရန် စာသားကူးမည်"
                              className="inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                            >
                              {copiedId === rep.id ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <MessageSquareText className="h-3.5 w-3.5" />
                              )}
                              <span>{copiedId === rep.id ? 'Copied' : 'Copy'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={exportingPdfId === rep.id}
                              onClick={() => handleRowExportPdf(rep)}
                              title="Download PDF (.pdf)"
                              className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
                            >
                              <FileDown className="h-3.5 w-3.5" />
                              <span>PDF</span>
                            </button>

                            <button
                              type="button"
                              disabled={exportingId === rep.id}
                              onClick={() => handleRowExport(rep)}
                              title="Export Excel (.xlsx)"
                              className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            >
                              <FileSpreadsheet className="h-3.5 w-3.5" />
                              <span>Excel</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
