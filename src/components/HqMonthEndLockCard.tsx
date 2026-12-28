'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  LockOpen,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  fetchPeriodLockChecklist,
  formatPeriodKey,
  togglePeriodLock,
  type PeriodLockChecklistRow,
} from '@/lib/governanceApi';
import { formatYangonDateTime, getTodayYangon } from '@/lib/yangonDate';

const MONTH_OPTIONS = [
  { value: 1, label: 'ဇန်နဝါရီ (၁ လပိုင်း)' },
  { value: 2, label: 'ဖေဖော်ဝါရီ (၂ လပိုင်း)' },
  { value: 3, label: 'မတ် (၃ လပိုင်း)' },
  { value: 4, label: 'ဧပြီ (၄ လပိုင်း)' },
  { value: 5, label: 'မေ (၅ လပိုင်း)' },
  { value: 6, label: 'ဇွန် (၆ လပိုင်း)' },
  { value: 7, label: 'ဇူလိုင် (၇ လပိုင်း)' },
  { value: 8, label: 'ဩဂုတ် (၈ လပိုင်း)' },
  { value: 9, label: 'စက်တင်ဘာ (၉ လပိုင်း)' },
  { value: 10, label: 'အောက်တိုဘာ (၁၀ လပိုင်း)' },
  { value: 11, label: 'နိုဝင်ဘာ (၁၁ လပိုင်း)' },
  { value: 12, label: 'ဒီဇင်ဘာ (၁၂ လပိုင်း)' },
];

