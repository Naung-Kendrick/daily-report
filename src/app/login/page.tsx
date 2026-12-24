'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Eye,
  Lock,
  LogIn,
  Mail,
  Moon,
  Shield,
  Sun,
  Wrench,
} from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { DEPARTMENT_NAME_EN, DEPARTMENT_NAME_MM, OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import {
  findLocalTestAccount,
  LOCAL_TEST_ACCOUNTS,
  LOCAL_TEST_PASSWORD,
  normalizeLoginEmail,
  setLocalAccountCookie,
} from '@/lib/localAccounts';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  const loginWithLocalAccount = (accountEmail: string) => {
    const account = findLocalTestAccount(accountEmail);
    if (!account) return;
    setLocalAccountCookie(account.email);
    if (account.profile.role === 'hq_admin' || account.profile.role === 'viewer') {
      router.push('/hq/dashboard');
    } else {
      router.push('/township/entry');
    }
    router.refresh();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!configured) {
      const account = findLocalTestAccount(email);
      if (!account || password !== account.password) {
        setErrorMsg(
          `Local Test Mode တွင် အီးမေးလ် မှန်ကန်စွာထည့်ပြီး စကားဝှက် "${LOCAL_TEST_PASSWORD}" ဖြင့် ဝင်ရောက်ပါ (သို့မဟုတ် အောက်ပါ အကောင့်ခလုတ်များကို တိုက်ရိုက်နှိပ်ပါ)။`
        );
        return;
      }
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
        setErrorMsg(
          'သင့်အကောင့်အတွက် Profile (Role & Township) မတွေ့ရှိပါ။ ရုံးချုပ် စီမံခန့်ခွဲသူထံ ဆက်သွယ်ပါ။'
        );
        await supabase.auth.signOut();
        return;
      }

      if (profile.role === 'hq_admin' || profile.role === 'viewer') {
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
    <div className="relative min-h-screen flex flex-col justify-between bg-[#f4f6f9] dark:bg-[#0b1220]">
      <div className="h-1 w-full bg-seal-500" />

      <div className="absolute right-4 top-5">
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-10">
        <div className="grid w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-[#111b2e] md:grid-cols-12">
          {/* Left Official Identity Panel */}
          <div className="flex flex-col justify-between bg-navy-700 p-8 text-white md:col-span-5">
            <div>
              <div className="mb-5 inline-flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-amber-400/70 bg-white p-1 shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/fonts/IDTL_logo.png"
                  alt="IDTL Official Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <h1 className="text-lg font-bold leading-relaxed text-white">
                {DEPARTMENT_NAME_MM}
              </h1>
              <p className="mt-1.5 text-xs font-medium text-navy-200">{DEPARTMENT_NAME_EN}</p>
              <div className="my-5 h-px bg-white/15" />
              <p className="text-xs leading-relaxed text-navy-100">
                မြို့နယ် (၇) ခုမှ နေ့စဉ်လုပ်ငန်းဆောင်ရွက်ပြီးစီးမှု၊ လူဦးရေ၊ လူမျိုး၊
                ကိုးကွယ်သည့်ဘာသာနှင့် Smart Card ကောက်ခံရရှိငွေစာရင်းများကို ရုံးချုပ်သို့
                စနစ်တကျ ပေးပို့စုစည်းနိုင်သည့် တရားဝင်စနစ်ဖြစ်ပါသည်။
              </p>
            </div>

            <div className="mt-8">
              <p className="mb-2 text-xs font-semibold text-amber-300">
                တရားဝင် မြို့နယ် (၇) ခု
              </p>
              <div className="flex flex-wrap gap-1.5">
                {OFFICIAL_TOWNSHIPS.map((tw) => (
                  <span
                    key={tw}
                    className="rounded border border-white/15 bg-navy-800/70 px-2 py-0.5 text-[11px] text-navy-100"
                  >
                    {tw}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right Login Form */}
          <div className="p-8 md:col-span-7 md:p-10">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                နေ့စဉ်အစီရင်ခံစာစနစ်
              </h2>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                ရုံးချုပ် သို့မဟုတ် မြို့နယ်အကောင့်ဖြင့် စနစ်အတွင်း ဝင်ရောက်ပါ။
              </p>
            </div>

            {!configured && (
              <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs text-slate-800 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-slate-200">
                <div className="flex items-start gap-2.5">
                  <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-navy-700 dark:text-blue-300" />
                  <div className="flex-1">
                    <p className="font-bold text-navy-900 dark:text-white">
                      Local Test Mode (Supabase ပိတ်ထားသည်)
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      အောက်ပါ ရုံးချုပ် သို့မဟုတ် မြို့နယ် (၇) ခု အကောင့်တစ်ခုခုကို
                      တိုက်ရိုက်နှိပ်၍ စမ်းသပ်ဝင်ရောက်နိုင်ပါသည် (Password:{' '}
                      <code className="rounded bg-white/80 px-1 font-mono font-bold dark:bg-slate-800">
                        {LOCAL_TEST_PASSWORD}
                      </code>
                      )
                    </p>
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      {LOCAL_TEST_ACCOUNTS.map((acc) => {
                        const isHqAcc = acc.profile.role === 'hq_admin';
                        const isViewerAcc = acc.profile.role === 'viewer';
                        return (
                          <button
                            key={acc.email}
                            type="button"
                            onClick={() => loginWithLocalAccount(acc.email)}
                            className={`flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition ${
                              isHqAcc
                                ? 'col-span-2 border-navy-600 bg-navy-700 text-white hover:bg-navy-800'
                                : isViewerAcc
                                  ? 'col-span-2 border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100'
                                  : 'border-slate-300 bg-white text-slate-800 hover:border-navy-500 hover:bg-navy-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold">
                              {isHqAcc ? (
                                <>
                                  <Shield className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                  <span>ရုံးချုပ် (HQ Admin)</span>
                                </>
                              ) : isViewerAcc ? (
                                <>
                                  <Eye className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
                                  <span>ရုံးချုပ် ကြည့်ရှုသူ (Viewer — Read-Only)</span>
                                </>
                              ) : (
                                <span>{acc.profile.township_name}</span>
                              )}
                            </span>
                            <span
                              className={`truncate text-[10px] ${
                                isHqAcc ? 'text-navy-200' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {acc.email}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  အီးမေးလ် (Email Address)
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
                    placeholder="centraloffice.com သို့မဟုတ် namtu.com"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 transition focus:border-navy-600 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  စကားဝှက် (Password)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 transition focus:border-navy-600 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-500 focus:ring-offset-2 disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
              >
                <LogIn className="h-4 w-4" />
                <span>{loading ? 'စစ်ဆေးနေပါသည်...' : 'စနစ်အတွင်း ဝင်ရောက်မည် (Sign In)'}</span>
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-4 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <p>
                လုံခြုံရေးအရ မြို့နယ်အသုံးပြုသူများသည် မိမိမြို့နယ်စာရင်းကိုသာ
                ကြည့်ရှုပြင်ဆင်နိုင်ပြီး ရုံးချုပ်မှ အတည်ပြု (Approved) ပြီးပါက ပြန်လည်ပြင်ဆင်၍
                မရပါ။
              </p>
            </div>
          </div>
        </div>
      </div>

      <footer className="py-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
        {DEPARTMENT_NAME_MM} • Daily Reporting System
      </footer>
    </div>
  );
}
