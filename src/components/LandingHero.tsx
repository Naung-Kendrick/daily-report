'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Banknote,
  Building2,
  Check,
  CreditCard,
  FileSpreadsheet,
  Moon,
  Printer,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';

const PREVIEW_ROWS = [
  { office: 'နမ့်ဆန်မြို့နယ်', status: 'အတည်ပြုပြီး', hh: '42', pop: '198', sc: '36', fee: '936,000' },
  { office: 'မန်တုံမြို့နယ်', status: 'ပေးပို့ပြီး', hh: '31', pop: '149', sc: '28', fee: '708,000' },
  { office: 'နမ္မတူမြို့နယ်', status: 'အတည်ပြုပြီး', hh: '54', pop: '262', sc: '45', fee: '1,188,000' },
  { office: 'နမ့်ခမ်းမြို့နယ်', status: 'ပေးပို့ပြီး', hh: '38', pop: '181', sc: '33', fee: '852,000' },
  { office: 'မိုင်းဝီးမြို့နယ်', status: 'အတည်ပြုပြီး', hh: '26', pop: '124', sc: '21', fee: '564,000' },
  { office: 'မိုင်းဘော်မြို့နယ်', status: 'ပေးပို့ပြီး', hh: '29', pop: '138', sc: '24', fee: '636,000' },
  { office: 'မိုင်းငေါ့မြို့နယ်', status: 'အတည်ပြုပြီး', hh: '35', pop: '164', sc: '30', fee: '780,000' },
] as const;

const FILM_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

