import { buildMergedEthnicityList, normalizeEthnicityKey } from '@/lib/ethnicityUtils';
import { formatDateDDMMYYYY, formatNumber } from '@/lib/format';
import { buildOriginTownshipSummary } from '@/lib/reportsApi';
import { toMyanmarDigits } from '@/lib/numberUtils';
import type { TstSummaryRow } from '@/lib/tstExcelWorkbook';
import { formatDisplayDateDDMMYYYY, getTodayYangon } from '@/lib/yangonDate';
import type { DailyReportWithEntries } from '@/types/report';

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// TST Official Report Palette (Burmese-Only, High Contrast Light Mode)
const TBL =
  'width:100%;border-collapse:collapse;font-size:9.5px;line-height:1.68;font-variant-numeric:tabular-nums;color:#000000;';
const TH_PRIMARY =
  'border:1px solid #cbd5e0;background:#2f5597;color:#ffffff;font-weight:700;padding:5px 4px;text-align:center;line-height:1.65;overflow:visible;';
const TH_PRIMARY_L =
  'border:1px solid #cbd5e0;background:#2f5597;color:#ffffff;font-weight:700;padding:5px 6px;text-align:left;line-height:1.65;overflow:visible;';
const TH_SUB =
  'border:1px solid #cbd5e0;background:#d9e1f2;color:#1f3864;font-weight:700;padding:4px 4px;text-align:center;line-height:1.65;overflow:visible;';
const TD_C =
  'border:1px solid #cbd5e0;padding:4px 4px;text-align:center;color:#000000;line-height:1.65;overflow:visible;';
const TD_L =
  'border:1px solid #cbd5e0;padding:4px 5px;text-align:left;color:#000000;line-height:1.65;overflow:visible;';
const TD_R =
  'border:1px solid #cbd5e0;padding:4px 4px;text-align:right;color:#000000;line-height:1.65;overflow:visible;';
const TD_RB =
  'border:1px solid #cbd5e0;padding:4px 4px;text-align:right;font-weight:700;color:#1f3864;line-height:1.65;overflow:visible;';
const TD_TOT_C =
  'border-top:1px solid #1f3864;border-bottom:3px double #1f3864;border-left:1px solid #cbd5e0;border-right:1px solid #cbd5e0;padding:5px 5px;text-align:center;font-weight:700;background:#d9e1f2;color:#1f3864;line-height:1.65;overflow:visible;';
const TD_TOT_R =
  'border-top:1px solid #1f3864;border-bottom:3px double #1f3864;border-left:1px solid #cbd5e0;border-right:1px solid #cbd5e0;padding:5px 5px;text-align:right;font-weight:700;background:#d9e1f2;color:#1f3864;line-height:1.65;overflow:visible;';

const MYANMAR_PART_LETTERS = ['က', 'ခ', 'ဂ', 'ဃ', 'င', 'စ', 'ဆ', 'ဇ'];

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (items.length === 0) return [];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    out.push(items.slice(i, i + chunkSize));
  }
  return out;
}

function buildTitleBanner(
  orgTitle: string,
  periodSubtitle: string,
  sectionTitle: string,
  logoDataUri: string,
  isFirstPage: boolean
): string {
  return `
    <div style="background:#1f3864;color:#ffffff;padding:${isFirstPage ? '10px 14px' : '7px 14px'};border-radius:4px 4px 0 0;display:flex;align-items:center;justify-content:center;gap:12px;">
      ${
        isFirstPage && logoDataUri
          ? `<img src="${logoDataUri}" alt="Logo" style="width:42px;height:42px;object-fit:contain;background:#ffffff;border-radius:50%;padding:2px;flex-shrink:0;" />`
          : ''
      }
      <div style="text-align:center;">
        <div style="font-size:${isFirstPage ? '13.5px' : '12px'};font-weight:700;line-height:1.55;">${escapeHtml(orgTitle)}</div>
        <div style="font-size:10.5px;color:#d9e1f2;line-height:1.5;">${escapeHtml(periodSubtitle)}</div>
      </div>
    </div>
    <div style="background:#d9e1f2;color:#1f3864;font-size:11px;font-weight:700;padding:5px 10px;border:1px solid #cbd5e0;border-top:none;margin-bottom:8px;line-height:1.6;">
      ${escapeHtml(sectionTitle)}
    </div>
  `;
}

