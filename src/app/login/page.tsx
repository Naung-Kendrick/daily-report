'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Shield,
  User,
} from 'lucide-react';
import { OfficialLoader } from '@/components/ui/OfficialLoader';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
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
    setRedirecting(true);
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
      setRedirecting(true);
      if (profile.role === 'viewer') {
        router.push('/viewer/dashboard');
      } else if (profile.role === 'hq_admin') {
        router.push('/hq/dashboard');
      } else {
        router.push('/township/entry');
      }
      router.refresh();
    } catch (err) {
      setRedirecting(false);
      setErrorMsg(err instanceof Error ? err.message : 'ချိတ်ဆက်မှု အမှားအယွင်းဖြစ်ပွားပါသည်။');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#070b14] dark:text-slate-100">
      {/* Top-left Official Navy & Emerald Curved Accent Ribbon */}
      <svg
        aria-hidden="true"
        viewBox="0 0 420 120"
        fill="none"
        className="pointer-events-none fixed left-0 top-0 z-10 h-20 w-56 sm:h-28 sm:w-80"
        preserveAspectRatio="none"
      >
        <path d="M0 0H420C295 16 145 50 0 112V0Z" fill="#0d3b8c" />
        <path d="M0 96C140 42 285 12 420 0V11C285 26 140 58 0 116V96Z" fill="#107c41" />
      </svg>

      {/* Bottom Official Navy & Emerald Curved Accent Ribbon */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 84"
        fill="none"
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-10 h-10 w-full sm:h-14"
        preserveAspectRatio="none"
      >
        <path d="M0 16C360 72 1080 72 1440 16V84H0V16Z" fill="#0d3b8c" />
        <path d="M0 6C360 62 1080 62 1440 6V18C1080 74 360 74 0 18V6Z" fill="#107c41" />
      </svg>

      {/* Official TIDR Theme Loading Overlay while authenticating / opening dashboard */}
      {(loading || redirecting) && (
        <OfficialLoader
          variant="overlay"
          message={
            redirecting
              ? 'စာမျက်နှာသို့ ဝင်ရောက်နေပါသည်...'
              : 'အကောင့်စစ်ဆေးနေပါသည်...'
          }
        />
      )}

      {/* Main Centered Login Composition */}
      <main className="relative z-10 mx-auto flex w-full max-w-[420px] flex-1 flex-col items-center justify-center px-4 pb-20 pt-4 sm:pt-6">
        {/* Official Department Emblem & Title Block */}
        <div className="mb-4 flex w-full flex-col items-center text-center">
          <div className="mb-2 flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#107c41]/70 bg-white p-1 shadow-md ring-4 ring-white/80">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/fonts/IDTL_logo.png"
              alt="Ta'ang Land Immigration Department Official Seal"
              className="h-full w-full object-contain"
            />
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-[#0d3b8c] sm:text-3xl">
            TIDR
          </h1>

          <p className="mt-0.5 text-sm font-bold leading-snug text-[#0c2d6b] sm:text-base">
            Ta&apos;ang Land Immigration Department
          </p>

          <p className="mt-0.5 text-xs font-semibold text-slate-700">
            {DEPARTMENT_NAME_MM}
          </p>

          {/* Iconic Emerald Pill Subtitle Flanked by Clean Hairline Rules */}
          <div className="mt-2 flex w-full max-w-[350px] items-center gap-2.5">
            <span className="h-px flex-1 bg-[#107c41]/45" />
            <span className="inline-flex items-center rounded-full bg-[#107c41] px-4 py-0.5 text-xs font-semibold tracking-wide text-white shadow-sm">
              Ta&apos;ang Immigration Daily Report
            </span>
            <span className="h-px flex-1 bg-[#107c41]/45" />
          </div>
        </div>

        {/* Elevated Official Sign-In Card */}
        <div className="w-full rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_18px_45px_-15px_rgba(13,59,140,0.2)] sm:p-6">
          {/* Centered Navy Padlock Medallion with Side Rules */}
          <div className="mb-3.5 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700/80" />
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0d3b8c] text-white shadow-sm">
              <Lock className="h-5 w-5" />
            </div>
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700/80" />
          </div>

          <h2 className="mb-5 text-center text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Sign in to your account
          </h2>

          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0c2d6b] dark:text-slate-200"
              >
                <Mail className="h-3.5 w-3.5 text-[#0d3b8c] dark:text-blue-400" />
                <span>Email</span>
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0d3b8c]/75 dark:text-slate-400" />
                <input
                  id="email"
                  type="text"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  suppressHydrationWarning
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0d3b8c] focus:outline-none focus:ring-2 focus:ring-[#0d3b8c]/20 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0c2d6b] dark:text-slate-200"
              >
                <Lock className="h-3.5 w-3.5 text-[#0d3b8c] dark:text-blue-400" />
                <span>Password</span>
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0d3b8c]/75 dark:text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  suppressHydrationWarning
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0d3b8c] focus:outline-none focus:ring-2 focus:ring-[#0d3b8c]/20 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 transition-colors hover:text-[#0d3b8c] dark:text-slate-400 dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Solid Primary Official Navy CTA Button */}
            <button
              type="submit"
              disabled={loading || redirecting || cooldownLeft > 0}
              className="!mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0d3b8c] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#092c6b] focus:outline-none focus:ring-2 focus:ring-[#0d3b8c] focus:ring-offset-2 disabled:opacity-60"
            >
              {loading || redirecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>
                {cooldownLeft > 0
                  ? `${cooldownLeft} စက္ကန့် စောင့်ပါ...`
                  : redirecting
                    ? 'ဝင်ရောက်နေပါသည်...'
                    : loading
                      ? 'စစ်ဆေးနေပါသည်...'
                      : 'Sign In to TIDR'}
              </span>
            </button>
          </form>

          {/* Local Test Accounts (Shown ONLY when Supabase is not configured) */}
          {!configured && (
            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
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
                          ? 'col-span-2 border-[#0d3b8c] bg-[#0d3b8c] text-white hover:bg-[#092c6b]'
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

        {/* Official Department Credit Footer */}
        <footer className="mt-4 space-y-0.5 text-center text-xs text-slate-700">
          <p className="font-bold text-[#0c2d6b] dark:text-white">
            Ta&apos;ang Land Immigration Department
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Designed &amp; Developed by{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Mai Naung Naung &amp; Mai Nay Lin
            </span>{' '}
            | &copy; 2026
          </p>
        </footer>
      </main>
    </div>
  );
}
