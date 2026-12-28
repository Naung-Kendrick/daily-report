import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  Lock,
  RotateCcw,
} from 'lucide-react';
import { STATUS_LABELS } from '@/constants/reportData';
import type { ReportStatus } from '@/types/report';

export function ReportStatusBadge({ status }: { status: ReportStatus | 'pending' }) {
  const label = STATUS_LABELS[status];
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-navy-800 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300">
        <Lock className="h-3 w-3 text-navy-700 dark:text-blue-300" />
        {label.mm}
      </span>
    );
  }
  if (status === 'submitted') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
        {label.mm}
      </span>
    );
  }
  if (status === 'returned') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-200/80 bg-orange-50/70 px-2 py-0.5 text-xs font-semibold text-orange-800 dark:border-orange-800/60 dark:bg-orange-950/40 dark:text-orange-300">
        <RotateCcw className="h-3 w-3 text-orange-700 dark:text-orange-400" />
        {label.mm}
      </span>
    );
  }
  if (status === 'draft') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
        <FileEdit className="h-3 w-3 text-slate-500 dark:text-slate-400" />
        {label.mm}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
      <Clock className="h-3 w-3" />
      {label.mm}
    </span>
  );
}

export function LateBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-amber-200/80 bg-amber-50/70 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
      <Clock className="h-3 w-3" />
      နောက်ကျပေးပို့မှု
    </span>
  );
}

export function ZeroReportBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-300">
      လုပ်ငန်းမရှိ (Zero)
    </span>
  );
}

export function ValidationBadge({
  isValid,
  compact = false,
  errorCount,
}: {
  isValid: boolean;
  compact?: boolean;
  errorCount?: number;
}) {
  if (isValid) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {compact ? 'OK' : 'အားလုံးကိုက်ညီ (OK)'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50/80 px-2 py-0.5 text-xs font-semibold text-red-700 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300">
      <AlertTriangle className="h-3.5 w-3.5" />
      {compact
        ? 'စစ်ဆေးရန်'
        : `စစ်ဆေးရန်ရှိသည်${errorCount && errorCount > 0 ? ` (${errorCount})` : ''}`}
    </span>
  );
}
