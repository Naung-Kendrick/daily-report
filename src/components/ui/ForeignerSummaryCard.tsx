import React from 'react';
import { Globe2 } from 'lucide-react';
import { formatNumber } from '@/lib/format';

interface ForeignerSummaryCardProps {
  m6Male: number;
  m6Female: number;
  m6Mmk: number;
  m6Cny: number;
  y1Male: number;
  y1Female: number;
  y1Mmk: number;
  y1Cny: number;
  activeTownships?: Array<{ name: string; total: number }>;
}

/**
 * Clean, balanced 4-column executive summary strip for Section 4
 * (Foreigner Temporary Resident Permits). Strictly separates MMK & CNY
 * revenue from Domestic MMK totals with zero wasted horizontal space.
 */
export function ForeignerSummaryCard({
  m6Male,
  m6Female,
  m6Mmk,
  m6Cny,
  y1Male,
  y1Female,
  y1Mmk,
  y1Cny,
  activeTownships,
}: ForeignerSummaryCardProps) {
  const m6Total = m6Male + m6Female;
  const y1Total = y1Male + y1Female;
  const totalMale = m6Male + y1Male;
  const totalFemale = m6Female + y1Female;
  const total = m6Total + y1Total;
  const totalMmk = m6Mmk + y1Mmk;
  const totalCny = m6Cny + y1Cny;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2">
        <div className="flex items-center gap-2">
          <Globe2 className="h-4 w-4 text-[#0d3b8c]" />
          <h3 className="text-xs font-bold text-slate-800">
            နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့်
          </h3>
          <span className="text-[11px] font-medium text-slate-500">
            (Foreigner Permits)
          </span>
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          ပြည်တွင်းစာရင်းနှင့် သီးခြား
        </span>
      </div>

      {/* 4 Balanced Metric Columns */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 tabular-nums lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {/* Column 1: Total Permits */}
        <div className="px-4 py-3.5">
          <p className="text-[11px] font-semibold text-slate-500">
            စုစုပေါင်း နိုင်ငံခြားသား
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            {formatNumber(total)}{' '}
            <span className="text-xs font-semibold text-slate-500">ဦး</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            ကျား {formatNumber(totalMale)} • မ {formatNumber(totalFemale)}
          </p>
        </div>

        {/* Column 2: 6-Month vs 1-Year Breakdown */}
        <div className="border-l border-slate-200 px-4 py-3.5 lg:border-l-0">
          <p className="text-[11px] font-semibold text-slate-500">
            သက်တမ်းအလိုက်
          </p>
          <div className="mt-1.5 space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">၆ လသက်တမ်း</span>
              <span className="font-bold text-slate-900">
                {formatNumber(m6Total)} ဦး
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">၁ နှစ်သက်တမ်း</span>
              <span className="font-bold text-slate-900">
                {formatNumber(y1Total)} ဦး
              </span>
            </div>
          </div>
        </div>

        {/* Column 3: MMK Revenue */}
        <div className="px-4 py-3.5">
          <p className="text-[11px] font-semibold text-slate-500">
            ကောက်ခံငွေ — ကျပ် (MMK)
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight text-[#0d3b8c]">
            {formatNumber(totalMmk)}{' '}
            <span className="text-xs font-semibold">ကျပ်</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            ၆ လ: {formatNumber(m6Mmk)} • ၁ နှစ်: {formatNumber(y1Mmk)}
          </p>
        </div>

        {/* Column 4: CNY Revenue */}
        <div className="border-l border-slate-200 bg-emerald-50/35 px-4 py-3.5 lg:border-l-0">
          <p className="text-[11px] font-semibold text-[#107c41]">
            ကောက်ခံငွေ — ယွမ် (CNY)
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight text-[#107c41]">
            {formatNumber(totalCny)}{' '}
            <span className="text-xs font-semibold">ယွမ်</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            ၆ လ: {formatNumber(m6Cny)} • ၁ နှစ်: {formatNumber(y1Cny)}
          </p>
        </div>
      </div>

      {/* Active Townships Strip (Shown on HQ & Executive Viewer) */}
      {activeTownships !== undefined && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2 text-xs">
          <span className="font-semibold text-slate-600">
            ဆောင်ရွက်ခဲ့သည့်မြို့နယ်များ:
          </span>
          {activeTownships.length === 0 ? (
            <span className="text-slate-400">
              ရွေးချယ်ထားသော ကာလအတွင်း ဆောင်ရွက်မှု မရှိသေးပါ
            </span>
          ) : (
            activeTownships.map((tw) => (
              <span
                key={tw.name}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums"
              >
                <span>{tw.name}</span>
                <span className="text-emerald-700">({formatNumber(tw.total)} ဦး)</span>
              </span>
            ))
          )}
        </div>
      )}
    </section>
  );
}
