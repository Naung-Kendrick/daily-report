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

type CompareMetric = 'population' | 'households' | 'smartCards' | 'revenue';

const COMPARE_LABEL_MAP: Record<CompareMetric, string> = {
  population: 'လူဦးရေ',
  households: 'အထစ',
  smartCards: 'Smart Card',
  revenue: 'ကောက်ခံငွေ (ကျပ်)',
};

export interface ExecutiveViewerChartsProps {
  religionData: Array<{ name: string; value: number; pct: number; color: string }>;
  religionChartData: Array<{ name: string; value: number; color: string }>;
  ethnicityChartData: Array<{ name: string; count: number }>;
  activeEthnicitiesCount: number;
  onOpenAllEthnicities: () => void;
  comparisonData: Array<{
    name: string;
    population: number;
    households: number;
    smartCards: number;
    revenue: number;
  }>;
  trendData: Array<{
    label: string;
    population: number;
    smartCards: number;
  }>;
  isDark: boolean;
}

export function ExecutiveViewerCharts({
  religionData,
  religionChartData,
  ethnicityChartData,
  activeEthnicitiesCount,
  onOpenAllEthnicities,
  comparisonData,
  trendData,
  isDark,
}: ExecutiveViewerChartsProps) {
  const [compareMetric, setCompareMetric] = useState<CompareMetric>('population');
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const axisTickColor = isDark ? '#94a3b8' : '#475569';

  return (
    <>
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
            {activeEthnicitiesCount > 0 && (
              <button
                type="button"
                onClick={onOpenAllEthnicities}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-navy-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300"
              >
                လူမျိုးအားလုံး ကြည့်မည် ({activeEthnicitiesCount})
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
                    COMPARE_LABEL_MAP[compareMetric],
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
    </>
  );
}
