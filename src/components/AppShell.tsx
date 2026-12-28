'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  CalendarX2,
  ClipboardPlus,
  Eye,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';
import { clearAllClientCaches } from '@/lib/clientCache';
import { clearLocalAccountCookie } from '@/lib/localAccounts';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { Profile } from '@/types/report';

interface AppShellProps {
  profile: Profile;
  email?: string;
  children: React.ReactNode;
}

export function AppShell({ profile, email, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  // Clear instant route transition feedback as soon as pathname commits
  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  // Safety clear if navigation was cancelled or targeted the current route
  useEffect(() => {
    if (!pendingHref) return;
    const timer = window.setTimeout(() => setPendingHref(null), 6000);
    return () => window.clearTimeout(timer);
  }, [pendingHref]);

  const handleNavClick = (href: string) => {
    if (pathname !== href) {
      setPendingHref(href);
    }
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const isHq = profile.role === 'hq_admin';
  const isViewer = profile.role === 'viewer';

  const navItems = isHq
    ? [
        {
          href: '/hq/dashboard',
          labelMm: 'ရုံးချုပ် စုပေါင်းစာရင်း',
          labelEn: 'HQ Dashboard',
          icon: LayoutDashboard,
        },
        {
          href: '/hq/missing-tracker',
          labelMm: 'မေ့ကျန်စာရင်း',
          labelEn: 'Missing Tracker',
          icon: CalendarX2,
        },
        {
          href: '/hq/settings',
          labelMm: 'နှုန်းထားနှင့် မြို့နယ်',
          labelEn: 'Settings',
          icon: Settings,
        },
        {
          href: '/township/entry',
          labelMm: 'စာရင်းထည့်ရန်',
          labelEn: 'Daily Entry',
          icon: ClipboardPlus,
        },
        {
          href: '/history',
          labelMm: 'မှတ်တမ်း',
          labelEn: 'History',
          icon: History,
        },
      ]
    : isViewer
      ? [
          {
            href: '/hq/dashboard',
            labelMm: 'ရုံးချုပ် စုပေါင်းစာရင်း',
            labelEn: 'HQ Dashboard',
            icon: LayoutDashboard,
          },
          {
            href: '/hq/missing-tracker',
            labelMm: 'မေ့ကျန်စာရင်း',
            labelEn: 'Missing Tracker',
            icon: CalendarX2,
          },
          {
            href: '/history',
            labelMm: 'မှတ်တမ်း',
            labelEn: 'History',
            icon: History,
          },
        ]
      : [
          {
            href: '/township/dashboard',
            labelMm: 'မြို့နယ် အချုပ် (Dashboard)',
            labelEn: 'Dashboard',
            icon: LayoutDashboard,
          },
          {
            href: '/township/entry',
            labelMm: 'နေ့စဉ်စာရင်း ထည့်သွင်းရန်',
            labelEn: 'Daily Entry',
            icon: ClipboardPlus,
          },
          {
            href: '/township/history',
            labelMm: 'ပေးပို့မှုမှတ်တမ်း',
            labelEn: 'History',
            icon: History,
          },
        ];

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      clearAllClientCaches();
      clearLocalAccountCookie();
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_RUNTIME_CACHE' });
      }
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-navy-700 focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        အဓိကအကြောင်းအရာသို့ ကျော်သွားရန် (Skip to main content)
      </a>

      {/* Two-Tier Official Header (inspired by Ta'ang Land Portal / img_informative) */}
      <header className="sticky top-0 z-30 shadow-sm print:hidden">
        {/* Instant Top Navigation Progress Indicator (< 50ms visual feedback on tab click) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden bg-slate-200/60 transition-opacity duration-150 ${
            pendingHref ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="tidr-bar-slide h-full w-full bg-gradient-to-r from-[#0d3b8c] via-[#107c41] to-[#d4af37]" />
        </div>

        {/* Tier 1: Clean White Official Identity Masthead (Obsidian #090e1a in Dark Mode) */}
        <div className="border-b border-slate-200/80 bg-white dark:border-slate-800/80 dark:bg-[#090e1a]">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
            {/* Brand & Department Seal */}
            <Link
              href={isHq ? '/hq/dashboard' : isViewer ? '/viewer/dashboard' : '/township/dashboard'}
              prefetch={true}
              onClick={() =>
                handleNavClick(
                  isHq ? '/hq/dashboard' : isViewer ? '/viewer/dashboard' : '/township/dashboard'
                )
              }
              className="group flex items-center gap-3 min-w-0"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-seal-500/50 bg-white p-0.5 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/fonts/IDTL_logo.png"
                  alt="TIDR Official Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="truncate text-sm font-bold leading-none tracking-tight text-slate-900 transition-colors group-hover:text-navy-700 sm:text-base dark:text-white dark:group-hover:text-seal-400">
                {DEPARTMENT_NAME_MM}
              </p>
            </Link>

            {/* Right Controls: Compact Role Chip, Theme Toggle, Sign Out */}
            <div className="flex items-center gap-2">
              <div
                title={profile.full_name || email}
                className="hidden md:inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-[#0c1322] dark:text-slate-100"
              >
                {isHq ? (
                  <Shield className="h-3.5 w-3.5 shrink-0 text-navy-700 dark:text-seal-400" />
                ) : isViewer ? (
                  <Eye className="h-3.5 w-3.5 shrink-0 text-navy-700 dark:text-seal-400" />
                ) : (
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-navy-700 dark:text-seal-400" />
                )}
                <span className="whitespace-nowrap">
                  {isHq
                    ? 'ရုံးချုပ် (HQ)'
                    : isViewer
                      ? 'ကြည့်ရှုသူ (Viewer)'
                      : profile.township_name}
                </span>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 dark:border-slate-800 dark:bg-[#0c1322] dark:text-slate-200 dark:hover:border-red-900/60 dark:hover:bg-red-950/50 dark:hover:text-red-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>ထွက်ရန်</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-label="Toggle navigation"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 lg:hidden dark:border-slate-800 dark:bg-[#0c1322] dark:text-slate-200"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Tier 2: Royal Navy (#1e3a8a) Navigation Bar with Official Gold (#D4AF37) Active Indicator */}
        <div className="hidden border-b border-navy-800 bg-navy-700 text-white lg:block dark:border-slate-800/80 dark:bg-[#0c1322]">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 sm:px-6">
            <nav aria-label="Primary navigation" className="flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href === '/township/entry' &&
                    (pathname === '/entry' || pathname.startsWith('/reports/'))) ||
                  (item.href === '/township/history' && pathname === '/history');
                const isPending = pendingHref === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => handleNavClick(item.href)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex items-center gap-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                      active || isPending
                        ? 'bg-white/12 text-white'
                        : 'text-blue-100/90 hover:bg-white/8 hover:text-white dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-seal-400" />
                    ) : (
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-seal-400' : 'opacity-85'}`}
                      />
                    )}
                    <span>{item.labelMm}</span>
                    {(active || isPending) && (
                      <span className="absolute inset-x-0 bottom-0 h-[3px] bg-seal-500" />
                    )}
                  </Link>
                );
              })}
            </nav>

            <span className="text-[11px] font-medium text-blue-100/80 dark:text-slate-400">
              TIDR — Ta&apos;ang Immigration Daily Report
            </span>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-b border-slate-200 bg-navy-700 px-4 py-3 text-white lg:hidden dark:border-slate-800 dark:bg-[#0c1322]">
            <div className="mb-3 rounded-lg bg-navy-800/80 px-3 py-2 text-xs dark:bg-[#090e1a]">
              <p className="font-semibold text-white">{profile.full_name || email}</p>
              <p className="text-blue-200 dark:text-slate-400">
                {isHq
                  ? 'HQ Admin (ရုံးချုပ်)'
                  : isViewer
                    ? 'Viewer (ကြည့်ရှုသူ)'
                    : profile.township_name}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                const isPending = pendingHref === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      handleNavClick(item.href);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                      active || isPending
                        ? 'bg-white/15 text-white ring-1 ring-seal-500/50'
                        : 'text-blue-100 hover:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin text-seal-400" />
                    ) : (
                      <Icon className={`h-4 w-4 ${active ? 'text-seal-400' : ''}`} />
                    )}
                    <span>{item.labelMm}</span>
                    <span className="ml-auto text-[11px] text-blue-200 dark:text-slate-400">
                      {item.labelEn}
                    </span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="mt-2 flex items-center gap-2 rounded-lg bg-red-600/20 px-3 py-2 text-sm font-semibold text-red-200 hover:bg-red-600/40"
              >
                <LogOut className="h-4 w-4" />
                <span>အကောင့်မှ ထွက်ရန် (Sign Out)</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6 print:max-w-none print:p-0"
      >
        {children}
      </main>

      <footer className="border-t border-slate-200/80 bg-white/70 py-3.5 text-center text-xs text-slate-500 dark:border-slate-800/80 dark:bg-[#090e1a]/70 dark:text-slate-400 print:hidden">
        Designed &amp; Developed by{' '}
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          Mai Naung Naung &amp; Mai Nay Lin
        </span>
      </footer>
    </div>
  );
}
