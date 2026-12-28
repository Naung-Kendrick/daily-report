'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarX2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  RefreshCw,
  X,
} from 'lucide-react';
import { OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import {
  formatDateDDMMYYYY,
  formatNumber,
  getDaysInMonth,
  getTodayIsoDate,
} from '@/lib/format';
import {
  fetchYearSubmissionsForTracker,
  type TrackerSubmissionStub,
} from '@/lib/reportsApi';

const MONTH_NAMES_MM = [
  'ဇန်နဝါရီ (Jan)',
  'ဖေဖော်ဝါရီ (Feb)',
  'မတ် (Mar)',
  'ဧပြီ (Apr)',
  'မေ (May)',
  'ဇွန် (Jun)',
  'ဇူလိုင် (Jul)',
  'ဩဂုတ် (Aug)',
  'စက်တင်ဘာ (Sep)',
  'အောက်တိုဘာ (Oct)',
  'နိုဝင်ဘာ (Nov)',
  'ဒီဇင်ဘာ (Dec)',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function MissingTrackerClient() {
  const todayMyanmar = getTodayIsoDate();
  const currentYear = Number(todayMyanmar.slice(0, 4)) || 2026;
  const currentMonth = Number(todayMyanmar.slice(5, 7)) || 1;

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>(currentMonth);
  const [calendarMonth, setCalendarMonth] = useState<number>(currentMonth);
  const [selectedTownship, setSelectedTownship] = useState<string>('all');

  const [submissions, setSubmissions] = useState<TrackerSubmissionStub[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [expandedTownships, setExpandedTownships] = useState<Record<string, boolean>>({});

  const loadYearData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchYearSubmissionsForTracker(selectedYear);
      setSubmissions(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'စာရင်းများ ရယူ၍မရပါ။');
    } finally {
      setLoading(false);
    }
  }, [selectedYear]);

  useEffect(() => {
    loadYearData();
  }, [loadYearData]);

  // Sync calendar month when user picks a specific month filter
  useEffect(() => {
    if (selectedMonth !== 'all') {
      setCalendarMonth(selectedMonth);
    }
  }, [selectedMonth]);

  // Fast lookup map: `${township_name}|${YYYY-MM-DD}` -> TrackerSubmissionStub
  const submissionMap = useMemo(() => {
    const map = new Map<string, TrackerSubmissionStub>();
    for (const s of submissions) {
      if (s.status === 'submitted' || s.status === 'approved') {
        map.set(`${s.township_name}|${s.report_date}`, s);
      }
    }
    return map;
  }, [submissions]);

  const filteredTownships = useMemo(
    () =>
      selectedTownship === 'all'
        ? [...OFFICIAL_TOWNSHIPS]
        : OFFICIAL_TOWNSHIPS.filter((t) => t === selectedTownship),
    [selectedTownship]
  );

  // Build list of all past/today dates for the selected Year + Month (or All Months)
  const targetDates = useMemo(() => {
    const dates: string[] = [];
    const monthsToCheck =
      selectedMonth === 'all'
        ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
        : [selectedMonth];

    for (const m of monthsToCheck) {
      const daysCount = getDaysInMonth(selectedYear, m);
      for (let d = 1; d <= daysCount; d++) {
        const iso = `${selectedYear}-${pad2(m)}-${pad2(d)}`;
        if (iso <= todayMyanmar) {
          dates.push(iso);
        }
      }
    }
    return dates;
  }, [selectedYear, selectedMonth, todayMyanmar]);

  // Per-township summary for selected Year + Month/All
  const summaries = useMemo(() => {
    return filteredTownships.map((tw) => {
      let submitted_days = 0;
      let late_days = 0;
      const missed_dates: string[] = [];

      for (const iso of targetDates) {
        const sub = submissionMap.get(`${tw}|${iso}`);
        if (sub) {
          submitted_days++;
          if (sub.is_late) late_days++;
        } else {
          missed_dates.push(iso);
        }
      }

      return {
        township_name: tw,
        submitted_days,
        late_days,
        missing_days: missed_dates.length,
        missed_dates,
      };
    });
  }, [filteredTownships, targetDates, submissionMap]);

  const daysInCalendarMonth = getDaysInMonth(selectedYear, calendarMonth);

  const handleExport = async () => {
    setExporting(true);
    try {
      const monthLabel =
        selectedMonth === 'all' ? 'တစ်နှစ်လုံး (All Months)' : MONTH_NAMES_MM[selectedMonth - 1];
      const monthToken = selectedMonth === 'all' ? 'AllMonths' : `M${pad2(selectedMonth)}`;
      const { exportMissingTrackerExcel } = await import('@/lib/excelExport');
      await exportMissingTrackerExcel({
        year: selectedYear,
        monthLabel,
        monthToken,
        summaries,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header & Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <CalendarX2 className="h-5 w-5 text-red-600 dark:text-red-400" />
              <span>မပေးပို့ရသေး / မေ့ကျန်စာရင်း စစ်ဆေးခြင်း (Annual Missing Submission Tracker)</span>
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              မြို့နယ် (၇) ခု၏ နေ့စဉ်ပေးပို့မှု၊ နောက်ကျပေးပို့မှုနှင့် မေ့ကျန်ရက်စွဲများကို
              လအလိုက် / နှစ်အလိုက် စစ်ဆေးနိုင်ပါသည်။
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                <option key={yr} value={yr}>
                  {yr} ခုနှစ်
                </option>
              ))}
            </select>

            <select
              value={selectedMonth}
              onChange={(e) =>
                setSelectedMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">တစ်နှစ်လုံး (All Months)</option>
              {MONTH_NAMES_MM.map((lbl, idx) => (
                <option key={lbl} value={idx + 1}>
                  {lbl}
                </option>
              ))}
            </select>

            <select
              value={selectedTownship}
              onChange={(e) => setSelectedTownship(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">မြို့နယ်အားလုံး (All 7)</option>
              {OFFICIAL_TOWNSHIPS.map((tw) => (
                <option key={tw} value={tw}>
                  {tw}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadYearData}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-700 px-3.5 font-semibold text-white shadow-sm transition-colors hover:bg-navy-800 disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
              <span>{exporting ? 'Exporting...' : 'Export Missing Log (.xlsx)'}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-300">
            {errorMsg}
          </p>
        )}
      </div>

      {/* MONTHLY MATRIX CALENDAR VIEW (7 Townships x Days 1..31) */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-navy-700 px-4 py-2.5 text-white">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-bold">
              လအလိုက် ပေးပို့မှု ပြက္ခဒိန်ဇယား — {selectedYear} ခုနှစ်{' '}
              {MONTH_NAMES_MM[calendarMonth - 1]}
            </h2>
            {selectedMonth === 'all' && (
              <select
                value={calendarMonth}
                onChange={(e) => setCalendarMonth(Number(e.target.value))}
                className="rounded border border-white/25 bg-navy-800 px-2 py-0.5 text-xs font-semibold text-white"
              >
                {MONTH_NAMES_MM.map((lbl, idx) => (
                  <option key={lbl} value={idx + 1}>
                    {lbl}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-500 text-white">
                <Check className="h-3 w-3" />
              </span>
              ပေးပို့ပြီး
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-teal-600 text-[10px] font-bold text-white">
                0
              </span>
              လုပ်ငန်းမရှိ (Zero)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-amber-500 text-white">
                <Clock className="h-3 w-3" />
              </span>
              နောက်ကျပေးပို့
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-red-500 text-white">
                <X className="h-3 w-3" />
              </span>
              မေ့ကျန် / မပေးပို့ရသေး
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-slate-400 text-white">
                -
              </span>
              အနာဂတ်ရက်
            </span>
          </div>
        </div>

        <div className="table-scroll overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                <th className="sticky left-0 z-10 min-w-[150px] border border-slate-300 bg-navy-50 px-3 py-2 text-left dark:border-slate-700 dark:bg-slate-800">
                  မြို့နယ်
                </th>
                {Array.from({ length: daysInCalendarMonth }, (_, i) => i + 1).map((day) => (
                  <th
                    key={day}
                    className="w-8 border border-slate-300 px-1 py-2 text-center text-[11px] font-bold dark:border-slate-700"
                  >
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredTownships.map((tw) => (
                <tr key={tw} className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-transparent dark:even:bg-slate-900/30">
                  <td className="sticky left-0 z-10 border border-slate-300 bg-white px-3 py-2 font-bold text-slate-800 dark:border-slate-700 dark:bg-[#0c1322] dark:text-slate-100">
                    {tw}
                  </td>
                  {Array.from({ length: daysInCalendarMonth }, (_, i) => i + 1).map((day) => {
                    const iso = `${selectedYear}-${pad2(calendarMonth)}-${pad2(day)}`;
                    const isFuture = iso > todayMyanmar;
                    const sub = submissionMap.get(`${tw}|${iso}`);

                    if (isFuture) {
                      return (
                        <td
                          key={day}
                          title={`${formatDateDDMMYYYY(iso)} — အနာဂတ်ရက်`}
                          className="border border-slate-300 bg-slate-100/70 p-1 text-center text-slate-400 dark:border-slate-700 dark:bg-slate-800/40"
                        >
                          -
                        </td>
                      );
                    }

                    if (sub) {
                      const isZero = Boolean(sub.is_zero_report);
                      return (
                        <td
                          key={day}
                          className={`border border-slate-300 p-1 text-center dark:border-slate-700 ${
                            isZero
                              ? 'bg-teal-50 dark:bg-teal-950/40'
                              : sub.is_late
                                ? 'bg-amber-50 dark:bg-amber-950/40'
                                : 'bg-emerald-50 dark:bg-emerald-950/40'
                          }`}
                        >
                          <Link
                            href={`/reports/${sub.id}`}
                            title={`${tw} (${formatDateDDMMYYYY(iso)}) — ${
                              isZero
                                ? 'လုပ်ငန်းမရှိ (Zero Report)'
                                : sub.is_late
                                  ? 'နောက်ကျပေးပို့မှု'
                                  : 'ပေးပို့ပြီး'
                            }`}
                            className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white transition hover:opacity-80 ${
                              isZero
                                ? 'bg-teal-600'
                                : sub.is_late
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                            }`}
                          >
                            {isZero ? (
                              <span>0</span>
                            ) : sub.is_late ? (
                              <Clock className="h-3 w-3" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                          </Link>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={day}
                        title={`${tw} (${formatDateDDMMYYYY(iso)}) — မပေးပို့ရသေး / မေ့ကျန်`}
                        className="border border-slate-300 bg-red-50/70 p-1 text-center dark:border-slate-700 dark:bg-red-950/30"
                      >
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-red-500/90 text-white">
                          <X className="h-3 w-3" />
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ANNUAL / PERIOD SUMMARY & EXACT MISSED DATES TABLE */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="bg-navy-700 px-4 py-2.5 text-sm font-bold text-white">
          မြို့နယ်အလိုက် ပေးပို့မှုအကျဉ်းချုပ်နှင့် မေ့ကျန်ရက်စွဲအတိအကျ (
          {selectedMonth === 'all'
            ? `${selectedYear} တစ်နှစ်လုံး`
            : `${selectedYear} — ${MONTH_NAMES_MM[selectedMonth - 1]}`}
          )
        </div>
        <div className="table-scroll overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                <th className="w-12 border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">စဉ်</th>
                <th className="w-44 border border-slate-300 px-3 py-2.5 text-left dark:border-slate-700">မြို့နယ်</th>
                <th className="w-32 border border-slate-300 px-3 py-2.5 text-right dark:border-slate-700">ပေးပို့ပြီး ရက်</th>
                <th className="w-32 border border-slate-300 px-3 py-2.5 text-right dark:border-slate-700">နောက်ကျ ရက်</th>
                <th className="w-36 border border-slate-300 px-3 py-2.5 text-right dark:border-slate-700">မေ့ကျန် / မပေးပို့ ရက်</th>
                <th className="border border-slate-300 px-3 py-2.5 text-left dark:border-slate-700">မေ့ကျန်ရက်စွဲများ (DD.MM.YYYY)</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map((item, idx) => {
                const isExpanded = Boolean(expandedTownships[item.township_name]);
                const previewDates = isExpanded
                  ? item.missed_dates
                  : item.missed_dates.slice(0, 10);

                return (
                  <tr
                    key={item.township_name}
                    className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-transparent dark:even:bg-slate-900/30"
                  >
                    <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 font-bold dark:border-slate-700">
                      {item.township_name}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatNumber(item.submitted_days)}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-right font-semibold text-amber-700 dark:text-amber-400">
                      {formatNumber(item.late_days)}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-right font-bold text-red-700 dark:text-red-400">
                      {formatNumber(item.missing_days)}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 dark:border-slate-700">
                      {item.missed_dates.length === 0 ? (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          မေ့ကျန်ရက် မရှိပါ (100% Complete)
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {previewDates.map((d) => (
                            <span
                              key={d}
                              className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                            >
                              {formatDateDDMMYYYY(d)}
                            </span>
                          ))}
                          {item.missed_dates.length > 10 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedTownships((prev) => ({
                                  ...prev,
                                  [item.township_name]: !isExpanded,
                                }))
                              }
                              className="inline-flex items-center gap-0.5 rounded bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="h-3 w-3" />
                                  <span>လျှော့ပြမည်</span>
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="h-3 w-3" />
                                  <span>+{item.missed_dates.length - 10} ရက် ထပ်ကြည့်မည်</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