export function HqMonthEndLockCard({
  actorName,
  onAuditChanged,
}: {
  actorName: string;
  onAuditChanged?: () => void;
}) {
  const todayYmd = getTodayYangon();
  const currentYear = Number(todayYmd.slice(0, 4)) || 2026;
  const currentMonth = Number(todayYmd.slice(5, 7)) || 1;

  const [year, setYear] = useState<number>(currentYear);
  const [month, setMonth] = useState<number>(currentMonth);
  const [rows, setRows] = useState<PeriodLockChecklistRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [modalMode, setModalMode] = useState<'lock' | 'unlock' | null>(null);
  const [reasonInput, setReasonInput] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const periodKey = formatPeriodKey(year, month);

  const loadChecklist = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchPeriodLockChecklist(year, month);
      setRows(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'လချုပ်စာရင်း အခြေအနေ စစ်ဆေး၍မရပါ (Migration 007 ကို Supabase တွင် run ထားကြောင်း စစ်ဆေးပါ)။'
      );
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    loadChecklist();
  }, [loadChecklist]);

  useEffect(() => {
    if (!modalMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) setModalMode(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modalMode, submitting]);

  const isLocked = rows.length > 0 ? rows[0].is_locked : false;
  const lastReason = rows.length > 0 ? rows[0].last_action_reason : null;
  const lockedAt = rows.length > 0 ? rows[0].locked_at : null;

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          submitted: acc.submitted + r.submitted_count,
          approved: acc.approved + r.approved_count,
          zero: acc.zero + r.zero_report_count,
          draft: acc.draft + r.draft_count,
          returned: acc.returned + r.returned_count,
        }),
        { submitted: 0, approved: 0, zero: 0, draft: 0, returned: 0 }
      ),
    [rows]
  );

  const openModal = (mode: 'lock' | 'unlock') => {
    setModalMode(mode);
    setReasonInput(mode === 'lock' ? 'လချုပ်စာရင်း စစ်ဆေးအတည်ပြုပြီး' : '');
    setToast(null);
  };

  const handleConfirmToggle = async () => {
    if (!modalMode) return;
    const isLockAction = modalMode === 'lock';
    if (!isLockAction && reasonInput.trim().length < 5) {
      setToast({
        type: 'error',
        message: 'အရေးပေါ် ပြန်ဖွင့်ရသည့် အကြောင်းရင်းကို အနည်းဆုံး စာလုံး (၅) လုံး ထည့်သွင်းပေးပါ။',
      });
      return;
    }

    setSubmitting(true);
    setToast(null);
    try {
      await togglePeriodLock({
        periodKey,
        lock: isLockAction,
        reason: reasonInput,
        actorName,
      });
      setModalMode(null);
      setToast({
        type: 'success',
        message: isLockAction
          ? `${year} ခုနှစ် ${month} လပိုင်း (${periodKey}) လချုပ်စာရင်းကို အောင်မြင်စွာ ပိတ်သိမ်းပြီးပါပြီ။`
          : `${year} ခုနှစ် ${month} လပိုင်း (${periodKey}) ကို အရေးပေါ် ယာယီပြန်ဖွင့်ပြီးပါပြီ။`,
      });
      await loadChecklist();
      onAuditChanged?.();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'လုပ်ဆောင်မှု မအောင်မြင်ပါ။',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-navy-700 dark:text-blue-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              လချုပ်ပိတ်သိမ်းခြင်း (Month-End Lock Manager)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              လကုန်စာရင်း စစ်ဆေးအတည်ပြုပြီးပါက မြို့နယ်များ ထပ်မံပြင်ဆင်၍မရအောင် ပိတ်သိမ်းနိုင်ပါသည်
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadChecklist}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>ပြန်လည်စစ်ဆေးမည်</span>
        </button>
      </div>

      <div className="space-y-4 p-5">
        {toast && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
              toast.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {errorMsg}
          </div>
        )}

        {/* Period Selector + Lock Status + Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                <option key={y} value={y}>
                  {y} ခုနှစ်
                </option>
              ))}
            </select>

            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            {isLocked ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300">
                <Lock className="h-3.5 w-3.5" />
                ပိတ်သိမ်းပြီး (Locked)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                <LockOpen className="h-3.5 w-3.5" />
                ဖွင့်ထားသည် (Open)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isLocked ? (
              <button
                type="button"
                disabled={loading || submitting}
                onClick={() => openModal('lock')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-700 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-navy-800 disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>ဤလချုပ်ကို ပိတ်သိမ်းမည်</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={loading || submitting}
                onClick={() => openModal('unlock')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-4 text-xs font-bold text-red-800 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-900/50"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>အရေးပေါ် ယာယီပြန်ဖွင့်မည်</span>
              </button>
            )}
          </div>
        </div>

        {/* Last Lock/Unlock Note */}
        {(lastReason || lockedAt) && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
            {lastReason && (
              <span>
                <strong>နောက်ဆုံးမှတ်ချက်:</strong> {lastReason}
              </span>
            )}
            {lockedAt && (
              <span className="ml-3 text-[11px] text-slate-500">
                ({formatYangonDateTime(lockedAt)})
              </span>
            )}
          </div>
        )}

        {/* Pre-Lock Checklist Warning Summary */}
        {(totals.draft > 0 || totals.returned > 0 || totals.submitted > 0) && !isLocked && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="font-semibold">ပိတ်သိမ်းမီ စစ်ဆေးချက်:</span>
            {totals.draft > 0 && (
              <span className="rounded bg-white/80 px-2 py-0.5 font-semibold text-slate-800 dark:bg-slate-900/70 dark:text-slate-200">
                မူကြမ်း (Draft): {totals.draft}
              </span>
            )}
            {totals.returned > 0 && (
              <span className="rounded bg-orange-100 px-2 py-0.5 font-semibold text-orange-900 dark:bg-orange-950/60 dark:text-orange-200">
                ပြန်ပြင်ခိုင်းထား (Returned): {totals.returned}
              </span>
            )}
            {totals.submitted > 0 && (
              <span className="rounded bg-blue-100 px-2 py-0.5 font-semibold text-blue-900 dark:bg-blue-950/60 dark:text-blue-200">
                စစ်ဆေးရန်ကျန် (Submitted): {totals.submitted}
              </span>
            )}
          </div>
        )}

        {/* 7-Township Pre-Lock Checklist Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full min-w-[600px] border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-slate-100 text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                <th className="border-b border-slate-200 px-3 py-2 text-left font-semibold dark:border-slate-700">
                  မြို့နယ်
                </th>
                <th className="border-b border-slate-200 px-2.5 py-2 text-center font-semibold dark:border-slate-700">
                  အတည်ပြုပြီး (Approved)
                </th>
                <th className="border-b border-slate-200 px-2.5 py-2 text-center font-semibold dark:border-slate-700">
                  စစ်ဆေးရန်ကျန် (Submitted)
                </th>
                <th className="border-b border-slate-200 px-2.5 py-2 text-center font-semibold dark:border-slate-700">
                  လုပ်ငန်းမရှိ (Zero)
                </th>
                <th className="border-b border-slate-200 px-2.5 py-2 text-center font-semibold dark:border-slate-700">
                  မူကြမ်း (Draft)
                </th>
                <th className="border-b border-slate-200 px-2.5 py-2 text-center font-semibold dark:border-slate-700">
                  ပြန်ပြင်ခိုင်းထား (Returned)
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                    <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                    စစ်ဆေးနေပါသည်...
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr
                    key={r.township_name}
                    className="border-b border-slate-100 last:border-b-0 odd:bg-white even:bg-slate-50/50 dark:border-slate-800 dark:odd:bg-transparent dark:even:bg-slate-900/30"
                  >
                    <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">
                      {r.township_name}
                    </td>
                    <td className="px-2.5 py-2 text-center font-semibold text-emerald-700 dark:text-emerald-400">
                      {r.approved_count}
                    </td>
                    <td className="px-2.5 py-2 text-center font-semibold text-blue-700 dark:text-blue-400">
                      {r.submitted_count}
                    </td>
                    <td className="px-2.5 py-2 text-center font-semibold text-teal-700 dark:text-teal-400">
                      {r.zero_report_count}
                    </td>
                    <td
                      className={`px-2.5 py-2 text-center font-semibold ${
                        r.draft_count > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {r.draft_count}
                    </td>
                    <td
                      className={`px-2.5 py-2 text-center font-semibold ${
                        r.returned_count > 0
                          ? 'text-orange-700 dark:text-orange-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {r.returned_count}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Lock / Emergency Unlock Confirmation Modal */}
      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {modalMode === 'lock'
                  ? `${year} ခုနှစ် ${month} လပိုင်း လချုပ်ပိတ်သိမ်းရန် အတည်ပြုပါ`
                  : `${year} ခုနှစ် ${month} လပိုင်း အရေးပေါ် ယာယီပြန်ဖွင့်ရန်`}
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalMode(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5 text-xs text-slate-700 dark:text-slate-300">
              {modalMode === 'lock' ? (
                <p>
                  ဤလချုပ် (<strong>{periodKey}</strong>) ကို ပိတ်သိမ်းလိုက်ပါက
                  မြို့နယ်အားလုံး၏ စာရင်းထည့်သွင်းခြင်း၊ ပြင်ဆင်ခြင်းနှင့်
                  ပြန်ပြင်ခိုင်းခြင်းများကို ဆာဗာဘက်မှ တင်းကြပ်စွာ ပိတ်ထားမည်ဖြစ်ပါသည်။
                </p>
              ) : (
                <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
                  <p className="font-bold">သတိပြုရန် (Emergency Unlock Warning)</p>
                  <p className="mt-1">
                    ပိတ်သိမ်းပြီးသား လချုပ်ကို ယာယီပြန်ဖွင့်၍ ပြင်ဆင်ပါက
                    ယခင်ထုတ်ယူထားသော Excel/PDF နှင့် Print စာရွက်များကို{' '}
                    <strong>ပြန်လည်ပြင်ဆင်ပြီး (Revised)</strong> အဖြစ်
                    အသစ်ပြန်ထုတ်ပေးရမည်ဖြစ်ပါသည်။
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1.5 block font-semibold text-slate-800 dark:text-slate-200">
                  {modalMode === 'lock'
                    ? 'မှတ်ချက် (Optional Note)'
                    : 'ပြန်ဖွင့်ရသည့် အကြောင်းရင်း — မဖြစ်မနေဖြည့်ရန် (အနည်းဆုံး ၅ လုံး)'}
                </label>
                <textarea
                  rows={3}
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder={
                    modalMode === 'lock'
                      ? 'ဥပမာ - လချုပ်စာရင်း စစ်ဆေးအတည်ပြုပြီး'
                      : 'ဥပမာ - နမ္မတူမြို့နယ် ၂၅ ရက်နေ့ စာရင်းအမှား ပြန်လည်ပြင်ဆင်ရန်'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalMode(null)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                မလုပ်တော့ပါ
              </button>
              <button
                type="button"
                disabled={
                  submitting || (modalMode === 'unlock' && reasonInput.trim().length < 5)
                }
                onClick={handleConfirmToggle}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50 ${
                  modalMode === 'lock'
                    ? 'bg-navy-700 hover:bg-navy-800'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {modalMode === 'lock' ? 'ပိတ်သိမ်းမည်' : 'အရေးပေါ် ပြန်ဖွင့်မည်'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
