'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  ArrowLeft,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  FileDown,
  Home,
  LogOut,
  MapPin,
  Moon,
  RefreshCw,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';
import { buildHqConsolidation } from '@/lib/consolidation';
import type { ExecutivePeriodType } from '@/lib/fileNaming';
import { formatDateDDMMYYYY, formatNumber, getTodayIsoDate } from '@/lib/format';
import { clearLocalAccountCookie } from '@/lib/localAccounts';
import { exportExecutiveBriefingPdf } from '@/lib/pdfExport';
import {
  buildOriginTownshipSummary,
  fetchHqMonthlyTrendRpc,
  fetchHqOriginTownshipSummaryRpc,
  fetchReportsByDateRange,
  type HqMonthlyTrendRpcRow,
} from '@/lib/reportsApi';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  getMonthRangeYMD,
  getQuarterRangeYMD,
  getYearRangeYMD,
} from '@/lib/yangonDate';
import type {
  DailyReportWithEntries,
  HqOriginTownshipRow,
  Profile,
} from '@/types/report';

interface ExecutiveViewerClientProps {
  profile: Profile;
  email?: string;
}

type CompareMetric = 'population' | 'households' | 'smartCards' | 'revenue';

const PERIOD_BUTTONS: Array<{ key: ExecutivePeriodType; label: string }> = [
  { key: 'daily', label: 'ယနေ့ (Today)' },
  { key: 'monthly', label: 'ယခုလ (This Month)' },
  { key: 'quarterly', label: '၃ လ (Quarter)' },
  { key: 'annual', label: 'ယခုနှစ် (This Year)' },
];

const RELIGION_PALETTE = ['#1e3a8a', '#0ea5e9', '#10b981', '#d97706', '#64748b'];

