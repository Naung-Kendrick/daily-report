'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  Moon,
  Shield,
  Sun,
} from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import {
  findLocalTestAccount,
  LOCAL_TEST_ACCOUNTS,
  LOCAL_TEST_PASSWORD,
  normalizeLoginEmail,
  setLocalAccountCookie,
} from '@/lib/localAccounts';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';

const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;
const LOCKOUT_STORAGE_KEY = 'tidr_login_lockout_until';

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawUntil = window.sessionStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!rawUntil) return;
    const remaining = Math.ceil((Number(rawUntil) - Date.now()) / 1000);
    if (remaining > 0) {
      setCooldownLeft(remaining);
    } else {
      window.sessionStorage.removeItem(LOCKOUT_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => {
        if (prev <= 1) {
          window.sessionStorage.removeItem(LOCKOUT_STORAGE_KEY);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  const recordFailedAttempt = () => {
    const next = failedAttempts + 1;
    if (next >= MAX_FAILED_ATTEMPTS) {
      const until = Date.now() + COOLDOWN_SECONDS * 1000;
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(LOCKOUT_STORAGE_KEY, String(until));
      }
      setCooldownLeft(COOLDOWN_SECONDS);
      setFailedAttempts(0);
    } else {
      setFailedAttempts(next);
    }
  };

  const resetFailedAttempts = () => {
    setFailedAttempts(0);
    setCooldownLeft(0);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(LOCKOUT_STORAGE_KEY);
    }
  };

  const configured = isSupabaseConfigured();

  const loginWithLocalAccount = (accountEmail: string) => {
    const account = findLocalTestAccount(accountEmail);
    if (!account) return;
    setLocalAccountCookie(account.email);
    if (account.profile.role === 'viewer') {
      router.push('/viewer/dashboard');
    } else if (account.profile.role === 'hq_admin') {
      router.push('/hq/dashboard');
    } else {
      router.push('/township/entry');
    }
    router.refresh();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (cooldownLeft > 0) {
      setErrorMsg(
        `မှားယွင်းဝင်ရောက်မှု များနေသဖြင့် ${cooldownLeft} စက္ကန့် စောင့်ပြီးမှ ထပ်မံကြိုးစားပါ။`
      );
      return;
    }

    if (!configured) {
      const account = findLocalTestAccount(email);
      if (!account || password !== account.password) {
        recordFailedAttempt();
        setErrorMsg(
          `အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည် (Local Test Password: ${LOCAL_TEST_PASSWORD})`
        );
        return;
      }
      resetFailedAttempts();
      loginWithLocalAccount(account.email);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const loginEmail = normalizeLoginEmail(email);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      });

      if (error || !data.user) {
        recordFailedAttempt();
        setErrorMsg(
          error?.message === 'Invalid login credentials'
            ? 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည်။'
            : error?.message || 'ဝင်ရောက်၍မရပါ။ ထပ်မံကြိုးစားပါ။'
        );
        return;
      }

      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single();

      if (profileErr || !profile) {
        setErrorMsg('သင့်အကောင့်အတွက် Profile မတွေ့ရှိပါ။ ရုံးချုပ်သို့ ဆက်သွယ်ပါ။');
        await supabase.auth.signOut();
        return;
      }

      resetFailedAttempts();
      if (profile.role === 'viewer') {
        router.push('/viewer/dashboard');
      } else if (profile.role === 'hq_admin') {
        router.push('/hq/dashboard');
      } else {
        router.push('/township/entry');
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ချိတ်ဆက်မှု အမှားအယွင်းဖြစ်ပွားပါသည်။');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-[#070b14] dark:text-slate-100">
      <div className="h-1 w-full bg-navy-700 dark:bg-seal-500" />

      <div className="absolute right-4 top-5">
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-[#0c1322] dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col items-center justify-center px-4 py-12">
        <div className="w-full rounded-xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-[#0c1322] sm:p-8">
          {/* Minimal Brand Identity */}
          <div className="mb-7 flex flex-col items-center text-center">
            <div className="mb-3.5 flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white p-1 dark:border-slate-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/fonts/IDTL_logo.png"
                alt="TIDR Logo"
                className="h-full w-full object-contain"
              />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              TIDR
            </h1>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              Ta&apos;ang Immigration Daily Report
            </p>
          </div>

          {errorMsg && (
            <div className="mb-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                အီးမေးလ် (Email)
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="text"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="centraloffice.com / namtu.com"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-navy-600 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                စကားဝှက် (Password)
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-navy-600 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || cooldownLeft > 0}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-500 focus:ring-offset-2 disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
            >
              <LogIn className="h-4 w-4" />
              <span>
                {cooldownLeft > 0
                  ? `${cooldownLeft} စက္ကန့် စောင့်ပါ...`
                  : loading
                    ? 'စစ်ဆေးနေပါသည်...'
                    : 'ဝင်ရောက်မည် (Sign In)'}
              </span>
            </button>
          </form>

          {!configured && (
            <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="mb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Local Test Accounts
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {LOCAL_TEST_ACCOUNTS.map((acc) => {
                  const isHqAcc = acc.profile.role === 'hq_admin';
                  const isViewerAcc = acc.profile.role === 'viewer';
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => loginWithLocalAccount(acc.email)}
                      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                        isHqAcc
                          ? 'col-span-2 border-navy-600 bg-navy-700 text-white hover:bg-navy-800'
                          : isViewerAcc
                            ? 'col-span-2 border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isHqAcc && <Shield className="h-3.5 w-3.5 shrink-0" />}
                      {isViewerAcc && <Eye className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">
                        {isHqAcc
                          ? 'HQ Admin'
                          : isViewerAcc
                            ? 'Viewer (Read-Only)'
                            : acc.profile.township_name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 space-y-1 text-center text-[11px] text-slate-400 dark:text-slate-500">
          <p>TIDR — Ta&apos;ang Immigration Daily Report</p>
          <p>
            Designed &amp; Developed by{' '}
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Mai Naung Naung &amp; Mai Nay Lin
            </span>
          </p>
        </div>
      </main>
    </div>
  );
}
