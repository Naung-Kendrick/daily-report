import React from 'react';

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

/**
 * Clean, understated loading skeleton for data tables (zero loud animations).
 */
export function TableSkeleton({ rows = 5, columns = 6 }: TableSkeletonProps) {
  return (
    <div
      role="status"
      aria-label="စာရင်းများ ဖတ်ရှုနေပါသည်"
      className="animate-pulse divide-y divide-slate-200 p-4 dark:divide-slate-800"
    >
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div
          key={rIdx}
          className="grid gap-3 py-3 first:pt-1 last:pb-1"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }).map((__, cIdx) => (
            <div
              key={cIdx}
              className={`h-3.5 rounded bg-slate-200/80 dark:bg-slate-800 ${
                cIdx === 0 ? 'w-3/4' : cIdx === columns - 1 ? 'ml-auto w-2/3' : 'w-full'
              }`}
            />
          ))}
        </div>
      ))}
      <span className="sr-only">စာရင်းများ ဖတ်ရှုနေပါသည်...</span>
    </div>
  );
}

