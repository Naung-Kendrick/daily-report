'use client';

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import type { HqConsolidationResult } from '@/lib/consolidation';
import { formatDateDDMMYYYY, formatNumber } from '@/lib/format';
import type { HqMonthlyTrendRpcRow } from '@/lib/reportsApi';
import type { DailyReportWithEntries } from '@/types/report';

interface HqAnalyticsChartsProps {
  consolidation: HqConsolidationResult;
  reports: DailyReportWithEntries[];
  monthlyTrendOverride?: HqMonthlyTrendRpcRow[] | null;
}

type BarMetric = 'pop_total' | 'households' | 'sc_total' | 'grand_total_fee';

const BAR_METRICS: Array<{ key: BarMetric; label: string; color: string }> = [
  { key: 'pop_total', label: 'လူဦးရေ', color: '#1e3a8a' },
  { key: 'households', label: 'အထစ', color: '#1a5b9c' },
  { key: 'sc_total', label: 'Smart Card', color: '#228b22' },
  { key: 'grand_total_fee', label: 'ကောက်ခံရရှိငွေ (ကျပ်)', color: '#d4af37' },
];

const PIE_COLORS = ['#1e3a8a', '#1a5b9c', '#228b22', '#d4af37', '#475569', '#0891b2', '#64748b'];