function wrapPageWithFooter(bodyHtml: string, pageNum: number, totalPages: number, exportDateDisplay: string): string {
  return `
    <div style="min-height:730px;display:flex;flex-direction:column;justify-content:space-between;background:#ffffff;color:#000000;">
      <div>${bodyHtml}</div>
      <div style="margin-top:12px;padding-top:6px;border-top:1px solid #cbd5e0;display:flex;justify-content:space-between;font-size:9px;color:#475569;line-height:1.5;">
        <span>စာမျက်နှာ ${toMyanmarDigits(String(pageNum))} / ${toMyanmarDigits(String(totalPages))}</span>
        <span>ထုတ်ယူသည့်ရက်စွဲ - ${escapeHtml(exportDateDisplay)} (MMT)</span>
      </div>
    </div>
  `;
}

export function buildTstPdfPages(params: {
  mode: 'hq' | 'township';
  headerOrgTitle: string;
  periodSubtitle: string;
  summaryRows: TstSummaryRow[];
  reports: DailyReportWithEntries[];
  logoDataUri: string;
  includeDetails: boolean;
}): string[] {
  const {
    mode,
    headerOrgTitle,
    periodSubtitle,
    summaryRows,
    reports,
    logoDataUri,
    includeDetails,
  } = params;

  const entityColLabel = mode === 'hq' ? 'မြို့နယ်' : 'ဆောင်ရွက်သည့်ရုံး';
  const signOfficerLabel = mode === 'hq' ? 'ရုံးချုပ်တာဝန်ခံ' : 'မြို့နယ်တာဝန်ခံ';
  const exportDateDisplay = formatDisplayDateDDMMYYYY(getTodayYangon());

  // Compute totals & active ethnicities (count > 0)
  const ethTotals: Record<string, number> = {};
  let sumHh = 0;
  let sumPopM = 0;
  let sumPopF = 0;
  let sumU16M = 0;
  let sumU16F = 0;
  let sumA1660M = 0;
  let sumA1660F = 0;
  let sumO60M = 0;
  let sumO60F = 0;
  let sumRelBud = 0;
  let sumRelChr = 0;
  let sumRelIsl = 0;
  let sumRelHin = 0;
  let sumRelAni = 0;
  let sumHhComp = 0;
  let sumHhFee = 0;
  let sumScM = 0;
  let sumScF = 0;
  let sumScFee = 0;
  let sumHhBagQty = 0;
  let sumHhBagFee = 0;
  let sumScBagQty = 0;
  let sumScBagFee = 0;

  for (const r of summaryRows) {
    sumHh += r.households;
    sumPopM += r.pop_male;
    sumPopF += r.pop_female;
    sumU16M += r.u16_male;
    sumU16F += r.u16_female;
    sumA1660M += r.a16_60_male;
    sumA1660F += r.a16_60_female;
    sumO60M += r.o60_male;
    sumO60F += r.o60_female;
    sumRelBud += r.rel_buddhist;
    sumRelChr += r.rel_christian;
    sumRelIsl += r.rel_islam;
    sumRelHin += r.rel_hindu;
    sumRelAni += r.rel_animist;
    sumHhComp += r.households_completed;
    sumHhFee += r.household_fee;
    sumScM += r.sc_male;
    sumScF += r.sc_female;
    sumScFee += r.sc_fee;
    sumHhBagQty += r.hh_bag_qty;
    sumHhBagFee += r.hh_bag_fee;
    sumScBagQty += r.sc_bag_qty;
    sumScBagFee += r.sc_bag_fee;
    for (const [rawK, v] of Object.entries(r.ethnicities || {})) {
      const k = normalizeEthnicityKey(rawK);
      const cnt = Number(v || 0);
      if (k && cnt > 0) ethTotals[k] = (ethTotals[k] || 0) + cnt;
    }
  }

  const allMergedEth = buildMergedEthnicityList(Object.keys(ethTotals));
  const activeEthnicities = allMergedEth
    .filter((k) => (ethTotals[k] || 0) > 0)
    .sort((a, b) => (ethTotals[b] || 0) - (ethTotals[a] || 0));

  const rawPages: string[] = [];
  const SUMMARY_ROWS_PER_PAGE = 18;
  const summaryChunks = summaryRows.length > 0 ? chunkArray(summaryRows, SUMMARY_ROWS_PER_PAGE) : [[]];

  // =========================================================================
  // PAGE 1: အပိုင်း (၁) အသက်အပိုင်းအခြား အချုပ်
  // =========================================================================
  summaryChunks.forEach((chunk, cIdx) => {
    const startSeq = cIdx * SUMMARY_ROWS_PER_PAGE + 1;
    const isLast = cIdx === summaryChunks.length - 1;
    const partSuffix = summaryChunks.length > 1 ? ` (${cIdx + 1}/${summaryChunks.length})` : '';

    const bodyRows =
      chunk.length === 0
        ? `<tr><td colspan="17" style="${TD_C}padding:14px;color:#475569;">ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ</td></tr>`
        : chunk
            .map((r, i) => {
              const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
              const popTot = r.pop_male + r.pop_female;
              const u16Tot = r.u16_male + r.u16_female;
              const a1660Tot = r.a16_60_male + r.a16_60_female;
              const o60Tot = r.o60_male + r.o60_female;
              return `<tr>
                <td style="${TD_C}${bg}">${startSeq + i}</td>
                <td style="${TD_C}${bg}">${escapeHtml(r.periodOrDate)}</td>
                <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(r.officeOrLabel)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.households)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.pop_male)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.pop_female)}</td>
                <td style="${TD_RB}${bg}">${formatNumber(popTot)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.u16_male)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.u16_female)}</td>
                <td style="${TD_RB}${bg}">${formatNumber(u16Tot)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.a16_60_male)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.a16_60_female)}</td>
                <td style="${TD_RB}${bg}">${formatNumber(a1660Tot)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.o60_male)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.o60_female)}</td>
                <td style="${TD_RB}${bg}">${formatNumber(o60Tot)}</td>
                <td style="${TD_L}${bg}">${escapeHtml(r.remarks || '-')}</td>
              </tr>`;
            })
            .join('');

    const totalRowHtml =
      isLast && summaryRows.length > 0
        ? `<tr>
            <td colspan="3" style="${TD_TOT_C}">စုစုပေါင်း</td>
            <td style="${TD_TOT_R}">${formatNumber(sumHh)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumPopM)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumPopF)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumPopM + sumPopF)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumU16M)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumU16F)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumU16M + sumU16F)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumA1660M)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumA1660F)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumA1660M + sumA1660F)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumO60M)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumO60F)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumO60M + sumO60F)}</td>
            <td style="${TD_TOT_C}"></td>
          </tr>`
        : '';

    rawPages.push(`
      ${buildTitleBanner(
        headerOrgTitle,
        periodSubtitle,
        `အပိုင်း (၁) — အသက်အပိုင်းအခြား အချုပ်${partSuffix}`,
        logoDataUri,
        cIdx === 0
      )}
      <table style="${TBL}">
        <thead>
          <tr>
            <th rowspan="2" style="${TH_PRIMARY}width:28px;">စဉ်</th>
            <th rowspan="2" style="${TH_PRIMARY}width:105px;">ကာလ / ရက်စွဲ</th>
            <th rowspan="2" style="${TH_PRIMARY_L}width:115px;">${escapeHtml(entityColLabel)}</th>
            <th rowspan="2" style="${TH_PRIMARY}">အထစ</th>
            <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
            <th colspan="3" style="${TH_PRIMARY}">၁၆ နှစ်အောက်</th>
            <th colspan="3" style="${TH_PRIMARY}">၁၆-၆၀ နှစ်ကြား</th>
            <th colspan="3" style="${TH_PRIMARY}">၆၀ နှစ်အထက်</th>
            <th rowspan="2" style="${TH_PRIMARY_L}width:70px;">မှတ်ချက်</th>
          </tr>
          <tr>
            <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
            <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
            <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
            <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${totalRowHtml}</tbody>
      </table>
    `);
  });

  // =========================================================================
  // PAGE 2: အပိုင်း (၂) ကိုးကွယ်သည့်ဘာသာ အချုပ်
  // =========================================================================
  summaryChunks.forEach((chunk, cIdx) => {
    const startSeq = cIdx * SUMMARY_ROWS_PER_PAGE + 1;
    const isLast = cIdx === summaryChunks.length - 1;
    const partSuffix = summaryChunks.length > 1 ? ` (${cIdx + 1}/${summaryChunks.length})` : '';

    const bodyRows =
      chunk.length === 0
        ? `<tr><td colspan="13" style="${TD_C}padding:14px;color:#475569;">ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ</td></tr>`
        : chunk
            .map((r, i) => {
              const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
              return `<tr>
                <td style="${TD_C}${bg}">${startSeq + i}</td>
                <td style="${TD_C}${bg}">${escapeHtml(r.periodOrDate)}</td>
                <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(r.officeOrLabel)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.households)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.pop_male)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.pop_female)}</td>
                <td style="${TD_RB}${bg}">${formatNumber(r.pop_male + r.pop_female)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.rel_buddhist)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.rel_christian)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.rel_islam)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.rel_hindu)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.rel_animist)}</td>
                <td style="${TD_L}${bg}">${escapeHtml(r.remarks || '-')}</td>
              </tr>`;
            })
            .join('');

    const totalRowHtml =
      isLast && summaryRows.length > 0
        ? `<tr>
            <td colspan="3" style="${TD_TOT_C}">စုစုပေါင်း</td>
            <td style="${TD_TOT_R}">${formatNumber(sumHh)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumPopM)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumPopF)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumPopM + sumPopF)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumRelBud)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumRelChr)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumRelIsl)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumRelHin)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumRelAni)}</td>
            <td style="${TD_TOT_C}"></td>
          </tr>`
        : '';

    rawPages.push(`
      ${buildTitleBanner(
        headerOrgTitle,
        periodSubtitle,
        `အပိုင်း (၂) — ကိုးကွယ်သည့်ဘာသာ အချုပ်${partSuffix}`,
        logoDataUri,
        false
      )}
      <table style="${TBL}">
        <thead>
          <tr>
            <th rowspan="2" style="${TH_PRIMARY}width:28px;">စဉ်</th>
            <th rowspan="2" style="${TH_PRIMARY}width:120px;">ကာလ / ရက်စွဲ</th>
            <th rowspan="2" style="${TH_PRIMARY_L}width:130px;">${escapeHtml(entityColLabel)}</th>
            <th rowspan="2" style="${TH_PRIMARY}">အထစ</th>
            <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
            <th colspan="5" style="${TH_PRIMARY}">ကိုးကွယ်သည့်ဘာသာ</th>
            <th rowspan="2" style="${TH_PRIMARY_L}width:90px;">မှတ်ချက်</th>
          </tr>
          <tr>
            <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
            <th style="${TH_SUB}">ဗုဒ္ဓ</th><th style="${TH_SUB}">ခရစ်ယာန်</th><th style="${TH_SUB}">အစ္စလာမ်</th><th style="${TH_SUB}">ဟိန္ဒူ</th><th style="${TH_SUB}">နတ်</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${totalRowHtml}</tbody>
      </table>
    `);
  });

  // =========================================================================
  // PAGE 3 (+ Part B if > 14 active ethnicities): အပိုင်း (၃) လူမျိုးအလိုက် အချုပ်
  // =========================================================================
  const ETH_PER_PAGE = 14;
  const ethChunks =
    activeEthnicities.length > 0 ? chunkArray(activeEthnicities, ETH_PER_PAGE) : [[]];

  ethChunks.forEach((ethSlice, ethPartIdx) => {
    const partLabel =
      ethChunks.length > 1
        ? ` — အပိုင်း (${MYANMAR_PART_LETTERS[ethPartIdx] || ethPartIdx + 1})`
        : '';

    summaryChunks.forEach((chunk, cIdx) => {
      const startSeq = cIdx * SUMMARY_ROWS_PER_PAGE + 1;
      const isLastRowChunk = cIdx === summaryChunks.length - 1;

      if (ethSlice.length === 0) {
        rawPages.push(`
          ${buildTitleBanner(
            headerOrgTitle,
            periodSubtitle,
            'အပိုင်း (၃) — လူမျိုးအလိုက် အချုပ်',
            logoDataUri,
            false
          )}
          <div style="border:1px solid #cbd5e0;padding:18px;text-align:center;font-size:10.5px;color:#475569;">
            ရွေးချယ်ထားသော ကာလအတွင်း လူမျိုးအလိုက် စာရင်းမရှိပါ။
          </div>
        `);
        return;
      }

      const bodyRows = chunk
        .map((r, i) => {
          const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
          const rowEthSum = Object.values(r.ethnicities || {}).reduce((s, v) => s + Number(v || 0), 0);
          return `<tr>
            <td style="${TD_C}${bg}">${startSeq + i}</td>
            <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(mode === 'hq' ? r.officeOrLabel : r.periodOrDate)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_male)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_female)}</td>
            <td style="${TD_RB}${bg}">${formatNumber(r.pop_male + r.pop_female)}</td>
            ${ethSlice
              .map((eth) => {
                const val = Number(r.ethnicities[eth] || 0);
                return `<td style="${TD_R}${bg}${val === 0 ? 'color:#94a3b8;text-align:center;' : ''}">${val > 0 ? formatNumber(val) : '-'}</td>`;
              })
              .join('')}
            ${ethPartIdx === ethChunks.length - 1 ? `<td style="${TD_RB}${bg}">${formatNumber(rowEthSum)}</td>` : ''}
          </tr>`;
        })
        .join('');

      const totalEthSumAll = Object.values(ethTotals).reduce((s, v) => s + Number(v || 0), 0);
      const totalRowHtml =
        isLastRowChunk && summaryRows.length > 0
          ? `<tr>
              <td colspan="2" style="${TD_TOT_C}">စုစုပေါင်း</td>
              <td style="${TD_TOT_R}">${formatNumber(sumPopM)}</td>
              <td style="${TD_TOT_R}">${formatNumber(sumPopF)}</td>
              <td style="${TD_TOT_R}">${formatNumber(sumPopM + sumPopF)}</td>
              ${ethSlice
                .map((eth) => `<td style="${TD_TOT_R}">${formatNumber(ethTotals[eth] || 0)}</td>`)
                .join('')}
              ${ethPartIdx === ethChunks.length - 1 ? `<td style="${TD_TOT_R}">${formatNumber(totalEthSumAll)}</td>` : ''}
            </tr>`
          : '';

      rawPages.push(`
        ${buildTitleBanner(
          headerOrgTitle,
          periodSubtitle,
          `အပိုင်း (၃) — လူမျိုးအလိုက် အချုပ် (အရေအတွက်ရှိသော လူမျိုး ${activeEthnicities.length} မျိုး)${partLabel}`,
          logoDataUri,
          false
        )}
        <table style="${TBL}">
          <thead>
            <tr>
              <th rowspan="2" style="${TH_PRIMARY}width:28px;">စဉ်</th>
              <th rowspan="2" style="${TH_PRIMARY_L}width:115px;">${escapeHtml(mode === 'hq' ? 'မြို့နယ်' : 'ရက်စွဲ')}</th>
              <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
              <th colspan="${ethSlice.length}" style="${TH_PRIMARY}">လူမျိုးအလိုက်</th>
              ${ethPartIdx === ethChunks.length - 1 ? `<th rowspan="2" style="${TH_PRIMARY}width:64px;">လူမျိုးပေါင်း</th>` : ''}
            </tr>
            <tr>
              <th style="${TH_SUB}">ကျား</th>
              <th style="${TH_SUB}">မ</th>
              <th style="${TH_SUB}">ပေါင်း</th>
              ${ethSlice.map((eth) => `<th style="${TH_SUB}">${escapeHtml(eth)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>${bodyRows}${totalRowHtml}</tbody>
        </table>
      `);
    });
  });

  // =========================================================================
  // PAGE 4: အပိုင်း (၄) Smart Card နှင့် ကောက်ခံရရှိငွေ အချုပ် + Signatures
  // =========================================================================
  summaryChunks.forEach((chunk, cIdx) => {
    const startSeq = cIdx * SUMMARY_ROWS_PER_PAGE + 1;
    const isLast = cIdx === summaryChunks.length - 1;
    const partSuffix = summaryChunks.length > 1 ? ` (${cIdx + 1}/${summaryChunks.length})` : '';

    const bodyRows =
      chunk.length === 0
        ? `<tr><td colspan="15" style="${TD_C}padding:14px;color:#475569;">ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ</td></tr>`
        : chunk
            .map((r, i) => {
              const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
              const scTot = r.sc_male + r.sc_female;
              const grandFee = r.household_fee + r.sc_fee + r.hh_bag_fee + r.sc_bag_fee;
              return `<tr>
                <td style="${TD_C}${bg}">${startSeq + i}</td>
                <td style="${TD_C}${bg}">${escapeHtml(r.periodOrDate)}</td>
                <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(r.officeOrLabel)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.households_completed)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.household_fee)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.sc_male)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.sc_female)}</td>
                <td style="${TD_RB}${bg}">${formatNumber(scTot)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.sc_fee)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.hh_bag_qty)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.hh_bag_fee)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.sc_bag_qty)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.sc_bag_fee)}</td>
                <td style="${TD_RB}${bg}">${formatNumber(grandFee)}</td>
                <td style="${TD_L}${bg}">${escapeHtml(r.remarks || '-')}</td>
              </tr>`;
            })
            .join('');

    const grandTotalFeeAll = sumHhFee + sumScFee + sumHhBagFee + sumScBagFee;
    const totalRowHtml =
      isLast && summaryRows.length > 0
        ? `<tr>
            <td colspan="3" style="${TD_TOT_C}">စုစုပေါင်း</td>
            <td style="${TD_TOT_R}">${formatNumber(sumHhComp)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumHhFee)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumScM)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumScF)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumScM + sumScF)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumScFee)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumHhBagQty)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumHhBagFee)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumScBagQty)}</td>
            <td style="${TD_TOT_R}">${formatNumber(sumScBagFee)}</td>
            <td style="${TD_TOT_R}">${formatNumber(grandTotalFeeAll)} ကျပ်</td>
            <td style="${TD_TOT_C}"></td>
          </tr>`
        : '';

    const signatureBlock = isLast
      ? `<div style="display:flex;justify-content:space-between;margin-top:30px;padding:8px 12px 0;font-size:10.5px;font-weight:700;color:#1f3864;">
          <div style="width:32%;text-align:center;">စာရင်းပြုစုသူ - ________________________</div>
          <div style="width:32%;text-align:center;">စစ်ဆေးသူ - ________________________</div>
          <div style="width:32%;text-align:center;">${escapeHtml(signOfficerLabel)} - ________________________</div>
        </div>`
      : '';

    rawPages.push(`
      ${buildTitleBanner(
        headerOrgTitle,
        periodSubtitle,
        `အပိုင်း (၄) — Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေ အချုပ် (ကျပ်)${partSuffix}`,
        logoDataUri,
        false
      )}
      <table style="${TBL}">
        <thead>
          <tr>
            <th rowspan="2" style="${TH_PRIMARY}width:28px;">စဉ်</th>
            <th rowspan="2" style="${TH_PRIMARY}width:100px;">ကာလ / ရက်စွဲ</th>
            <th rowspan="2" style="${TH_PRIMARY_L}width:110px;">${escapeHtml(entityColLabel)}</th>
            <th rowspan="2" style="${TH_PRIMARY}">အထစ ပြီးစီးမှု</th>
            <th rowspan="2" style="${TH_PRIMARY}">အထစ ငွေ</th>
            <th colspan="3" style="${TH_PRIMARY}">Smart Card</th>
            <th rowspan="2" style="${TH_PRIMARY}">SC ငွေ</th>
            <th rowspan="2" style="${TH_PRIMARY}">အထစအိတ်</th>
            <th rowspan="2" style="${TH_PRIMARY}">အထစအိတ်ငွေ</th>
            <th rowspan="2" style="${TH_PRIMARY}">SC အိတ်</th>
            <th rowspan="2" style="${TH_PRIMARY}">SC အိတ်ငွေ</th>
            <th rowspan="2" style="${TH_PRIMARY}width:95px;">စုစုပေါင်းငွေ (ကျပ်)</th>
            <th rowspan="2" style="${TH_PRIMARY_L}width:65px;">မှတ်ချက်</th>
          </tr>
          <tr>
            <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${totalRowHtml}</tbody>
      </table>
      ${signatureBlock}
    `);
  });

  // =========================================================================
  // PAGE 5: အပိုင်း (၅) နေရပ်မြို့နယ်အလိုက် စုပေါင်းစာရင်း (only if entries exist)
  // =========================================================================
  const originRows = buildOriginTownshipSummary(reports);
  if (originRows.length > 0) {
    const originChunks = chunkArray(originRows, SUMMARY_ROWS_PER_PAGE);
    const oTot = originRows.reduce(
      (acc, r) => ({
        hh: acc.hh + r.households,
        pm: acc.pm + r.pop_male,
        pf: acc.pf + r.pop_female,
        pt: acc.pt + r.pop_total,
        u16: acc.u16 + r.u16_male + r.u16_female,
        a1660: acc.a1660 + r.a16_60_male + r.a16_60_female,
        o60: acc.o60 + r.o60_male + r.o60_female,
        bud: acc.bud + r.rel_buddhist,
        chr: acc.chr + r.rel_christian,
        isl: acc.isl + r.rel_islam,
        hin: acc.hin + r.rel_hindu,
        ani: acc.ani + r.rel_animist,
      }),
      { hh: 0, pm: 0, pf: 0, pt: 0, u16: 0, a1660: 0, o60: 0, bud: 0, chr: 0, isl: 0, hin: 0, ani: 0 }
    );

    originChunks.forEach((chunk, cIdx) => {
      const startSeq = cIdx * SUMMARY_ROWS_PER_PAGE + 1;
      const isLast = cIdx === originChunks.length - 1;
      const partSuffix = originChunks.length > 1 ? ` (${cIdx + 1}/${originChunks.length})` : '';

      const bodyRows = chunk
        .map((r, i) => {
          const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
          return `<tr>
            <td style="${TD_C}${bg}">${startSeq + i}</td>
            <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(r.entry_township)}</td>
            <td style="${TD_L}${bg}">${escapeHtml(r.reporting_offices.map((o) => o.replace(/မြို့နယ်$/, '')).join('၊ '))}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.households)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_male)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_female)}</td>
            <td style="${TD_RB}${bg}">${formatNumber(r.pop_total)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.u16_male + r.u16_female)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.a16_60_male + r.a16_60_female)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.o60_male + r.o60_female)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.rel_buddhist)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.rel_christian)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.rel_islam)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.rel_hindu)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.rel_animist)}</td>
          </tr>`;
        })
        .join('');

      const totalRowHtml = isLast
        ? `<tr>
            <td colspan="3" style="${TD_TOT_C}">စုစုပေါင်း (${originRows.length} မြို့နယ်)</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.hh)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.pm)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.pf)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.pt)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.u16)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.a1660)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.o60)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.bud)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.chr)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.isl)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.hin)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.ani)}</td>
          </tr>`
        : '';

      rawPages.push(`
        ${buildTitleBanner(
          headerOrgTitle,
          periodSubtitle,
          `အပိုင်း (၅) — နေရပ်မြို့နယ်အလိုက် စုပေါင်းစာရင်း (${originRows.length} မြို့နယ်)${partSuffix}`,
          logoDataUri,
          false
        )}
        <table style="${TBL}">
          <thead>
            <tr>
              <th rowspan="2" style="${TH_PRIMARY}width:28px;">စဉ်</th>
              <th rowspan="2" style="${TH_PRIMARY_L}width:120px;">နေရပ်မြို့နယ်</th>
              <th rowspan="2" style="${TH_PRIMARY_L}width:140px;">ဆောင်ရွက်ခဲ့သည့်ရုံးများ</th>
              <th rowspan="2" style="${TH_PRIMARY}">အထစ</th>
              <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
              <th colspan="3" style="${TH_PRIMARY}">အသက်အပိုင်းအခြား</th>
              <th colspan="5" style="${TH_PRIMARY}">ကိုးကွယ်သည့်ဘာသာ</th>
            </tr>
            <tr>
              <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
              <th style="${TH_SUB}">၁၆ အောက်</th><th style="${TH_SUB}">၁၆-၆၀</th><th style="${TH_SUB}">၆၀ အထက်</th>
              <th style="${TH_SUB}">ဗုဒ္ဓ</th><th style="${TH_SUB}">ခရစ်</th><th style="${TH_SUB}">အစ္စ</th><th style="${TH_SUB}">ဟိန္ဒူ</th><th style="${TH_SUB}">နတ်</th>
            </tr>
          </thead>
          <tbody>${bodyRows}${totalRowHtml}</tbody>
        </table>
      `);
    });
  }

  // =========================================================================
  // PAGES 6+: အပိုင်း (၆) ရပ်ကွက်/အုပ်စု/ကျေးရွာအလိုက် အသေးစိတ်စာရင်း (Full PDF only)
  // =========================================================================
  if (includeDetails) {
    const flatDetails: Array<{
      reportDate: string;
      office: string;
      originTownship: string;
      location: string;
      households: number;
      popMale: number;
      popFemale: number;
      popTotal: number;
      u16: number;
      a1660: number;
      o60: number;
      relText: string;
      ethText: string;
      remarks: string;
    }> = [];

    const sortedReports = [...reports].sort(
      (a, b) =>
        a.report_date.localeCompare(b.report_date) ||
        a.township_name.localeCompare(b.township_name)
    );

    for (const rep of sortedReports) {
      for (const e of rep.population_entries) {
        const subLoc = [e.ward, e.village_tract, e.village]
          .map((s) => (s || '').trim())
          .filter(Boolean)
          .join(' / ');
        const relParts = [
          e.rel_buddhist ? `ဗုဒ္ဓ ${toMyanmarDigits(String(e.rel_buddhist))}` : '',
          e.rel_christian ? `ခရစ် ${toMyanmarDigits(String(e.rel_christian))}` : '',
          e.rel_islam ? `အစ္စ ${toMyanmarDigits(String(e.rel_islam))}` : '',
          e.rel_hindu ? `ဟိန္ဒူ ${toMyanmarDigits(String(e.rel_hindu))}` : '',
          e.rel_animist ? `နတ် ${toMyanmarDigits(String(e.rel_animist))}` : '',
        ].filter(Boolean);

        const ethParts = Object.entries(e.ethnicities || {})
          .filter(([, v]) => Number(v) > 0)
          .sort((a, b) => Number(b[1]) - Number(a[1]))
          .map(([k, v]) => `${k} ${toMyanmarDigits(String(v))}`);

        flatDetails.push({
          reportDate: formatDateDDMMYYYY(rep.report_date),
          office: rep.township_name.replace(/မြို့နယ်$/, ''),
          originTownship: (e.entry_township || '').trim() || rep.township_name,
          location: subLoc || '-',
          households: Number(e.households || 0),
          popMale: Number(e.pop_male || 0),
          popFemale: Number(e.pop_female || 0),
          popTotal: Number(e.pop_male || 0) + Number(e.pop_female || 0),
          u16: Number(e.u16_male || 0) + Number(e.u16_female || 0),
          a1660: Number(e.a16_60_male || 0) + Number(e.a16_60_female || 0),
          o60: Number(e.o60_male || 0) + Number(e.o60_female || 0),
          relText: relParts.join('၊ ') || '-',
          ethText: ethParts.join('၊ ') || '-',
          remarks: e.remarks || '-',
        });
      }
    }

    const DETAIL_ROWS_PER_PAGE = 18;
    const detailChunks =
      flatDetails.length > 0 ? chunkArray(flatDetails, DETAIL_ROWS_PER_PAGE) : [[]];

    detailChunks.forEach((chunk, cIdx) => {
      const startSeq = cIdx * DETAIL_ROWS_PER_PAGE + 1;
      const partSuffix = detailChunks.length > 1 ? ` (${cIdx + 1}/${detailChunks.length})` : '';

      const bodyRows =
        chunk.length === 0
          ? `<tr><td colspan="13" style="${TD_C}padding:14px;color:#475569;">ရွေးချယ်ထားသော ကာလအတွင်း ရပ်ကွက်/ကျေးရွာ အသေးစိတ်စာရင်း မရှိပါ</td></tr>`
          : chunk
              .map((d, i) => {
                const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
                return `<tr>
                  <td style="${TD_C}${bg}">${startSeq + i}</td>
                  <td style="${TD_C}${bg}">${escapeHtml(d.reportDate)}</td>
                  <td style="${TD_L}${bg}">${escapeHtml(d.office)}</td>
                  <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(d.originTownship)}</td>
                  <td style="${TD_L}${bg}">${escapeHtml(d.location)}</td>
                  <td style="${TD_R}${bg}">${formatNumber(d.households)}</td>
                  <td style="${TD_R}${bg}">${formatNumber(d.popMale)}</td>
                  <td style="${TD_R}${bg}">${formatNumber(d.popFemale)}</td>
                  <td style="${TD_RB}${bg}">${formatNumber(d.popTotal)}</td>
                  <td style="${TD_C}${bg}">${formatNumber(d.u16)} / ${formatNumber(d.a1660)} / ${formatNumber(d.o60)}</td>
                  <td style="${TD_L}${bg}font-size:8.5px;">${escapeHtml(d.relText)}</td>
                  <td style="${TD_L}${bg}font-size:8.5px;">${escapeHtml(d.ethText)}</td>
                  <td style="${TD_L}${bg}font-size:8.5px;">${escapeHtml(d.remarks)}</td>
                </tr>`;
              })
              .join('');

      rawPages.push(`
        ${buildTitleBanner(
          headerOrgTitle,
          periodSubtitle,
          `အပိုင်း (၆) — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် အသေးစိတ်စာရင်း (စုစုပေါင်း ${flatDetails.length} ကြောင်း)${partSuffix}`,
          logoDataUri,
          false
        )}
        <table style="${TBL}font-size:9px;">
          <thead>
            <tr>
              <th style="${TH_PRIMARY}width:24px;">စဉ်</th>
              <th style="${TH_PRIMARY}width:64px;">ရက်စွဲ</th>
              <th style="${TH_PRIMARY_L}width:64px;">ရုံး</th>
              <th style="${TH_PRIMARY_L}width:95px;">နေရပ်မြို့နယ်</th>
              <th style="${TH_PRIMARY_L}width:125px;">ရပ်ကွက် / အုပ်စု / ကျေးရွာ</th>
              <th style="${TH_PRIMARY}width:38px;">အထစ</th>
              <th style="${TH_PRIMARY}width:36px;">ကျား</th>
              <th style="${TH_PRIMARY}width:36px;">မ</th>
              <th style="${TH_PRIMARY}width:42px;">ပေါင်း</th>
              <th style="${TH_PRIMARY}width:84px;">၁၆အောက် / ၁၆-၆၀ / ၆၀+</th>
              <th style="${TH_PRIMARY_L}width:125px;">ဘာသာ</th>
              <th style="${TH_PRIMARY_L}width:165px;">လူမျိုးအသေးစိတ်</th>
              <th style="${TH_PRIMARY_L}width:56px;">မှတ်ချက်</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      `);
    });
  }

  const totalPages = rawPages.length;
  return rawPages.map((pageBody, idx) =>
    wrapPageWithFooter(pageBody, idx + 1, totalPages, exportDateDisplay)
  );
}