export function ExecutiveViewerClient({ profile }: ExecutiveViewerClientProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const today = getTodayIsoDate();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  const currentQuarter = Math.floor((currentMonth - 1) / 3) + 1;

  const [periodType, setPeriodType] = useState<ExecutivePeriodType>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedQuarter, setSelectedQuarter] = useState<number>(currentQuarter);

  const [townshipViewTab, setTownshipViewTab] = useState<'office' | 'origin'>('office');
  const [compareMetric, setCompareMetric] = useState<CompareMetric>('population');
  const [selectedOfficeDrawer, setSelectedOfficeDrawer] = useState<string | null>(null);
  const [allEthnicitiesModalOpen, setAllEthnicitiesModalOpen] = useState(false);

  const [reports, setReports] = useState<DailyReportWithEntries[]>([]);
  const [originSummary, setOriginSummary] = useState<HqOriginTownshipRow[]>([]);
  const [monthlyTrend, setMonthlyTrend] = useState<HqMonthlyTrendRpcRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { fromDate, toDate, periodLabel } = useMemo(() => {
    if (periodType === 'daily') {
      return {
        fromDate: selectedDate,
        toDate: selectedDate,
        periodLabel: `${formatDateDDMMYYYY(selectedDate)} ရက်နေ့`,
      };
    }
    if (periodType === 'monthly') {
      const range = getMonthRangeYMD(selectedYear, selectedMonth);
      return {
        fromDate: range.from,
        toDate: range.to,
        periodLabel: `${selectedYear} ခုနှစ် ${selectedMonth} လပိုင်း (${formatDateDDMMYYYY(range.from)} မှ ${formatDateDDMMYYYY(range.to)})`,
      };
    }
    if (periodType === 'quarterly') {
      const range = getQuarterRangeYMD(selectedYear, selectedQuarter);
      return {
        fromDate: range.from,
        toDate: range.to,
        periodLabel: `${selectedYear} ခုနှစ် Q${selectedQuarter} (${formatDateDDMMYYYY(range.from)} မှ ${formatDateDDMMYYYY(range.to)})`,
      };
    }
    const range = getYearRangeYMD(selectedYear);
    return {
      fromDate: range.from,
      toDate: range.to,
      periodLabel: `${selectedYear} ခုနှစ် တစ်နှစ်လုံး (${formatDateDDMMYYYY(range.from)} မှ ${formatDateDDMMYYYY(range.to)})`,
    };
  }, [periodType, selectedDate, selectedYear, selectedMonth, selectedQuarter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [rawReports, originRowsRpc, rpcTrend] = await Promise.all([
        fetchReportsByDateRange({ fromDate, toDate, township: 'all' }),
        fetchHqOriginTownshipSummaryRpc(fromDate, toDate),
        periodType === 'quarterly' || periodType === 'annual'
          ? fetchHqMonthlyTrendRpc(fromDate, toDate)
          : Promise.resolve(null),
      ]);
      // Strict read-only filter: only submitted & approved reports are visible to Executive Viewer
      const visibleReports = rawReports.filter(
        (r) => r.status === 'submitted' || r.status === 'approved'
      );
      setReports(visibleReports);
      setOriginSummary(originRowsRpc ?? buildOriginTownshipSummary(visibleReports));
      setMonthlyTrend(rpcTrend);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'စာရင်းများ ရယူရာတွင် အမှားဖြစ်ပွားပါသည်။');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, periodType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Close drawer / modal on Escape
  useEffect(() => {
    if (!selectedOfficeDrawer && !allEthnicitiesModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedOfficeDrawer(null);
        setAllEthnicitiesModalOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedOfficeDrawer, allEthnicitiesModalOpen]);

  const consolidation = useMemo(() => buildHqConsolidation(reports), [reports]);
  const { townshipRows, grandTotals } = consolidation;

  const briefingSentence = useMemo(() => {
    const hh = formatNumber(grandTotals.households);
    const pop = formatNumber(grandTotals.pop_total);
    const sc = formatNumber(grandTotals.sc_total);
    const rev = formatNumber(grandTotals.grand_total_fee);

    if (periodType === 'daily') {
      return `${formatDateDDMMYYYY(selectedDate)} ရက်နေ့တွင် မြို့နယ် (${grandTotals.submittedTownshipCount} / 7) ခု ပေးပို့ပြီးဖြစ်၍ စုစုပေါင်း အထစ ${hh} စု၊ လူဦးရေ ${pop} ဦး၊ Smart Card ${sc} ကတ် ဆောင်ရွက်ပြီးစီးကာ ကောက်ခံရရှိငွေ ${rev} ကျပ် ရှိပါသည်။`;
    }
    return `${formatDateDDMMYYYY(fromDate)} မှ ${formatDateDDMMYYYY(toDate)} အတွင်း စုစုပေါင်း အထစ ${hh} စု၊ လူဦးရေ ${pop} ဦး၊ Smart Card ${sc} ကတ် ဆောင်ရွက်ပြီးစီးကာ ကောက်ခံရရှိငွေ ${rev} ကျပ် ရှိပါသည်။`;
  }, [periodType, selectedDate, fromDate, toDate, grandTotals]);

  // Demographics calculations
  const malePct =
    grandTotals.pop_total > 0
      ? Number(((grandTotals.pop_male / grandTotals.pop_total) * 100).toFixed(1))
      : 0;
  const femalePct = grandTotals.pop_total > 0 ? Number((100 - malePct).toFixed(1)) : 0;

  const ageGroups = useMemo(() => {
    const u16 = grandTotals.u16_male + grandTotals.u16_female;
    const a1660 = grandTotals.a16_60_male + grandTotals.a16_60_female;
    const o60 = grandTotals.o60_male + grandTotals.o60_female;
    const total = Math.max(grandTotals.pop_total, 1);
    return [
      {
        label: '၁၆ နှစ်အောက်',
        count: u16,
        pct: grandTotals.pop_total > 0 ? Number(((u16 / total) * 100).toFixed(1)) : 0,
        barClass: 'bg-sky-600 dark:bg-sky-500',
      },
      {
        label: '၁၆–၆၀ နှစ်ကြား',
        count: a1660,
        pct: grandTotals.pop_total > 0 ? Number(((a1660 / total) * 100).toFixed(1)) : 0,
        barClass: 'bg-navy-700 dark:bg-blue-500',
      },
      {
        label: '၆၀ နှစ်အထက်',
        count: o60,
        pct: grandTotals.pop_total > 0 ? Number(((o60 / total) * 100).toFixed(1)) : 0,
        barClass: 'bg-emerald-600 dark:bg-emerald-500',
      },
    ];
  }, [grandTotals]);

  const religionData = useMemo(() => {
    const items = [
      { name: 'ဗုဒ္ဓ', value: grandTotals.rel_buddhist },
      { name: 'ခရစ်ယာန်', value: grandTotals.rel_christian },
      { name: 'အစ္စလာမ်', value: grandTotals.rel_islam },
      { name: 'ဟိန္ဒူ', value: grandTotals.rel_hindu },
      { name: 'နတ်', value: grandTotals.rel_animist },
    ];
    return items.map((item, idx) => ({
      ...item,
      color: RELIGION_PALETTE[idx],
      pct:
        grandTotals.pop_total > 0
          ? Number(((item.value / grandTotals.pop_total) * 100).toFixed(1))
          : 0,
    }));
  }, [grandTotals]);

  const religionChartData = useMemo(
    () => religionData.filter((d) => d.value > 0),
    [religionData]
  );

  // Active ethnicities sorted descending + Top 8 + Others for horizontal bar chart
  const activeEthnicitiesSorted = useMemo(() => {
    return Object.entries(grandTotals.ethnicities)
      .filter(([, count]) => Number(count) > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({
        name,
        count: Number(count),
        pct:
          grandTotals.pop_total > 0
            ? Number(((Number(count) / grandTotals.pop_total) * 100).toFixed(1))
            : 0,
      }));
  }, [grandTotals]);

  const ethnicityChartData = useMemo(() => {
    if (activeEthnicitiesSorted.length <= 8) return activeEthnicitiesSorted;
    const top8 = activeEthnicitiesSorted.slice(0, 8);
    const othersCount = activeEthnicitiesSorted
      .slice(8)
      .reduce((sum, item) => sum + item.count, 0);
    return [
      ...top8,
      {
        name: 'အခြား',
        count: othersCount,
        pct:
          grandTotals.pop_total > 0
            ? Number(((othersCount / grandTotals.pop_total) * 100).toFixed(1))
            : 0,
      },
    ];
  }, [activeEthnicitiesSorted, grandTotals.pop_total]);

  // 7-Township Comparison Bar Chart data
  const comparisonData = useMemo(() => {
    return townshipRows.map((tr) => ({
      name: tr.township_name.replace('မြို့နယ်', ''),
      fullName: tr.township_name,
      population: tr.pop_total,
      households: tr.households,
      smartCards: tr.sc_total,
      revenue: tr.grand_total_fee,
    }));
  }, [townshipRows]);

  // Progress Trend Chart data (Daily for daily/monthly, Monthly for quarterly/annual)
  const trendData = useMemo(() => {
    if ((periodType === 'quarterly' || periodType === 'annual') && monthlyTrend && monthlyTrend.length > 0) {
      return monthlyTrend.map((m) => ({
        label: m.month_key,
        population: m.total_population,
        smartCards: m.total_sc,
        revenue: m.total_revenue,
      }));
    }
    const byDate = new Map<string, { population: number; smartCards: number; revenue: number }>();
    for (const r of reports) {
      const key =
        periodType === 'quarterly' || periodType === 'annual'
          ? r.report_date.slice(0, 7)
          : r.report_date;
      const cur = byDate.get(key) || { population: 0, smartCards: 0, revenue: 0 };
      const popSum = r.population_entries.reduce(
        (s, e) => s + (e.pop_male || 0) + (e.pop_female || 0),
        0
      );
      cur.population += popSum;
      cur.smartCards += r.sc_total || 0;
      cur.revenue += r.grand_total_fee || 0;
      byDate.set(key, cur);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => ({
        label: k.length === 10 ? formatDateDDMMYYYY(k).slice(0, 5) : k,
        ...v,
      }));
  }, [periodType, monthlyTrend, reports]);

  // Detail Drawer data for the clicked reporting office
  const drawerDetail = useMemo(() => {
    if (!selectedOfficeDrawer) return null;
    const summaryRow = townshipRows.find((t) => t.township_name === selectedOfficeDrawer);
    if (!summaryRow) return null;

    const officeReports = reports.filter((r) => r.township_name === selectedOfficeDrawer);
    const locationsMap = new Map<
      string,
      {
        entry_township: string;
        location: string;
        households: number;
        pop_male: number;
        pop_female: number;
        pop_total: number;
      }
    >();

    for (const rep of officeReports) {
      for (const e of rep.population_entries) {
        const originTs = (e.entry_township || '').trim() || rep.township_name;
        const subLoc = [e.ward, e.village_tract, e.village]
          .map((s) => (s || '').trim())
          .filter(Boolean)
          .join(' / ');
        const key = `${originTs}||${subLoc}`;
        const cur = locationsMap.get(key) || {
          entry_township: originTs,
          location: subLoc || 'မြို့နယ်စုပေါင်း',
          households: 0,
          pop_male: 0,
          pop_female: 0,
          pop_total: 0,
        };
        cur.households += e.households || 0;
        cur.pop_male += e.pop_male || 0;
        cur.pop_female += e.pop_female || 0;
        cur.pop_total += (e.pop_male || 0) + (e.pop_female || 0);
        locationsMap.set(key, cur);
      }
    }

    const ethnicities = Object.entries(summaryRow.ethnicities)
      .filter(([, cnt]) => Number(cnt) > 0)
      .sort((a, b) => b[1] - a[1]);

    return {
      summary: summaryRow,
      locations: Array.from(locationsMap.values()).sort((a, b) => b.pop_total - a.pop_total),
      ethnicities,
    };
  }, [selectedOfficeDrawer, townshipRows, reports]);

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      await exportExecutiveBriefingPdf({
        periodType,
        fromDate,
        toDate,
        periodLabel,
        briefingSentence,
        reports,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF ထုတ်ယူရာတွင် အမှားဖြစ်ပွားပါသည်။');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      clearLocalAccountCookie();
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const axisTickColor = isDark ? '#94a3b8' : '#475569';

  const compareLabelMap: Record<CompareMetric, string> = {
    population: 'လူဦးရေ',
    households: 'အထစ',
    smartCards: 'Smart Card',
    revenue: 'ကောက်ခံငွေ (ကျပ်)',
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f1f5f9] text-slate-900 dark:bg-[#070b14] dark:text-slate-100">
      {/* ==================== TOP HORIZONTAL HEADER ONLY (NO SIDEBAR) ==================== */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-[#090e1a]">
        <div className="h-1 w-full bg-navy-700 dark:bg-seal-500" />
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-seal-500/60 bg-white p-0.5 shadow-sm sm:h-11 sm:w-11">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/fonts/IDTL_logo.png"
                alt="Department Seal"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold leading-snug text-slate-900 sm:text-base dark:text-white">
                {DEPARTMENT_NAME_MM}
              </h1>
              <p className="truncate text-xs font-medium text-navy-700 dark:text-seal-400">
                ဌာနမှူး ကြည့်ရှုရန် (Executive Briefing)
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {profile.role === 'hq_admin' && (
              <Link
                href="/hq/dashboard"
                className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-[#0c1322] dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>HQ Console</span>
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-[#0c1322] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 dark:border-slate-800 dark:bg-[#0c1322] dark:text-slate-200 dark:hover:border-red-900/60 dark:hover:bg-red-950/50 dark:hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ထွက်ရန်</span>
            </button>
          </div>
        </div>
      </header>

      {/* ==================== MAIN EXECUTIVE CONTENT ==================== */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {/* 1. Simple Period Switcher & PDF-Only Action Bar */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
                {PERIOD_BUTTONS.map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => setPeriodType(btn.key)}
                    className={`rounded-md px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
                      periodType === btn.key
                        ? 'bg-navy-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>

              {/* Dynamic Date / Month / Quarter / Year Picker */}
              {periodType === 'daily' && (
                <input
                  type="date"
                  value={selectedDate}
                  max={today}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              )}

              {periodType !== 'daily' && (
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value={1}>Q1 (ဇန်နဝါရီ - မတ်)</option>
                  <option value={2}>Q2 (ဧပြီ - ဇွန်)</option>
                  <option value={3}>Q3 (ဇူလိုင် - စက်တင်ဘာ)</option>
                  <option value={4}>Q4 (အောက်တိုဘာ - ဒီဇင်ဘာ)</option>
                </select>
              )}
            </div>

            {/* Right: PDF Download ONLY + Subtle Refresh */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                title="Refresh"
                aria-label="Refresh data"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={exportingPdf || loading}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-navy-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-800 disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
              >
                <FileDown className="h-4 w-4" />
                <span>
                  {exportingPdf ? 'PDF ပြင်ဆင်နေပါသည်...' : 'အနှစ်ချုပ် PDF ယူမည် (Download PDF)'}
                </span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {errorMsg}
            </p>
          )}
        </section>

        {/* 2. Plain-Language Burmese Executive Briefing Banner */}
        <section className="rounded-xl border border-navy-200 bg-navy-50/70 px-5 py-4 dark:border-navy-800/80 dark:bg-navy-950/50">
          <p className="text-sm font-semibold leading-relaxed text-navy-900 sm:text-base dark:text-blue-100">
            {briefingSentence}
          </p>
        </section>

        {/* 3. 4 Big KPI Summary Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                စုစုပေါင်း အထစ
              </span>
              <Home className="h-5 w-5 text-navy-600 dark:text-blue-400" />
            </div>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums dark:text-white">
              {formatNumber(grandTotals.households)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              အထစ ငွေ: {formatNumber(grandTotals.household_fee)} ကျပ်
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                စုစုပေါင်း လူဦးရေ
              </span>
              <Users className="h-5 w-5 text-navy-600 dark:text-blue-400" />
            </div>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums dark:text-white">
              {formatNumber(grandTotals.pop_total)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              ကျား {formatNumber(grandTotals.pop_male)} ဦး | မ {formatNumber(grandTotals.pop_female)} ဦး
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                Smart Card ထုတ်ပေးမှု
              </span>
              <CreditCard className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums dark:text-white">
              {formatNumber(grandTotals.sc_total)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              ကျား {formatNumber(grandTotals.sc_male)} | မ {formatNumber(grandTotals.sc_female)}
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-navy-800 bg-navy-700 p-5 text-white shadow-sm dark:border-navy-700 dark:bg-navy-800">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-blue-100">
                စုစုပေါင်း ကောက်ခံရရှိငွေ
              </span>
              <Banknote className="h-5 w-5 text-amber-300" />
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-amber-300 tabular-nums sm:text-3xl">
              {formatNumber(grandTotals.grand_total_fee)}{' '}
              <span className="text-sm font-semibold text-amber-200">ကျပ်</span>
            </p>
            <p className="mt-1.5 text-xs text-blue-100/90 tabular-nums">
              အထစ {formatNumber(grandTotals.household_fee)} + SC {formatNumber(grandTotals.sc_fee)} +
              အိတ် {formatNumber(grandTotals.hh_bag_fee + grandTotals.sc_bag_fee)}
            </p>
          </div>
        </section>

        {/* 4. Interactive Township Overview Cards (2-Tab Switcher) */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
              <button
                type="button"
                onClick={() => setTownshipViewTab('office')}
                className={`rounded-md px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                  townshipViewTab === 'office'
                    ? 'bg-navy-700 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                ဆောင်ရွက်သည့်ရုံးအလိုက် (၇ ရုံး)
              </button>
              <button
                type="button"
                onClick={() => setTownshipViewTab('origin')}
                className={`rounded-md px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                  townshipViewTab === 'origin'
                    ? 'bg-navy-700 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                နေရပ်မြို့နယ်အလိုက် (မြို့နယ်အားလုံး)
              </button>
            </div>

            {townshipViewTab === 'office' && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                အသေးစိတ်ကြည့်ရန် မြို့နယ်ကတ်တစ်ခုချင်းစီကို နှိပ်ပါ
              </p>
            )}
          </div>

          {townshipViewTab === 'office' ? (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {townshipRows.map((tr) => {
                const isSubmitted =
                  tr.latest_status === 'submitted' || tr.latest_status === 'approved';
                return (
                  <button
                    key={tr.township_name}
                    type="button"
                    onClick={() => setSelectedOfficeDrawer(tr.township_name)}
                    className={`group flex flex-col justify-between rounded-xl border p-4 text-left shadow-sm transition-colors ${
                      isSubmitted
                        ? 'border-slate-200 bg-white hover:border-navy-400 dark:border-slate-800 dark:bg-[#0c1322] dark:hover:border-blue-600'
                        : 'border-dashed border-slate-300 bg-slate-50/70 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Building2
                          className={`h-4 w-4 shrink-0 ${
                            isSubmitted
                              ? 'text-navy-700 dark:text-blue-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {tr.township_name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            isSubmitted
                              ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800'
                              : 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {isSubmitted ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              <span>ပေးပို့ပြီး</span>
                            </>
                          ) : (
                            <span>မပေးပို့ရသေး</span>
                          )}
                        </span>
                        {tr.has_late && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                            <Clock className="h-2.5 w-2.5" />
                            <span>နောက်ကျ</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 text-xs tabular-nums dark:border-slate-800/80">
                      <div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          အထစ
                        </span>
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {formatNumber(tr.households)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          လူဦးရေ
                        </span>
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {formatNumber(tr.pop_total)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          Smart Card
                        </span>
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {formatNumber(tr.sc_total)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          ကောက်ခံငွေ (ကျပ်)
                        </span>
                        <span className="text-base font-bold text-navy-800 dark:text-blue-300">
                          {formatNumber(tr.grand_total_fee)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-1 text-[11px] font-semibold text-navy-700 group-hover:underline dark:text-blue-400">
                      <span>အသေးစိတ်ကြည့်ရန်</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {originSummary.length === 0 ? (
                <div className="col-span-full rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0c1322] dark:text-slate-400">
                  ရွေးချယ်ထားသော ကာလအတွင်း နေရပ်မြို့နယ် စာရင်းမရှိသေးပါ။
                </div>
              ) : (
                originSummary.map((item) => (
                  <div
                    key={item.entry_township}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 shrink-0 text-navy-600 dark:text-blue-400" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.entry_township}
                        </h3>
                      </div>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {formatNumber(item.entry_count)} ကြောင်း
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs tabular-nums dark:border-slate-800">
                      <div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          အထစ
                        </span>
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {formatNumber(item.households)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          လူဦးရေ
                        </span>
                        <span className="text-base font-bold text-navy-800 dark:text-blue-300">
                          {formatNumber(item.pop_total)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          ကျား / မ
                        </span>
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {formatNumber(item.pop_male)} / {formatNumber(item.pop_female)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        ဆောင်ရွက်သည့်ရုံး:{' '}
                      </span>
                      {item.reporting_offices.join('၊ ')}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* 5. Demographics & Statistics Visual Section */}
        <section className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            လူဦးရေဆိုင်ရာ စာရင်းအင်းနှင့် ဂရပ်များ (Demographics &amp; Statistics)
          </h2>

          {/* Row 1: Gender Ratio + Age Group Distribution */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Gender Ratio Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ကျား / မ အချိုးအစား (Gender Ratio)
              </h3>
              <div className="mt-4">
                <div className="flex h-6 w-full overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                  {grandTotals.pop_total > 0 && (
                    <>
                      <div
                        className="flex items-center justify-center bg-navy-700 text-[11px] font-bold text-white transition-all"
                        style={{ width: `${malePct}%` }}
                      >
                        {malePct >= 14 ? `${malePct}%` : ''}
                      </div>
                      <div
                        className="flex items-center justify-center bg-sky-500 text-[11px] font-bold text-white transition-all"
                        style={{ width: `${femalePct}%` }}
                      >
                        {femalePct >= 14 ? `${femalePct}%` : ''}
                      </div>
                    </>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm tabular-nums">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <span className="h-2.5 w-2.5 rounded-sm bg-navy-700" />
                      <span>ကျား (Male)</span>
                    </div>
                    <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                      {formatNumber(grandTotals.pop_male)}{' '}
                      <span className="text-xs font-medium text-slate-500">({malePct}%)</span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                      <span>မ (Female)</span>
                    </div>
                    <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                      {formatNumber(grandTotals.pop_female)}{' '}
                      <span className="text-xs font-medium text-slate-500">({femalePct}%)</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Age Group Distribution Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                အသက်အပိုင်းအခြား (Age Group Distribution)
              </h3>
              <div className="mt-4 space-y-3.5">
                {ageGroups.map((ag) => (
                  <div key={ag.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                      <span className="text-slate-700 dark:text-slate-200">{ag.label}</span>
                      <span className="text-slate-900 dark:text-white">
                        {formatNumber(ag.count)} ဦး ({ag.pct}%)
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${ag.barClass}`}
                        style={{ width: `${ag.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Row 2: Religion Donut + Ethnicity Horizontal Bar */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Religion Breakdown Donut */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ကိုးကွယ်သည့်ဘာသာ (၅ မျိုး)
              </h3>
              <div className="mt-4 grid items-center gap-4 sm:grid-cols-12">
                <div className="h-52 sm:col-span-6">
                  {religionChartData.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      စာရင်းမရှိသေးပါ
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={religionChartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={78}
                          paddingAngle={2}
                        >
                          {religionChartData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val) => [
                            `${formatNumber(Number(val ?? 0))} ဦး`,
                            'လူဦးရေ',
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <div className="space-y-2 sm:col-span-6">
                  {religionData.map((rel) => (
                    <div
                      key={rel.name}
                      className="flex items-center justify-between text-xs tabular-nums"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: rel.color }}
                        />
                        <span>{rel.name}</span>
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatNumber(rel.value)}{' '}
                        <span className="font-normal text-slate-500">({rel.pct}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Ethnicity Breakdown Top 8 + Others */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  လူမျိုးစုအလိုက် (Top 8 + အခြား)
                </h3>
                {activeEthnicitiesSorted.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAllEthnicitiesModalOpen(true)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-navy-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300"
                  >
                    လူမျိုးအားလုံး ကြည့်မည် ({activeEthnicitiesSorted.length})
                  </button>
                )}
              </div>

              <div className="mt-3 h-56">
                {ethnicityChartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    လူမျိုးစာရင်း မရှိသေးပါ
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={ethnicityChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: axisTickColor }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={84}
                        tick={{ fontSize: 11, fill: axisTickColor }}
                      />
                      <Tooltip
                        formatter={(val) => [
                          `${formatNumber(Number(val ?? 0))} ဦး`,
                          'လူဦးရေ',
                        ]}
                      />
                      <Bar dataKey="count" fill="#1e3a8a" radius={[0, 4, 4, 0]} barSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Row 3: 7-Township Comparison Bar Chart + Progress Trend Area Chart */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Township Comparison */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  မြို့နယ် (၇) ခု နှိုင်းယှဉ်ချက်
                </h3>
                <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] dark:bg-slate-900">
                  {(
                    [
                      ['population', 'လူဦးရေ'],
                      ['households', 'အထစ'],
                      ['smartCards', 'Smart Card'],
                      ['revenue', 'ကောက်ခံငွေ'],
                    ] as Array<[CompareMetric, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCompareMetric(key)}
                      className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                        compareMetric === key
                          ? 'bg-navy-700 text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisTickColor }} />
                    <YAxis tick={{ fontSize: 11, fill: axisTickColor }} width={52} />
                    <Tooltip
                      formatter={(val) => [
                        formatNumber(Number(val ?? 0)),
                        compareLabelMap[compareMetric],
                      ]}
                    />
                    <Bar
                      dataKey={compareMetric}
                      fill={compareMetric === 'revenue' ? '#059669' : '#1e3a8a'}
                      radius={[4, 4, 0, 0]}
                      barSize={28}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Progress Trend Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ကာလအလိုက် တိုးတက်မှုနှုန်း (Population &amp; Smart Card Trend)
              </h3>
              <div className="mt-4 h-60">
                {trendData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိသေးပါ
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} />
                      <YAxis tick={{ fontSize: 11, fill: axisTickColor }} width={48} />
                      <Tooltip
                        formatter={(val, name) => [
                          formatNumber(Number(val ?? 0)),
                          String(name) === 'population' ? 'လူဦးရေ' : 'Smart Card',
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="population"
                        stroke="#1e3a8a"
                        fill="#1e3a8a"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="smartCards"
                        stroke="#059669"
                        fill="#059669"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white/70 py-3.5 text-center text-xs text-slate-500 dark:border-slate-800/80 dark:bg-[#090e1a]/70 dark:text-slate-400">
        Designed &amp; Developed by{' '}
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          Mai Naung Naung &amp; Mai Nay Lin
        </span>
      </footer>

      {/* ==================== READ-ONLY TOWNSHIP DETAIL SLIDE-OVER DRAWER ==================== */}
      {drawerDetail && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
          onClick={() => setSelectedOfficeDrawer(null)}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl dark:bg-[#0c1322]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-navy-700 px-5 py-4 text-white dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold">{drawerDetail.summary.township_name}</h2>
                <p className="text-xs text-blue-100">{periodLabel} — အသေးစိတ်အချက်အလက်</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOfficeDrawer(null)}
                aria-label="Close drawer"
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Quick KPI Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="block text-[11px] text-slate-500">အထစ</span>
                  <span className="text-lg font-bold tabular-nums">
                    {formatNumber(drawerDetail.summary.households)}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="block text-[11px] text-slate-500">လူဦးရေ</span>
                  <span className="text-lg font-bold tabular-nums">
                    {formatNumber(drawerDetail.summary.pop_total)}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="block text-[11px] text-slate-500">Smart Card</span>
                  <span className="text-lg font-bold tabular-nums">
                    {formatNumber(drawerDetail.summary.sc_total)}
                  </span>
                </div>
                <div className="rounded-lg border border-navy-200 bg-navy-50 p-3 dark:border-navy-800 dark:bg-navy-950/50">
                  <span className="block text-[11px] text-navy-700 dark:text-blue-300">
                    ကောက်ခံငွေ
                  </span>
                  <span className="text-base font-bold text-navy-900 tabular-nums dark:text-white">
                    {formatNumber(drawerDetail.summary.grand_total_fee)}
                  </span>
                </div>
              </div>

              {/* Wards / Villages Processed */}
              <div>
                <h3 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  ဆောင်ရွက်ခဲ့သည့် ရပ်ကွက် / ကျေးရွာများ ({drawerDetail.locations.length})
                </h3>
                {drawerDetail.locations.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800">
                    ရပ်ကွက်/ကျေးရွာ စာရင်း မရှိပါ။
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <tr>
                          <th className="px-3 py-2 text-left">နေရပ်မြို့နယ် / ရပ်ကွက်-ရွာ</th>
                          <th className="px-2 py-2 text-right">အထစ</th>
                          <th className="px-2 py-2 text-right">လူဦးရေ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                        {drawerDetail.locations.map((loc, i) => (
                          <tr key={`${loc.entry_township}-${loc.location}-${i}`}>
                            <td className="px-3 py-2">
                              <span className="font-semibold text-navy-800 dark:text-blue-300">
                                {loc.entry_township}
                              </span>
                              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                                {loc.location}
                              </span>
                            </td>
                            <td className="px-2 py-2 text-right font-semibold">
                              {formatNumber(loc.households)}
                            </td>
                            <td className="px-2 py-2 text-right font-bold">
                              {formatNumber(loc.pop_total)}
                              <span className="block text-[10px] font-normal text-slate-500">
                                ကျား {formatNumber(loc.pop_male)} / မ {formatNumber(loc.pop_female)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Mini Demographics */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <p className="mb-1.5 font-bold text-slate-700 dark:text-slate-200">
                    ကျား/မ နှင့် အသက်အုပ်စု
                  </p>
                  <div className="space-y-1 text-slate-600 tabular-nums dark:text-slate-300">
                    <div>
                      ကျား: <strong>{formatNumber(drawerDetail.summary.pop_male)}</strong> • မ:{' '}
                      <strong>{formatNumber(drawerDetail.summary.pop_female)}</strong>
                    </div>
                    <div>
                      ၁၆ အောက်:{' '}
                      <strong>
                        {formatNumber(
                          drawerDetail.summary.u16_male + drawerDetail.summary.u16_female
                        )}
                      </strong>
                    </div>
                    <div>
                      ၁၆–၆၀ ကြား:{' '}
                      <strong>
                        {formatNumber(
                          drawerDetail.summary.a16_60_male + drawerDetail.summary.a16_60_female
                        )}
                      </strong>
                    </div>
                    <div>
                      ၆၀ အထက်:{' '}
                      <strong>
                        {formatNumber(
                          drawerDetail.summary.o60_male + drawerDetail.summary.o60_female
                        )}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <p className="mb-1.5 font-bold text-slate-700 dark:text-slate-200">
                    ကိုးကွယ်သည့်ဘာသာ (၅ မျိုး)
                  </p>
                  <div className="space-y-1 text-slate-600 tabular-nums dark:text-slate-300">
                    <div>
                      ဗုဒ္ဓ: <strong>{formatNumber(drawerDetail.summary.rel_buddhist)}</strong> •
                      ခရစ်ယာန်: <strong>{formatNumber(drawerDetail.summary.rel_christian)}</strong>
                    </div>
                    <div>
                      အစ္စလာမ်: <strong>{formatNumber(drawerDetail.summary.rel_islam)}</strong> •
                      ဟိန္ဒူ: <strong>{formatNumber(drawerDetail.summary.rel_hindu)}</strong>
                    </div>
                    <div>
                      နတ်: <strong>{formatNumber(drawerDetail.summary.rel_animist)}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Ethnicities */}
              <div>
                <h3 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  လူမျိုးအလိုက် ({drawerDetail.ethnicities.length} မျိုး)
                </h3>
                {drawerDetail.ethnicities.length === 0 ? (
                  <p className="text-xs text-slate-500">လူမျိုးစာရင်း မရှိပါ။</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {drawerDetail.ethnicities.map(([eth, cnt]) => (
                      <span
                        key={eth}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                      >
                        <span className="font-semibold">{eth}:</span> {formatNumber(cnt)}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Smart Card & Fee Breakdown */}
              <div className="rounded-lg border border-slate-200 p-3.5 text-xs dark:border-slate-800">
                <h3 className="mb-2 font-bold text-slate-700 dark:text-slate-200">
                  Smart Card နှင့် ကောက်ခံရရှိငွေ အသေးစိတ် (MMK)
                </h3>
                <div className="space-y-1.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300">
                      အထစ ({formatNumber(drawerDetail.summary.households_completed)} စု)
                    </span>
                    <span className="font-semibold">
                      {formatNumber(drawerDetail.summary.household_fee)} ကျပ်
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300">
                      Smart Card ({formatNumber(drawerDetail.summary.sc_total)} ကတ် — ကျား{' '}
                      {formatNumber(drawerDetail.summary.sc_male)} / မ{' '}
                      {formatNumber(drawerDetail.summary.sc_female)})
                    </span>
                    <span className="font-semibold">
                      {formatNumber(drawerDetail.summary.sc_fee)} ကျပ်
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300">
                      အထစအိတ် ({formatNumber(drawerDetail.summary.hh_bag_qty)} ခု)
                    </span>
                    <span className="font-semibold">
                      {formatNumber(drawerDetail.summary.hh_bag_fee)} ကျပ်
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300">
                      SC အိတ် ({formatNumber(drawerDetail.summary.sc_bag_qty)} ခု)
                    </span>
                    <span className="font-semibold">
                      {formatNumber(drawerDetail.summary.sc_bag_fee)} ကျပ်
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-navy-900 dark:border-slate-700 dark:text-white">
                    <span>စုစုပေါင်း ကောက်ခံငွေ</span>
                    <span>{formatNumber(drawerDetail.summary.grand_total_fee)} ကျပ်</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ALL ACTIVE ETHNICITIES READ-ONLY MODAL ==================== */}
      {allEthnicitiesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          onClick={() => setAllEthnicitiesModalOpen(false)}
        >
          <div
            className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0c1322]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-navy-700 px-4 py-3 text-white dark:border-slate-800">
              <h3 className="text-sm font-bold">
                လူမျိုးစုအားလုံး စာရင်း ({activeEthnicitiesSorted.length} မျိုး)
              </h3>
              <button
                type="button"
                onClick={() => setAllEthnicitiesModalOpen(false)}
                aria-label="Close modal"
                className="rounded p-1 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <th className="py-2 text-left">စဉ်</th>
                    <th className="py-2 text-left">လူမျိုးအမည်</th>
                    <th className="py-2 text-right">လူဦးရေ</th>
                    <th className="py-2 text-right">ရာခိုင်နှုန်း</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                  {activeEthnicitiesSorted.map((eth, i) => (
                    <tr key={eth.name}>
                      <td className="py-2 text-slate-500">{i + 1}</td>
                      <td className="py-2 font-semibold text-slate-900 dark:text-white">
                        {eth.name}
                      </td>
                      <td className="py-2 text-right font-bold">{formatNumber(eth.count)}</td>
                      <td className="py-2 text-right text-slate-500">{eth.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
