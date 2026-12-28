import React from 'react';
import { TableSkeleton } from '@/components/ui/TableSkeleton';

interface DashboardPageSkeletonProps {
  showKpis?: boolean;
  fullViewport?: boolean;
}

/**
 * Lightweight, zero-layout-shift route transition skeleton with TIDR themed
 * Navy/Emerald/Gold loading strip displayed immediately on route transitions.
 */
export function DashboardPageSkeleton({
  showKpis = true,
  fullViewport = false,
}: DashboardPageSkeletonProps) {
  return (
    <div
      role="status"
      aria-label="စာမျက်နှာ ဖွင့်နေပါသည်"
      className={`space-y-5 ${fullViewport ? 'mx-auto max-w-7xl px-4 py-6 sm:px-6' : ''}`}
    >
      {/* Official TIDR Theme Animated Loading Banner */}
      <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm">
        <div className="h-1 w-full overflow-hidden bg-slate-100">
          <div className="tidr-bar-slide h-full w-full bg-gradient-to-r from-[#0d3b8c] via-[#107c41] to-[#d4af37]" />
        </div>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 100 100"
                className="tidr-orbit absolute inset-0 h-full w-full"
              >
                <circle cx="50" cy="50" r="44" fill="none" stroke="#e2e8f0" strokeWidth="6" />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="#0d3b8c"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray="95 190"
                />
              </svg>
              <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-white p-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/fonts/IDTL_logo.png"
                  alt=""
                  aria-hidden="true"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#0d3b8c]">
                စာမျက်နှာ ဖွင့်နေပါသည်...
              </p>
              <p className="text-[11px] font-medium text-[#107c41]">
                TIDR — Ta&apos;ang Immigration Daily Report
              </p>
            </div>
          </div>
          <div className="flex animate-pulse items-center gap-2">
            <div className="h-9 w-28 rounded-lg bg-slate-200/80" />
            <div className="h-9 w-32 rounded-lg bg-slate-200" />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      {showKpis && (
        <div className="grid animate-pulse gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-24 rounded bg-slate-200" />
                <div className="h-5 w-5 rounded bg-slate-100" />
              </div>
              <div className="mt-4 h-7 w-28 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-36 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Main Content Table / Card Skeleton */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <div className="border-b border-slate-200/80 bg-slate-50/80 px-4 py-3">
          <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
        </div>
        <TableSkeleton rows={6} columns={6} />
      </div>

      <span className="sr-only">စာမျက်နှာ ဖွင့်နေပါသည်...</span>
    </div>
  );
}
