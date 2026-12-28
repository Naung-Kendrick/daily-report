import { buildMergedEthnicityList, normalizeEthnicityKey } from '@/lib/ethnicityUtils';
import { formatDateDDMMYYYY, formatNumber } from '@/lib/format';
import { toMyanmarDigits } from '@/lib/numberUtils';
import {
  buildOriginRowsDetailed,
  flattenDailyLogRows,
  type TstSummaryRow,
} from '@/lib/tstExcelWorkbook';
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

const SAFE_IMAGE_DATA_URI_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function isSafeImageDataUri(uri: string): boolean {
  return Boolean(uri) && SAFE_IMAGE_DATA_URI_RE.test(uri);
}

// TST Official Report Palette (Burmese-Only, High Contrast Light Mode, Systematic Center Alignment)
const TBL =
  'width:100%;border-collapse:collapse;font-size:9.5px;line-height:1.68;font-variant-numeric:tabular-nums;color:#000000;';
const TBL_COMPACT =
  'width:100%;border-collapse:collapse;font-size:8.6px;line-height:1.62;font-variant-numeric:tabular-nums;color:#000000;';
const TH_PRIMARY =
  'border:1px solid #cbd5e0;background:#2f5597;color:#ffffff;font-weight:700;padding:5px 4px;text-align:center;line-height:1.62;overflow:visible;';
const TH_PRIMARY_L =
  'border:1px solid #cbd5e0;background:#2f5597;color:#ffffff;font-weight:700;padding:5px 5px;text-align:center;line-height:1.62;overflow:visible;';
const TH_SUB =
  'border:1px solid #cbd5e0;background:#d9e1f2;color:#1f3864;font-weight:700;padding:4px 3px;text-align:center;line-height:1.6;overflow:visible;';
const TD_C =
  'border:1px solid #cbd5e0;padding:4px 3px;text-align:center;color:#000000;line-height:1.62;overflow:visible;';
const TD_L =
  'border:1px solid #cbd5e0;padding:4px 5px;text-align:left;color:#000000;line-height:1.62;overflow:visible;';
const TD_R =
  'border:1px solid #cbd5e0;padding:4px 3px;text-align:center;color:#000000;line-height:1.62;overflow:visible;';
const TD_RB =
  'border:1px solid #cbd5e0;padding:4px 3px;text-align:center;font-weight:700;color:#1f3864;line-height:1.62;overflow:visible;';
const TD_TOT_C =
  'border-top:1px solid #1f3864;border-bottom:3px double #1f3864;border-left:1px solid #cbd5e0;border-right:1px solid #cbd5e0;padding:5px 4px;text-align:center;font-weight:700;background:#d9e1f2;color:#1f3864;line-height:1.62;overflow:visible;';
const TD_TOT_R =
  'border-top:1px solid #1f3864;border-bottom:3px double #1f3864;border-left:1px solid #cbd5e0;border-right:1px solid #cbd5e0;padding:5px 4px;text-align:center;font-weight:700;background:#d9e1f2;color:#1f3864;line-height:1.62;overflow:visible;';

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
        isFirstPage && isSafeImageDataUri(logoDataUri)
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

