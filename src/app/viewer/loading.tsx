import React from 'react';
import { DashboardPageSkeleton } from '@/components/ui/DashboardPageSkeleton';

export default function ViewerLoading() {
  return (
    <div className="min-h-screen bg-[#f1f5f9] dark:bg-[#070b14]">
      <div className="h-1 w-full bg-navy-700 dark:bg-seal-500" />
      <div className="border-b border-slate-200/90 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#090e1a]">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3 animate-pulse">
            <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-1.5">
              <div className="h-4 w-56 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          </div>
          <div className="h-9 w-24 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>
      <DashboardPageSkeleton showKpis={true} fullViewport={true} />
    </div>
  );
}
