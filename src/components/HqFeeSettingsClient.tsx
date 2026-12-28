'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Save, Settings } from 'lucide-react';
import { BurmesePrintQaCard } from '@/components/BurmesePrintQaCard';
import { HqAuditLogCard } from '@/components/HqAuditLogCard';
import { HqJsonBackupCard } from '@/components/HqJsonBackupCard';
import { HqLocationMergeCard } from '@/components/HqLocationMergeCard';
import { HqMonthEndLockCard } from '@/components/HqMonthEndLockCard';
import { MasterTownshipsManagerCard } from '@/components/MasterTownshipsManagerCard';
import { FEE_RATES } from '@/constants/reportData';
import { formatNumber, sanitizeInt } from '@/lib/format';
import { fetchFeeSettings, updateFeeSettings } from '@/lib/reportsApi';
import { formatYangonDateTime } from '@/lib/yangonDate';
import type { Profile } from '@/types/report';

export function HqFeeSettingsClient({ profile }: { profile: Profile }) {
  const [rateHh, setRateHh] = useState<number>(FEE_RATES.HOUSEHOLD_MMK);
  const [rateSc, setRateSc] = useState<number>(FEE_RATES.SMART_CARD_MMK);
  const [rateHhBag, setRateHhBag] = useState<number>(FEE_RATES.HH_BAG_MMK);
  const [rateScBag, setRateScBag] = useState<number>(FEE_RATES.SC_BAG_MMK);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [auditRefreshTick, setAuditRefreshTick] = useState(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFeeSettings()
      .then((fs) => {
        if (cancelled) return;
        setRateHh(fs.rate_hh);
        setRateSc(fs.rate_sc);
        setRateHhBag(fs.rate_hh_bag);
        setRateScBag(fs.rate_sc_bag);
        setUpdatedAt(fs.updated_at);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const saved = await updateFeeSettings(
        {
          rate_hh: rateHh,
          rate_sc: rateSc,
          rate_hh_bag: rateHhBag,
          rate_sc_bag: rateScBag,
        },
        profile.id
      );
      setUpdatedAt(saved.updated_at);
      setToast({
        type: 'success',
        message: 'ကောက်ခံနှုန်းထားအသစ်များကို အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ။',
      });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'နှုန်းထားသိမ်းဆည်း၍မရပါ။',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-10">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-50 text-navy-700 dark:bg-navy-900/60 dark:text-navy-200">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              ကောက်ခံနှုန်းထား သတ်မှတ်ချက် (HQ Fee Rate Settings)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ရုံးချုပ် စီမံခန့်ခွဲသူသာ ပြင်ဆင်နိုင်ပါသည် (Editable only by HQ Admin)
            </p>
          </div>
        </div>

        {/* Exact Historical Snapshot Note */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <p className="leading-relaxed">
            နှုန်းထားအသစ်သည် ယခုအချိန်မှစ၍ အသစ်တင်မည့် စာရင်းများတွင်သာ အကျုံးဝင်မည်ဖြစ်ပြီး
            ယခင်တင်ပြီးသား စာရင်းဟောင်းများ၏ ငွေပမာဏ မပြောင်းလဲပါ။
          </p>
        </div>

        {toast && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
              toast.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                ၁။ အိမ်ထောင်စုစာရင်း (အထစ) နှုန်းထား — MMK
              </label>
              <input
                type="number"
                min={0}
                disabled={loading}
                value={rateHh}
                onChange={(e) => setRateHh(sanitizeInt(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm font-bold tabular-nums focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">လက်ရှိ: {formatNumber(rateHh)} ကျပ်</p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                ၂။ Smart Card နှုန်းထား — MMK
              </label>
              <input
                type="number"
                min={0}
                disabled={loading}
                value={rateSc}
                onChange={(e) => setRateSc(sanitizeInt(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm font-bold tabular-nums focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">လက်ရှိ: {formatNumber(rateSc)} ကျပ်</p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                ၃။ အိမ်ထောင်စုစာရင်း ထည့်အိတ် နှုန်းထား — MMK
              </label>
              <input
                type="number"
                min={0}
                disabled={loading}
                value={rateHhBag}
                onChange={(e) => setRateHhBag(sanitizeInt(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm font-bold tabular-nums focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                လက်ရှိ: {formatNumber(rateHhBag)} ကျပ်
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                ၄။ Smart Card ထည့်အိတ် နှုန်းထား — MMK
              </label>
              <input
                type="number"
                min={0}
                disabled={loading}
                value={rateScBag}
                onChange={(e) => setRateScBag(sanitizeInt(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm font-bold tabular-nums focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                လက်ရှိ: {formatNumber(rateScBag)} ကျပ်
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <span className="text-[11px] text-slate-400">
              {updatedAt
                ? `နောက်ဆုံးပြင်ဆင်ချိန်: ${formatYangonDateTime(updatedAt)}`
                : 'Default rates loaded'}
            </span>
            <button
              type="submit"
              disabled={saving || loading}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-700 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-navy-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'သိမ်းဆည်းနေသည်...' : 'နှုန်းထားများ သိမ်းဆည်းမည် (Save Rates)'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Month-End Lock & Pre-Lock Checklist */}
      <HqMonthEndLockCard
        actorName={profile.full_name || 'HQ Admin'}
        onAuditChanged={() => setAuditRefreshTick((n) => n + 1)}
      />

      {/* Immutable Audit Log Viewer */}
      <HqAuditLogCard refreshSignal={auditRefreshTick} />

      {/* One-Click Full JSON Database Backup */}
      <HqJsonBackupCard />

      {/* Master Township List Manager */}
      <MasterTownshipsManagerCard />

      {/* HQ Location Cleanup & Merge Tool */}
      <HqLocationMergeCard />

      {/* HQ Burmese Glyph & Print QA Tool */}
      <BurmesePrintQaCard />
    </div>
  );
}