export function LandingHero() {
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);

  const farRidgeRef = useRef<SVGSVGElement>(null);
  const nearRidgeRef = useRef<SVGSVGElement>(null);

  // Transparent navbar at scroll 0; subtle frosted surface once scrolled
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Lightweight 60fps cursor parallax for atmospheric highland horizon layers
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    if (reducedMotion || coarsePointer) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const tick = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;

      if (farRidgeRef.current) {
        farRidgeRef.current.style.transform = `translate3d(${(currentX * 8).toFixed(2)}px, ${(currentY * 4).toFixed(2)}px, 0)`;
      }
      if (nearRidgeRef.current) {
        nearRidgeRef.current.style.transform = `translate3d(${(currentX * 16).toFixed(2)}px, ${(currentY * 7).toFixed(2)}px, 0)`;
      }

      if (Math.abs(targetX - currentX) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetY = (e.clientY / window.innerHeight - 0.5) * 2;
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F7F8FA] text-slate-900 dark:bg-[#09111F] dark:text-slate-100">
      {/* Contextual Atmospheric Background: Subtle Ta'ang Highland Horizon Silhouettes */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              theme === 'dark'
                ? 'linear-gradient(180deg, #0B1526 0%, #09111F 52%, #0D192D 100%)'
                : 'linear-gradient(180deg, #EEF2F7 0%, #F7F8FA 48%, #FFFFFF 100%)',
          }}
        />

        {/* Far Highland Ridge */}
        <svg
          ref={farRidgeRef}
          viewBox="0 0 1440 360"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-[-3%] h-[44vh] w-[106%] text-[#1B365D] opacity-[0.045] will-change-transform dark:text-[#6488B8] dark:opacity-[0.09]"
        >
          <path
            fill="currentColor"
            d="M0,220 L140,155 L290,190 L470,108 L640,165 L830,86 L1020,158 L1210,104 L1360,150 L1440,126 L1440,360 L0,360 Z"
          />
        </svg>

        {/* Near Highland Ridge */}
        <svg
          ref={nearRidgeRef}
          viewBox="0 0 1440 300"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-[-3%] h-[30vh] w-[106%] text-[#1B365D] opacity-[0.06] will-change-transform dark:text-[#4F74A6] dark:opacity-[0.11]"
        >
          <path
            fill="currentColor"
            d="M0,185 L190,130 L380,172 L580,104 L760,154 L960,96 L1160,148 L1330,114 L1440,140 L1440,300 L0,300 Z"
          />
        </svg>

        {/* Subtle Film Grain Texture Overlay */}
        <div
          className="absolute inset-0 opacity-[0.035] mix-blend-multiply dark:opacity-[0.05] dark:mix-blend-overlay"
          style={{ backgroundImage: FILM_GRAIN_SVG, backgroundRepeat: 'repeat' }}
        />
      </div>

      {/* Transparent Initial Navbar -> Subtle Backdrop on Scroll */}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-200 ${
          scrolled
            ? 'border-b border-slate-200/80 bg-white/88 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#09111F]/88'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-300/80 bg-white p-0.5 dark:border-slate-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/fonts/IDTL_logo.png"
                alt="IDTL Official Emblem"
                className="h-full w-full object-contain"
              />
            </div>
            <span className="truncate text-xs font-bold text-slate-900 sm:text-sm dark:text-white">
              {DEPARTMENT_NAME_MM}
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300/70 bg-white/60 text-slate-700 transition-colors hover:bg-white dark:border-slate-700/80 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
            <Link
              href="/login"
              className="rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-navy-800 dark:bg-navy-600 dark:hover:bg-navy-500"
            >
              ဝင်ရောက်ရန်
            </Link>
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8 sm:pt-36">
        <section className="mx-auto max-w-3xl text-center">
          {/* 1. Headline (Reveals First) */}
          <h1
            className="hero-reveal text-3xl font-bold leading-snug tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.25] dark:text-white"
            style={{ animationDelay: '0ms' }}
          >
            နေ့စဉ်လုပ်ငန်း စာရင်းတင်ပြမှုစနစ်
          </h1>

          {/* 2. Concise Description (Reveals Second) */}
          <p
            className="hero-reveal mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300"
            style={{ animationDelay: '110ms' }}
          >
            မြို့နယ် (၇) ခု၏ နေ့စဉ်လူဦးရေ၊ Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေများကို
            ရုံးချုပ်သို့ တိကျမြန်ဆန်စွာ ပေးပို့စုစည်းနိုင်သည့် တရားဝင်စနစ်။
          </p>

          {/* 3. Decluttered CTAs (Reveals Third) */}
          <div
            className="hero-reveal mt-8 flex flex-wrap items-center justify-center gap-4"
            style={{ animationDelay: '210ms' }}
          >
            <Link
              href="/login"
              className="rounded-lg bg-navy-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-600 focus:ring-offset-2 dark:bg-navy-600 dark:hover:bg-navy-500"
            >
              စနစ်အတွင်း ဝင်ရောက်မည်
            </Link>
            <a
              href="#preview"
              className="rounded-lg px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200/60 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
            >
              စနစ်ပုံစံ ကြည့်ရှုရန်
            </a>
          </div>
        </section>

        {/* 4. Clean, Realistic HQ Consolidation Preview (Reveals Fourth) */}
        <section
          id="preview"
          className="hero-reveal mt-14 scroll-mt-24 sm:mt-16"
          style={{ animationDelay: '320ms' }}
        >
          <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] dark:border-slate-800 dark:bg-[#101A2C]">
            {/* Preview Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-navy-700 px-5 py-3.5 text-white dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Building2 className="h-4 w-4 text-amber-300" strokeWidth={1.75} />
                <span className="text-xs font-bold sm:text-sm">
                  ရုံးချုပ် စုပေါင်းစာရင်းချုပ် — ၂၄.၁၂.၂၀၂၆
                </span>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-navy-100">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-300" strokeWidth={2} />
                  <span>၇ / ၇ မြို့နယ် ပေးပို့ပြီး</span>
                </span>
                <span className="hidden items-center gap-1.5 sm:inline-flex">
                  <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>A4 Print & PDF</span>
                </span>
                <span className="hidden items-center gap-1.5 sm:inline-flex">
                  <FileSpreadsheet className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Excel (.xlsx)</span>
                </span>
              </div>
            </div>

            {/* Clean KPI Row */}
            <div className="grid grid-cols-2 divide-y divide-slate-200 border-b border-slate-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800">
              <div className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>စုစုပေါင်း အထစ</span>
                  <ShieldCheck className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
                </div>
                <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                  255
                </p>
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>စုစုပေါင်း လူဦးရေ</span>
                  <Users className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
                </div>
                <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                  1,216
                </p>
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Smart Card ထုတ်ပေးမှု</span>
                  <CreditCard className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
                </div>
                <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                  217
                </p>
              </div>
              <div className="bg-slate-50/70 p-4 dark:bg-slate-900/40">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>ကောက်ခံရရှိငွေ (ကျပ်)</span>
                  <Banknote className="h-4 w-4 text-amber-600 dark:text-amber-400" strokeWidth={1.75} />
                </div>
                <p className="mt-1.5 text-xl font-bold text-navy-800 tabular-nums dark:text-amber-300">
                  5,664,000
                </p>
              </div>
            </div>

            {/* Clean Consolidated Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
                    <th className="px-4 py-2.5 text-left font-semibold">ဆောင်ရွက်သည့်ရုံး</th>
                    <th className="px-3 py-2.5 text-center font-semibold">အခြေအနေ</th>
                    <th className="px-3 py-2.5 text-right font-semibold">အထစ</th>
                    <th className="px-3 py-2.5 text-right font-semibold">လူဦးရေ</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Smart Card</th>
                    <th className="px-4 py-2.5 text-right font-semibold">ကောက်ခံငွေ (ကျပ်)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {PREVIEW_ROWS.map((row) => (
                    <tr
                      key={row.office}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {row.office}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {row.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                        {row.hh}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white">
                        {row.pop}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                        {row.sc}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-navy-800 dark:text-amber-300">
                        {row.fee}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Official Footer */}
      <footer className="relative z-10 border-t border-slate-200/80 py-6 text-center text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        {DEPARTMENT_NAME_MM} • မြို့နယ် (၇) ခုနှင့် ရုံးချုပ် နေ့စဉ်စာရင်းစနစ်
      </footer>
    </div>
  );
}
