'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Send,
  X,
} from 'lucide-react';
import {
  ALL_MASTER_ETHNICITIES,
  DEPARTMENT_NAME_MM,
} from '@/constants/reportData';
import type { AnomalyDetectionResult } from '@/lib/anomalyWarnings';
import { formatDateDDMMYYYY, formatNumber, getLocationLabel } from '@/lib/format';
import {
  calculateSection3Fees,
  hasAnyReportActivity,
  sumEthnicities,
  sumPopulationEntries,
  validateReportEntries,
} from '@/lib/validation';
import type { PopulationEntry } from '@/types/report';

interface TownshipPreviewModalProps {
  open: boolean;
  reportDate: string;
  townshipName: string;
  entries: PopulationEntry[];
  scMale: number;
  scFemale: number;
  hhBagQty: number;
  scBagQty: number;
  foreigner6mMale?: number;
  foreigner6mFemale?: number;
  foreigner6mMmk?: number;
  foreigner6mCny?: number;
  foreigner1yMale?: number;
  foreigner1yFemale?: number;
  foreigner1yMmk?: number;
  foreigner1yCny?: number;
  rateHh: number;
  rateSc: number;
  rateHhBag: number;
  rateScBag: number;
  remarks: string;
  anomalies?: AnomalyDetectionResult;
  submitting: boolean;
  onClose: () => void;
  onConfirmSubmit: () => void;
}