export function HqAnalyticsCharts({
  consolidation,
  reports,
  monthlyTrendOverride,
}: HqAnalyticsChartsProps) {
  const [expanded, setExpanded] = useState(true);
  const [metric, setMetric] = useState<BarMetric>('pop_total');

  const activeMetricDef = BAR_METRICS.find((m) => m.key === metric) || BAR_METRICS[0];

  const townshipBarData = useMemo(
    () =>
      consolidation.townshipRows.map((tr) => ({
        name: tr.township_name.replace('မြို့နယ်', ''),
        fullName: tr.township_name,
        pop_total: tr.pop_total,
        households: tr.households,
        sc_total: tr.sc_total,
        grand_total_fee: tr.grand_total_fee,
      })),
    [consolidation.townshipRows]
  );

  // Trend Line Chart: prefer server-side monthly RPC when spanning multiple months
  const trendData = useMemo(() => {
    if (monthlyTrendOverride && monthlyTrendOverride.length > 1) {
      return monthlyTrendOverride.map((row) => ({
        label: row.month_key,
        revenue: row.total_revenue,
        smartCards: row.total_sc,
      }));
    }

    const distinctMonths = new Set(reports.map((r) => r.report_date.slice(0, 7)));
    const groupByMonth = distinctMonths.size > 1;
    const bucket = new Map<string, { label: string; revenue: number; smartCards: number }>();

    const sorted = [...reports].sort((a, b) => a.report_date.localeCompare(b.report_date));
    for (const r of sorted) {
      const key = groupByMonth ? r.report_date.slice(0, 7) : r.report_date;
      const label = groupByMonth ? key : formatDateDDMMYYYY(r.report_date).slice(0, 5);
      const curr = bucket.get(key) || { label, revenue: 0, smartCards: 0 };
      curr.revenue += Number(r.grand_total_fee || 0);
      curr.smartCards += Number(r.sc_total || 0);
      bucket.set(key, curr);
    }

    return Array.from(bucket.values());
  }, [reports, monthlyTrendOverride]);

  // Religion Donut Data
  const religionData = useMemo(() => {
    const gt = consolidation.grandTotals;
    const items = [
      { name: 'ဗုဒ္ဓ', value: gt.rel_buddhist },
      { name: 'ခရစ်ယာန်', value: gt.rel_christian },
      { name: 'အစ္စလာမ်', value: gt.rel_islam },
      { name: 'ဟိန္ဒူ', value: gt.rel_hindu },
      { name: 'နတ်', value: gt.rel_animist },
    ].filter((i) => i.value > 0);
    return items;
  }, [consolidation.grandTotals]);

  // Top Ethnicities Donut Data
  const ethnicityData = useMemo(() => {
    const entries = Object.entries(consolidation.grandTotals.ethnicities)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);

    const top6 = entries.slice(0, 6).map(([name, value]) => ({ name, value }));
    const restSum = entries.slice(6).reduce((s, [, v]) => s + v, 0);
    if (restSum > 0) {
      top6.push({ name: 'အခြားလူမျိုးများ', value: restSum });
    }
    return top6;
  }, [consolidation.grandTotals.ethnicities]);

  const religionTotal = religionData.reduce((s, i) => s + i.value, 0);
  const ethnicityTotal = ethnicityData.reduce((s, i) => s + i.value, 0);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-800/70"
      >
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-navy-700 dark:text-navy-300" />
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            စာရင်းအင်း ဂရပ်ဖ်များ (HQ Interactive Analytics)
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {expanded && (
        <div className="grid gap-5 border-t border-slate-200 p-4 dark:border-slate-800 lg:grid-cols-12">
          {/* 1. 7 Townships Comparison Bar Chart */}
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 lg:col-span-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                မြို့နယ် (၇) ခု နှိုင်းယှဉ်ချက်
              </h3>
              <div className="flex flex-wrap gap-1">
                {BAR_METRICS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMetric(m.key)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                      metric === m.key
                        ? 'bg-navy-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={townshipBarData} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatNumber(Number(v))} />
                  <Tooltip
                    formatter={(val) => [formatNumber(Number(val)), activeMetricDef.label]}
                    labelFormatter={(_, payload) =>
                      String(payload?.[0]?.payload?.fullName || '')
                    }
                  />
                  <Bar
                    dataKey={metric}
                    fill={activeMetricDef.color}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 2. Monthly/Daily Revenue & Smart Card Issuance Trend */}
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 lg:col-span-6">
            <h3 className="mb-3 text-xs font-bold text-slate-800 dark:text-slate-100">
              ကောက်ခံရရှိငွေ (MMK) နှင့် Smart Card ထုတ်ပေးမှု လမ်းကြောင်း
            </h3>
            {trendData.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-xs text-slate-400">
                ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိသေးပါ။
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => formatNumber(Number(v))}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => formatNumber(Number(v))}
                    />
                    <Tooltip
                      formatter={(val, name) => [
                        formatNumber(Number(val)),
                        name === 'revenue' ? 'ကောက်ခံရရှိငွေ (ကျပ်)' : 'Smart Card',
                      ]}
                    />
                    <Legend
                      formatter={(value) =>
                        value === 'revenue' ? 'ကောက်ခံရရှိငွေ (ကျပ်)' : 'Smart Card အရေအတွက်'
                      }
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="revenue"
                      stroke="#b8860b"
                      strokeWidth={2.5}
                      dot={{ r: 3.5 }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="smartCards"
                      stroke="#0d9488"
                      strokeWidth={2.5}
                      dot={{ r: 3.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* 3A. Religion Donut Chart */}
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 lg:col-span-6">
            <h3 className="mb-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              ကိုးကွယ်သည့်ဘာသာ (၅ မျိုး) ရာခိုင်နှုန်းခွဲခြမ်းချက်
            </h3>
            {religionData.length === 0 ? (
              <div className="flex h-56 items-center justify-center text-xs text-slate-400">
                အချက်အလက် မရှိသေးပါ။
              </div>
            ) : (
              <div className="grid items-center gap-3 sm:grid-cols-2">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={religionData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={45}
                        outerRadius={78}
                        paddingAngle={2}
                      >
                        {religionData.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => formatNumber(Number(val))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-1.5 text-xs tabular-nums">
                  {religionData.map((item, i) => {
                    const pct =
                      religionTotal > 0 ? ((item.value / religionTotal) * 100).toFixed(1) : '0.0';
                    return (
                      <li key={item.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                          />
                          <span className="font-medium">{item.name}</span>
                        </span>
                        <span className="font-semibold">
                          {formatNumber(item.value)} ({pct}%)
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* 3B. Top Ethnicities Donut Chart */}
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 lg:col-span-6">
            <h3 className="mb-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              လူမျိုးအလိုက် ရာခိုင်နှုန်းခွဲခြမ်းချက် (Top Ethnicities)
            </h3>
            {ethnicityData.length === 0 ? (
              <div className="flex h-56 items-center justify-center text-xs text-slate-400">
                အချက်အလက် မရှိသေးပါ။
              </div>
            ) : (
              <div className="grid items-center gap-3 sm:grid-cols-2">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={ethnicityData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={45}
                        outerRadius={78}
                        paddingAngle={2}
                      >
                        {ethnicityData.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => formatNumber(Number(val))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-1.5 text-xs tabular-nums">
                  {ethnicityData.map((item, i) => {
                    const pct =
                      ethnicityTotal > 0
                        ? ((item.value / ethnicityTotal) * 100).toFixed(1)
                        : '0.0';
                    return (
                      <li key={item.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                          />
                          <span className="font-medium">{item.name}</span>
                        </span>
                        <span className="font-semibold">
                          {formatNumber(item.value)} ({pct}%)
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
