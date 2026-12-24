'use client';

import React from 'react';
import Link from 'next/link';
import { ClipboardEdit, RefreshCw, WifiOff } from 'lucide-react';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f6f9] px-4 py-10 text-center dark:bg-[#0b1220]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#111b2e]">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white p-1 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/fonts/IDTL_logo.png"
            alt="IDTL Official Logo"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Offline Mode</span>
        </div>
        <p className="text-[11px] font-semibold text-navy-700 dark:text-navy-300">
          {DEPARTMENT_NAME_MM}
        </p>
        <h1 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
          အင်တာနက် ပြတ်တောက်နေပါသည်
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          လက်ရှိအချိန်တွင် အင်တာနက်ချိတ်ဆက်မှု မရှိပါ။ မြို့နယ် နေ့စဉ်စာရင်းထည့်သွင်းမှုကို
          Offline Draft အဖြစ် ဤစက်ထဲတွင် ဆက်လက်ရေးသွင်းသိမ်းဆည်းနိုင်ပြီး လိုင်းပြန်ရမှ
          ရုံးချုပ်သို့ Submit တင်နိုင်ပါသည်။
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/township/entry"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
          >
            <ClipboardEdit className="h-4 w-4" />
            <span>Offline Draft စာရင်းဖွင့်မည်</span>
          </Link>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className="h-4 w-4" />
            <span>ပြန်လည်ကြိုးစားမည် (Retry)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
