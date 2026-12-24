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
      <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800 dark:border-blue-700/60 dark:bg-blue-950/60 dark:text-blue-300">
        <Lock className="h-3 w-3" />
        {label.mm}
      </span>
    );
  }
  if (status === 'submitted') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        {label.mm}
      </span>
    );
  }
  if (status === 'returned') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-300 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-800 dark:border-orange-700/60 dark:bg-orange-950/60 dark:text-orange-300">
        <RotateCcw className="h-3 w-3" />
        {label.mm}
      </span>
    );
  }
  if (status === 'draft') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300">
        <FileEdit className="h-3 w-3" />
        {label.mm}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
      <Clock className="h-3 w-3" />
      {label.mm}
    </span>
  );
}

export function LateBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300">
      <Clock className="h-3 w-3" />
      နောက်ကျပေးပို့မှု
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
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {compact ? 'OK' : 'အားလုံးကိုက်ညီ (OK)'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:border-red-700/60 dark:bg-red-950/60 dark:text-red-300">
      <AlertTriangle className="h-3.5 w-3.5" />
      {compact
        ? 'စစ်ဆေးရန်'
        : `စစ်ဆေးရန်ရှိသည်${errorCount && errorCount > 0 ? ` (${errorCount})` : ''}`}
    </span>
  );
}
