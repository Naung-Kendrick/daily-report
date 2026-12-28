'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  Home,
  Lock,
  MessageSquareText,
  Printer,
  RefreshCw,
  RotateCcw,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { ChartSkeleton, KpiCardsSkeleton } from '@/components/ui/ChartSkeleton';
import { ForeignerSummaryCard } from '@/components/ui/ForeignerSummaryCard';
import {
  LateBadge,
  ReportStatusBadge,
  ValidationBadge,
  ZeroReportBadge,
} from '@/components/StatusBadge';
import { OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import { buildHqConsolidation } from '@/lib/consolidation';
import {
  buildMergedEthnicityList,
  isMasterEthnicity,
  normalizeEthnicityKey,
} from '@/lib/ethnicityUtils';
import {
  formatDateDDMMYYYY,
  formatNumber,
  getMonthStartIsoDate,
  getTodayIsoDate,
} from '@/lib/format';
import {
  getMonthRangeYMD,
  getQuarterRangeYMD,
  getSemiAnnualRangeYMD,
  getYearRangeYMD,
} from '@/lib/yangonDate';
import { fetchMasterTownships, normalizeTownshipName } from '@/lib/masterTownships';

const HqAnalyticsCharts = dynamic(
  () => import('@/components/HqAnalyticsCharts').then((m) => m.HqAnalyticsCharts),
  { ssr: false, loading: () => <ChartSkeleton heightClass="h-64" /> }
);
import { formatHqTelegramSummary } from '@/lib/textSummary';
import {
  buildOriginTownshipSummary,
  fetchAllReportsPaginatedForExport,
  fetchHqEthnicitySummaryRpc,
  fetchHqMonthlyTrendRpc,
  fetchHqOriginTownshipSummaryRpc,
  fetchHqPeriodSummaryRpc,
  fetchReportsByDateRange,
  updateReportReviewStatus,
  type HqEthnicitySummaryRpcRow,
  type HqMonthlyTrendRpcRow,
  type HqPeriodSummaryRpcRow,
} from '@/lib/reportsApi';
import type {
  DailyReportWithEntries,
  HqOriginTownshipRow,
  HqPeriodType,
  Profile,
} from '@/types/report';

const PERIOD_TABS: Array<{ key: HqPeriodType; mm: string; en: string }> = [
  { key: 'daily', mm: 'နေ့စဉ်', en: 'Daily' },
  { key: 'monthly', mm: 'လချုပ်', en: 'Monthly' },
  { key: 'quarterly', mm: '၃ လချုပ်', en: 'Quarterly' },
  { key: 'semiannual', mm: '၆ လချုပ်', en: 'Semi-Annual' },
  { key: 'annual', mm: 'နှစ်ချုပ်', en: 'Annual' },
  { key: 'custom', mm: 'ရက်ပိုင်းရွေးရန်', en: 'Custom' },
];

interface HqDashboardClientProps {
  profile: Profile;
}

export function HqDashboardClient({ profile }: HqDashboardClientProps) {
  const isViewer = profile.role === 'viewer';
  const today = getTodayIsoDate();
  const currentYear = Number(today.slice(0, 4)) || 2026;
  const currentMonth = Number(today.slice(5, 7)) || 1;

  const [periodType, setPeriodType] = useState<HqPeriodType>('daily');
  const [singleDate, setSingleDate] = useState<string>(today);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedQuarter, setSelectedQuarter] = useState<number>(
    Math.ceil(currentMonth / 3)
  );
  const [selectedHalf, setSelectedHalf] = useState<1 | 2>(currentMonth <= 6 ? 1 : 2);
  const [customFrom, setCustomFrom] = useState<string>(getMonthStartIsoDate(today));
  const [customTo, setCustomTo] = useState<string>(today);

  const [reports, setReports] = useState<DailyReportWithEntries[]>([]);
  const [rpcSummary, setRpcSummary] = useState<HqPeriodSummaryRpcRow[] | null>(null);
  const [rpcEthnicities, setRpcEthnicities] = useState<HqEthnicitySummaryRpcRow[] | null>(null);
  const [rpcMonthlyTrend, setRpcMonthlyTrend] = useState<HqMonthlyTrendRpcRow[] | null>(null);
  const [rpcOriginSummary, setRpcOriginSummary] = useState<HqOriginTownshipRow[] | null>(null);
  const [masterTownshipNames, setMasterTownshipNames] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<'office' | 'origin'>('office');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAllEthnicities, setShowAllEthnicities] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportStatusText, setExportStatusText] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [pdfMenuOpen, setPdfMenuOpen] = useState<boolean>(false);
  const pdfMenuRef = useRef<HTMLDivElement | null>(null);
  const [copiedHqSummary, setCopiedHqSummary] = useState<boolean>(false);
  const [summaryMyanmarDigits, setSummaryMyanmarDigits] = useState<boolean>(true);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [returnModal, setReturnModal] = useState<{
    reportId: string;
    townshipName: string;
    note: string;
  } | null>(null);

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

  useEffect(() => {
    if (!returnModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !togglingId) setReturnModal(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [returnModal, togglingId]);

  const { effectiveFrom, effectiveTo, dateLabel } = useMemo(() => {
    if (periodType === 'daily') {
      return {
        effectiveFrom: singleDate,
        effectiveTo: singleDate,
        dateLabel: `${formatDateDDMMYYYY(singleDate)} ရက်နေ့`,
      };
    }
    if (periodType === 'monthly') {
      const { from, to } = getMonthRangeYMD(selectedYear, selectedMonth);
      return {
        effectiveFrom: from,
        effectiveTo: to,
        dateLabel: `${selectedYear} ခုနှစ် ${selectedMonth} လပိုင်း လချုပ် (${formatDateDDMMYYYY(from)} မှ ${formatDateDDMMYYYY(to)})`,
      };
    }
    if (periodType === 'quarterly') {
      const { from, to } = getQuarterRangeYMD(selectedYear, selectedQuarter);
      return {
        effectiveFrom: from,
        effectiveTo: to,
        dateLabel: `${selectedYear} ခုနှစ် Q${selectedQuarter} (၃ လချုပ်: ${formatDateDDMMYYYY(from)} မှ ${formatDateDDMMYYYY(to)})`,
      };
    }
    if (periodType === 'semiannual') {
      const { from, to } = getSemiAnnualRangeYMD(selectedYear, selectedHalf);
      return {
        effectiveFrom: from,
        effectiveTo: to,
        dateLabel: `${selectedYear} ခုနှစ် ${selectedHalf === 1 ? 'ပထမ' : 'ဒုတိယ'} ၆ လချုပ် (${formatDateDDMMYYYY(from)} မှ ${formatDateDDMMYYYY(to)})`,
      };
    }
    if (periodType === 'annual') {
      const { from, to } = getYearRangeYMD(selectedYear);
      return {
        effectiveFrom: from,
        effectiveTo: to,
        dateLabel: `${selectedYear} ခုနှစ် နှစ်ချုပ် (${formatDateDDMMYYYY(from)} မှ ${formatDateDDMMYYYY(to)})`,
      };
    }
    return {
      effectiveFrom: customFrom,
      effectiveTo: customTo,
      dateLabel: `${formatDateDDMMYYYY(customFrom)} မှ ${formatDateDDMMYYYY(customTo)} အထိ`,
    };
  }, [
    periodType,
    singleDate,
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
      const [data, periodRpc, ethRpc, trendRpc, originRpc, masterList] = await Promise.all([
        fetchReportsByDateRange({
          fromDate: effectiveFrom,
          toDate: effectiveTo,
        }),
        fetchHqPeriodSummaryRpc(effectiveFrom, effectiveTo),
        fetchHqEthnicitySummaryRpc(effectiveFrom, effectiveTo),
        fetchHqMonthlyTrendRpc(effectiveFrom, effectiveTo),
        fetchHqOriginTownshipSummaryRpc(effectiveFrom, effectiveTo),
        fetchMasterTownships(true),
      ]);
      setReports(data);
      setRpcSummary(periodRpc);
      setRpcEthnicities(ethRpc);
      setRpcMonthlyTrend(trendRpc);
      setRpcOriginSummary(originRpc);
      setMasterTownshipNames(
        new Set(masterList.map((m) => normalizeTownshipName(m.name)))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'စာရင်းများ ရယူရာတွင် အမှားဖြစ်ပွားပါသည်။');
    } finally {
      setLoading(false);
    }
  }, [effectiveFrom, effectiveTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const consolidation = useMemo(() => {
    const base = buildHqConsolidation(reports);
    if (!rpcSummary) return base;

    // Overlay authoritative server-side SQL RPC sums (bypassing 1,000-row PostgREST cap)
    const rpcByTownship = new Map(rpcSummary.map((r) => [r.township_name, r]));
    const rpcEthByTownship = new Map<string, Record<string, number>>();
    const observedKeys: string[] = [];
    const grandEth: Record<string, number> = {};

    if (rpcEthnicities) {
      for (const row of rpcEthnicities) {
        const key = normalizeEthnicityKey(row.ethnicity_key);
        if (!key || row.total_count <= 0) continue;
        observedKeys.push(key);
        const twMap = rpcEthByTownship.get(row.township_name) || {};
        twMap[key] = (twMap[key] || 0) + row.total_count;
        rpcEthByTownship.set(row.township_name, twMap);
        grandEth[key] = (grandEth[key] || 0) + row.total_count;
      }
    }

    const townshipRows = base.townshipRows.map((tr) => {
      const s = rpcByTownship.get(tr.township_name);
      if (!s) return tr;
      return {
        ...tr,
        report_count: s.report_count,
        late_count: s.late_count,
        has_late: s.late_count > 0,
        entry_count: s.entry_count,
        households: s.households,
        pop_male: s.pop_male,
        pop_female: s.pop_female,
        pop_total: s.pop_total,
        u16_male: s.u16_male,
        u16_female: s.u16_female,
        a16_60_male: s.a16_60_male,
        a16_60_female: s.a16_60_female,
        o60_male: s.o60_male,
        o60_female: s.o60_female,
        rel_buddhist: s.rel_buddhist,
        rel_christian: s.rel_christian,
        rel_islam: s.rel_islam,
        rel_hindu: s.rel_hindu,
        rel_animist: s.rel_animist,
        ethnicities: rpcEthnicities ? rpcEthByTownship.get(tr.township_name) || {} : tr.ethnicities,
        households_completed: s.households_completed,
        household_fee: s.household_fee,
        sc_male: s.sc_male,
        sc_female: s.sc_female,
        sc_total: s.sc_total,
        sc_fee: s.sc_fee,
        hh_bag_qty: s.hh_bag_qty,
        hh_bag_fee: s.hh_bag_fee,
        sc_bag_qty: s.sc_bag_qty,
        sc_bag_fee: s.sc_bag_fee,
        grand_total_fee: s.grand_total_fee,
        foreigner_6m_male: s.foreigner_6m_male,
        foreigner_6m_female: s.foreigner_6m_female,
        foreigner_6m_total: s.foreigner_6m_total,
        foreigner_6m_mmk: s.foreigner_6m_mmk,
        foreigner_6m_cny: s.foreigner_6m_cny,
        foreigner_1y_male: s.foreigner_1y_male,
        foreigner_1y_female: s.foreigner_1y_female,
        foreigner_1y_total: s.foreigner_1y_total,
        foreigner_1y_mmk: s.foreigner_1y_mmk,
        foreigner_1y_cny: s.foreigner_1y_cny,
        foreigner_total: s.foreigner_total,
        foreigner_total_mmk: s.foreigner_total_mmk,
        foreigner_total_cny: s.foreigner_total_cny,
      };
    });

    const allEthnicitiesOrder = rpcEthnicities
      ? buildMergedEthnicityList(observedKeys)
      : base.allEthnicitiesOrder;
    const effectiveGrandEth = rpcEthnicities ? grandEth : base.grandTotals.ethnicities;
    const nonZeroEthnicities = allEthnicitiesOrder.filter(
      (e) => (effectiveGrandEth[e] || 0) > 0
    );

    const grandTotals = {
      ...base.grandTotals,
      entry_count: townshipRows.reduce((a, r) => a + r.entry_count, 0),
      households: townshipRows.reduce((a, r) => a + r.households, 0),
      pop_male: townshipRows.reduce((a, r) => a + r.pop_male, 0),
      pop_female: townshipRows.reduce((a, r) => a + r.pop_female, 0),
      pop_total: townshipRows.reduce((a, r) => a + r.pop_total, 0),
      u16_male: townshipRows.reduce((a, r) => a + r.u16_male, 0),
      u16_female: townshipRows.reduce((a, r) => a + r.u16_female, 0),
      a16_60_male: townshipRows.reduce((a, r) => a + r.a16_60_male, 0),
      a16_60_female: townshipRows.reduce((a, r) => a + r.a16_60_female, 0),
      o60_male: townshipRows.reduce((a, r) => a + r.o60_male, 0),
      o60_female: townshipRows.reduce((a, r) => a + r.o60_female, 0),
      rel_buddhist: townshipRows.reduce((a, r) => a + r.rel_buddhist, 0),
      rel_christian: townshipRows.reduce((a, r) => a + r.rel_christian, 0),
      rel_islam: townshipRows.reduce((a, r) => a + r.rel_islam, 0),
      rel_hindu: townshipRows.reduce((a, r) => a + r.rel_hindu, 0),
      rel_animist: townshipRows.reduce((a, r) => a + r.rel_animist, 0),
      ethnicities: effectiveGrandEth,
      households_completed: townshipRows.reduce((a, r) => a + r.households_completed, 0),
      household_fee: townshipRows.reduce((a, r) => a + r.household_fee, 0),
      sc_male: townshipRows.reduce((a, r) => a + r.sc_male, 0),
      sc_female: townshipRows.reduce((a, r) => a + r.sc_female, 0),
      sc_total: townshipRows.reduce((a, r) => a + r.sc_total, 0),
      sc_fee: townshipRows.reduce((a, r) => a + r.sc_fee, 0),
      hh_bag_qty: townshipRows.reduce((a, r) => a + r.hh_bag_qty, 0),
      hh_bag_fee: townshipRows.reduce((a, r) => a + r.hh_bag_fee, 0),
      sc_bag_qty: townshipRows.reduce((a, r) => a + r.sc_bag_qty, 0),
      sc_bag_fee: townshipRows.reduce((a, r) => a + r.sc_bag_fee, 0),
      grand_total_fee: townshipRows.reduce((a, r) => a + r.grand_total_fee, 0),
      foreigner_6m_male: townshipRows.reduce((a, r) => a + r.foreigner_6m_male, 0),
      foreigner_6m_female: townshipRows.reduce((a, r) => a + r.foreigner_6m_female, 0),
      foreigner_6m_total: townshipRows.reduce((a, r) => a + r.foreigner_6m_total, 0),
      foreigner_6m_mmk: townshipRows.reduce((a, r) => a + r.foreigner_6m_mmk, 0),
      foreigner_6m_cny: townshipRows.reduce((a, r) => a + r.foreigner_6m_cny, 0),
      foreigner_1y_male: townshipRows.reduce((a, r) => a + r.foreigner_1y_male, 0),
      foreigner_1y_female: townshipRows.reduce((a, r) => a + r.foreigner_1y_female, 0),
      foreigner_1y_total: townshipRows.reduce((a, r) => a + r.foreigner_1y_total, 0),
      foreigner_1y_mmk: townshipRows.reduce((a, r) => a + r.foreigner_1y_mmk, 0),
      foreigner_1y_cny: townshipRows.reduce((a, r) => a + r.foreigner_1y_cny, 0),
      foreigner_total: townshipRows.reduce((a, r) => a + r.foreigner_total, 0),
      foreigner_total_mmk: townshipRows.reduce((a, r) => a + r.foreigner_total_mmk, 0),
      foreigner_total_cny: townshipRows.reduce((a, r) => a + r.foreigner_total_cny, 0),
    };

    return {
      townshipRows,
      grandTotals,
      allEthnicitiesOrder,
      nonZeroEthnicities,
    };
  }, [reports, rpcSummary, rpcEthnicities]);
  const { townshipRows, grandTotals, allEthnicitiesOrder, nonZeroEthnicities } = consolidation;
  const totalEthnicityCount = useMemo(
    () => Object.values(grandTotals.ethnicities).reduce((a, b) => a + (b || 0), 0),
    [grandTotals.ethnicities]
  );
  const ethnicityReconciled = totalEthnicityCount === grandTotals.pop_total;

  const originRows = useMemo(
    () => rpcOriginSummary || buildOriginTownshipSummary(reports),
    [rpcOriginSummary, reports]
  );

  const originTotals = useMemo(
    () =>
      originRows.reduce(
        (acc, r) => ({
          entry_count: acc.entry_count + r.entry_count,
          households: acc.households + r.households,
          pop_male: acc.pop_male + r.pop_male,
          pop_female: acc.pop_female + r.pop_female,
          pop_total: acc.pop_total + r.pop_total,
          u16_male: acc.u16_male + r.u16_male,
          u16_female: acc.u16_female + r.u16_female,
          a16_60_male: acc.a16_60_male + r.a16_60_male,
          a16_60_female: acc.a16_60_female + r.a16_60_female,
          o60_male: acc.o60_male + r.o60_male,
          o60_female: acc.o60_female + r.o60_female,
          rel_buddhist: acc.rel_buddhist + r.rel_buddhist,
          rel_christian: acc.rel_christian + r.rel_christian,
          rel_islam: acc.rel_islam + r.rel_islam,
          rel_hindu: acc.rel_hindu + r.rel_hindu,
          rel_animist: acc.rel_animist + r.rel_animist,
        }),
        {
          entry_count: 0,
          households: 0,
          pop_male: 0,
          pop_female: 0,
          pop_total: 0,
          u16_male: 0,
          u16_female: 0,
          a16_60_male: 0,
          a16_60_female: 0,
          o60_male: 0,
          o60_female: 0,
          rel_buddhist: 0,
          rel_christian: 0,
          rel_islam: 0,
          rel_hindu: 0,
          rel_animist: 0,
        }
      ),
    [originRows]
  );

  const displayedEthnicities = showAllEthnicities ? allEthnicitiesOrder : nonZeroEthnicities;

  const printHref =
    periodType === 'daily'
      ? `/print/hq?date=${encodeURIComponent(singleDate)}&period=daily&view=${viewMode}`
      : `/print/hq?from=${encodeURIComponent(effectiveFrom)}&to=${encodeURIComponent(effectiveTo)}&period=${periodType}&view=${viewMode}`;

  const handleExportHq = async () => {
    setExporting(true);
    setExportStatusText('စာရင်းအားလုံး စုစည်းနေပါသည်...');
    try {
      const [fullReports, { exportHqConsolidatedExcel }] = await Promise.all([
        fetchAllReportsPaginatedForExport(effectiveFrom, effectiveTo),
        import('@/lib/excelExport'),
      ]);
      await exportHqConsolidatedExcel({
        dateLabel,
        fromDate: effectiveFrom,
        toDate: effectiveTo,
        periodType,
        reports: fullReports.length > 0 ? fullReports : reports,
      });
    } finally {
      setExporting(false);
      setExportStatusText(null);
    }
  };

  const handleExportHqPdf = async (includeDetails: boolean) => {
    setPdfMenuOpen(false);
    setExportingPdf(true);
    try {
      const [fullReports, { exportHqConsolidatedPdf }] = await Promise.all([
        fetchAllReportsPaginatedForExport(effectiveFrom, effectiveTo),
        import('@/lib/pdfExport'),
      ]);
      const targetReports = fullReports.length > 0 ? fullReports : reports;
      if (includeDetails) {
        const detailCount = targetReports.reduce(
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
      await exportHqConsolidatedPdf({
        dateLabel,
        fromDate: effectiveFrom,
        toDate: effectiveTo,
        periodType,
        reports: targetReports,
        viewMode,
        originRows,
        includeDetails,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleCopyHqSummary = async () => {
    const submittedCount = townshipRows.filter((r) => r.report_count > 0).length;
    const text = formatHqTelegramSummary(
      {
        dateLabel,
        submittedTownships: submittedCount,
        totalTownships: OFFICIAL_TOWNSHIPS.length,
        households: grandTotals.households,
        popMale: grandTotals.pop_male,
        popFemale: grandTotals.pop_female,
        popTotal: grandTotals.pop_total,
        scMale: grandTotals.sc_male,
        scFemale: grandTotals.sc_female,
        scTotal: grandTotals.sc_total,
        hhBagQty: grandTotals.hh_bag_qty,
        scBagQty: grandTotals.sc_bag_qty,
        grandTotalFee: grandTotals.grand_total_fee,
        foreigner6mMale: grandTotals.foreigner_6m_male,
        foreigner6mFemale: grandTotals.foreigner_6m_female,
        foreigner6mMmk: grandTotals.foreigner_6m_mmk,
        foreigner6mCny: grandTotals.foreigner_6m_cny,
        foreigner1yMale: grandTotals.foreigner_1y_male,
        foreigner1yFemale: grandTotals.foreigner_1y_female,
        foreigner1yMmk: grandTotals.foreigner_1y_mmk,
        foreigner1yCny: grandTotals.foreigner_1y_cny,
      },
      summaryMyanmarDigits
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedHqSummary(true);
      setCopyToast('စာသားကူးယူပြီးပါပြီ — Telegram/Viber တွင် Paste ချနိုင်ပါသည်');
      window.setTimeout(() => {
        setCopiedHqSummary(false);
        setCopyToast(null);
      }, 2800);
    } catch {
      setErrorMsg('Clipboard သို့ ကူးယူ၍မရပါ။');
    }
  };

  const handleApproveReport = async (reportId: string) => {
    setTogglingId(reportId);
    try {
      await updateReportReviewStatus(reportId, 'approved', profile.id);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'အတည်ပြု၍မရပါ။');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmReturn = async () => {
    if (!returnModal) return;
    setTogglingId(returnModal.reportId);
    try {
      await updateReportReviewStatus(
        returnModal.reportId,
        'returned',
        profile.id,
        returnModal.note
      );
      setReturnModal(null);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ပြန်ပြင်ခိုင်း၍မရပါ။');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* ==================== TOP HEADER & ONE-CLICK PERIOD SELECTOR ==================== */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                ရုံးချုပ် စုပေါင်းစာရင်းချုပ် (HQ Consolidation Dashboard)
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dateLabel} — မြို့နယ် (၇) ခု လုပ်ငန်းဆောင်ရွက်ပြီးစီးမှုနှင့် ကောက်ခံရရှိငွေ
                စုစည်းချက်
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <div className="inline-flex h-9 items-center overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={handleCopyHqSummary}
                  className="inline-flex h-full items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {copiedHqSummary ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <MessageSquareText className="h-3.5 w-3.5 text-navy-600 dark:text-blue-400" />
                  )}
                  <span>
                    {copiedHqSummary ? 'ကူးယူပြီးပါပြီ' : 'Telegram / Viber'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryMyanmarDigits((v) => !v)}
                  title="မြန်မာဂဏန်း (၁၂၃) / အင်္ဂလိပ်ဂဏန်း (123) ပြောင်းရန်"
                  className="h-full border-l border-slate-200 px-2 text-[11px] font-bold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {summaryMyanmarDigits ? '၁၂၃' : '123'}
                </button>
              </div>

              <span className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" />

              <Link
                href={printHref}
                target="_blank"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5 text-navy-600 dark:text-navy-300" />
                <span>Print A4</span>
              </Link>

              <div ref={pdfMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setPdfMenuOpen((prev) => !prev)}
                  disabled={exportingPdf}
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
                      onClick={() => handleExportHqPdf(false)}
                      className="flex w-full flex-col items-start rounded-md px-3 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        အချုပ် PDF (Summary PDF)
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        အပိုင်း ၁–၄ + နေရပ်မြို့နယ် ၅ (က/ခ/ဂ)
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleExportHqPdf(true)}
                      className="mt-0.5 flex w-full flex-col items-start rounded-md px-3 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        အသေးစိတ်ပါ PDF (Full Report + ရပ်ကွက်/ကျေးရွာ အသေးစိတ်)
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        အချုပ် + ရပ်ကွက်/ကျေးရွာ နေ့စဉ်မှတ်တမ်း ၆ (က/ခ/ဂ)
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportHq}
                disabled={exporting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-700 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-navy-800 disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
                <span>{exporting ? exportStatusText || 'Exporting...' : 'HQ Excel (.xlsx)'}</span>
              </button>
            </div>
          </div>

          {/* One-Click Period Selector Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/80">
              {PERIOD_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setPeriodType(tab.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${periodType === tab.key
                      ? 'bg-navy-700 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                >
                  {tab.mm}
                </button>
              ))}
            </div>

            {/* Dynamic Period Pickers */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {periodType === 'daily' && (
                <input
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              )}

              {(periodType === 'monthly' ||
                periodType === 'quarterly' ||
                periodType === 'semiannual' ||
                periodType === 'annual') && (
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-semibold dark:border-slate-700 dark:bg-slate-900"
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
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-semibold dark:border-slate-700 dark:bg-slate-900"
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
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-semibold dark:border-slate-700 dark:bg-slate-900"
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
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-semibold dark:border-slate-700 dark:bg-slate-900"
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
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
                  />
                  <span className="text-slate-400">မှ</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {copyToast && (
          <p className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
            {copyToast}
          </p>
        )}

        {errorMsg && (
          <p className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
            {errorMsg}
          </p>
        )}
      </div>

      {/* ==================== 5 KPI SUMMARY CARDS ==================== */}
      {loading && reports.length === 0 ? (
        <KpiCardsSkeleton count={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                ပေးပို့မှု အခြေအနေ
              </span>
              <Building2 className="h-4 w-4 text-navy-600 dark:text-navy-300" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-navy-900 tabular-nums dark:text-white">
              {grandTotals.submittedTownshipCount} / {OFFICIAL_TOWNSHIPS.length}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              မြို့နယ် ပေးပို့ပြီး ({grandTotals.approvedTownshipCount} အတည်ပြုပြီး)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                စုစုပေါင်း အထစ
              </span>
              <Home className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
              {formatNumber(grandTotals.households)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Total Households ({formatNumber(grandTotals.entry_count)} ကြောင်း)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                စုစုပေါင်း လူဦးရေ
              </span>
              <Users className="h-4 w-4 text-navy-700 dark:text-navy-300" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
              {formatNumber(grandTotals.pop_total)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              ကျား {formatNumber(grandTotals.pop_male)} • မ {formatNumber(grandTotals.pop_female)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                စုစုပေါင်း Smart Card
              </span>
              <CreditCard className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
              {formatNumber(grandTotals.sc_total)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              ကျား {formatNumber(grandTotals.sc_male)} • မ {formatNumber(grandTotals.sc_female)}
            </p>
          </div>

          <div className="rounded-xl border border-navy-200 bg-navy-700 p-4 text-white shadow-sm dark:border-navy-800 dark:bg-navy-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-navy-100">
                ကောက်ခံရရှိငွေ
              </span>
              <Banknote className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-amber-300 tabular-nums">
              {formatNumber(grandTotals.grand_total_fee)}
            </p>
            <p className="mt-0.5 text-[11px] text-navy-100">Domestic Revenue (MMK ကျပ်)</p>
          </div>
        </div>
      )}

      {/* ==================== FOREIGNER PERMITS SUMMARY BLOCK (MMK & CNY) ==================== */}
      {!(loading && reports.length === 0) && (
        <ForeignerSummaryCard
          m6Male={grandTotals.foreigner_6m_male}
          m6Female={grandTotals.foreigner_6m_female}
          m6Mmk={grandTotals.foreigner_6m_mmk}
          m6Cny={grandTotals.foreigner_6m_cny}
          y1Male={grandTotals.foreigner_1y_male}
          y1Female={grandTotals.foreigner_1y_female}
          y1Mmk={grandTotals.foreigner_1y_mmk}
          y1Cny={grandTotals.foreigner_1y_cny}
          activeTownships={townshipRows
            .filter(
              (tr) =>
                tr.foreigner_total > 0 ||
                tr.foreigner_total_mmk > 0 ||
                tr.foreigner_total_cny > 0
            )
            .map((tr) => ({ name: tr.township_name, total: tr.foreigner_total }))}
        />
      )}

      {/* ==================== CLICKABLE 7-TOWNSHIP SUBMISSION STATUS ==================== */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              မြို့နယ် (၇) ခု ပေးပို့မှု အခြေအနေ
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              စာရင်းဖွင့်ကြည့်ရန် မြို့နယ်အကွက်ကို နှိပ်ပါ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>ပေးပို့ပြီး: {grandTotals.submittedTownshipCount} / 7</span>
            </span>
            {7 - grandTotals.submittedTownshipCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300">
                <XCircle className="h-3.5 w-3.5" />
                <span>မပေးပို့ရသေး: {7 - grandTotals.submittedTownshipCount}</span>
              </span>
            )}
          </div>
        </div>

        {/* Submission Progress Bar */}
        <div className="mb-3.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
            style={{ width: `${Math.min(100, (grandTotals.submittedTownshipCount / 7) * 100)}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {townshipRows.map((tr) => {
            const href =
              tr.report_ids.length === 1
                ? `/reports/${tr.report_ids[0]}`
                : tr.report_ids.length > 1
                  ? `/history?township=${encodeURIComponent(tr.township_name)}&from=${effectiveFrom}&to=${effectiveTo}`
                  : `/township/entry?date=${effectiveFrom}&township=${encodeURIComponent(tr.township_name)}`;

            const isApproved = tr.latest_status === 'approved';
            const isSubmitted = tr.latest_status === 'submitted';
            const isReturned = tr.latest_status === 'returned';
            const isDraft = tr.latest_status === 'draft';

            const cardStyle = isApproved
              ? 'border-2 border-navy-700 bg-navy-700 text-white hover:bg-navy-800 dark:border-blue-500 dark:bg-blue-900/90 dark:hover:bg-blue-900'
              : isSubmitted
                ? 'border-2 border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-700/90 dark:hover:bg-emerald-700'
                : isReturned
                  ? 'border-2 border-amber-500 bg-amber-50 text-amber-950 hover:bg-amber-100 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-100'
                  : isDraft
                    ? 'border-2 border-dashed border-amber-400 bg-amber-50/50 text-amber-900 hover:bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200'
                    : 'border-2 border-dashed border-rose-300 bg-rose-50/50 text-slate-700 hover:border-rose-400 hover:bg-rose-50 dark:border-rose-800/80 dark:bg-rose-950/20 dark:text-slate-200 dark:hover:bg-rose-950/35';

            const statusBadgeStyle = isApproved
              ? 'bg-white/20 text-white'
              : isSubmitted
                ? 'bg-white/20 text-white'
                : isReturned
                  ? 'bg-amber-200/80 text-amber-950 dark:bg-amber-900/70 dark:text-amber-100'
                  : isDraft
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300';

            return (
              <Link
                key={tr.township_name}
                href={href}
                className={`flex flex-col justify-between gap-2 rounded-lg p-3 transition-colors ${cardStyle}`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-xs font-bold leading-snug">{tr.township_name}</span>
                  {isApproved ? (
                    <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                  ) : isSubmitted ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-white" />
                  ) : isReturned ? (
                    <RotateCcw className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                  ) : isDraft ? (
                    <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${statusBadgeStyle}`}>
                    {isApproved
                      ? 'အတည်ပြုပြီး'
                      : isSubmitted
                        ? 'ပေးပို့ပြီး'
                        : isReturned
                          ? 'ပြန်ပြင်ခိုင်းထား'
                          : isDraft
                            ? 'မူကြမ်း'
                            : 'မပေးပို့ရသေး'}
                  </span>
                  {tr.has_zero_report && (
                    <span className="rounded bg-teal-300 px-1.5 py-0.5 text-[10px] font-bold text-teal-950">
                      လုပ်ငန်းမရှိ (Zero)
                    </span>
                  )}
                  {tr.has_late && (
                    <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                      နောက်ကျ
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* ==================== INTERACTIVE ANALYTICS CHARTS ==================== */}
      <HqAnalyticsCharts
        consolidation={consolidation}
        reports={reports}
        monthlyTrendOverride={rpcMonthlyTrend}
      />

      {/* ==================== HQ DUAL-VIEW SWITCHER + TABLE 1 ==================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setViewMode('office')}
            className={`rounded-md px-3.5 py-2 font-bold transition ${viewMode === 'office'
                ? 'bg-navy-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
          >
            ဆောင်ရွက်သည့်ရုံးအလိုက် (By Reporting Office — ၇ ရုံး)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('origin')}
            className={`rounded-md px-3.5 py-2 font-bold transition ${viewMode === 'origin'
                ? 'bg-navy-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
          >
            နေရပ်မြို့နယ်အလိုက် (By Origin Township — {originRows.length} မြို့နယ်)
          </button>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {viewMode === 'office'
            ? 'အဓိက ရုံး (၇) ခု၏ စာရင်းပေးပို့မှုနှင့် ကောက်ခံငွေ အခြေအနေ'
            : 'ရုံး (၇) ခုလုံးမှ ဆောင်ရွက်ပေးခဲ့သော နေရပ်မြို့နယ်အလိုက် လူဦးရေစုပေါင်း'}
        </span>
      </div>

      {viewMode === 'origin' ? (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
          <div className="bg-navy-700 px-4 py-2.5 text-sm font-bold text-white">
            ဇယား (၁) — နေရပ်မြို့နယ်အလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာ
            စုပေါင်းစာရင်း ({originRows.length} မြို့နယ်)
          </div>
          <div className="table-scroll overflow-x-auto">
            <table className="w-full min-w-[1420px] border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">စဉ်</th>
                  <th rowSpan={2} className="border border-slate-300 px-3 py-2 text-left dark:border-slate-700">နေရပ်မြို့နယ် (Origin Township)</th>
                  <th rowSpan={2} className="border border-slate-300 px-2.5 py-2 text-left dark:border-slate-700">ဆောင်ရွက်ခဲ့သည့်ရုံးများ</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">အထစ</th>
                  <th colSpan={3} className="border border-slate-300 bg-navy-100/70 px-2 py-1.5 dark:border-slate-700 dark:bg-navy-900/50">လူဦးရေပေါင်း</th>
                  <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၁၆ နှစ်အောက်</th>
                  <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၁၆-၆၀ နှစ်ကြား</th>
                  <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၆၀ နှစ်အထက်</th>
                  <th colSpan={5} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">ကိုးကွယ်သည့်ဘာသာ</th>
                </tr>
                <tr className="bg-slate-100 text-[11px] dark:bg-slate-800/70">
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 bg-navy-50 px-1.5 py-1 font-bold dark:border-slate-700 dark:bg-navy-900/40">ပေါင်း</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ပေါင်း</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ပေါင်း</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ပေါင်း</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ဗုဒ္ဓ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ခရစ်ယာန်</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">အစ္စလာမ်</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ဟိန္ဒူ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">နတ်</th>
                </tr>
              </thead>
              <tbody>
                {originRows.length === 0 ? (
                  <tr>
                    <td colSpan={21} className="px-4 py-8 text-center text-slate-400">
                      ရွေးချယ်ထားသော ကာလအတွင်း နေရပ်မြို့နယ် စာရင်း မရှိသေးပါ။
                    </td>
                  </tr>
                ) : (
                  originRows.map((row, idx) => {
                    const isCustom =
                      masterTownshipNames.size > 0 &&
                      !masterTownshipNames.has(normalizeTownshipName(row.entry_township));
                    return (
                      <tr
                        key={row.entry_township}
                        className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-transparent dark:even:bg-slate-900/30"
                      >
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-bold text-navy-900 dark:border-slate-700 dark:text-white">
                          <div className="flex items-center gap-1.5">
                            <span>{row.entry_township}</span>
                            {isCustom && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                ထပ်တိုး (Custom)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 dark:border-slate-700">
                          <div className="flex flex-wrap gap-1">
                            {row.reporting_offices.map((off) => (
                              <span
                                key={off}
                                className="rounded bg-navy-50 px-1.5 py-0.5 text-[10px] font-semibold text-navy-800 dark:bg-navy-900/60 dark:text-navy-200"
                              >
                                {off.replace(/မြို့နယ်$/, '')}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.households)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.pop_male)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.pop_female)}</td>
                        <td className="border border-slate-300 bg-navy-50/70 px-2 py-2 text-center font-bold dark:border-slate-700 dark:bg-navy-900/40">
                          {formatNumber(row.pop_total)}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.u16_male)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.u16_female)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center font-semibold dark:border-slate-700">{formatNumber(row.u16_male + row.u16_female)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.a16_60_male)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.a16_60_female)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center font-semibold dark:border-slate-700">{formatNumber(row.a16_60_male + row.a16_60_female)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.o60_male)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.o60_female)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center font-semibold dark:border-slate-700">{formatNumber(row.o60_male + row.o60_female)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.rel_buddhist)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.rel_christian)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.rel_islam)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.rel_hindu)}</td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(row.rel_animist)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="bg-navy-50 font-bold text-navy-900 dark:bg-navy-900/60 dark:text-white">
                  <td colSpan={3} className="border border-slate-300 px-3 py-2.5 text-center dark:border-slate-700">
                    စုစုပေါင်း (Grand Total — {originRows.length} မြို့နယ်)
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.households)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.pop_male)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.pop_female)}</td>
                  <td className="border border-slate-300 bg-navy-100/80 px-2 py-2.5 text-center dark:border-slate-700 dark:bg-navy-800">
                    {formatNumber(originTotals.pop_total)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.u16_male)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.u16_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.u16_male + originTotals.u16_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.a16_60_male)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.a16_60_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.a16_60_male + originTotals.a16_60_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.o60_male)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.o60_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.o60_male + originTotals.o60_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.rel_buddhist)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.rel_christian)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.rel_islam)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.rel_hindu)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(originTotals.rel_animist)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      ) : (
        /* ==================== TABLE 1: POPULATION, AGE & RELIGION (BY OFFICE) ==================== */
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
          <div className="bg-navy-700 px-4 py-2.5 text-sm font-bold text-white">
            ဇယား (၁) — မြို့နယ်အလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာ စုပေါင်းစာရင်း
          </div>
          <div className="table-scroll overflow-x-auto">
            <table className="w-full min-w-[1420px] border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">စဉ်</th>
                  <th rowSpan={2} className="border border-slate-300 px-3 py-2 text-left dark:border-slate-700">မြို့နယ်</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">အခြေအနေ</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">အထစ</th>
                  <th colSpan={3} className="border border-slate-300 bg-navy-100/70 px-2 py-1.5 dark:border-slate-700 dark:bg-navy-900/50">လူဦးရေပေါင်း</th>
                  <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၁၆ နှစ်အောက်</th>
                  <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၁၆-၆၀ နှစ်ကြား</th>
                  <th colSpan={3} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">၆၀ နှစ်အထက်</th>
                  <th colSpan={5} className="border border-slate-300 px-2 py-1.5 dark:border-slate-700">ကိုးကွယ်သည့်ဘာသာ</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">စစ်ဆေးချက်</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 dark:border-slate-700">HQ Control</th>
                </tr>
                <tr className="bg-slate-100 text-[11px] dark:bg-slate-800/70">
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 bg-navy-50 px-1.5 py-1 font-bold dark:border-slate-700 dark:bg-navy-900/40">ပေါင်း</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ပေါင်း</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ပေါင်း</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ကျား</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">မ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ပေါင်း</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ဗုဒ္ဓ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ခရစ်ယာန်</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">အစ္စလာမ်</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">ဟိန္ဒူ</th>
                  <th className="border border-slate-300 px-1.5 py-1 dark:border-slate-700">နတ်</th>
                </tr>
              </thead>
              <tbody>
                {townshipRows.map((tr, idx) => {
                  const singleReportId = tr.report_ids.length === 1 ? tr.report_ids[0] : null;
                  const detailHref = singleReportId
                    ? `/reports/${singleReportId}`
                    : tr.report_ids.length > 1
                      ? `/history?township=${encodeURIComponent(tr.township_name)}&from=${effectiveFrom}&to=${effectiveTo}`
                      : null;

                  return (
                    <tr
                      key={tr.township_name}
                      className="odd:bg-white even:bg-slate-50/70 hover:bg-navy-50/40 dark:odd:bg-transparent dark:even:bg-slate-900/30 dark:hover:bg-slate-800/60"
                    >
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-bold dark:border-slate-700">
                        {detailHref ? (
                          <Link
                            href={detailHref}
                            className="inline-flex items-center gap-1 text-navy-700 hover:underline dark:text-navy-300"
                          >
                            <span>{tr.township_name}</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            {tr.township_name}
                          </span>
                        )}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                        <div className="flex flex-col items-center gap-1">
                          <ReportStatusBadge status={tr.latest_status} />
                          {tr.has_zero_report && <ZeroReportBadge />}
                          {tr.has_late && <LateBadge />}
                        </div>
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center font-semibold dark:border-slate-700">
                        {formatNumber(tr.households)}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                        {formatNumber(tr.pop_male)}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                        {formatNumber(tr.pop_female)}
                      </td>
                      <td className="border border-slate-300 bg-navy-50/60 px-2 py-2 text-center font-bold dark:border-slate-700 dark:bg-navy-900/40">
                        {formatNumber(tr.pop_total)}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.u16_male)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.u16_female)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center font-semibold dark:border-slate-700">{formatNumber(tr.u16_male + tr.u16_female)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.a16_60_male)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.a16_60_female)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center font-semibold dark:border-slate-700">{formatNumber(tr.a16_60_male + tr.a16_60_female)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.o60_male)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.o60_female)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center font-semibold dark:border-slate-700">{formatNumber(tr.o60_male + tr.o60_female)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.rel_buddhist)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.rel_christian)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.rel_islam)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.rel_hindu)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.rel_animist)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                        {tr.report_count === 0 ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <ValidationBadge isValid={tr.isValid} compact />
                        )}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                        {isViewer ? (
                          <span className="text-[11px] font-medium text-slate-400">
                            ကြည့်ရှုခွင့်သာ
                          </span>
                        ) : singleReportId ? (
                          <div className="flex items-center justify-center gap-1">
                            {tr.latest_status !== 'approved' && (
                              <button
                                type="button"
                                disabled={togglingId === singleReportId}
                                onClick={() => handleApproveReport(singleReportId)}
                                title="Approve & Lock (အတည်ပြုမည်)"
                                className="inline-flex items-center gap-1 rounded bg-blue-700 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                              >
                                <Lock className="h-3 w-3" />
                                <span>အတည်ပြု</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={togglingId === singleReportId}
                              onClick={() =>
                                setReturnModal({
                                  reportId: singleReportId,
                                  townshipName: tr.township_name,
                                  note: tr.hq_note || '',
                                })
                              }
                              title="Return for Correction (ပြန်ပြင်ခိုင်းမည်)"
                              className="inline-flex items-center gap-1 rounded bg-orange-600 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>ပြန်ပြင်ခိုင်း</span>
                            </button>
                          </div>
                        ) : tr.report_count > 1 ? (
                          <span className="text-[11px] text-slate-400">
                            {tr.report_count} ရက်
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-navy-50 font-bold text-navy-900 dark:bg-navy-900/60 dark:text-white">
                  <td colSpan={3} className="border border-slate-300 px-3 py-2.5 text-center dark:border-slate-700">
                    ရုံးချုပ် စုစုပေါင်း (Grand Total)
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.households)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.pop_male)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.pop_female)}</td>
                  <td className="border border-slate-300 bg-navy-100/80 px-2 py-2.5 text-center dark:border-slate-700 dark:bg-navy-800">
                    {formatNumber(grandTotals.pop_total)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.u16_male)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.u16_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.u16_male + grandTotals.u16_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.a16_60_male)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.a16_60_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.a16_60_male + grandTotals.a16_60_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.o60_male)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.o60_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.o60_male + grandTotals.o60_female)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.rel_buddhist)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.rel_christian)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.rel_islam)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.rel_hindu)}</td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.rel_animist)}</td>
                  <td colSpan={2} className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">
                    <ValidationBadge isValid={grandTotals.allValid} compact />
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* ==================== TABLE 2: SMART CARD & FEE COLLECTION ==================== */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="bg-navy-700 px-4 py-2.5 text-sm font-bold text-white">
          ဇယား (၂) — မြို့နယ်အလိုက် Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေ စုပေါင်းစာရင်း (MMK)
        </div>
        <div className="table-scroll overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                <th className="border border-slate-300 px-2 py-2 dark:border-slate-700">စဉ်</th>
                <th className="border border-slate-300 px-3 py-2 text-left dark:border-slate-700">မြို့နယ်</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">အထစ</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">အထစ ငွေ (ကျပ်)</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">SC ကျား</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">SC မ</th>
                <th className="border border-slate-300 px-2 py-2 text-center font-bold dark:border-slate-700">SC ပေါင်း</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">SC ငွေ (ကျပ်)</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">အထစအိတ်</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">အထစအိတ်ငွေ</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">SC အိတ်</th>
                <th className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">SC အိတ်ငွေ</th>
                <th className="border border-slate-300 bg-navy-100/80 px-3 py-2 text-center font-bold dark:border-slate-700 dark:bg-navy-900/50">
                  စုစုပေါင်းငွေ (ကျပ်)
                </th>
              </tr>
            </thead>
            <tbody>
              {townshipRows.map((tr, idx) => (
                <tr
                  key={tr.township_name}
                  className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-transparent dark:even:bg-slate-900/30"
                >
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{idx + 1}</td>
                  <td className="border border-slate-300 px-3 py-2 font-semibold dark:border-slate-700">{tr.township_name}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.households_completed)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.household_fee)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.sc_male)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.sc_female)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-semibold dark:border-slate-700">{formatNumber(tr.sc_total)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.sc_fee)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.hh_bag_qty)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.hh_bag_fee)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.sc_bag_qty)}</td>
                  <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">{formatNumber(tr.sc_bag_fee)}</td>
                  <td className="border border-slate-300 bg-navy-50/60 px-3 py-2 text-center font-bold text-navy-900 dark:border-slate-700 dark:bg-navy-900/40 dark:text-amber-300">
                    {formatNumber(tr.grand_total_fee)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-navy-50 font-bold text-navy-900 dark:bg-navy-900/60 dark:text-white">
                <td colSpan={2} className="border border-slate-300 px-3 py-2.5 text-center dark:border-slate-700">
                  ရုံးချုပ် စုစုပေါင်း (Grand Total)
                </td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.households_completed)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.household_fee)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.sc_male)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.sc_female)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.sc_total)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.sc_fee)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.hh_bag_qty)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.hh_bag_fee)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.sc_bag_qty)}</td>
                <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">{formatNumber(grandTotals.sc_bag_fee)}</td>
                <td className="border border-slate-300 bg-navy-100/90 px-3 py-2.5 text-center text-sm text-navy-950 dark:border-slate-700 dark:bg-navy-800 dark:text-amber-300">
                  {formatNumber(grandTotals.grand_total_fee)} ကျပ်
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* ==================== TABLE 3: CONSOLIDATED ETHNICITY SUMMARY ==================== */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-navy-700 px-4 py-2.5 text-white">
          <div>
            <h2 className="text-sm font-bold">
              ဇယား (၃) — မြို့နယ် (၇) ခု လူမျိုးအလိုက် စုပေါင်းစာရင်း
            </h2>
            <p className="text-[11px] text-navy-100">
              Consolidated Ethnicity Matrix ({nonZeroEthnicities.length} active /{' '}
              {allEthnicitiesOrder.length} total)
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-navy-800/80 p-0.5 text-xs ring-1 ring-white/15">
            <button
              type="button"
              onClick={() => setShowAllEthnicities(false)}
              className={`rounded-md px-3 py-1 font-semibold transition ${!showAllEthnicities
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-navy-100 hover:text-white'
                }`}
            >
              အရေအတွက်ရှိသော လူမျိုးများသာ ({nonZeroEthnicities.length})
            </button>
            <button
              type="button"
              onClick={() => setShowAllEthnicities(true)}
              className={`rounded-md px-3 py-1 font-semibold transition ${showAllEthnicities
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-navy-100 hover:text-white'
                }`}
            >
              လူမျိုး ၅၀ စလုံး ({allEthnicitiesOrder.length})
            </button>
          </div>
        </div>

        <div className="table-scroll overflow-x-auto">
          {displayedEthnicities.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              ရွေးချယ်ထားသော ရက်စွဲအတွက် လူမျိုးစာရင်း မရှိသေးပါ။
            </p>
          ) : (
            (() => {
              const orderedEthnicities = showAllEthnicities
                ? displayedEthnicities
                : [...displayedEthnicities].sort(
                  (a, b) =>
                    (grandTotals.ethnicities[b] || 0) - (grandTotals.ethnicities[a] || 0)
                );

              return (
                <table className="w-full min-w-[780px] border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                      <th
                        rowSpan={2}
                        className="sticky left-0 z-20 w-11 min-w-[44px] border border-slate-300 bg-slate-100 px-2 py-2 text-center font-bold dark:border-slate-700 dark:bg-slate-800"
                      >
                        စဉ်
                      </th>
                      <th
                        rowSpan={2}
                        className="sticky left-11 z-20 min-w-[148px] border border-slate-300 border-r-2 border-r-slate-300 bg-slate-100 px-3 py-2 text-left font-bold dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800"
                      >
                        မြို့နယ်
                      </th>
                      <th
                        colSpan={3}
                        className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-50/80 px-2 py-1.5 text-center font-bold text-blue-950 dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/40 dark:text-blue-100"
                      >
                        လူဦးရေပေါင်း
                      </th>
                      <th
                        colSpan={orderedEthnicities.length}
                        className="border border-slate-300 bg-slate-100 px-3 py-1.5 text-center font-bold dark:border-slate-700 dark:bg-slate-800"
                      >
                        လူမျိုးအလိုက်
                      </th>
                    </tr>
                    <tr className="bg-slate-50 text-[11px] font-semibold text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                      <th className="min-w-[74px] border border-slate-300 px-2 py-1.5 text-center dark:border-slate-700">
                        ကျား
                      </th>
                      <th className="min-w-[74px] border border-slate-300 px-2 py-1.5 text-center dark:border-slate-700">
                        မ
                      </th>
                      <th className="min-w-[82px] border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/60 px-2 py-1.5 text-center font-bold text-blue-950 dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/50 dark:text-blue-100">
                        ပေါင်း
                      </th>
                      {orderedEthnicities.map((eth) => (
                        <th
                          key={eth}
                          className="min-w-[76px] whitespace-nowrap border border-slate-300 px-2 py-1.5 text-center font-semibold dark:border-slate-700"
                        >
                          <div className="flex flex-col items-center justify-center gap-0.5">
                            <span>{eth}</span>
                            {!isMasterEthnicity(eth) && (
                              <span className="rounded border border-amber-300 bg-amber-50 px-1 text-[9px] font-bold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300">
                                ထပ်တိုး
                              </span>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {townshipRows.map((tr, idx) => (
                      <tr
                        key={tr.township_name}
                        className="odd:bg-white even:bg-slate-50/60 dark:odd:bg-[#0c1322] dark:even:bg-slate-900/40"
                      >
                        <td className="sticky left-0 z-20 w-11 min-w-[44px] border border-slate-300 bg-white px-2 py-2 text-center font-medium text-slate-600 dark:border-slate-700 dark:bg-[#0c1322] dark:text-slate-300">
                          {idx + 1}
                        </td>
                        <td className="sticky left-11 z-20 min-w-[148px] whitespace-nowrap border border-slate-300 border-r-2 border-r-slate-300 bg-white px-3 py-2 text-left font-semibold text-slate-900 dark:border-slate-700 dark:border-r-slate-600 dark:bg-[#0c1322] dark:text-white">
                          {tr.township_name}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                          {tr.pop_male > 0 ? (
                            formatNumber(tr.pop_male)
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600">-</span>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                          {tr.pop_female > 0 ? (
                            formatNumber(tr.pop_female)
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600">-</span>
                          )}
                        </td>
                        <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-50/70 px-2 py-2 text-center font-bold text-blue-950 dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/40 dark:text-blue-100">
                          {tr.pop_total > 0 ? (
                            formatNumber(tr.pop_total)
                          ) : (
                            <span className="font-normal text-slate-400 dark:text-slate-600">-</span>
                          )}
                        </td>
                        {orderedEthnicities.map((eth) => {
                          const val = tr.ethnicities[eth] || 0;
                          return (
                            <td
                              key={eth}
                              className={`border border-slate-300 px-2 py-2 text-center dark:border-slate-700 ${val === 0
                                  ? 'text-center text-slate-400 dark:text-slate-600'
                                  : 'font-medium text-slate-900 dark:text-slate-100'
                                }`}
                            >
                              {val > 0 ? formatNumber(val) : '-'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-t-slate-400 bg-slate-200/70 font-bold text-slate-900 dark:border-t-slate-500 dark:bg-slate-800 dark:text-white">
                      <td
                        colSpan={2}
                        className="sticky left-0 z-20 border border-slate-300 border-r-2 border-r-slate-300 bg-slate-200 px-3 py-2 text-center dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800"
                      >
                        စုစုပေါင်း
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                        {formatNumber(grandTotals.pop_male)}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                        {formatNumber(grandTotals.pop_female)}
                      </td>
                      <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/80 px-2 py-2 text-center text-blue-950 dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/70 dark:text-blue-100">
                        {formatNumber(grandTotals.pop_total)}
                      </td>
                      {orderedEthnicities.map((eth) => {
                        const colTotal = grandTotals.ethnicities[eth] || 0;
                        return (
                          <td
                            key={eth}
                            className={`border border-slate-300 px-2 py-2 text-center dark:border-slate-700 ${colTotal === 0 ? 'text-center font-normal text-slate-400 dark:text-slate-500' : ''
                              }`}
                          >
                            {colTotal > 0 ? formatNumber(colTotal) : '-'}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              );
            })()
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/60">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            လူမျိုးပေါင်း ({formatNumber(totalEthnicityCount)}) vs စုစုပေါင်း လူဦးရေ (
            {formatNumber(grandTotals.pop_total)}) တိုက်ဆိုင်စစ်ဆေးချက်
          </span>
          <ValidationBadge isValid={ethnicityReconciled} />
        </div>
      </section>

      {/* ==================== TABLE 4: FOREIGNER PERMITS BY TOWNSHIP (ALWAYS VISIBLE) ==================== */}
      {(() => {
        const activeForeignerTownships = townshipRows.filter(
          (tr) =>
            tr.foreigner_total > 0 ||
            tr.foreigner_total_mmk > 0 ||
            tr.foreigner_total_cny > 0
        );
        return (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-navy-700 px-4 py-2.5 text-white">
              <div>
                <h2 className="text-sm font-bold">
                  ဇယား (၄) — မြို့နယ်အလိုက် နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် စုပေါင်းစာရင်း (MMK / CNY)
                </h2>
                <p className="text-[11px] text-navy-100">
                  Foreigner Temporary Resident Permits by Township (၆ လ နှင့် ၁ နှစ်သက်တမ်း)
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
                ဆောင်ရွက်သည့်မြို့နယ်: {activeForeignerTownships.length} / {OFFICIAL_TOWNSHIPS.length}
              </span>
            </div>

            {activeForeignerTownships.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-emerald-50/60 px-4 py-2 text-xs">
                <span className="font-semibold text-emerald-900">
                  ဆောင်ရွက်ခဲ့သည့်မြို့နယ်များ:
                </span>
                {activeForeignerTownships.map((tr) => (
                  <span
                    key={tr.township_name}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums"
                  >
                    <span>{tr.township_name}</span>
                    <span>({formatNumber(tr.foreigner_total)} ဦး)</span>
                  </span>
                ))}
              </div>
            )}

            <div className="table-scroll overflow-x-auto">
              <table className="w-full min-w-[1140px] border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="bg-slate-50 text-slate-800">
                    <th rowSpan={2} className="w-11 border border-slate-200 px-2 py-2 text-center">စဉ်</th>
                    <th rowSpan={2} className="min-w-[140px] border border-slate-200 px-3 py-2 text-left">မြို့နယ်</th>
                    <th rowSpan={2} className="min-w-[125px] border border-slate-200 px-2 py-2 text-center">အခြေအနေ</th>
                    <th colSpan={3} className="border border-slate-200 px-2 py-1.5 text-center">၆ လသက်တမ်း</th>
                    <th rowSpan={2} className="border border-slate-200 px-2 py-2 text-center">၆ လ (ကျပ်)</th>
                    <th rowSpan={2} className="border border-slate-200 border-r-2 border-r-slate-300 px-2 py-2 text-center">၆ လ (ယွမ်)</th>
                    <th colSpan={3} className="border border-slate-200 px-2 py-1.5 text-center">၁ နှစ်သက်တမ်း</th>
                    <th rowSpan={2} className="border border-slate-200 px-2 py-2 text-center">၁ နှစ် (ကျပ်)</th>
                    <th rowSpan={2} className="border border-slate-200 border-r-2 border-r-slate-300 px-2 py-2 text-center">၁ နှစ် (ယွမ်)</th>
                    <th rowSpan={2} className="border border-slate-200 bg-blue-50/90 px-2 py-2 text-center font-bold text-[#0d3b8c]">စုစုပေါင်း ဦးရေ</th>
                    <th rowSpan={2} className="border border-slate-200 bg-blue-50/50 px-2 py-2 text-center font-bold text-[#0d3b8c]">စုစုပေါင်း (ကျပ်)</th>
                    <th rowSpan={2} className="border border-slate-200 bg-emerald-50/60 px-2 py-2 text-center font-bold text-[#107c41]">စုစုပေါင်း (ယွမ်)</th>
                  </tr>
                  <tr className="bg-slate-100/70 text-[11px] font-semibold text-slate-700">
                    <th className="border border-slate-200 px-2 py-1 text-center">ကျား</th>
                    <th className="border border-slate-200 px-2 py-1 text-center">မ</th>
                    <th className="border border-slate-200 bg-blue-50/60 px-2 py-1 text-center font-bold">ပေါင်း</th>
                    <th className="border border-slate-200 px-2 py-1 text-center">ကျား</th>
                    <th className="border border-slate-200 px-2 py-1 text-center">မ</th>
                    <th className="border border-slate-200 bg-blue-50/60 px-2 py-1 text-center font-bold">ပေါင်း</th>
                  </tr>
                </thead>
                <tbody>
                  {townshipRows.map((tr, idx) => {
                    const hasForeigner =
                      tr.foreigner_total > 0 ||
                      tr.foreigner_total_mmk > 0 ||
                      tr.foreigner_total_cny > 0;
                    return (
                      <tr
                        key={tr.township_name}
                        className={
                          hasForeigner
                            ? 'bg-emerald-50/25 hover:bg-emerald-50/50'
                            : 'odd:bg-white even:bg-slate-50/50 hover:bg-slate-50'
                        }
                      >
                        <td className="border border-slate-200 px-2 py-2 text-center text-slate-600">{idx + 1}</td>
                        <td className="border border-slate-200 px-3 py-2 font-semibold text-slate-900">{tr.township_name}</td>
                        <td className="border border-slate-200 px-2 py-2 text-center">
                          {hasForeigner ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>ဆောင်ရွက်ပြီး</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
                              မရှိ
                            </span>
                          )}
                        </td>
                        <td className={`border border-slate-200 px-2 py-2 text-center ${tr.foreigner_6m_male > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_6m_male)}</td>
                        <td className={`border border-slate-200 px-2 py-2 text-center ${tr.foreigner_6m_female > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_6m_female)}</td>
                        <td className={`border border-slate-200 bg-blue-50/40 px-2 py-2 text-center font-bold ${tr.foreigner_6m_total > 0 ? 'text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_6m_total)}</td>
                        <td className={`border border-slate-200 px-2 py-2 text-center ${tr.foreigner_6m_mmk > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_6m_mmk)}</td>
                        <td className={`border border-slate-200 border-r-2 border-r-slate-300 px-2 py-2 text-center ${tr.foreigner_6m_cny > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_6m_cny)}</td>
                        <td className={`border border-slate-200 px-2 py-2 text-center ${tr.foreigner_1y_male > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_1y_male)}</td>
                        <td className={`border border-slate-200 px-2 py-2 text-center ${tr.foreigner_1y_female > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_1y_female)}</td>
                        <td className={`border border-slate-200 bg-blue-50/40 px-2 py-2 text-center font-bold ${tr.foreigner_1y_total > 0 ? 'text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_1y_total)}</td>
                        <td className={`border border-slate-200 px-2 py-2 text-center ${tr.foreigner_1y_mmk > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_1y_mmk)}</td>
                        <td className={`border border-slate-200 border-r-2 border-r-slate-300 px-2 py-2 text-center ${tr.foreigner_1y_cny > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_1y_cny)}</td>
                        <td className={`border border-slate-200 bg-blue-50/70 px-2 py-2 text-center font-bold ${tr.foreigner_total > 0 ? 'text-[#0d3b8c]' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_total)}</td>
                        <td className={`border border-slate-200 bg-blue-50/40 px-2 py-2 text-center font-bold ${tr.foreigner_total_mmk > 0 ? 'text-[#0d3b8c]' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_total_mmk)}</td>
                        <td className={`border border-slate-200 bg-emerald-50/40 px-2 py-2 text-center font-bold ${tr.foreigner_total_cny > 0 ? 'text-[#107c41]' : 'text-slate-400'}`}>{formatNumber(tr.foreigner_total_cny)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-t-slate-300 bg-blue-50/70 font-bold text-slate-900">
                    <td colSpan={3} className="border border-slate-200 px-3 py-2.5 text-center">
                      ရုံးချုပ် စုစုပေါင်း (Grand Total)
                    </td>
                    <td className="border border-slate-200 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_6m_male)}</td>
                    <td className="border border-slate-200 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_6m_female)}</td>
                    <td className="border border-slate-200 bg-blue-100/70 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_6m_total)}</td>
                    <td className="border border-slate-200 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_6m_mmk)}</td>
                    <td className="border border-slate-200 border-r-2 border-r-slate-300 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_6m_cny)}</td>
                    <td className="border border-slate-200 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_1y_male)}</td>
                    <td className="border border-slate-200 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_1y_female)}</td>
                    <td className="border border-slate-200 bg-blue-100/70 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_1y_total)}</td>
                    <td className="border border-slate-200 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_1y_mmk)}</td>
                    <td className="border border-slate-200 border-r-2 border-r-slate-300 px-2 py-2.5 text-center">{formatNumber(grandTotals.foreigner_1y_cny)}</td>
                    <td className="border border-slate-200 bg-blue-100/80 px-2 py-2.5 text-center text-[#0d3b8c]">{formatNumber(grandTotals.foreigner_total)} ဦး</td>
                    <td className="border border-slate-200 bg-blue-100/70 px-2 py-2.5 text-center text-[#0d3b8c]">{formatNumber(grandTotals.foreigner_total_mmk)} ကျပ်</td>
                    <td className="border border-slate-200 bg-emerald-100/70 px-2 py-2.5 text-center text-[#107c41]">{formatNumber(grandTotals.foreigner_total_cny)} ယွမ်</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        );
      })()}
      {/* Return for Correction Modal */}
      {returnModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ပြန်လည်ပြင်ဆင်ခိုင်းမည်"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ပြန်ပြင်ခိုင်းမည် — {returnModal.townshipName}
              </h3>
              <button
                type="button"
                onClick={() => setReturnModal(null)}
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
                value={returnModal.note}
                onChange={(e) =>
                  setReturnModal((prev) => (prev ? { ...prev, note: e.target.value } : null))
                }
                placeholder="ဥပမာ - ရပ်ကွက် (၂) Smart Card အရေအတွက် ပြန်လည်စစ်ဆေးပေးပါ..."
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnModal(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                မလုပ်တော့ပါ
              </button>
              <button
                type="button"
                disabled={togglingId === returnModal.reportId}
                onClick={handleConfirmReturn}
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
