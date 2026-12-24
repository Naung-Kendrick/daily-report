'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  CalendarX2,
  ClipboardPlus,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';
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
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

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
          labelMm: 'နှုန်းထား',
          labelEn: 'Fee Settings',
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

      {/* Top Official Header Bar */}
      <header className="sticky top-0 z-30 border-b border-navy-800/30 bg-navy-700 text-white shadow-sm print:hidden dark:border-slate-800 dark:bg-[#0f1f36]">
        <div className="h-0.5 w-full bg-seal-500" />
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          {/* Brand & Department Title */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-amber-400/50 bg-white p-0.5 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/fonts/IDTL_logo.png"
                alt="IDTL Official Logo"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-snug tracking-tight text-white sm:text-base">
                {DEPARTMENT_NAME_MM}
              </p>
              <div className="flex items-center gap-2 text-[11px] text-navy-100/90">
                <span className="truncate">
                  {isHq
                    ? 'ရုံးချုပ် စီမံခန့်ခွဲမှုစနစ် (Headquarters Console)'
                    : isViewer
                      ? 'ရုံးချုပ် ကြည့်ရှုခွင့်သီးသန့် (Viewer — Read-Only)'
                      : `${profile.township_name} — နေ့စဉ်အစီရင်ခံစာစနစ်`}
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href === '/township/entry' &&
                  (pathname === '/entry' || pathname.startsWith('/reports/'))) ||
                (item.href === '/township/history' && pathname === '/history');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-white/15 text-white ring-1 ring-white/25'
                      : 'text-navy-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.labelMm}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: User info, Theme toggle, Logout */}
          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-2 rounded-lg border border-white/15 bg-navy-800/60 px-3 py-1.5 text-xs">
              <Building2 className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <div className="leading-tight">
                <p className="font-semibold text-white truncate max-w-[160px]">
                  {profile.full_name || email}
                </p>
                <p className="text-[10px] text-navy-200">
                  {isHq ? 'HQ Admin (ရုံးချုပ်)' : isViewer ? 'Viewer (ကြည့်ရှုသူ)' : profile.township_name}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600/80 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>ထွက်ရန်</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-white/15 bg-navy-800 px-4 py-3 lg:hidden">
            <div className="mb-3 rounded-lg bg-navy-900/60 px-3 py-2 text-xs">
              <p className="font-semibold text-white">{profile.full_name || email}</p>
              <p className="text-navy-200">
                {isHq ? 'HQ Admin (ရုံးချုပ်)' : profile.township_name}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                      active ? 'bg-white/15 text-white' : 'text-navy-100 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.labelMm}</span>
                    <span className="ml-auto text-[11px] text-navy-200">{item.labelEn}</span>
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
    </div>
  );
}
