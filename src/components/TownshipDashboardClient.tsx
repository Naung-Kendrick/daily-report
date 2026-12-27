'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Banknote,
  CalendarDays,
  ChevronDown,
  CreditCard,
  FileDown,
  FileSpreadsheet,
  Home,
  Info,
  MapPin,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { isMasterEthnicity } from '@/lib/ethnicityUtils';
import { exportTownshipPeriodExcel } from '@/lib/excelExport';
import type { TownshipPeriodType } from '@/lib/fileNaming';
import { formatDateDDMMYYYY, formatNumber, getMonthStartIsoDate, getTodayIsoDate } from '@/lib/format';
import { exportTownshipPeriodPdf } from '@/lib/pdfExport';
import { fetchTownshipReportsPaginated } from '@/lib/reportsApi';
import { computeTownshipPeriodAnalytics } from '@/lib/townshipDashboardStats';
import {
  getMonthRangeYMD,
  getQuarterRangeYMD,
  getSemiAnnualRangeYMD,
  getYearRangeYMD,
} from '@/lib/yangonDate';
import type { DailyReportWithEntries, Profile } from '@/types/report';

const PERIOD_TABS: Array<{ key: TownshipPeriodType; mm: string; en: string }> = [
  { key: 'monthly', mm: 'လချုပ်', en: 'Monthly' },
  { key: 'quarterly', mm: '၃ လချုပ်', en: 'Quarterly' },
  { key: 'semiannual', mm: '၆ လချုပ်', en: 'Semi-Annual' },
  { key: 'annual', mm: 'နှစ်ချုပ်', en: 'Annual' },
  { key: 'custom', mm: 'ရက်ပိုင်းရွေးရန်', en: 'Custom' },
];

type ChartMetric = 'households' | 'population' | 'smartCards' | 'revenue';

const METRIC_OPTIONS: Array<{ key: ChartMetric; label: string; color: string }> = [
  { key: 'population', label: 'လူဦးရေ', color: '#1E3A8A' },
  { key: 'households', label: 'အထစ', color: '#1A5B9C' },
  { key: 'smartCards', label: 'Smart Card', color: '#228B22' },
  { key: 'revenue', label: 'ကောက်ခံငွေ (ကျပ်)', color: '#D4AF37' },
];

const DONUT_COLORS = ['#1E3A8A', '#1A5B9C', '#228B22', '#D4AF37', '#0F766E', '#475569', '#0891B2'];

interface TownshipDashboardClientProps {
  profile: Profile;
}

