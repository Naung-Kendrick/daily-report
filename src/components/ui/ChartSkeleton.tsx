import React from 'react';

export function ChartSkeleton({ heightClass = 'h-64' }: { heightClass?: string }) {
  return (
    <div
      role="status"
      aria-label="ဇယားပုံ ဖတ်ရှုနေပါသည်"
      className="animate-pulse rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-7 w-28 rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
      <div
        className={`${heightClass} flex items-end justify-around gap-3 rounded-lg bg-slate-50 px-6 pb-4 pt-8 dark:bg-slate-900/50`}
      >
        <div className="h-2/5 w-10 rounded-t bg-slate-200 dark:bg-slate-800" />
        <div className="h-4/5 w-10 rounded-t bg-slate-200 dark:bg-slate-800" />
        <div className="h-3/5 w-10 rounded-t bg-slate-200 dark:bg-slate-800" />
        <div className="h-full w-10 rounded-t bg-slate-200 dark:bg-slate-800" />
        <div className="h-1/2 w-10 rounded-t bg-slate-200 dark:bg-slate-800" />
        <div className="h-3/4 w-10 rounded-t bg-slate-200 dark:bg-slate-800" />
      </div>
      <span className="sr-only">ဇယားပုံ ဖတ်ရှုနေပါသည်...</span>
    </div>
  );
}

export function KpiCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="အချုပ်ကိန်းဂဏန်းများ ဖတ်ရှုနေပါသည်"
      className="grid animate-pulse grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]"
        >
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-5 w-5 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="mt-3 h-7 w-24 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-2 h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
      ))}
      <span className="sr-only">အချုပ်ကိန်းဂဏန်းများ ဖတ်ရှုနေပါသည်...</span>
    </div>
  );
}
