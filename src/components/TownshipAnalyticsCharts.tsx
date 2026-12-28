'use client';

import React, { useState } from 'react';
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
import { formatNumber } from '@/lib/format';

type ChartMetric = 'households' | 'population' | 'smartCards' | 'revenue';

const METRIC_OPTIONS: Array<{ key: ChartMetric; label: string; color: string }> = [
  { key: 'population', label: 'လူဦးရေ', color: '#1E3A8A' },
  { key: 'households', label: 'အထစ', color: '#1A5B9C' },
  { key: 'smartCards', label: 'Smart Card', color: '#228B22' },
  { key: 'revenue', label: 'ကောက်ခံငွေ (ကျပ်)', color: '#D4AF37' },
];

const DONUT_COLORS = [
  '#1E3A8A',
  '#1A5B9C',
  '#228B22',
  '#D4AF37',
  '#0F766E',
  '#475569',
  '#0891B2',
];

export interface TownshipAnalyticsChartsProps {
  dailyTrend: Array<{
    label: string;
    households: number;
    population: number;
    smartCards: number;
    revenue: number;
  }>;
  religionPieData: Array<{ name: string; value: number }>;
  ethnicityPieData: Array<{ name: string; value: number }>;
}

export function TownshipAnalyticsCharts({
  dailyTrend,
  religionPieData,
  ethnicityPieData,
}: TownshipAnalyticsChartsProps) {
  const [chartMetric, setChartMetric] = useState<ChartMetric>('population');
  const [chartStyle, setChartStyle] = useState<'bar' | 'area'>('bar');

  const activeMetricConfig =
    METRIC_OPTIONS.find((m) => m.key === chartMetric) || METRIC_OPTIONS[0];

  return (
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
          {dailyTrend.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              ရွေးချယ်ထားသော ကာလအတွင်း ဂရပ်ပြသရန် အချက်အလက် မရှိသေးပါ
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {chartStyle === 'bar' ? (
                <BarChart data={dailyTrend}>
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
                <AreaChart data={dailyTrend}>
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
  );
}