export function TownshipPreviewModal({
  open,
  reportDate,
  townshipName,
  entries,
  scMale,
  scFemale,
  hhBagQty,
  scBagQty,
  foreigner6mMale = 0,
  foreigner6mFemale = 0,
  foreigner6mMmk = 0,
  foreigner6mCny = 0,
  foreigner1yMale = 0,
  foreigner1yFemale = 0,
  foreigner1yMmk = 0,
  foreigner1yCny = 0,
  rateHh,
  rateSc,
  rateHhBag,
  rateScBag,
  remarks,
  anomalies,
  submitting,
  onClose,
  onConfirmSubmit,
}: TownshipPreviewModalProps) {
  const [acknowledgedWarnings, setAcknowledgedWarnings] = useState(false);

  useEffect(() => {
    if (open) {
      setAcknowledgedWarnings(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const validation = validateReportEntries(entries);
  const totals = sumPopulationEntries(entries);
  const fees = calculateSection3Fees({
    households_completed: totals.households,
    sc_male: scMale,
    sc_female: scFemale,
    hh_bag_qty: hhBagQty,
    sc_bag_qty: scBagQty,
    rate_hh: rateHh,
    rate_sc: rateSc,
    rate_hh_bag: rateHhBag,
    rate_sc_bag: rateScBag,
  });

  const customEth = Object.keys(totals.ethnicities).filter(
    (k) => !ALL_MASTER_ETHNICITIES.includes(k) && totals.ethnicities[k] > 0
  );
  const activeEthnicities = [...ALL_MASTER_ETHNICITIES, ...customEth].filter(
    (eth) => (totals.ethnicities[eth] || 0) > 0
  );

  const hasActivity = hasAnyReportActivity({
    entries,
    sc_male: scMale,
    sc_female: scFemale,
    hh_bag_qty: hhBagQty,
    sc_bag_qty: scBagQty,
    foreigner_6m_male: foreigner6mMale,
    foreigner_6m_female: foreigner6mFemale,
    foreigner_1y_male: foreigner1yMale,
    foreigner_1y_female: foreigner1yFemale,
  });
  const f6mTot = foreigner6mMale + foreigner6mFemale;
  const f1yTot = foreigner1yMale + foreigner1yFemale;
  const fGrandTot = f6mTot + f1yTot;
  const fTotalMmk = foreigner6mMmk + foreigner1yMmk;
  const fTotalCny = foreigner6mCny + foreigner1yCny;
  const isSmartCardOnly = entries.length === 0 && hasActivity;
  const warningCount = anomalies?.warningCount ?? 0;
  const requiresAck = validation.isValid && hasActivity && warningCount > 0;
  const canSubmit =
    validation.isValid &&
    hasActivity &&
    !submitting &&
    (!requiresAck || acknowledgedWarnings);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="အကြိုကြည့်ရှုစစ်ဆေးခြင်း"
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm"
    >
      {/* Modal Top Bar */}
      <div className="flex items-center justify-between border-b border-slate-700 bg-navy-700 px-5 py-3 text-white">
        <div>
          <h2 className="text-sm font-bold">
            အကြိုကြည့်ရှုစစ်ဆေးခြင်း (Pre-Submit A4 Preview & Verification)
          </h2>
          <p className="text-[11px] text-navy-100">
            {townshipName} — {formatDateDDMMYYYY(reportDate)} • ရုံးချုပ်သို့ မပေးပို့မီ
            စာရင်းအားလုံးကို စစ်ဆေးအတည်ပြုပါ
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
          aria-label="Close preview"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Forced Light-Mode A4 Preview Sheet */}
      <div className="flex-1 overflow-y-auto bg-slate-200 p-4 sm:p-6">
        <div className="mx-auto max-w-[297mm] space-y-4">
          {/* Verification Checklist Banner */}
          {validation.isValid && hasActivity ? (
            <div className="flex items-center gap-3 rounded-xl border-2 border-emerald-500 bg-emerald-50 p-4 text-emerald-900 shadow-sm">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-bold">
                  အားလုံးကိုက်ညီ (OK) - ရုံးချုပ်သို့ ပေးပို့ရန် အသင့်ဖြစ်ပါပြီ
                </p>
                <p className="text-xs text-emerald-800">
                  {isSmartCardOnly
                    ? 'ယနေ့ အိမ်ထောင်စုစာရင်း (အပိုင်း ၁) မရှိဘဲ Smart Card / နိုင်ငံခြားသား စာရင်းသီးသန့် တင်ပြခြင်း ဖြစ်ပါသည်'
                    : `စာရင်းကြောင်း (${entries.length}) ကြောင်းလုံးတွင် လူဦးရေ၊ အသက်အုပ်စု၊ ဘာသာနှင့် လူမျိုး စစ်ဆေးချက် (၅) ချက်လုံး ကိုက်ညီပါသည်။`}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border-2 border-red-500 bg-red-50 p-4 text-red-900 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-bold text-red-800">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
                <span>
                  {!hasActivity
                    ? 'တင်ပြမည့် စာရင်းအချက်အလက် မရှိသေးပါ (အပိုင်း ၁ သို့မဟုတ် Smart Card စာရင်း အနည်းဆုံးတစ်ခု ဖြည့်သွင်းပါ)'
                    : `စစ်ဆေးရန်ရှိသည် — ကိန်းဂဏန်းမကိုက်ညီမှု (${validation.errorRowCount} ကြောင်း) တွေ့ရှိပါသဖြင့် ပေးပို့၍မရသေးပါ`}
                </span>
              </div>
              <ul className="mt-2.5 space-y-1 text-xs text-red-800">
                {validation.rowResults.map((res, idx) => {
                  if (res.isValid) return null;
                  return (
                    <li key={entries[idx]?.clientKey || idx}>
                      <strong>
                        အမှတ်စဉ် ({idx + 1}) [{getLocationLabel(entries[idx])}]:
                      </strong>{' '}
                      {res.issues.map((i) => i.message).join(' • ')}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Amber Soft Anomaly Warning Checklist Card (when 0 Red errors & 1+ Amber warnings) */}
          {requiresAck && anomalies && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                <span>
                  သတိပြုရန် ({anomalies.warningCount}) ချက် တွေ့ရှိပါသည် — မပေးပို့မီ
                  အောက်ပါအချက်များကို ပြန်လည်စစ်ဆေးပါ
                </span>
              </div>
              <ul className="mt-2.5 space-y-1 text-xs text-amber-900">
                {anomalies.allWarnings.map((w, i) => (
                  <li key={`${w.code}-${w.rowIndex ?? 'rep'}-${i}`}>
                    {w.scope === 'row' && typeof w.rowIndex === 'number' ? (
                      <>
                        <strong>
                          အမှတ်စဉ် ({w.rowIndex + 1}) [{getLocationLabel(entries[w.rowIndex])}]:
                        </strong>{' '}
                        {w.message}
                      </>
                    ) : (
                      <>
                        <strong>နေ့စဉ်စုစုပေါင်း:</strong> {w.message}
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-900">
                <input
                  type="checkbox"
                  checked={acknowledgedWarnings}
                  onChange={(e) => setAcknowledgedWarnings(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-500 text-navy-700 focus:ring-navy-500"
                />
                <span>
                  အထက်ပါ သတိပေးချက်များကို စစ်ဆေးပြီး ဂဏန်းများ မှန်ကန်ကြောင်း အတည်ပြုပါသည်
                </span>
              </label>
            </div>
          )}

          {/* Forced Light-Mode Official A4 Document Card */}
          <div className="rounded-xl border border-slate-300 bg-white p-6 text-black shadow-lg">
            {/* Official Header with Department Logo */}
            <div className="mb-4 flex items-center justify-center gap-3 border-b-2 border-[#1b365d] pb-2.5 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/fonts/IDTL_logo.png"
                alt="IDTL Official Logo"
                className="h-12 w-12 shrink-0 object-contain"
              />
              <div>
                <h1 className="text-[15px] font-bold text-[#1b365d]">
                  {DEPARTMENT_NAME_MM} ({townshipName})
                </h1>
                <p className="mt-0.5 text-[12.5px] font-bold text-black">
                  {formatDateDDMMYYYY(reportDate)} ရက်နေ့ ဆောင်ရွက်ပြီးစီးမှုနှင့်
                  ကောက်ခံရရှိငွေစာရင်း တင်ပြခြင်း
                </p>
              </div>
            </div>

            {/* Section 1 */}
            <div className="mb-4 overflow-x-auto">
              <h3 className="mb-1.5 text-xs font-bold text-[#1b365d]">
                ၁။ ရပ်ကွက်/ကျေးရွာအလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာစာရင်း
              </h3>
              {entries.length === 0 ? (
                <p className="rounded border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  ယနေ့ အိမ်ထောင်စုလူဦးရေစာရင်း မရှိပါ
                </p>
              ) : (
              <table className="w-full border-collapse border border-slate-800 text-[10px] tabular-nums">
                <thead>
                  <tr className="bg-[#1b365d] text-white">
                    <th rowSpan={2} className="border border-slate-800 px-1 py-1">စဉ်</th>
                    <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-left">မြို့နယ်</th>
                    <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-left">ရပ်ကွက်</th>
                    <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-left">အုပ်စု</th>
                    <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-left">ကျေးရွာ</th>
                    <th rowSpan={2} className="border border-slate-800 px-1 py-1">အထစ</th>
                    <th colSpan={3} className="border border-slate-800 px-1 py-0.5">လူဦးရေပေါင်း</th>
                    <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၁၆ နှစ်အောက်</th>
                    <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၁၆-၆၀ နှစ်ကြား</th>
                    <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၆၀ နှစ်အထက်</th>
                    <th colSpan={5} className="border border-slate-800 px-1 py-0.5">ကိုးကွယ်သည့်ဘာသာ</th>
                    <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-left">မှတ်ချက်</th>
                  </tr>
                  <tr className="bg-[#ebf3fa] font-bold text-[#0f1f36]">
                    <th className="border border-slate-800 px-1 py-0.5">ကျား</th>
                    <th className="border border-slate-800 px-1 py-0.5">မ</th>
                    <th className="border border-slate-800 px-1 py-0.5">ပေါင်း</th>
                    <th className="border border-slate-800 px-1 py-0.5">ကျား</th>
                    <th className="border border-slate-800 px-1 py-0.5">မ</th>
                    <th className="border border-slate-800 px-1 py-0.5">ပေါင်း</th>
                    <th className="border border-slate-800 px-1 py-0.5">ကျား</th>
                    <th className="border border-slate-800 px-1 py-0.5">မ</th>
                    <th className="border border-slate-800 px-1 py-0.5">ပေါင်း</th>
                    <th className="border border-slate-800 px-1 py-0.5">ကျား</th>
                    <th className="border border-slate-800 px-1 py-0.5">မ</th>
                    <th className="border border-slate-800 px-1 py-0.5">ပေါင်း</th>
                    <th className="border border-slate-800 px-1 py-0.5">ဗုဒ္ဓ</th>
                    <th className="border border-slate-800 px-1 py-0.5">ခရစ်</th>
                    <th className="border border-slate-800 px-1 py-0.5">အစ္စ</th>
                    <th className="border border-slate-800 px-1 py-0.5">ဟိန္ဒူ</th>
                    <th className="border border-slate-800 px-1 py-0.5">နတ်</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((row, idx) => (
                    <tr
                      key={row.clientKey}
                      className={!validation.rowResults[idx]?.isValid ? 'bg-red-50' : ''}
                    >
                      <td className="border border-slate-800 px-1 py-1 text-center">{idx + 1}</td>
                      <td className="border border-slate-800 px-1.5 py-1 font-semibold">
                        {(row.entry_township || '').trim() || townshipName}
                      </td>
                      <td className="border border-slate-800 px-1.5 py-1">{row.ward}</td>
                      <td className="border border-slate-800 px-1.5 py-1">{row.village_tract}</td>
                      <td className="border border-slate-800 px-1.5 py-1">{row.village}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.households)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.pop_male)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.pop_female)}</td>
                      <td className="border border-slate-800 bg-slate-50 px-1 py-1 text-right font-bold">
                        {formatNumber(row.pop_male + row.pop_female)}
                      </td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.u16_male)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.u16_female)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right font-semibold">{formatNumber(row.u16_male + row.u16_female)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.a16_60_male)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.a16_60_female)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right font-semibold">{formatNumber(row.a16_60_male + row.a16_60_female)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.o60_male)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.o60_female)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right font-semibold">{formatNumber(row.o60_male + row.o60_female)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.rel_buddhist)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.rel_christian)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.rel_islam)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.rel_hindu)}</td>
                      <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.rel_animist)}</td>
                      <td className="border border-slate-800 px-1.5 py-1">{row.remarks}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#ddeaf6] font-bold text-[#0f1f36]">
                    <td colSpan={5} className="border border-slate-800 px-2 py-1 text-center">စုစုပေါင်း (Total)</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.households)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.pop_male)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.pop_female)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.pop_total)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.u16_male)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.u16_female)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.u16_male + totals.u16_female)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.a16_60_male)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.a16_60_female)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.a16_60_male + totals.a16_60_female)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.o60_male)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.o60_female)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.o60_male + totals.o60_female)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.rel_buddhist)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.rel_christian)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.rel_islam)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.rel_hindu)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(totals.rel_animist)}</td>
                    <td className="border border-slate-800 px-1 py-1"></td>
                  </tr>
                </tfoot>
              </table>
              )}
            </div>

            {/* Section 2: ONLY Non-Zero Ethnicities */}
            <div className="mb-4 overflow-x-auto">
              <h3 className="mb-1.5 text-xs font-bold text-[#1b365d]">
                ၂။ လူမျိုးအလိုက် စာရင်း (အရေအတွက်ရှိသော လူမျိုး {activeEthnicities.length} မျိုးသာ)
              </h3>
              {activeEthnicities.length === 0 ? (
                <p className="text-xs text-slate-500">လူမျိုးစာရင်း ထည့်သွင်းထားခြင်း မရှိသေးပါ။</p>
              ) : (
                <table className="w-full border-collapse border border-slate-800 text-[10px] tabular-nums">
                  <thead>
                    <tr className="bg-[#1b365d] text-white">
                      <th className="w-8 border border-slate-800 px-1 py-1">စဉ်</th>
                      <th className="border border-slate-800 px-2 py-1 text-left">မြို့နယ်</th>
                      <th className="border border-slate-800 px-2 py-1 text-left">ရပ်ကွက်/အုပ်စု/ကျေးရွာ</th>
                      {activeEthnicities.map((eth) => (
                        <th key={eth} className="border border-slate-800 bg-[#ebf3fa] px-2 py-1 text-center font-bold text-[#0f1f36]">
                          {eth}
                        </th>
                      ))}
                      <th className="border border-slate-800 px-2 py-1 text-right">လူမျိုးပေါင်း</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((row, idx) => (
                      <tr key={row.clientKey}>
                        <td className="border border-slate-800 px-1 py-1 text-center">{idx + 1}</td>
                        <td className="border border-slate-800 px-2 py-1 font-semibold">
                          {(row.entry_township || '').trim() || townshipName}
                        </td>
                        <td className="border border-slate-800 px-2 py-1">
                          {[row.ward, row.village_tract, row.village].filter(Boolean).join(' / ') || '-'}
                        </td>
                        {activeEthnicities.map((eth) => (
                          <td key={eth} className="border border-slate-800 px-2 py-1 text-right">
                            {formatNumber(row.ethnicities?.[eth] || 0)}
                          </td>
                        ))}
                        <td className="border border-slate-800 bg-slate-50 px-2 py-1 text-right font-bold">
                          {formatNumber(sumEthnicities(row.ethnicities))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#ddeaf6] font-bold text-[#0f1f36]">
                      <td colSpan={3} className="border border-slate-800 px-2 py-1 text-center">စုစုပေါင်း (Total)</td>
                      {activeEthnicities.map((eth) => (
                        <td key={eth} className="border border-slate-800 px-2 py-1 text-right">
                          {formatNumber(totals.ethnicities[eth] || 0)}
                        </td>
                      ))}
                      <td className="border border-slate-800 px-2 py-1 text-right">
                        {formatNumber(sumEthnicities(totals.ethnicities))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            {/* Section 3: Smart Card & Fees */}
            <div className="overflow-x-auto">
              <h3 className="mb-1.5 text-xs font-bold text-[#1b365d]">
                ၃။ Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (ကျပ်)
              </h3>
              <table className="w-full max-w-3xl border-collapse border border-slate-800 text-[10.5px] tabular-nums">
                <thead>
                  <tr className="bg-[#1b365d] text-white">
                    <th className="w-10 border border-slate-800 px-2 py-1">စဉ်</th>
                    <th className="border border-slate-800 px-2 py-1 text-left">အကြောင်းအရာ</th>
                    <th className="border border-slate-800 px-2 py-1 text-right">ကျား</th>
                    <th className="border border-slate-800 px-2 py-1 text-right">မ</th>
                    <th className="border border-slate-800 px-2 py-1 text-right">အရေအတွက်</th>
                    <th className="border border-slate-800 px-2 py-1 text-right">နှုန်းထား (ကျပ်)</th>
                    <th className="border border-slate-800 px-2 py-1 text-right">ကောက်ခံရရှိငွေ (ကျပ်)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-800 px-2 py-1 text-center">၁</td>
                    <td className="border border-slate-800 px-2 py-1">အိမ်ထောင်စုလူဦးရေစာရင်း (အထစ)</td>
                    <td className="border border-slate-800 px-2 py-1 text-center">-</td>
                    <td className="border border-slate-800 px-2 py-1 text-center">-</td>
                    <td className="border border-slate-800 px-2 py-1 text-right font-semibold">{formatNumber(fees.households_completed)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fees.rate_hh)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right font-bold">{formatNumber(fees.household_fee)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-800 px-2 py-1 text-center">၂</td>
                    <td className="border border-slate-800 px-2 py-1">Smart Card ထုတ်ပေးမှု</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fees.sc_male)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fees.sc_female)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right font-semibold">{formatNumber(fees.sc_total)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fees.rate_sc)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right font-bold">{formatNumber(fees.sc_fee)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-800 px-2 py-1 text-center">၃</td>
                    <td className="border border-slate-800 px-2 py-1">အိမ်ထောင်စုစာရင်း ထည့်အိတ်</td>
                    <td className="border border-slate-800 px-2 py-1 text-center">-</td>
                    <td className="border border-slate-800 px-2 py-1 text-center">-</td>
                    <td className="border border-slate-800 px-2 py-1 text-right font-semibold">{formatNumber(fees.hh_bag_qty)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fees.rate_hh_bag)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right font-bold">{formatNumber(fees.hh_bag_fee)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-800 px-2 py-1 text-center">၄</td>
                    <td className="border border-slate-800 px-2 py-1">Smart Card ထည့်အိတ်</td>
                    <td className="border border-slate-800 px-2 py-1 text-center">-</td>
                    <td className="border border-slate-800 px-2 py-1 text-center">-</td>
                    <td className="border border-slate-800 px-2 py-1 text-right font-semibold">{formatNumber(fees.sc_bag_qty)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fees.rate_sc_bag)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right font-bold">{formatNumber(fees.sc_bag_fee)}</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-[#ddeaf6] text-xs font-bold text-[#0f1f36]">
                    <td colSpan={6} className="border border-slate-800 px-2 py-1.5 text-right">
                      စုစုပေါင်း ကောက်ခံရရှိငွေ (Grand Total Fee)
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right">
                      {formatNumber(fees.grand_total_fee)} ကျပ်
                    </td>
                  </tr>
                </tfoot>
              </table>
              {remarks && (
                <p className="mt-2 text-xs">
                  <strong>မှတ်ချက် - </strong>
                  {remarks}
                </p>
              )}
            </div>

            {/* Section 4: Foreigner Temporary Resident Permits */}
            {(fGrandTot > 0 || fTotalMmk > 0 || fTotalCny > 0) && (
              <div className="mt-4 overflow-x-auto">
                <h3 className="mb-1.5 text-xs font-bold text-[#1b365d]">
                  ၄။ နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (Foreigner Permits — MMK / CNY)
                </h3>
                <table className="w-full max-w-3xl border-collapse border border-slate-800 text-[10.5px] tabular-nums">
                  <thead>
                    <tr className="bg-[#1b365d] text-white">
                      <th className="border border-slate-800 px-2 py-1 text-left">သက်တမ်းအမျိုးအစား</th>
                      <th className="border border-slate-800 px-2 py-1 text-center">ကျား</th>
                      <th className="border border-slate-800 px-2 py-1 text-center">မ</th>
                      <th className="border border-slate-800 px-2 py-1 text-center">ပေါင်း</th>
                      <th className="border border-slate-800 px-2 py-1 text-right">ကောက်ခံရရှိငွေ (ကျပ်)</th>
                      <th className="border border-slate-800 px-2 py-1 text-right">ကောက်ခံရရှိငွေ (ယွမ်)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-800 px-2 py-1">၆ လသက်တမ်း</td>
                      <td className="border border-slate-800 px-2 py-1 text-center">{formatNumber(foreigner6mMale)}</td>
                      <td className="border border-slate-800 px-2 py-1 text-center">{formatNumber(foreigner6mFemale)}</td>
                      <td className="border border-slate-800 px-2 py-1 text-center font-bold">{formatNumber(f6mTot)}</td>
                      <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(foreigner6mMmk)}</td>
                      <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(foreigner6mCny)}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 px-2 py-1">၁ နှစ်သက်တမ်း</td>
                      <td className="border border-slate-800 px-2 py-1 text-center">{formatNumber(foreigner1yMale)}</td>
                      <td className="border border-slate-800 px-2 py-1 text-center">{formatNumber(foreigner1yFemale)}</td>
                      <td className="border border-slate-800 px-2 py-1 text-center font-bold">{formatNumber(f1yTot)}</td>
                      <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(foreigner1yMmk)}</td>
                      <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(foreigner1yCny)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#ddeaf6] font-bold text-[#0f1f36]">
                      <td className="border border-slate-800 px-2 py-1.5">စုစုပေါင်း</td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center">{formatNumber(foreigner6mMale + foreigner1yMale)}</td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center">{formatNumber(foreigner6mFemale + foreigner1yFemale)}</td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center">{formatNumber(fGrandTot)} ဦး</td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right">{formatNumber(fTotalMmk)} ကျပ်</td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right">{formatNumber(fTotalCny)} ယွမ်</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Sticky Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-300 bg-white px-5 py-3.5 shadow-lg">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ပြန်ပြင်မည် (Back to Edit)</span>
        </button>

        <button
          type="button"
          onClick={onConfirmSubmit}
          disabled={!canSubmit}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>
            {submitting
              ? 'ရုံးချုပ်သို့ ပေးပို့နေပါသည်...'
              : 'အတည်ပြုပြီး ရုံးချုပ်သို့ ပေးပို့မည် (Confirm & Submit to HQ)'}
          </span>
        </button>
      </div>
    </div>
  );
}
