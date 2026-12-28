'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PrintToolbar } from '@/components/PrintToolbar';
import { ALL_MASTER_ETHNICITIES, DEPARTMENT_NAME_MM } from '@/constants/reportData';
import { formatDateDDMMYYYY, formatNumber } from '@/lib/format';
import { getPreviewReports } from '@/lib/mockStore';
import {
  calculateSection3Fees,
  summarizeForeignerPermits,
  sumEthnicities,
  sumPopulationEntries,
} from '@/lib/validation';
import type { DailyReportWithEntries } from '@/types/report';

interface TownshipPrintSheetProps {
  reportId: string;
  initialReport: DailyReportWithEntries | null;
  useLocalStore: boolean;
}

export function TownshipPrintSheet({
  reportId,
  initialReport,
  useLocalStore,
}: TownshipPrintSheetProps) {
  const [report, setReport] = useState<DailyReportWithEntries | null>(initialReport);
  const [loaded, setLoaded] = useState<boolean>(!useLocalStore);

  useEffect(() => {
    if (!useLocalStore) return;
    const found = getPreviewReports().find((r) => r.id === reportId) || null;
    setReport(found);
    setLoaded(true);
  }, [reportId, useLocalStore]);

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-xs text-slate-600">
        A4 ပုံနှိပ်စာမျက်နှာ ပြင်ဆင်နေပါသည်...
      </div>
    );
  }

  if (!report) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 p-6 text-center text-slate-900">
        <p className="text-sm font-bold">ပုံနှိပ်ရန် အစီရင်ခံစာ မတွေ့ရှိပါ</p>
        <Link
          href="/township/entry"
          className="mt-4 rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-white"
        >
          ပြန်သွားမည်
        </Link>
      </div>
    );
  }

  const entries = report.population_entries;
  const totals = sumPopulationEntries(entries);
  const fees = calculateSection3Fees({
    households_completed: report.households_completed || totals.households,
    sc_male: report.sc_male,
    sc_female: report.sc_female,
    hh_bag_qty: report.hh_bag_qty,
    sc_bag_qty: report.sc_bag_qty,
    rate_hh: report.rate_hh,
    rate_sc: report.rate_sc,
    rate_hh_bag: report.rate_hh_bag,
    rate_sc_bag: report.rate_sc_bag,
  });

  const customEth = Object.keys(totals.ethnicities).filter(
    (k) => !ALL_MASTER_ETHNICITIES.includes(k) && totals.ethnicities[k] > 0
  );
  const activeEthnicities = [...ALL_MASTER_ETHNICITIES, ...customEth].filter(
    (eth) => (totals.ethnicities[eth] || 0) > 0
  );

  return (
    <div className="min-h-screen bg-slate-200 text-black print:bg-white">
      <PrintToolbar
        backHref={`/reports/${report.id}`}
        title={`A4 Landscape Print Preview — ${report.township_name} (${formatDateDDMMYYYY(report.report_date)})`}
        mode="township"
        townshipReport={report}
      />

      <div className="print-sheet mx-auto my-5 w-full max-w-[297mm] bg-white p-6 text-black shadow-lg print:my-0 print:p-0">
        {/* Official 2-Line Header with Department Logo */}
        <header className="mb-4 flex items-center justify-center gap-3 border-b-2 border-[#1b365d] pb-2.5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/fonts/IDTL_logo.png"
            alt="IDTL Official Logo"
            className="h-12 w-12 shrink-0 object-contain"
          />
          <div>
            <h1 className="text-[14px] font-bold tracking-tight text-[#1b365d]">
              {DEPARTMENT_NAME_MM} ({report.township_name})
            </h1>
            <p className="mt-0.5 text-[12px] font-bold text-black">
              {formatDateDDMMYYYY(report.report_date)} ရက်နေ့ ဆောင်ရွက်ပြီးစီးမှုနှင့်
              ကောက်ခံရရှိငွေစာရင်း တင်ပြခြင်း
            </p>
          </div>
        </header>

        {/* SECTION 1 */}
        <section className="mb-4">
          <h2 className="mb-1.5 text-[11px] font-bold text-[#1b365d]">
            ၁။ ရပ်ကွက်/ကျေးရွာအလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာစာရင်း
          </h2>
          {entries.length === 0 ? (
            <p className="border border-slate-400 bg-slate-50 px-3 py-2 text-[10px] text-slate-700">
              ယနေ့ အိမ်ထောင်စုလူဦးရေစာရင်း မရှိပါ
            </p>
          ) : (
          <table className="print-table w-full border-collapse border border-slate-800 text-[9.5px] tabular-nums">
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
                <tr key={row.clientKey}>
                  <td className="border border-slate-800 px-1 py-1 text-center">{idx + 1}</td>
                  <td className="border border-slate-800 px-1.5 py-1 font-semibold">
                    {(row.entry_township || '').trim() || report.township_name}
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
        </section>

        {/* SECTION 2: NON-ZERO ETHNICITIES */}
        <section className="mb-4 print-avoid-break">
          <h2 className="mb-1.5 text-[11px] font-bold text-[#1b365d]">
            ၂။ လူမျိုးအလိုက် စာရင်း (အရေအတွက်ရှိသော လူမျိုး {activeEthnicities.length} မျိုး)
          </h2>
          {activeEthnicities.length === 0 ? (
            <p className="text-[10px] text-slate-600">လူမျိုးစာရင်း မရှိပါ။</p>
          ) : (
            <table className="print-table w-full border-collapse border border-slate-800 text-[9.5px] tabular-nums">
              <thead>
                <tr className="bg-[#1b365d] text-white">
                  <th className="w-8 border border-slate-800 px-1 py-1">စဉ်</th>
                  <th className="border border-slate-800 px-1.5 py-1 text-left">မြို့နယ်</th>
                  <th className="border border-slate-800 px-1.5 py-1 text-left">ရပ်ကွက် / အုပ်စု / ကျေးရွာ</th>
                  {activeEthnicities.map((eth) => (
                    <th key={eth} className="border border-slate-800 bg-[#ebf3fa] px-1.5 py-1 text-center font-bold text-[#0f1f36]">
                      {eth}
                    </th>
                  ))}
                  <th className="border border-slate-800 px-1.5 py-1 text-right">လူမျိုးပေါင်း</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((row, idx) => (
                  <tr key={row.clientKey}>
                    <td className="border border-slate-800 px-1 py-1 text-center">{idx + 1}</td>
                    <td className="border border-slate-800 px-1.5 py-1 font-semibold">
                      {(row.entry_township || '').trim() || report.township_name}
                    </td>
                    <td className="border border-slate-800 px-1.5 py-1">
                      {[row.ward, row.village_tract, row.village].filter(Boolean).join(' / ') || '-'}
                    </td>
                    {activeEthnicities.map((eth) => (
                      <td key={eth} className="border border-slate-800 px-1.5 py-1 text-right">
                        {formatNumber(row.ethnicities?.[eth] || 0)}
                      </td>
                    ))}
                    <td className="border border-slate-800 bg-slate-50 px-1.5 py-1 text-right font-bold">
                      {formatNumber(sumEthnicities(row.ethnicities))}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#ddeaf6] font-bold text-[#0f1f36]">
                  <td colSpan={3} className="border border-slate-800 px-2 py-1 text-center">စုစုပေါင်း (Total)</td>
                  {activeEthnicities.map((eth) => (
                    <td key={eth} className="border border-slate-800 px-1.5 py-1 text-right">
                      {formatNumber(totals.ethnicities[eth] || 0)}
                    </td>
                  ))}
                  <td className="border border-slate-800 px-1.5 py-1 text-right">
                    {formatNumber(sumEthnicities(totals.ethnicities))}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </section>

        {/* SECTION 3: SMART CARD & FEES */}
        <section className="mb-6 print-avoid-break">
          <h2 className="mb-1.5 text-[11px] font-bold text-[#1b365d]">
            ၃။ Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (ကျပ်)
          </h2>
          <table className="print-table w-full max-w-[200mm] border-collapse border border-slate-800 text-[10px] tabular-nums">
            <thead>
              <tr className="bg-[#1b365d] text-white">
                <th className="w-8 border border-slate-800 px-1.5 py-1">စဉ်</th>
                <th className="border border-slate-800 px-2 py-1 text-left">အကြောင်းအရာ</th>
                <th className="w-16 border border-slate-800 px-1.5 py-1 text-right">ကျား</th>
                <th className="w-16 border border-slate-800 px-1.5 py-1 text-right">မ</th>
                <th className="w-24 border border-slate-800 px-1.5 py-1 text-right">အရေအတွက်</th>
                <th className="w-24 border border-slate-800 px-1.5 py-1 text-right">နှုန်းထား (ကျပ်)</th>
                <th className="w-32 border border-slate-800 px-2 py-1 text-right">ကောက်ခံရရှိငွေ (ကျပ်)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-800 px-1.5 py-1 text-center">၁</td>
                <td className="border border-slate-800 px-2 py-1">အိမ်ထောင်စုလူဦးရေစာရင်း (အထစ)</td>
                <td className="border border-slate-800 px-1.5 py-1 text-center">-</td>
                <td className="border border-slate-800 px-1.5 py-1 text-center">-</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right font-semibold">{formatNumber(fees.households_completed)}</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right">{formatNumber(fees.rate_hh)}</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-bold">{formatNumber(fees.household_fee)}</td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-1.5 py-1 text-center">၂</td>
                <td className="border border-slate-800 px-2 py-1">Smart Card ထုတ်ပေးမှု</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right">{formatNumber(fees.sc_male)}</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right">{formatNumber(fees.sc_female)}</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right font-semibold">{formatNumber(fees.sc_total)}</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right">{formatNumber(fees.rate_sc)}</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-bold">{formatNumber(fees.sc_fee)}</td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-1.5 py-1 text-center">၃</td>
                <td className="border border-slate-800 px-2 py-1">အိမ်ထောင်စုစာရင်း ထည့်အိတ်</td>
                <td className="border border-slate-800 px-1.5 py-1 text-center">-</td>
                <td className="border border-slate-800 px-1.5 py-1 text-center">-</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right font-semibold">{formatNumber(fees.hh_bag_qty)}</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right">{formatNumber(fees.rate_hh_bag)}</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-bold">{formatNumber(fees.hh_bag_fee)}</td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-1.5 py-1 text-center">၄</td>
                <td className="border border-slate-800 px-2 py-1">Smart Card ထည့်အိတ်</td>
                <td className="border border-slate-800 px-1.5 py-1 text-center">-</td>
                <td className="border border-slate-800 px-1.5 py-1 text-center">-</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right font-semibold">{formatNumber(fees.sc_bag_qty)}</td>
                <td className="border border-slate-800 px-1.5 py-1 text-right">{formatNumber(fees.rate_sc_bag)}</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-bold">{formatNumber(fees.sc_bag_fee)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="bg-[#ddeaf6] text-[10.5px] font-bold text-[#0f1f36]">
                <td colSpan={6} className="border border-slate-800 px-2 py-1.5 text-right">
                  စုစုပေါင်း ကောက်ခံရရှိငွေ (Grand Total Fee)
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right">
                  {formatNumber(fees.grand_total_fee)} ကျပ်
                </td>
              </tr>
            </tfoot>
          </table>

          {report.remarks && (
            <p className="mt-2 text-[10px]">
              <span className="font-bold">မှတ်ချက် - </span>
              {report.remarks}
            </p>
          )}
        </section>

        {/* SECTION 4: FOREIGNER TEMPORARY RESIDENT PERMITS */}
        {(() => {
          const fp = summarizeForeignerPermits(report);
          if (fp.foreigner_total === 0 && fp.foreigner_total_mmk === 0 && fp.foreigner_total_cny === 0) {
            return null;
          }
          return (
            <section className="mb-6 print-avoid-break">
              <h2 className="mb-1.5 text-[11px] font-bold text-[#1b365d]">
                ၄။ နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (၆ လ / ၁ နှစ် — ကျပ် နှင့် ယွမ်)
              </h2>
              <table className="print-table w-full max-w-[200mm] border-collapse border border-slate-800 text-[10px] tabular-nums">
                <thead>
                  <tr className="bg-[#1b365d] text-white">
                    <th className="border border-slate-800 px-2 py-1 text-left">သက်တမ်းအမျိုးအစား</th>
                    <th className="w-16 border border-slate-800 px-1.5 py-1 text-center">ကျား</th>
                    <th className="w-16 border border-slate-800 px-1.5 py-1 text-center">မ</th>
                    <th className="w-20 border border-slate-800 px-1.5 py-1 text-center">ပေါင်း</th>
                    <th className="w-32 border border-slate-800 px-2 py-1 text-right">ကောက်ခံရရှိငွေ (ကျပ်)</th>
                    <th className="w-32 border border-slate-800 px-2 py-1 text-right">ကောက်ခံရရှိငွေ (ယွမ်)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-800 px-2 py-1">၆ လသက်တမ်း</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-center">{formatNumber(fp.foreigner_6m_male)}</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-center">{formatNumber(fp.foreigner_6m_female)}</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-center font-bold">{formatNumber(fp.foreigner_6m_total)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fp.foreigner_6m_mmk)} ကျပ်</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fp.foreigner_6m_cny)} ယွမ်</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-800 px-2 py-1">၁ နှစ်သက်တမ်း</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-center">{formatNumber(fp.foreigner_1y_male)}</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-center">{formatNumber(fp.foreigner_1y_female)}</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-center font-bold">{formatNumber(fp.foreigner_1y_total)}</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fp.foreigner_1y_mmk)} ကျပ်</td>
                    <td className="border border-slate-800 px-2 py-1 text-right">{formatNumber(fp.foreigner_1y_cny)} ယွမ်</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-[#ddeaf6] text-[10.5px] font-bold text-[#0f1f36]">
                    <td className="border border-slate-800 px-2 py-1.5">စုစုပေါင်း</td>
                    <td className="border border-slate-800 px-1.5 py-1.5 text-center">{formatNumber(fp.foreigner_male_total)}</td>
                    <td className="border border-slate-800 px-1.5 py-1.5 text-center">{formatNumber(fp.foreigner_female_total)}</td>
                    <td className="border border-slate-800 px-1.5 py-1.5 text-center">{formatNumber(fp.foreigner_total)} ဦး</td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right">{formatNumber(fp.foreigner_total_mmk)} ကျပ်</td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right">{formatNumber(fp.foreigner_total_cny)} ယွမ်</td>
                  </tr>
                </tfoot>
              </table>
            </section>
          );
        })()}

        {/* OFFICIAL TOWNSHIP SIGNATURE FOOTER */}
        <footer className="print-avoid-break mt-10 grid grid-cols-3 gap-6 pt-4 text-center text-[11px] font-bold text-black">
          <div>
            <p>စာရင်းပြုစုသူ - ________________________</p>
          </div>
          <div>
            <p>စစ်ဆေးသူ - ________________________</p>
          </div>
          <div>
            <p>မြို့နယ်တာဝန်ခံ - ________________________</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