function wrapPageWithFooter(
  bodyHtml: string,
  pageNum: number,
  totalPages: number,
  exportDateDisplay: string
): string {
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
  const showOfficeColInLog = mode === 'hq';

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
  let sumF6mM = 0;
  let sumF6mF = 0;
  let sumF6mMmk = 0;
  let sumF6mCny = 0;
  let sumF1yM = 0;
  let sumF1yF = 0;
  let sumF1yMmk = 0;
  let sumF1yCny = 0;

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
    sumF6mM += Number(r.foreigner_6m_male || 0);
    sumF6mF += Number(r.foreigner_6m_female || 0);
    sumF6mMmk += Number(r.foreigner_6m_mmk || 0);
    sumF6mCny += Number(r.foreigner_6m_cny || 0);
    sumF1yM += Number(r.foreigner_1y_male || 0);
    sumF1yF += Number(r.foreigner_1y_female || 0);
    sumF1yMmk += Number(r.foreigner_1y_mmk || 0);
    sumF1yCny += Number(r.foreigner_1y_cny || 0);
    for (const [rawK, v] of Object.entries(r.ethnicities || {})) {
      const k = normalizeEthnicityKey(rawK);
      const cnt = Number(v || 0);
      if (k && cnt > 0) ethTotals[k] = (ethTotals[k] || 0) + cnt;
    }
  }

  // Also ensure any ethnicities present in reports are captured
  for (const rep of reports) {
    for (const e of rep.population_entries) {
      for (const [rawK, v] of Object.entries(e.ethnicities || {})) {
        const k = normalizeEthnicityKey(rawK);
        const cnt = Number(v || 0);
        if (k && cnt > 0 && !(k in ethTotals)) {
          ethTotals[k] = cnt;
        }
      }
    }
  }

  // Master list + custom order for active ethnicities
  const allMergedEth = buildMergedEthnicityList(Object.keys(ethTotals));
  const activeEthnicitiesMasterOrder = allMergedEth.filter((k) => (ethTotals[k] || 0) > 0);
  // Part 3 summary sorted by count DESC for quick executive readability
  const activeEthnicitiesByCount = [...activeEthnicitiesMasterOrder].sort(
    (a, b) => (ethTotals[b] || 0) - (ethTotals[a] || 0)
  );

  const rawPages: string[] = [];
  const SUMMARY_ROWS_PER_PAGE = 18;
  const DETAIL_ROWS_PER_PAGE = 18;
  const summaryChunks = summaryRows.length > 0 ? chunkArray(summaryRows, SUMMARY_ROWS_PER_PAGE) : [[]];

  // =========================================================================
  // PART 1: အပိုင်း (၁) အသက်အပိုင်းအခြား အချုပ်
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
                <td style="${r.remarks ? TD_L : TD_C}${bg}">${escapeHtml(r.remarks || '-')}</td>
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
  // PART 2: အပိုင်း (၂) ကိုးကွယ်သည့်ဘာသာ အချုပ်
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
                <td style="${r.remarks ? TD_L : TD_C}${bg}">${escapeHtml(r.remarks || '-')}</td>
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
  // PART 3: အပိုင်း (၃) လူမျိုးအလိုက် အချုပ် (Active Only, auto-split at 14)
  // =========================================================================
  const ETH_PER_PAGE_PART3 = 14;
  const ethChunks3 =
    activeEthnicitiesByCount.length > 0
      ? chunkArray(activeEthnicitiesByCount, ETH_PER_PAGE_PART3)
      : [[]];

  ethChunks3.forEach((ethSlice, ethPartIdx) => {
    const partLabel =
      ethChunks3.length > 1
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
          const rowEthSum = Object.values(r.ethnicities || {}).reduce(
            (s, v) => s + Number(v || 0),
            0
          );
          return `<tr>
            <td style="${TD_C}${bg}">${startSeq + i}</td>
            <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(mode === 'hq' ? r.officeOrLabel : r.periodOrDate)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_male)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_female)}</td>
            <td style="${TD_RB}${bg}">${formatNumber(r.pop_male + r.pop_female)}</td>
            ${ethSlice
              .map((eth) => {
                const val = Number(r.ethnicities[eth] || 0);
                return `<td style="${TD_R}${bg}${val === 0 ? 'color:#94a3b8;' : ''}">${val > 0 ? formatNumber(val) : '-'}</td>`;
              })
              .join('')}
            ${ethPartIdx === ethChunks3.length - 1 ? `<td style="${TD_RB}${bg}">${formatNumber(rowEthSum)}</td>` : ''}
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
              ${ethPartIdx === ethChunks3.length - 1 ? `<td style="${TD_TOT_R}">${formatNumber(totalEthSumAll)}</td>` : ''}
            </tr>`
          : '';

      rawPages.push(`
        ${buildTitleBanner(
          headerOrgTitle,
          periodSubtitle,
          `အပိုင်း (၃) — လူမျိုးအလိုက် အချုပ် (အရေအတွက်ရှိသော လူမျိုး ${activeEthnicitiesByCount.length} မျိုး)${partLabel}`,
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
              ${ethPartIdx === ethChunks3.length - 1 ? `<th rowspan="2" style="${TH_PRIMARY}width:64px;">လူမျိုးပေါင်း</th>` : ''}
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
  // PART 4: အပိုင်း (၄) Smart Card နှင့် ကောက်ခံရရှိငွေ အချုပ် + Signatures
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
                <td style="${r.remarks ? TD_L : TD_C}${bg}">${escapeHtml(r.remarks || '-')}</td>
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

    const sumF6mTot = sumF6mM + sumF6mF;
    const sumF1yTot = sumF1yM + sumF1yF;
    const sumFAll = sumF6mTot + sumF1yTot;
    const sumFMmkAll = sumF6mMmk + sumF1yMmk;
    const sumFCnyAll = sumF6mCny + sumF1yCny;
    const hasForeignerData = sumFAll > 0 || sumFMmkAll > 0 || sumFCnyAll > 0;
    const inlineForeignerOnPart4 = hasForeignerData && chunk.length <= 10;

    const foreignerSummaryHtml = `
      <div style="margin-top:12px;">
        <div style="background:#d9e1f2;color:#1f3864;font-size:10.5px;font-weight:700;padding:4px 10px;border:1px solid #cbd5e0;margin-bottom:6px;line-height:1.55;">
          နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (၆ လ / ၁ နှစ် — ကျပ် နှင့် ယွမ်)
        </div>
        <table style="${TBL}width:78%;">
          <thead>
            <tr>
              <th style="${TH_PRIMARY_L}">သက်တမ်းအမျိုးအစား</th>
              <th style="${TH_PRIMARY}width:68px;">ကျား</th>
              <th style="${TH_PRIMARY}width:68px;">မ</th>
              <th style="${TH_PRIMARY}width:76px;">ပေါင်း</th>
              <th style="${TH_PRIMARY}width:140px;">ကောက်ခံရရှိငွေ (ကျပ်)</th>
              <th style="${TH_PRIMARY}width:140px;">ကောက်ခံရရှိငွေ (ယွမ်)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="${TD_L}font-weight:700;">၆ လသက်တမ်း</td>
              <td style="${TD_R}">${formatNumber(sumF6mM)}</td>
              <td style="${TD_R}">${formatNumber(sumF6mF)}</td>
              <td style="${TD_RB}">${formatNumber(sumF6mTot)}</td>
              <td style="${TD_R}">${formatNumber(sumF6mMmk)} ကျပ်</td>
              <td style="${TD_R}">${formatNumber(sumF6mCny)} ယွမ်</td>
            </tr>
            <tr style="background:#f7f9fc;">
              <td style="${TD_L}font-weight:700;">၁ နှစ်သက်တမ်း</td>
              <td style="${TD_R}">${formatNumber(sumF1yM)}</td>
              <td style="${TD_R}">${formatNumber(sumF1yF)}</td>
              <td style="${TD_RB}">${formatNumber(sumF1yTot)}</td>
              <td style="${TD_R}">${formatNumber(sumF1yMmk)} ကျပ်</td>
              <td style="${TD_R}">${formatNumber(sumF1yCny)} ယွမ်</td>
            </tr>
            <tr>
              <td style="${TD_TOT_C}">စုစုပေါင်း</td>
              <td style="${TD_TOT_R}">${formatNumber(sumF6mM + sumF1yM)}</td>
              <td style="${TD_TOT_R}">${formatNumber(sumF6mF + sumF1yF)}</td>
              <td style="${TD_TOT_R}">${formatNumber(sumFAll)} ဦး</td>
              <td style="${TD_TOT_R}">${formatNumber(sumFMmkAll)} ကျပ်</td>
              <td style="${TD_TOT_R}">${formatNumber(sumFCnyAll)} ယွမ်</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    const signatureBlock = isLast
      ? `<div style="display:flex;justify-content:space-between;margin-top:26px;padding:8px 12px 0;font-size:10.5px;font-weight:700;color:#1f3864;">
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
      ${isLast && inlineForeignerOnPart4 ? foreignerSummaryHtml : ''}
      ${isLast && (!hasForeignerData || inlineForeignerOnPart4) ? signatureBlock : ''}
    `);

    if (isLast && hasForeignerData && !inlineForeignerOnPart4) {
      rawPages.push(`
        ${buildTitleBanner(
          headerOrgTitle,
          periodSubtitle,
          'အပိုင်း (၄-ခ) — နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (၆ လ / ၁ နှစ် — ကျပ် နှင့် ယွမ်)',
          logoDataUri,
          false
        )}
        ${foreignerSummaryHtml}
        ${signatureBlock}
      `);
    }
  });

  // =========================================================================
  // PART 5: နေရပ်မြို့နယ်အလိုက် — SPLIT INTO 5(က) Age / 5(ခ) Religion / 5(ဂ) Ethnicity
  // Rendered only when originRows.length > 0 so 0-entry days stay compact at 4 pages
  // =========================================================================
  const originRows = buildOriginRowsDetailed(reports);
  if (originRows.length > 0) {
    const originChunks = chunkArray(originRows, SUMMARY_ROWS_PER_PAGE);
    const oTot = originRows.reduce(
      (acc, r) => ({
        hh: acc.hh + r.households,
        pm: acc.pm + r.pop_male,
        pf: acc.pf + r.pop_female,
        u16m: acc.u16m + r.u16_male,
        u16f: acc.u16f + r.u16_female,
        a1660m: acc.a1660m + r.a16_60_male,
        a1660f: acc.a1660f + r.a16_60_female,
        o60m: acc.o60m + r.o60_male,
        o60f: acc.o60f + r.o60_female,
        bud: acc.bud + r.rel_buddhist,
        chr: acc.chr + r.rel_christian,
        isl: acc.isl + r.rel_islam,
        hin: acc.hin + r.rel_hindu,
        ani: acc.ani + r.rel_animist,
      }),
      {
        hh: 0,
        pm: 0,
        pf: 0,
        u16m: 0,
        u16f: 0,
        a1660m: 0,
        a1660f: 0,
        o60m: 0,
        o60f: 0,
        bud: 0,
        chr: 0,
        isl: 0,
        hin: 0,
        ani: 0,
      }
    );

    const originEthTotals: Record<string, number> = {};
    for (const r of originRows) {
      for (const [k, v] of Object.entries(r.ethnicities)) {
        if (v > 0) originEthTotals[k] = (originEthTotals[k] || 0) + v;
      }
    }
    const originActiveEthnicities = activeEthnicitiesMasterOrder.filter(
      (k) => (originEthTotals[k] || 0) > 0
    );

    // --- PART 5 (က): Origin Township — Age Groups (full M/F/Total) ---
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
            <td style="${TD_L}${bg}font-size:8.5px;">${escapeHtml(r.reporting_offices.map((o) => o.replace(/မြို့နယ်$/, '')).join('၊ '))}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.households)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_male)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_female)}</td>
            <td style="${TD_RB}${bg}">${formatNumber(r.pop_male + r.pop_female)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.u16_male)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.u16_female)}</td>
            <td style="${TD_RB}${bg}">${formatNumber(r.u16_male + r.u16_female)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.a16_60_male)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.a16_60_female)}</td>
            <td style="${TD_RB}${bg}">${formatNumber(r.a16_60_male + r.a16_60_female)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.o60_male)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.o60_female)}</td>
            <td style="${TD_RB}${bg}">${formatNumber(r.o60_male + r.o60_female)}</td>
          </tr>`;
        })
        .join('');

      const totalRowHtml = isLast
        ? `<tr>
            <td colspan="3" style="${TD_TOT_C}">စုစုပေါင်း (${originRows.length} မြို့နယ်)</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.hh)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.pm)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.pf)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.pm + oTot.pf)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.u16m)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.u16f)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.u16m + oTot.u16f)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.a1660m)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.a1660f)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.a1660m + oTot.a1660f)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.o60m)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.o60f)}</td>
            <td style="${TD_TOT_R}">${formatNumber(oTot.o60m + oTot.o60f)}</td>
          </tr>`
        : '';

      rawPages.push(`
        ${buildTitleBanner(
          headerOrgTitle,
          periodSubtitle,
          `အပိုင်း ၅ (က) — နေရပ်မြို့နယ်အလိုက် အသက်အပိုင်းအခြား (${originRows.length} မြို့နယ်)${partSuffix}`,
          logoDataUri,
          false
        )}
        <table style="${TBL}">
          <thead>
            <tr>
              <th rowspan="2" style="${TH_PRIMARY}width:28px;">စဉ်</th>
              <th rowspan="2" style="${TH_PRIMARY_L}width:118px;">နေရပ်မြို့နယ်</th>
              <th rowspan="2" style="${TH_PRIMARY_L}width:130px;">ဆောင်ရွက်ခဲ့သည့်ရုံးများ</th>
              <th rowspan="2" style="${TH_PRIMARY}">အထစ</th>
              <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
              <th colspan="3" style="${TH_PRIMARY}">၁၆ နှစ်အောက်</th>
              <th colspan="3" style="${TH_PRIMARY}">၁၆-၆၀ နှစ်ကြား</th>
              <th colspan="3" style="${TH_PRIMARY}">၆၀ နှစ်အထက်</th>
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

    // --- PART 5 (ခ): Origin Township — Religions ---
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
            <td style="${TD_L}${bg}font-size:8.8px;">${escapeHtml(r.reporting_offices.map((o) => o.replace(/မြို့နယ်$/, '')).join('၊ '))}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.households)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_male)}</td>
            <td style="${TD_R}${bg}">${formatNumber(r.pop_female)}</td>
            <td style="${TD_RB}${bg}">${formatNumber(r.pop_male + r.pop_female)}</td>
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
            <td style="${TD_TOT_R}">${formatNumber(oTot.pm + oTot.pf)}</td>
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
          `အပိုင်း ၅ (ခ) — နေရပ်မြို့နယ်အလိုက် ကိုးကွယ်သည့်ဘာသာ (${originRows.length} မြို့နယ်)${partSuffix}`,
          logoDataUri,
          false
        )}
        <table style="${TBL}">
          <thead>
            <tr>
              <th rowspan="2" style="${TH_PRIMARY}width:28px;">စဉ်</th>
              <th rowspan="2" style="${TH_PRIMARY_L}width:130px;">နေရပ်မြို့နယ်</th>
              <th rowspan="2" style="${TH_PRIMARY_L}width:160px;">ဆောင်ရွက်ခဲ့သည့်ရုံးများ</th>
              <th rowspan="2" style="${TH_PRIMARY}">အထစ</th>
              <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
              <th colspan="5" style="${TH_PRIMARY}">ကိုးကွယ်သည့်ဘာသာ</th>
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

    // --- PART 5 (ဂ): Origin Township — Active Ethnicities (auto-split at 12 cols/page) ---
    if (originActiveEthnicities.length > 0) {
      const ORIGIN_ETH_PER_PAGE = 12;
      const originEthChunks = chunkArray(originActiveEthnicities, ORIGIN_ETH_PER_PAGE);
      const totalOriginEthAll = Object.values(originEthTotals).reduce((s, v) => s + v, 0);

      originEthChunks.forEach((ethSlice, ethPartIdx) => {
        const isLastEthSplit = ethPartIdx === originEthChunks.length - 1;
        const splitLabel =
          originEthChunks.length > 1
            ? `အပိုင်း ၅ (ဂ-${toMyanmarDigits(String(ethPartIdx + 1))})`
            : 'အပိုင်း ၅ (ဂ)';

        originChunks.forEach((chunk, cIdx) => {
          const startSeq = cIdx * SUMMARY_ROWS_PER_PAGE + 1;
          const isLastRowChunk = cIdx === originChunks.length - 1;
          const rowSuffix = originChunks.length > 1 ? ` (${cIdx + 1}/${originChunks.length})` : '';

          const bodyRows = chunk
            .map((r, i) => {
              const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
              const rowEthSum = Object.values(r.ethnicities).reduce((s, v) => s + v, 0);
              return `<tr>
                <td style="${TD_C}${bg}">${startSeq + i}</td>
                <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(r.entry_township)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.pop_male)}</td>
                <td style="${TD_R}${bg}">${formatNumber(r.pop_female)}</td>
                <td style="${TD_RB}${bg}">${formatNumber(r.pop_male + r.pop_female)}</td>
                ${ethSlice
                  .map((eth) => {
                    const val = Number(r.ethnicities[eth] || 0);
                    return `<td style="${TD_R}${bg}${val === 0 ? 'color:#94a3b8;' : ''}">${val > 0 ? formatNumber(val) : '-'}</td>`;
                  })
                  .join('')}
                ${isLastEthSplit ? `<td style="${TD_RB}${bg}">${formatNumber(rowEthSum)}</td>` : ''}
              </tr>`;
            })
            .join('');

          const totalRowHtml = isLastRowChunk
            ? `<tr>
                <td colspan="2" style="${TD_TOT_C}">စုစုပေါင်း (${originRows.length} မြို့နယ်)</td>
                <td style="${TD_TOT_R}">${formatNumber(oTot.pm)}</td>
                <td style="${TD_TOT_R}">${formatNumber(oTot.pf)}</td>
                <td style="${TD_TOT_R}">${formatNumber(oTot.pm + oTot.pf)}</td>
                ${ethSlice
                  .map(
                    (eth) =>
                      `<td style="${TD_TOT_R}">${formatNumber(originEthTotals[eth] || 0)}</td>`
                  )
                  .join('')}
                ${isLastEthSplit ? `<td style="${TD_TOT_R}">${formatNumber(totalOriginEthAll)}</td>` : ''}
              </tr>`
            : '';

          rawPages.push(`
            ${buildTitleBanner(
              headerOrgTitle,
              periodSubtitle,
              `${splitLabel} — နေရပ်မြို့နယ်အလိုက် လူမျိုးစာရင်း (လူမျိုး ${originActiveEthnicities.length} မျိုး)${rowSuffix}`,
              logoDataUri,
              false
            )}
            <table style="${TBL}">
              <thead>
                <tr>
                  <th rowspan="2" style="${TH_PRIMARY}width:28px;">စဉ်</th>
                  <th rowspan="2" style="${TH_PRIMARY_L}width:120px;">နေရပ်မြို့နယ်</th>
                  <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
                  <th colspan="${ethSlice.length}" style="${TH_PRIMARY}">လူမျိုးအလိုက်</th>
                  ${isLastEthSplit ? `<th rowspan="2" style="${TH_PRIMARY}width:64px;">လူမျိုးပေါင်း</th>` : ''}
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
    }
  }

  // =========================================================================
  // PART 6: ရပ်ကွက်/အုပ်စု/ကျေးရွာအလိုက် နေ့စဉ်မှတ်တမ်း — SPLIT INTO 6(က) / 6(ခ) / 6(ဂ)
  // Rendered ONLY when includeDetails === true (Full PDF)
  // =========================================================================
  if (includeDetails) {
    const dailyLogRows = flattenDailyLogRows(reports);

    if (dailyLogRows.length === 0) {
      rawPages.push(`
        ${buildTitleBanner(
          headerOrgTitle,
          periodSubtitle,
          'အပိုင်း (၆) — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် အသေးစိတ်မှတ်တမ်း',
          logoDataUri,
          false
        )}
        <div style="border:1px solid #cbd5e0;padding:18px;text-align:center;font-size:10.5px;color:#475569;">
          ရွေးချယ်ထားသော ကာလအတွင်း ရပ်ကွက်/ကျေးရွာ အသေးစိတ်စာရင်း မရှိပါ။
        </div>
      `);
    } else {
      const logChunks = chunkArray(dailyLogRows, DETAIL_ROWS_PER_PAGE);
      const logPrefixColSpan = showOfficeColInLog ? 7 : 6;

      const dTot = dailyLogRows.reduce(
        (acc, r) => ({
          hh: acc.hh + r.households,
          pm: acc.pm + r.pop_male,
          pf: acc.pf + r.pop_female,
          u16m: acc.u16m + r.u16_male,
          u16f: acc.u16f + r.u16_female,
          a1660m: acc.a1660m + r.a16_60_male,
          a1660f: acc.a1660f + r.a16_60_female,
          o60m: acc.o60m + r.o60_male,
          o60f: acc.o60f + r.o60_female,
          bud: acc.bud + r.rel_buddhist,
          chr: acc.chr + r.rel_christian,
          isl: acc.isl + r.rel_islam,
          hin: acc.hin + r.rel_hindu,
          ani: acc.ani + r.rel_animist,
        }),
        {
          hh: 0,
          pm: 0,
          pf: 0,
          u16m: 0,
          u16f: 0,
          a1660m: 0,
          a1660f: 0,
          o60m: 0,
          o60f: 0,
          bud: 0,
          chr: 0,
          isl: 0,
          hin: 0,
          ani: 0,
        }
      );

      const logEthTotals: Record<string, number> = {};
      for (const r of dailyLogRows) {
        for (const [k, v] of Object.entries(r.ethnicities)) {
          if (v > 0) logEthTotals[k] = (logEthTotals[k] || 0) + v;
        }
      }
      const logActiveEthnicities = activeEthnicitiesMasterOrder.filter(
        (k) => (logEthTotals[k] || 0) > 0
      );

      const renderPrefixHeader = () => `
        <th rowspan="2" style="${TH_PRIMARY}width:24px;">စဉ်</th>
        <th rowspan="2" style="${TH_PRIMARY}width:58px;">ရက်စွဲ</th>
        ${showOfficeColInLog ? `<th rowspan="2" style="${TH_PRIMARY_L}width:64px;">ရုံး</th>` : ''}
        <th rowspan="2" style="${TH_PRIMARY_L}width:84px;">နေရပ်မြို့နယ်</th>
        <th rowspan="2" style="${TH_PRIMARY_L}width:70px;">ရပ်ကွက်</th>
        <th rowspan="2" style="${TH_PRIMARY_L}width:70px;">အုပ်စု</th>
        <th rowspan="2" style="${TH_PRIMARY_L}width:72px;">ကျေးရွာ</th>
      `;

      const renderPrefixCells = (
        seqNum: number,
        d: (typeof dailyLogRows)[number],
        bg: string
      ) => `
        <td style="${TD_C}${bg}">${seqNum}</td>
        <td style="${TD_C}${bg}">${escapeHtml(formatDateDDMMYYYY(d.report_date))}</td>
        ${
          showOfficeColInLog
            ? `<td style="${TD_L}${bg}">${escapeHtml(d.reporting_office.replace(/မြို့နယ်$/, ''))}</td>`
            : ''
        }
        <td style="${TD_L}${bg}font-weight:700;">${escapeHtml(d.entry_township)}</td>
        <td style="${d.ward ? TD_L : TD_C}${bg}">${escapeHtml(d.ward || '-')}</td>
        <td style="${d.village_tract ? TD_L : TD_C}${bg}">${escapeHtml(d.village_tract || '-')}</td>
        <td style="${d.village ? TD_L : TD_C}${bg}">${escapeHtml(d.village || '-')}</td>
      `;

      // --- PART 6 (က): Village Daily Log — Age Groups ---
      logChunks.forEach((chunk, cIdx) => {
        const startSeq = cIdx * DETAIL_ROWS_PER_PAGE + 1;
        const isLast = cIdx === logChunks.length - 1;
        const partSuffix = logChunks.length > 1 ? ` (${cIdx + 1}/${logChunks.length})` : '';

        const bodyRows = chunk
          .map((d, i) => {
            const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
            return `<tr>
              ${renderPrefixCells(startSeq + i, d, bg)}
              <td style="${TD_R}${bg}">${formatNumber(d.households)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.pop_male)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.pop_female)}</td>
              <td style="${TD_RB}${bg}">${formatNumber(d.pop_male + d.pop_female)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.u16_male)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.u16_female)}</td>
              <td style="${TD_RB}${bg}">${formatNumber(d.u16_male + d.u16_female)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.a16_60_male)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.a16_60_female)}</td>
              <td style="${TD_RB}${bg}">${formatNumber(d.a16_60_male + d.a16_60_female)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.o60_male)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.o60_female)}</td>
              <td style="${TD_RB}${bg}">${formatNumber(d.o60_male + d.o60_female)}</td>
            </tr>`;
          })
          .join('');

        const totalRowHtml = isLast
          ? `<tr>
              <td colspan="${logPrefixColSpan}" style="${TD_TOT_C}">စုစုပေါင်း (${dailyLogRows.length} ကြောင်း)</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.hh)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.pm)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.pf)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.pm + dTot.pf)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.u16m)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.u16f)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.u16m + dTot.u16f)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.a1660m)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.a1660f)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.a1660m + dTot.a1660f)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.o60m)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.o60f)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.o60m + dTot.o60f)}</td>
            </tr>`
          : '';

        rawPages.push(`
          ${buildTitleBanner(
            headerOrgTitle,
            periodSubtitle,
            `အပိုင်း ၆ (က) — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် အသက်အပိုင်းအခြား (${dailyLogRows.length} ကြောင်း)${partSuffix}`,
            logoDataUri,
            false
          )}
          <table style="${TBL_COMPACT}">
            <thead>
              <tr>
                ${renderPrefixHeader()}
                <th rowspan="2" style="${TH_PRIMARY}">အထစ</th>
                <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
                <th colspan="3" style="${TH_PRIMARY}">၁၆ နှစ်အောက်</th>
                <th colspan="3" style="${TH_PRIMARY}">၁၆-၆၀ နှစ်ကြား</th>
                <th colspan="3" style="${TH_PRIMARY}">၆၀ နှစ်အထက်</th>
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

      // --- PART 6 (ခ): Village Daily Log — Religions ---
      logChunks.forEach((chunk, cIdx) => {
        const startSeq = cIdx * DETAIL_ROWS_PER_PAGE + 1;
        const isLast = cIdx === logChunks.length - 1;
        const partSuffix = logChunks.length > 1 ? ` (${cIdx + 1}/${logChunks.length})` : '';

        const bodyRows = chunk
          .map((d, i) => {
            const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
            return `<tr>
              ${renderPrefixCells(startSeq + i, d, bg)}
              <td style="${TD_R}${bg}">${formatNumber(d.households)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.pop_male)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.pop_female)}</td>
              <td style="${TD_RB}${bg}">${formatNumber(d.pop_male + d.pop_female)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.rel_buddhist)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.rel_christian)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.rel_islam)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.rel_hindu)}</td>
              <td style="${TD_R}${bg}">${formatNumber(d.rel_animist)}</td>
              <td style="${d.remarks ? TD_L : TD_C}${bg}">${escapeHtml(d.remarks || '-')}</td>
            </tr>`;
          })
          .join('');

        const totalRowHtml = isLast
          ? `<tr>
              <td colspan="${logPrefixColSpan}" style="${TD_TOT_C}">စုစုပေါင်း (${dailyLogRows.length} ကြောင်း)</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.hh)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.pm)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.pf)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.pm + dTot.pf)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.bud)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.chr)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.isl)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.hin)}</td>
              <td style="${TD_TOT_R}">${formatNumber(dTot.ani)}</td>
              <td style="${TD_TOT_C}"></td>
            </tr>`
          : '';

        rawPages.push(`
          ${buildTitleBanner(
            headerOrgTitle,
            periodSubtitle,
            `အပိုင်း ၆ (ခ) — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် ကိုးကွယ်သည့်ဘာသာ (${dailyLogRows.length} ကြောင်း)${partSuffix}`,
            logoDataUri,
            false
          )}
          <table style="${TBL_COMPACT}">
            <thead>
              <tr>
                ${renderPrefixHeader()}
                <th rowspan="2" style="${TH_PRIMARY}">အထစ</th>
                <th colspan="3" style="${TH_PRIMARY}">လူဦးရေပေါင်း</th>
                <th colspan="5" style="${TH_PRIMARY}">ကိုးကွယ်သည့်ဘာသာ</th>
                <th rowspan="2" style="${TH_PRIMARY_L}width:60px;">မှတ်ချက်</th>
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

      // --- PART 6 (ဂ): Village Daily Log — Active Ethnicities (auto-split at 10 cols/page) ---
      if (logActiveEthnicities.length > 0) {
        const LOG_ETH_PER_PAGE = 10;
        const logEthChunks = chunkArray(logActiveEthnicities, LOG_ETH_PER_PAGE);
        const totalLogEthAll = Object.values(logEthTotals).reduce((s, v) => s + v, 0);

        logEthChunks.forEach((ethSlice, ethPartIdx) => {
          const isLastEthSplit = ethPartIdx === logEthChunks.length - 1;
          const splitLabel =
            logEthChunks.length > 1
              ? `အပိုင်း ၆ (ဂ-${toMyanmarDigits(String(ethPartIdx + 1))})`
              : 'အပိုင်း ၆ (ဂ)';

          logChunks.forEach((chunk, cIdx) => {
            const startSeq = cIdx * DETAIL_ROWS_PER_PAGE + 1;
            const isLastRowChunk = cIdx === logChunks.length - 1;
            const rowSuffix = logChunks.length > 1 ? ` (${cIdx + 1}/${logChunks.length})` : '';

            const bodyRows = chunk
              .map((d, i) => {
                const bg = i % 2 === 1 ? 'background:#f7f9fc;' : 'background:#ffffff;';
                const rowEthSum = Object.values(d.ethnicities).reduce((s, v) => s + v, 0);
                return `<tr>
                  ${renderPrefixCells(startSeq + i, d, bg)}
                  <td style="${TD_RB}${bg}">${formatNumber(d.pop_male + d.pop_female)}</td>
                  ${ethSlice
                    .map((eth) => {
                      const val = Number(d.ethnicities[eth] || 0);
                      return `<td style="${TD_R}${bg}${val === 0 ? 'color:#94a3b8;' : ''}">${val > 0 ? formatNumber(val) : '-'}</td>`;
                    })
                    .join('')}
                  ${isLastEthSplit ? `<td style="${TD_RB}${bg}">${formatNumber(rowEthSum)}</td>` : ''}
                </tr>`;
              })
              .join('');

            const totalRowHtml = isLastRowChunk
              ? `<tr>
                  <td colspan="${logPrefixColSpan}" style="${TD_TOT_C}">စုစုပေါင်း (${dailyLogRows.length} ကြောင်း)</td>
                  <td style="${TD_TOT_R}">${formatNumber(dTot.pm + dTot.pf)}</td>
                  ${ethSlice
                    .map(
                      (eth) =>
                        `<td style="${TD_TOT_R}">${formatNumber(logEthTotals[eth] || 0)}</td>`
                    )
                    .join('')}
                  ${isLastEthSplit ? `<td style="${TD_TOT_R}">${formatNumber(totalLogEthAll)}</td>` : ''}
                </tr>`
              : '';

            rawPages.push(`
              ${buildTitleBanner(
                headerOrgTitle,
                periodSubtitle,
                `${splitLabel} — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် လူမျိုးစာရင်း (လူမျိုး ${logActiveEthnicities.length} မျိုး)${rowSuffix}`,
                logoDataUri,
                false
              )}
              <table style="${TBL_COMPACT}">
                <thead>
                  <tr>
                    ${renderPrefixHeader()}
                    <th rowspan="2" style="${TH_PRIMARY}width:44px;">လူဦးရေ ပေါင်း</th>
                    <th colspan="${ethSlice.length}" style="${TH_PRIMARY}">လူမျိုးအလိုက်</th>
                    ${isLastEthSplit ? `<th rowspan="2" style="${TH_PRIMARY}width:52px;">လူမျိုးပေါင်း</th>` : ''}
                  </tr>
                  <tr>
                    ${ethSlice.map((eth) => `<th style="${TH_SUB}">${escapeHtml(eth)}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>${bodyRows}${totalRowHtml}</tbody>
              </table>
            `);
          });
        });
      }
    }
  }

  const totalPages = rawPages.length;
  return rawPages.map((pageBody, idx) =>
    wrapPageWithFooter(pageBody, idx + 1, totalPages, exportDateDisplay)
  );
}
