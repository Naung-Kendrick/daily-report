'use client';

import React, { useEffect, useState } from 'react';
import { PrintToolbar } from '@/components/PrintToolbar';
import { DEPARTMENT_NAME_MM, OFFICIAL_TOWNSHIPS, STATUS_LABELS } from '@/constants/reportData';
import { buildHqConsolidation } from '@/lib/consolidation';
import { formatNumber } from '@/lib/format';
import { getPreviewReports } from '@/lib/mockStore';
import { buildOriginTownshipSummary } from '@/lib/reportsApi';
import type { DailyReportWithEntries, HqPeriodType } from '@/types/report';

interface HqPrintSheetProps {
  fromDate: string;
  toDate: string;
  dateLabel: string;
  periodType: HqPeriodType;
  viewMode?: 'office' | 'origin';
  initialReports: DailyReportWithEntries[];
  useLocalStore: boolean;
}

export function HqPrintSheet({
  fromDate,
  toDate,
  dateLabel,
  periodType,
  viewMode = 'office',
  initialReports,
  useLocalStore,
}: HqPrintSheetProps) {
  const [reports, setReports] = useState<DailyReportWithEntries[]>(initialReports);

  useEffect(() => {
    if (!useLocalStore) return;
    const local = getPreviewReports().filter(
      (r) => r.report_date >= fromDate && r.report_date <= toDate
    );
    setReports(local);
  }, [fromDate, toDate, useLocalStore]);

  const consolidation = buildHqConsolidation(reports);
  const { townshipRows, grandTotals, nonZeroEthnicities } = consolidation;
  const originRows = buildOriginTownshipSummary(reports);
  const originTotals = originRows.reduce(
    (acc, r) => ({
      households: acc.households + r.households,
      pop_male: acc.pop_male + r.pop_male,
      pop_female: acc.pop_female + r.pop_female,
      pop_total: acc.pop_total + r.pop_total,
      u16_male: acc.u16_male + r.u16_male,
      u16_female: acc.u16_female + r.u16_female,
      a16_60_male: acc.a16_60_male + r.a16_60_male,
      a16_60_female: acc.a16_60_female + r.a16_60_female,
      o60_male: acc.o60_male + r.o60_male,
      o60_female: acc.o60_female + r.o60_female,
      rel_buddhist: acc.rel_buddhist + r.rel_buddhist,
      rel_christian: acc.rel_christian + r.rel_christian,
      rel_islam: acc.rel_islam + r.rel_islam,
      rel_hindu: acc.rel_hindu + r.rel_hindu,
      rel_animist: acc.rel_animist + r.rel_animist,
    }),
    {
      households: 0,
      pop_male: 0,
      pop_female: 0,
      pop_total: 0,
      u16_male: 0,
      u16_female: 0,
      a16_60_male: 0,
      a16_60_female: 0,
      o60_male: 0,
      o60_female: 0,
      rel_buddhist: 0,
      rel_christian: 0,
      rel_islam: 0,
      rel_hindu: 0,
      rel_animist: 0,
    }
  );

  return (
    <div className="min-h-screen bg-slate-200 text-black print:bg-white">
      <PrintToolbar
        backHref="/hq/dashboard"
        title={`HQ A4 Landscape Consolidated Print — ${dateLabel}`}
        mode="hq"
        hqData={{ dateLabel, fromDate, toDate, periodType, reports }}
      />

      <div className="print-sheet mx-auto my-5 w-full max-w-[297mm] bg-white p-6 text-black shadow-lg print:my-0 print:p-0">
        {/* Official 2-Line HQ Header with Department Logo */}
        <header className="mb-4 flex items-center justify-center gap-3 border-b-2 border-[#1b365d] pb-2.5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/fonts/IDTL_logo.png"
            alt="IDTL Official Logo"
            className="h-12 w-12 shrink-0 object-contain"
          />
          <div>
            <h1 className="text-[14px] font-bold tracking-tight text-[#1b365d]">
              {DEPARTMENT_NAME_MM} (ရုံးချုပ်)
            </h1>
            <p className="mt-0.5 text-[12px] font-bold text-black">
              {dateLabel} ဆောင်ရွက်ပြီးစီးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း တင်ပြခြင်း (မြို့နယ် ၇ ခု စုပေါင်း)
            </p>
          </div>
        </header>

        {/* TABLE 1: POPULATION SUMMARY (OFFICE OR ORIGIN TOWNSHIP VIEW) */}
        {viewMode === 'origin' ? (
          <section className="mb-4">
            <h2 className="mb-1.5 text-[11px] font-bold text-[#1b365d]">
              ၁။ နေရပ်မြို့နယ်အလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာ စုပေါင်းစာရင်း ({originRows.length} မြို့နယ်)
            </h2>
            <table className="print-table w-full border-collapse border border-slate-800 text-[9.5px] tabular-nums">
              <thead>
                <tr className="bg-[#1b365d] text-white">
                  <th rowSpan={2} className="border border-slate-800 px-1 py-1">စဉ်</th>
                  <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-left">နေရပ်မြို့နယ်</th>
                  <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-left">ဆောင်ရွက်သည့်ရုံးများ</th>
                  <th rowSpan={2} className="border border-slate-800 px-1 py-1">အထစ</th>
                  <th colSpan={3} className="border border-slate-800 px-1 py-0.5">လူဦးရေပေါင်း</th>
                  <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၁၆ နှစ်အောက်</th>
                  <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၁၆-၆၀ နှစ်ကြား</th>
                  <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၆၀ နှစ်အထက်</th>
                  <th colSpan={5} className="border border-slate-800 px-1 py-0.5">ကိုးကွယ်သည့်ဘာသာ</th>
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
                {originRows.map((row, idx) => (
                  <tr key={row.entry_township}>
                    <td className="border border-slate-800 px-1 py-1 text-center">{idx + 1}</td>
                    <td className="border border-slate-800 px-1.5 py-1 font-semibold">{row.entry_township}</td>
                    <td className="border border-slate-800 px-1.5 py-1">
                      {row.reporting_offices.map((o) => o.replace(/မြို့နယ်$/, '')).join('၊ ')}
                    </td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.households)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.pop_male)}</td>
                    <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(row.pop_female)}</td>
                    <td className="border border-slate-800 bg-slate-50 px-1 py-1 text-right font-bold">{formatNumber(row.pop_total)}</td>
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
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#ddeaf6] font-bold text-[#0f1f36]">
                  <td colSpan={3} className="border border-slate-800 px-2 py-1 text-center">စုစုပေါင်း (Grand Total)</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.households)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.pop_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.pop_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.pop_total)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.u16_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.u16_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.u16_male + originTotals.u16_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.a16_60_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.a16_60_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.a16_60_male + originTotals.a16_60_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.o60_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.o60_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.o60_male + originTotals.o60_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.rel_buddhist)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.rel_christian)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.rel_islam)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.rel_hindu)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(originTotals.rel_animist)}</td>
                </tr>
              </tfoot>
            </table>
          </section>
        ) : (
        <section className="mb-4">
          <h2 className="mb-1.5 text-[11px] font-bold text-[#1b365d]">
            ၁။ မြို့နယ်အလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာ စုပေါင်းစာရင်း
          </h2>
          <table className="print-table w-full border-collapse border border-slate-800 text-[9.5px] tabular-nums">
            <thead>
              <tr className="bg-[#1b365d] text-white">
                <th rowSpan={2} className="border border-slate-800 px-1 py-1">စဉ်</th>
                <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-left">မြို့နယ်</th>
                <th rowSpan={2} className="border border-slate-800 px-1 py-1">အခြေအနေ</th>
                <th rowSpan={2} className="border border-slate-800 px-1 py-1">အထစ</th>
                <th colSpan={3} className="border border-slate-800 px-1 py-0.5">လူဦးရေပေါင်း</th>
                <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၁၆ နှစ်အောက်</th>
                <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၁၆-၆၀ နှစ်ကြား</th>
                <th colSpan={3} className="border border-slate-800 px-1 py-0.5">၆၀ နှစ်အထက်</th>
                <th colSpan={5} className="border border-slate-800 px-1 py-0.5">ကိုးကွယ်သည့်ဘာသာ</th>
                <th rowSpan={2} className="border border-slate-800 px-1 py-1">စစ်ဆေး</th>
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
              {townshipRows.map((tr, idx) => (
                <tr key={tr.township_name}>
                  <td className="border border-slate-800 px-1 py-1 text-center">{idx + 1}</td>
                  <td className="border border-slate-800 px-1.5 py-1 font-semibold">{tr.township_name}</td>
                  <td className="border border-slate-800 px-1 py-1 text-center">{STATUS_LABELS[tr.latest_status].mm}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.households)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.pop_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.pop_female)}</td>
                  <td className="border border-slate-800 bg-slate-50 px-1 py-1 text-right font-bold">{formatNumber(tr.pop_total)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.u16_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.u16_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right font-semibold">{formatNumber(tr.u16_male + tr.u16_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.a16_60_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.a16_60_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right font-semibold">{formatNumber(tr.a16_60_male + tr.a16_60_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.o60_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.o60_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right font-semibold">{formatNumber(tr.o60_male + tr.o60_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.rel_buddhist)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.rel_christian)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.rel_islam)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.rel_hindu)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.rel_animist)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-center font-bold">
                    {tr.report_count === 0 ? '-' : tr.isValid ? 'OK' : 'စစ်ဆေးရန်'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#ddeaf6] font-bold text-[#0f1f36]">
                <td colSpan={3} className="border border-slate-800 px-2 py-1 text-center">ရုံးချုပ် စုစုပေါင်း (Grand Total)</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.households)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.pop_male)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.pop_female)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.pop_total)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.u16_male)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.u16_female)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.u16_male + grandTotals.u16_female)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.a16_60_male)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.a16_60_female)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.a16_60_male + grandTotals.a16_60_female)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.o60_male)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.o60_female)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.o60_male + grandTotals.o60_female)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.rel_buddhist)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.rel_christian)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.rel_islam)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.rel_hindu)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.rel_animist)}</td>
                <td className="border border-slate-800 px-1 py-1 text-center">{grandTotals.allValid ? 'OK' : 'စစ်ဆေးရန်'}</td>
              </tr>
            </tfoot>
          </table>
        </section>
        )}

        {/* TABLE 2: SMART CARD & FEES */}
        <section className="mb-4 print-avoid-break">
          <h2 className="mb-1.5 text-[11px] font-bold text-[#1b365d]">
            ၂။ မြို့နယ်အလိုက် Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (ကျပ်)
          </h2>
          <table className="print-table w-full border-collapse border border-slate-800 text-[9.5px] tabular-nums">
            <thead>
              <tr className="bg-[#1b365d] text-white">
                <th className="border border-slate-800 px-1 py-1">စဉ်</th>
                <th className="border border-slate-800 px-1.5 py-1 text-left">မြို့နယ်</th>
                <th className="border border-slate-800 px-1 py-1 text-right">အထစ</th>
                <th className="border border-slate-800 px-1 py-1 text-right">အထစ ငွေ</th>
                <th className="border border-slate-800 px-1 py-1 text-right">SC ကျား</th>
                <th className="border border-slate-800 px-1 py-1 text-right">SC မ</th>
                <th className="border border-slate-800 px-1 py-1 text-right">SC ပေါင်း</th>
                <th className="border border-slate-800 px-1 py-1 text-right">SC ငွေ</th>
                <th className="border border-slate-800 px-1 py-1 text-right">အထစအိတ်</th>
                <th className="border border-slate-800 px-1 py-1 text-right">အထစအိတ်ငွေ</th>
                <th className="border border-slate-800 px-1 py-1 text-right">SC အိတ်</th>
                <th className="border border-slate-800 px-1 py-1 text-right">SC အိတ်ငွေ</th>
                <th className="border border-slate-800 px-1.5 py-1 text-right">စုစုပေါင်းငွေ (ကျပ်)</th>
              </tr>
            </thead>
            <tbody>
              {townshipRows.map((tr, idx) => (
                <tr key={tr.township_name}>
                  <td className="border border-slate-800 px-1 py-1 text-center">{idx + 1}</td>
                  <td className="border border-slate-800 px-1.5 py-1 font-semibold">{tr.township_name}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.households_completed)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.household_fee)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.sc_male)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.sc_female)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right font-semibold">{formatNumber(tr.sc_total)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.sc_fee)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.hh_bag_qty)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.hh_bag_fee)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.sc_bag_qty)}</td>
                  <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(tr.sc_bag_fee)}</td>
                  <td className="border border-slate-800 bg-slate-50 px-1.5 py-1 text-right font-bold">{formatNumber(tr.grand_total_fee)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#ddeaf6] font-bold text-[#0f1f36]">
                <td colSpan={2} className="border border-slate-800 px-2 py-1 text-center">ရုံးချုပ် စုစုပေါင်း (Grand Total)</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.households_completed)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.household_fee)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.sc_male)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.sc_female)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.sc_total)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.sc_fee)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.hh_bag_qty)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.hh_bag_fee)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.sc_bag_qty)}</td>
                <td className="border border-slate-800 px-1 py-1 text-right">{formatNumber(grandTotals.sc_bag_fee)}</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right">{formatNumber(grandTotals.grand_total_fee)} ကျပ်</td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* TABLE 3: SMART NON-ZERO ETHNICITIES */}
        <section className="mb-6 print-avoid-break">
          <h2 className="mb-1.5 text-[11px] font-bold text-[#1b365d]">
            ၃။ မြို့နယ်အလိုက် လူမျိုးစုပေါင်းစာရင်း (အရေအတွက်ရှိသော လူမျိုး {nonZeroEthnicities.length} မျိုး)
          </h2>
          {nonZeroEthnicities.length === 0 ? (
            <p className="text-[10px] text-slate-600">လူမျိုးစာရင်း မရှိပါ။</p>
          ) : (
            <table className="print-table w-full border-collapse border border-slate-800 text-[9.5px] tabular-nums">
              <thead>
                <tr className="bg-[#1b365d] text-white">
                  <th className="w-8 border border-slate-800 px-1 py-1">စဉ်</th>
                  <th className="border border-slate-800 px-1.5 py-1 text-left">လူမျိုးအမည်</th>
                  {OFFICIAL_TOWNSHIPS.map((tw) => (
                    <th key={tw} className="border border-slate-800 bg-[#ebf3fa] px-1.5 py-1 text-right font-bold text-[#0f1f36]">
                      {tw}
                    </th>
                  ))}
                  <th className="border border-slate-800 px-1.5 py-1 text-right">စုစုပေါင်း</th>
                </tr>
              </thead>
              <tbody>
                {nonZeroEthnicities.map((eth, idx) => (
                  <tr key={eth}>
                    <td className="border border-slate-800 px-1 py-1 text-center">{idx + 1}</td>
                    <td className="border border-slate-800 px-1.5 py-1 font-semibold">{eth}</td>
                    {townshipRows.map((tr) => (
                      <td key={tr.township_name} className="border border-slate-800 px-1.5 py-1 text-right">
                        {formatNumber(tr.ethnicities[eth] || 0)}
                      </td>
                    ))}
                    <td className="border border-slate-800 bg-slate-50 px-1.5 py-1 text-right font-bold">
                      {formatNumber(grandTotals.ethnicities[eth] || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#ddeaf6] font-bold text-[#0f1f36]">
                  <td colSpan={2} className="border border-slate-800 px-2 py-1 text-center">စုစုပေါင်း (Total)</td>
                  {townshipRows.map((tr) => {
                    const sum = Object.values(tr.ethnicities).reduce((a, b) => a + (b || 0), 0);
                    return (
                      <td key={tr.township_name} className="border border-slate-800 px-1.5 py-1 text-right">
                        {formatNumber(sum)}
                      </td>
                    );
                  })}
                  <td className="border border-slate-800 px-1.5 py-1 text-right">
                    {formatNumber(
                      Object.values(grandTotals.ethnicities).reduce((a, b) => a + (b || 0), 0)
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </section>

        {/* OFFICIAL HQ SIGNATURE FOOTER */}
        <footer className="print-avoid-break mt-10 grid grid-cols-3 gap-6 pt-4 text-center text-[11px] font-bold text-black">
          <div>
            <p>စာရင်းပြုစုသူ - ________________________</p>
          </div>
          <div>
            <p>စစ်ဆေးသူ - ________________________</p>
          </div>
          <div>
            <p>ရုံးချုပ်တာဝန်ခံ - ________________________</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
