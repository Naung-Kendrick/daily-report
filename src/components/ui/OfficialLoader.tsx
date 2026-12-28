import React from 'react';

interface OfficialLoaderProps {
  message?: string;
  subMessage?: string;
  variant?: 'fullscreen' | 'overlay' | 'inline';
}

/**
 * TIDR Official Theme Loading Animation:
 * Department Seal medallion framed by concentric Navy (#0d3b8c) & Emerald (#107c41)
 * orbital arcs, subtle Gold (#d4af37) inner accent, and a smooth themed progress bar.
 */
export function OfficialLoader({
  message = 'စာမျက်နှာ ဖွင့်နေပါသည်...',
  subMessage = "Ta'ang Immigration Daily Report",
  variant = 'inline',
}: OfficialLoaderProps) {
  const core = (
    <div
      role="status"
      aria-live="polite"
      className="tidr-fade-in flex flex-col items-center justify-center text-center"
    >
      {/* Official Seal + Concentric Navy & Emerald Orbital Rings */}
      <div className="relative flex h-24 w-24 items-center justify-center">
        {/* Outer Royal Navy Arc */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="tidr-orbit absolute inset-0 h-full w-full"
        >
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="3.5"
          />
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke="#0d3b8c"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="88 195"
          />
        </svg>

        {/* Inner Emerald Arc */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="tidr-orbit-reverse absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)]"
        >
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="#107c41"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="62 215"
          />
        </svg>

        {/* Center Department Seal Medallion */}
        <div className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-[#d4af37]/70 bg-white p-1.5 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/fonts/IDTL_logo.png"
            alt="TIDR Seal"
            className="h-full w-full object-contain"
          />
        </div>
      </div>

      {/* Brand Title & Status Text */}
      <p className="mt-3.5 text-base font-extrabold tracking-tight text-[#0d3b8c]">
        TIDR
      </p>
      <p className="mt-0.5 text-xs font-semibold text-slate-700">{message}</p>
      {subMessage && (
        <p className="mt-0.5 text-[11px] font-medium text-[#107c41]">{subMessage}</p>
      )}

      {/* Smooth Indeterminate Navy -> Emerald -> Gold Progress Bar */}
      <div className="mt-3.5 h-1.5 w-44 overflow-hidden rounded-full bg-slate-200/90">
        <div className="tidr-bar-slide h-full w-full rounded-full bg-gradient-to-r from-[#0d3b8c] via-[#107c41] to-[#d4af37]" />
      </div>
    </div>
  );

  if (variant === 'overlay') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50/85 px-4 backdrop-blur-sm">
        <div className="w-full max-w-[300px] rounded-2xl border border-slate-200 bg-white px-6 py-7 shadow-[0_18px_45px_-15px_rgba(13,59,140,0.2)]">
          {core}
        </div>
      </div>
    );
  }

  if (variant === 'fullscreen') {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-50 px-4">
        <svg
          aria-hidden="true"
          viewBox="0 0 420 120"
          fill="none"
          className="pointer-events-none fixed left-0 top-0 h-20 w-56 sm:h-28 sm:w-80"
          preserveAspectRatio="none"
        >
          <path d="M0 0H420C295 16 145 50 0 112V0Z" fill="#0d3b8c" />
          <path d="M0 96C140 42 285 12 420 0V11C285 26 140 58 0 116V96Z" fill="#107c41" />
        </svg>
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 84"
          fill="none"
          className="pointer-events-none fixed bottom-0 left-0 right-0 h-10 w-full sm:h-14"
          preserveAspectRatio="none"
        >
          <path d="M0 16C360 72 1080 72 1440 16V84H0V16Z" fill="#0d3b8c" />
          <path d="M0 6C360 62 1080 62 1440 6V18C1080 74 360 74 0 18V6Z" fill="#107c41" />
        </svg>
        <div className="relative z-10 w-full max-w-[300px] rounded-2xl border border-slate-200 bg-white px-6 py-7 shadow-[0_18px_45px_-15px_rgba(13,59,140,0.18)]">
          {core}
        </div>
      </div>
    );
  }

  return <div className="flex min-h-[260px] items-center justify-center py-8">{core}</div>;
}