export function TownshipDashboardClient({ profile }: TownshipDashboardClientProps) {
  const isHq = profile.role === 'hq_admin' || profile.role === 'viewer';
  const today = getTodayIsoDate();
  const currentYear = Number(today.slice(0, 4)) || 2026;
  const currentMonth = Number(today.slice(5, 7)) || 1;

  const [townshipName, setTownshipName] = useState<string>(
    profile.township_name || OFFICIAL_TOWNSHIPS[0]
  );
  const [periodType, setPeriodType] = useState<TownshipPeriodType>('monthly');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedQuarter, setSelectedQuarter] = useState<number>(
    Math.ceil(currentMonth / 3)
  );
  const [selectedHalf, setSelectedHalf] = useState<1 | 2>(currentMonth <= 6 ? 1 : 2);
  const [customFrom, setCustomFrom] = useState<string>(getMonthStartIsoDate(today));
  const [customTo, setCustomTo] = useState<string>(today);

  const [reports, setReports] = useState<DailyReportWithEntries[]>([]);
  const [excludedDraftCount, setExcludedDraftCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [chartMetric, setChartMetric] = useState<ChartMetric>('population');
  const [chartStyle, setChartStyle] = useState<'bar' | 'area'>('bar');
  const [villageSearch, setVillageSearch] = useState<string>('');
  const [originFilter, setOriginFilter] = useState<string>('all');
  const [showAllEthnicities, setShowAllEthnicities] = useState<boolean>(false);

  const [exportingExcel, setExportingExcel] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [pdfMenuOpen, setPdfMenuOpen] = useState<boolean>(false);
  const pdfMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pdfMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (pdfMenuRef.current && !pdfMenuRef.current.contains(e.target as Node)) {
        setPdfMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPdfMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pdfMenuOpen]);

  const { effectiveFrom, effectiveTo, periodLabel } = useMemo(() => {
    if (periodType === 'monthly') {
      const { from, to } = getMonthRangeYMD(selectedYear, selectedMonth);
      return {
        effectiveFrom: from,
        effectiveTo: to,
        periodLabel: `${selectedYear} ခုနှစ် ${selectedMonth} လပိုင်း လချုပ် (${formatDateDDMMYYYY(from)} မှ ${formatDateDDMMYYYY(to)})`,
      };
    }
    if (periodType === 'quarterly') {
      const { from, to } = getQuarterRangeYMD(selectedYear, selectedQuarter);
      return {
        effectiveFrom: from,
        effectiveTo: to,
        periodLabel: `${selectedYear} ခုနှစ် Q${selectedQuarter} ၃ လချုပ် (${formatDateDDMMYYYY(from)} မှ ${formatDateDDMMYYYY(to)})`,
      };
    }
    if (periodType === 'semiannual') {
      const { from, to } = getSemiAnnualRangeYMD(selectedYear, selectedHalf);
      return {
        effectiveFrom: from,
        effectiveTo: to,
        periodLabel: `${selectedYear} ခုနှစ် ${selectedHalf === 1 ? 'ပထမ' : 'ဒုတိယ'} ၆ လချုပ် (${formatDateDDMMYYYY(from)} မှ ${formatDateDDMMYYYY(to)})`,
      };
    }
    if (periodType === 'annual') {
      const { from, to } = getYearRangeYMD(selectedYear);
      return {
        effectiveFrom: from,
        effectiveTo: to,
        periodLabel: `${selectedYear} ခုနှစ် နှစ်ချုပ် (${formatDateDDMMYYYY(from)} မှ ${formatDateDDMMYYYY(to)})`,
      };
    }
    return {
      effectiveFrom: customFrom,
      effectiveTo: customTo,
      periodLabel: `${formatDateDDMMYYYY(customFrom)} မှ ${formatDateDDMMYYYY(customTo)}`,
    };
  }, [
    periodType,
    selectedYear,
    selectedMonth,
    selectedQuarter,
    selectedHalf,
    customFrom,
    customTo,
  ]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchTownshipReportsPaginated(
        townshipName,
        effectiveFrom,
        effectiveTo
      );
      setReports(res.reports);
      setExcludedDraftCount(res.excludedDraftCount);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'မြို့နယ် စာရင်းအချုပ် ဖတ်ရှု၍မရပါ။'
      );
    } finally {
      setLoading(false);
    }
  }, [townshipName, effectiveFrom, effectiveTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => computeTownshipPeriodAnalytics(reports), [reports]);

  const distinctOriginTownships = useMemo(() => {
    const set = new Set<string>();
    for (const v of stats.villageRows) {
      if (v.entry_township) set.add(v.entry_township);
    }
    return Array.from(set).sort();
  }, [stats.villageRows]);

  const filteredVillages = useMemo(() => {
    const q = villageSearch.trim().toLowerCase();
    return stats.villageRows.filter((v) => {
      if (originFilter !== 'all' && v.entry_township !== originFilter) return false;
      if (!q) return true;
      return (
        v.entry_township.toLowerCase().includes(q) ||
        v.ward.toLowerCase().includes(q) ||
        v.village_tract.toLowerCase().includes(q) ||
        v.village.toLowerCase().includes(q)
      );
    });
  }, [stats.villageRows, villageSearch, originFilter]);

  const religionPieData = useMemo(() => {
    return [
      { name: 'ဗုဒ္ဓ', value: stats.rel_buddhist },
      { name: 'ခရစ်ယာန်', value: stats.rel_christian },
      { name: 'အစ္စလာမ်', value: stats.rel_islam },
      { name: 'ဟိန္ဒူ', value: stats.rel_hindu },
      { name: 'နတ်', value: stats.rel_animist },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const ethnicityPieData = useMemo(() => {
    const sorted = stats.nonZeroEthnicities
      .map((eth) => ({ name: eth, value: stats.ethnicities[eth] || 0 }))
      .sort((a, b) => b.value - a.value);
    if (sorted.length <= 6) return sorted;
    const top5 = sorted.slice(0, 5);
    const othersVal = sorted.slice(5).reduce((sum, x) => sum + x.value, 0);
    return [...top5, { name: 'အခြားလူမျိုးများ', value: othersVal }];
  }, [stats]);

  const displayedEthnicities = showAllEthnicities
    ? stats.allEthnicitiesOrder
    : stats.nonZeroEthnicities;

  const activeMetricConfig =
    METRIC_OPTIONS.find((m) => m.key === chartMetric) || METRIC_OPTIONS[0];

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      await exportTownshipPeriodExcel({
        townshipName,
        periodType,
        fromDate: effectiveFrom,
        toDate: effectiveTo,
        periodLabel,
        reports,
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPdf = async (includeDetails: boolean) => {
    setPdfMenuOpen(false);
    if (includeDetails) {
      const detailCount = reports.reduce(
        (sum, r) => sum + r.population_entries.length,
        0
      );
      if (detailCount > 200) {
        const confirmed = window.confirm(
          `ရွာစာရင်း ${detailCount.toLocaleString('en-US')} ကြောင်း ရှိနေသဖြင့် PDF ထုတ်ချိန် အနည်းငယ် ကြာနိုင်ပါသည် (အသေးစိတ်အတွက် Excel (.xlsx) ပိုမိုမြန်ဆန်ပါသည်) — ဆက်လက်ထုတ်ယူမလား?`
        );
        if (!confirmed) return;
      }
    }
    setExportingPdf(true);
    try {
      await exportTownshipPeriodPdf({
        townshipName,
        periodType,
        fromDate: effectiveFrom,
        toDate: effectiveTo,
        periodLabel,
        reports,
        includeDetails,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* ==================== HEADER & PERIOD CONTROLS ==================== */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                {townshipName} — လုပ်ငန်းဆောင်ရွက်ပြီးစီးမှု အချုပ် (Township Dashboard)
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {periodLabel} — ပေးပို့ပြီး (Submitted / Approved) စာရင်းများအပေါ် အခြေခံတွက်ချက်ထားပါသည်
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isHq && (
                <select
                  value={townshipName}
                  onChange={(e) => setTownshipName(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {OFFICIAL_TOWNSHIPS.map((tw) => (
                    <option key={tw} value={tw}>
                      {tw}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <div ref={pdfMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setPdfMenuOpen((prev) => !prev)}
                  disabled={exportingPdf || loading}
                  aria-haspopup="menu"
                  aria-expanded={pdfMenuOpen}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <FileDown className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                  <span>{exportingPdf ? 'Generating...' : 'PDF (.pdf)'}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>
                {pdfMenuOpen && !exportingPdf && (
                  <div
                    role="menu"
                    className="absolute right-0 z-30 mt-1.5 w-72 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleExportPdf(false)}
                      className="flex w-full flex-col items-start rounded-md px-3 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        အချုပ် PDF (Summary — 5 Pages)
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        အသက်၊ ဘာသာ၊ လူမျိုး၊ Smart Card နှင့် နေရပ်မြို့နယ်
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleExportPdf(true)}
                      className="mt-0.5 flex w-full flex-col items-start rounded-md px-3 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        အသေးစိတ်ပါ PDF (Full Report + ရပ်ကွက်/ကျေးရွာ အသေးစိတ်)
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        အချုပ် (၅) မျက်နှာ + ရပ်ကွက်/ကျေးရွာ မှတ်တမ်းအပြည့်အစုံ
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exportingExcel || loading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-700 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-navy-800 disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
                <span>{exportingExcel ? 'Exporting...' : 'Excel (.xlsx)'}</span>
              </button>
            </div>
          </div>

          {/* Period Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-900">
              {PERIOD_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setPeriodType(tab.key)}
                  className={`rounded-md px-3 py-1.5 font-semibold transition ${
                    periodType === tab.key
                      ? 'bg-navy-700 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.mm}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {periodType !== 'custom' && (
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
              )}

              {periodType === 'monthly' && (
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m} လပိုင်း
                    </option>
                  ))}
                </select>
              )}

              {periodType === 'quarterly' && (
                <select
                  value={selectedQuarter}
                  onChange={(e) => setSelectedQuarter(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value={1}>Q1 (ဇန်နဝါရီ - မတ်)</option>
                  <option value={2}>Q2 (ဧပြီ - ဇွန်)</option>
                  <option value={3}>Q3 (ဇူလိုင် - စက်တင်ဘာ)</option>
                  <option value={4}>Q4 (အောက်တိုဘာ - ဒီဇင်ဘာ)</option>
                </select>
              )}

              {periodType === 'semiannual' && (
                <select
                  value={selectedHalf}
                  onChange={(e) => setSelectedHalf(Number(e.target.value) as 1 | 2)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value={1}>ပထမ ၆ လ (ဇန် - ဇွန်)</option>
                  <option value={2}>ဒုတိယ ၆ လ (ဇူ - ဒီ)</option>
                </select>
              )}

              {periodType === 'custom' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
                  />
                  <span className="text-slate-400">မှ</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              )}
            </div>
          </div>

          {excludedDraftCount > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-200">
              <Info className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <span>
                ရုံးချုပ်သို့ မပေးပို့ရသေးသော မူကြမ်း/ပြန်ပြင်ခိုင်းထားသည့် စာရင်း ({excludedDraftCount})
                စောင်ကို ဤအချုပ်တွင် ထည့်သွင်းတွက်ချက်ထားခြင်း မရှိပါ။
              </span>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
              {errorMsg}
            </p>
          )}
        </div>
      </div>

      {/* ==================== 5 KPI SUMMARY CARDS ==================== */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              စုစုပေါင်း အထစ
            </span>
            <Home className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumber(stats.households)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            အထစ ကြေး: {formatNumber(stats.household_fee)} ကျပ်
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              စုစုပေါင်း လူဦးရေ
            </span>
            <Users className="h-4 w-4 text-navy-600 dark:text-navy-300" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumber(stats.pop_total)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            ကျား {formatNumber(stats.pop_male)} / မ {formatNumber(stats.pop_female)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              စုစုပေါင်း Smart Card
            </span>
            <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumber(stats.sc_total)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            ကျား {formatNumber(stats.sc_male)} / မ {formatNumber(stats.sc_female)}
          </p>
        </div>

        <div className="rounded-xl border border-navy-200 bg-navy-50/70 p-4 shadow-sm dark:border-navy-800 dark:bg-navy-950/60">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-navy-800 dark:text-navy-200">
              ကောက်ခံရရှိငွေ (MMK)
            </span>
            <Banknote className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-navy-900 tabular-nums dark:text-amber-300">
            {formatNumber(stats.grand_total_fee)}
          </p>
          <p className="mt-1 text-[11px] text-navy-700 dark:text-navy-300">
            အိတ်စုစုပေါင်း: {formatNumber(stats.hh_bag_qty + stats.sc_bag_qty)} ခု
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              ပြီးစီးသည့် ရပ်ကွက်/ရွာ & ရက်
            </span>
            <MapPin className="h-4 w-4 text-navy-700 dark:text-navy-300" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumber(stats.distinctVillagesCount)}{' '}
            <span className="text-sm font-semibold text-slate-500">နေရာ</span>
          </p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            <CalendarDays className="h-3 w-3" />
            ပေးပို့ပြီး ရက်ပေါင်း: {formatNumber(stats.submittedDays)} ရက်
          </p>
        </div>
      </div>

      {/* ==================== INTERACTIVE CHARTS ==================== */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Daily Progress Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7 dark:border-slate-800 dark:bg-[#0c1322]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                နေ့စဉ် လုပ်ငန်းတိုးတက်မှု ဂရပ် (Daily Progress)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeMetricConfig.label} — ရက်အလိုက် ပြောင်းလဲမှု
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {METRIC_OPTIONS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setChartMetric(m.key)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    chartMetric === m.key
                      ? 'bg-navy-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setChartStyle((s) => (s === 'bar' ? 'area' : 'bar'))}
                className="rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                {chartStyle === 'bar' ? 'Area' : 'Bar'}
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            {stats.dailyTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                ရွေးချယ်ထားသော ကာလအတွင်း ဂရပ်ပြသရန် အချက်အလက် မရှိသေးပါ
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {chartStyle === 'bar' ? (
                  <BarChart data={stats.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val) => formatNumber(Number(val ?? 0))}
                      labelFormatter={(lbl) => `ရက်စွဲ: ${lbl}`}
                    />
                    <Bar
                      dataKey={chartMetric}
                      name={activeMetricConfig.label}
                      fill={activeMetricConfig.color}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                ) : (
                  <AreaChart data={stats.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val) => formatNumber(Number(val ?? 0))}
                      labelFormatter={(lbl) => `ရက်စွဲ: ${lbl}`}
                    />
                    <Area
                      type="monotone"
                      dataKey={chartMetric}
                      name={activeMetricConfig.label}
                      stroke={activeMetricConfig.color}
                      fill={activeMetricConfig.color}
                      fillOpacity={0.2}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Side-by-Side Donut Charts */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5">
          {/* Religion Donut */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              ကိုးကွယ်သည့်ဘာသာ အချိုးအစား
            </h3>
            <div className="mt-2 h-44 w-full">
              {religionPieData.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                  အချက်အလက် မရှိပါ
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={religionPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={66}
                      paddingAngle={2}
                    >
                      {religionPieData.map((_, i) => (
                        <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => `${formatNumber(Number(v ?? 0))} ဦး`} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              {religionPieData.map((d, i) => (
                <span key={d.name} className="inline-flex items-center gap-1">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                  />
                  <span>
                    {d.name}: <strong>{formatNumber(d.value)}</strong>
                  </span>
                </span>
              ))}
            </div>
          </div>

          {/* Top Ethnicities Donut */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              အဓိက လူမျိုးအချိုးအစား
            </h3>
            <div className="mt-2 h-44 w-full">
              {ethnicityPieData.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                  အချက်အလက် မရှိပါ
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ethnicityPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={66}
                      paddingAngle={2}
                    >
                      {ethnicityPieData.map((_, i) => (
                        <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => `${formatNumber(Number(v ?? 0))} ဦး`} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              {ethnicityPieData.map((d, i) => (
                <span key={d.name} className="inline-flex items-center gap-1">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                  />
                  <span>
                    {d.name}: <strong>{formatNumber(d.value)}</strong>
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ==================== COMPLETED VILLAGES / WARDS TABLE ==================== */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-navy-700 px-4 py-3 text-white dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold">
              ပြီးစီးသည့် ရပ်ကွက်/အုပ်စု/ကျေးရွာအလိုက် စာရင်း ({filteredVillages.length} နေရာ)
            </h2>
            <p className="text-[11px] text-navy-100">
              Completed Wards / Village Tracts / Villages Breakdown
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={originFilter}
              onChange={(e) => setOriginFilter(e.target.value)}
              className="rounded-lg border border-white/25 bg-navy-800 px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none"
            >
              <option value="all">မြို့နယ်အားလုံး ({distinctOriginTownships.length})</option>
              {distinctOriginTownships.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={villageSearch}
                onChange={(e) => setVillageSearch(e.target.value)}
                placeholder="မြို့နယ် / ရပ်ကွက် / ကျေးရွာ ရှာရန်..."
                className="w-full rounded-lg border border-white/20 bg-white/10 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-navy-200 focus:bg-white focus:text-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : filteredVillages.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="ရပ်ကွက်/ကျေးရွာ စာရင်း မတွေ့ရှိပါ"
            description="ရွေးချယ်ထားသော ကာလ သို့မဟုတ် ရှာဖွေမှုနှင့် ကိုက်ညီသော စာရင်းမရှိသေးပါ။"
            action={
              originFilter !== 'all' || villageSearch.trim() ? (
                <button
                  type="button"
                  onClick={() => {
                    setOriginFilter('all');
                    setVillageSearch('');
                  }}
                  className="btn-secondary"
                >
                  စစ်ထုတ်မှု ရှင်းမည်
                </button>
              ) : undefined
            }
          />
        ) : (
        <div className="table-scroll overflow-x-auto">
          <table className="w-full min-w-[1150px] border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">စဉ်</th>
                <th className="border border-slate-300 px-2.5 py-2 text-left dark:border-slate-700">မြို့နယ်</th>
                <th className="border border-slate-300 px-2.5 py-2 text-left dark:border-slate-700">ရပ်ကွက်</th>
                <th className="border border-slate-300 px-2.5 py-2 text-left dark:border-slate-700">အုပ်စု</th>
                <th className="border border-slate-300 px-2.5 py-2 text-left dark:border-slate-700">ကျေးရွာ</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">ဆောင်ရွက်ရက်</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">အထစ</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">ကျား</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">မ</th>
                <th className="border border-slate-300 bg-navy-100/70 px-2 py-2 text-right font-bold dark:border-slate-700 dark:bg-navy-900/50">လူဦးရေပေါင်း</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">၁၆ အောက်</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">၁၆-၆၀</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">၆၀ အထက်</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">ဗုဒ္ဓ</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">ခရစ်ယာန်</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">အစ္စလာမ်</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">ဟိန္ဒူ</th>
                <th className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">နတ်</th>
              </tr>
            </thead>
            <tbody>
              {filteredVillages.map((v, idx) => (
                  <tr
                    key={v.key}
                    className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-transparent dark:even:bg-slate-900/30"
                  >
                    <td className="border border-slate-300 px-2 py-1.5 text-center dark:border-slate-700">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-navy-800 dark:border-slate-700 dark:text-navy-200">
                      {v.entry_township || townshipName}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 dark:border-slate-700">
                      {v.ward || '-'}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 dark:border-slate-700">
                      {v.village_tract || '-'}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-semibold dark:border-slate-700">
                      {v.village || '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.days_worked)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.households)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.pop_male)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.pop_female)}
                    </td>
                    <td className="border border-slate-300 bg-navy-50/60 px-2 py-1.5 text-right font-bold dark:border-slate-700 dark:bg-navy-900/40">
                      {formatNumber(v.pop_total)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.u16_male + v.u16_female)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.a16_60_male + v.a16_60_female)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.o60_male + v.o60_female)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.rel_buddhist)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.rel_christian)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.rel_islam)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.rel_hindu)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right dark:border-slate-700">
                      {formatNumber(v.rel_animist)}
                    </td>
                  </tr>
                ))}
            </tbody>
            <tfoot>
              <tr className="bg-navy-50 font-bold text-navy-900 dark:bg-navy-900/60 dark:text-white">
                <td colSpan={5} className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">
                  စုစုပေါင်း (Grand Total)
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.submittedDays)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.households)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.pop_male)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.pop_female)}
                </td>
                <td className="border border-slate-300 bg-navy-100/80 px-2 py-2 text-right dark:border-slate-700 dark:bg-navy-800/70">
                  {formatNumber(stats.pop_total)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.u16_male + stats.u16_female)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.a16_60_male + stats.a16_60_female)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.o60_male + stats.o60_female)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.rel_buddhist)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.rel_christian)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.rel_islam)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.rel_hindu)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(stats.rel_animist)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        )}
      </section>

      {/* ==================== TOWNSHIP ETHNICITY SUMMARY TABLE ==================== */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-navy-700 px-4 py-3 text-white dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold">
              မြို့နယ်အလိုက် လူမျိုးစုပေါင်းစာရင်း ({stats.nonZeroEthnicities.length} မျိုး တွေ့ရှိ)
            </h2>
            <p className="text-[11px] text-navy-100">
              Township Ethnicity Breakdown (50 Official + Dynamic Custom Ethnicities)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAllEthnicities((v) => !v)}
            className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 hover:bg-white/25"
          >
            {showAllEthnicities
              ? 'အရေအတွက်ရှိသော လူမျိုးများသာ ပြမည် (Non-Zero Only)'
              : `လူမျိုးအားလုံး ပြမည် (${stats.allEthnicitiesOrder.length})`}
          </button>
        </div>

        <div className="p-4">
          {displayedEthnicities.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              ရွေးချယ်ထားသော ကာလအတွင်း လူမျိုးစာရင်း မရှိသေးပါ။
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {displayedEthnicities.map((eth) => {
                const count = stats.ethnicities[eth] || 0;
                const pct =
                  stats.pop_total > 0 ? ((count / stats.pop_total) * 100).toFixed(1) : '0.0';
                const custom = !isMasterEthnicity(eth);
                return (
                  <div
                    key={eth}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900/50"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                        {eth}
                      </span>
                      {custom && (
                        <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          ထပ်တိုး
                        </span>
                      )}
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <span className="font-bold text-navy-900 dark:text-white">
                        {formatNumber(count)}
                      </span>
                      <span className="ml-1.5 text-[10px] text-slate-500">({pct}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
