import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  ALL_MASTER_ETHNICITIES,
  DEPARTMENT_NAME_MM,
  OFFICIAL_TOWNSHIPS,
  STATUS_LABELS,
} from '@/constants/reportData';
import { buildHqConsolidation } from '@/lib/consolidation';
import {
  buildHqPeriodFilename,
  buildTownshipPeriodFilename,
  buildTownshipReportFilename,
  type TownshipPeriodType,
} from '@/lib/fileNaming';
import { formatDateDDMMYYYY, formatNumber } from '@/lib/format';
import { buildOriginTownshipSummary } from '@/lib/reportsApi';
import { computeTownshipPeriodAnalytics } from '@/lib/townshipDashboardStats';
import {
  calculateSection3Fees,
  sumEthnicities,
  sumPopulationEntries,
} from '@/lib/validation';
import type {
  DailyReport,
  DailyReportWithEntries,
  HqOriginTownshipRow,
  HqPeriodType,
  PopulationEntry,
} from '@/types/report';

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FONT_STACK = "'Pyidaungsu', 'Noto Sans Myanmar', 'Myanmar Text', sans-serif";
const TBL_STYLE =
  'width:100%;border-collapse:collapse;font-size:9.5px;line-height:1.7;font-variant-numeric:tabular-nums;color:#000000;';
const TH_NAVY =
  'border:1px solid #1e293b;background:#1b365d;color:#ffffff;font-weight:700;padding:5px 4px;text-align:center;line-height:1.65;overflow:visible;';
const TH_NAVY_L =
  'border:1px solid #1e293b;background:#1b365d;color:#ffffff;font-weight:700;padding:5px 5px;text-align:left;line-height:1.65;overflow:visible;';
const TH_NAVY_R =
  'border:1px solid #1e293b;background:#1b365d;color:#ffffff;font-weight:700;padding:5px 5px;text-align:right;line-height:1.65;overflow:visible;';
const TH_SUB =
  'border:1px solid #1e293b;background:#ebf3fa;color:#0f1f36;font-weight:700;padding:4px 4px;text-align:center;line-height:1.65;overflow:visible;';
const TH_SUB_R =
  'border:1px solid #1e293b;background:#ebf3fa;color:#0f1f36;font-weight:700;padding:4px 5px;text-align:right;line-height:1.65;overflow:visible;';
const TD_C =
  'border:1px solid #334155;padding:4px 4px;text-align:center;color:#000000;line-height:1.68;overflow:visible;';
const TD_L =
  'border:1px solid #334155;padding:4px 5px;text-align:left;color:#000000;line-height:1.68;overflow:visible;';
const TD_R =
  'border:1px solid #334155;padding:4px 4px;text-align:right;color:#000000;line-height:1.68;overflow:visible;';
const TD_RB =
  'border:1px solid #334155;padding:4px 4px;text-align:right;font-weight:700;color:#000000;background:#f8fafc;line-height:1.68;overflow:visible;';
const TD_TOT_C =
  'border:1px solid #1e293b;padding:5px 5px;text-align:center;font-weight:700;background:#ddeaf6;color:#0f1f36;line-height:1.68;overflow:visible;';
const TD_TOT_R =
  'border:1px solid #1e293b;padding:5px 5px;text-align:right;font-weight:700;background:#ddeaf6;color:#0f1f36;line-height:1.68;overflow:visible;';
const SEC_TITLE =
  'margin:12px 0 6px;font-size:11px;font-weight:700;color:#1b365d;line-height:1.7;overflow:visible;';

let cachedLocalFontEmbedCss: string | null = null;
let cachedLogoDataUri: string | null = null;

async function getOfficialLogoDataUri(): Promise<string> {
  if (cachedLogoDataUri !== null) return cachedLogoDataUri;
  try {
    const res = await fetch('/fonts/IDTL_logo.png', { cache: 'force-cache' });
    if (!res.ok) {
      cachedLogoDataUri = '';
      return '';
    }
    const buf = await res.arrayBuffer();
    cachedLogoDataUri = `data:image/png;base64,${arrayBufferToBase64(buf)}`;
    return cachedLogoDataUri;
  } catch {
    cachedLogoDataUri = '';
    return '';
  }
}

function buildOfficialHeaderHtml(line1: string, line2: string, logoDataUri: string): string {
  const logoImg = logoDataUri
    ? `<img src="${logoDataUri}" alt="IDTL Logo" style="width:46px;height:46px;object-fit:contain;flex-shrink:0;" />`
    : '';
  return `
    <div style="display:flex;align-items:center;justify-content:center;gap:12px;border-bottom:2px solid #1b365d;padding-bottom:8px;margin-bottom:10px;">
      ${logoImg}
      <div style="text-align:center;">
        <div style="font-size:14.5px;font-weight:700;color:#1b365d;line-height:1.65;">
          ${escapeHtml(line1)}
        </div>
        <div style="margin-top:2px;font-size:12px;font-weight:700;color:#0f172a;line-height:1.65;">
          ${escapeHtml(line2)}
        </div>
      </div>
    </div>
  `;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Loads Myanmar fonts cleanly and waits two animation frames so Myanmar script
 * shaping (stacked vowels, medials, asat marks) settles before DOM capture.
 */
export async function waitForMyanmarFonts(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    await Promise.allSettled([
      document.fonts.load('400 14px "Pyidaungsu"'),
      document.fonts.load('700 14px "Pyidaungsu"'),
      document.fonts.load('400 14px "Noto Sans Myanmar"'),
      document.fonts.load('700 14px "Noto Sans Myanmar"'),
    ]);
    await document.fonts.ready;
  }
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))
  );
}

/**
 * Fetches any self-hosted font binaries present in /fonts/ and encodes them as
 * base64 @font-face rules for html-to-image's fontEmbedCSS so PDFs render with
 * crisp Myanmar glyphs even on devices without local Myanmar fonts installed.
 */
async function buildLocalFontEmbedCss(): Promise<string> {
  if (cachedLocalFontEmbedCss !== null) {
    return cachedLocalFontEmbedCss;
  }

  const candidates: Array<{
    family: string;
    weight: number;
    urls: Array<{ url: string; mime: string; format: string }>;
  }> = [
    {
      family: 'Pyidaungsu',
      weight: 400,
      urls: [
        { url: '/fonts/Pyidaungsu.ttf', mime: 'font/ttf', format: 'truetype' },
        { url: '/fonts/Pyidaungsu-Regular.woff2', mime: 'font/woff2', format: 'woff2' },
        { url: '/fonts/Pyidaungsu-Regular.ttf', mime: 'font/ttf', format: 'truetype' },
      ],
    },
    {
      family: 'Pyidaungsu',
      weight: 700,
      urls: [
        { url: '/fonts/Pyidaungsu-Bold.ttf', mime: 'font/ttf', format: 'truetype' },
        { url: '/fonts/Pyidaungsu-Bold.woff2', mime: 'font/woff2', format: 'woff2' },
      ],
    },
    {
      family: 'Noto Sans Myanmar',
      weight: 400,
      urls: [
        { url: '/fonts/NotoSansMyanmar-Regular.woff2', mime: 'font/woff2', format: 'woff2' },
        { url: '/fonts/NotoSansMyanmar-Regular.ttf', mime: 'font/ttf', format: 'truetype' },
      ],
    },
    {
      family: 'Noto Sans Myanmar',
      weight: 700,
      urls: [
        { url: '/fonts/NotoSansMyanmar-Bold.woff2', mime: 'font/woff2', format: 'woff2' },
        { url: '/fonts/NotoSansMyanmar-Bold.ttf', mime: 'font/ttf', format: 'truetype' },
      ],
    },
  ];

  const rules: string[] = [];

  for (const item of candidates) {
    for (const candidate of item.urls) {
      try {
        const res = await fetch(candidate.url, { cache: 'force-cache' });
        if (!res.ok) continue;
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('text/html')) continue;
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 1024) continue;
        const b64 = arrayBufferToBase64(buf);
        rules.push(
          `@font-face{font-family:'${item.family}';font-weight:${item.weight};font-style:normal;src:url('data:${candidate.mime};base64,${b64}') format('${candidate.format}');}`
        );
        break;
      } catch (err) {
        console.warn(`[pdfExport] Could not embed local font ${candidate.url}:`, err);
      }
    }
  }

  cachedLocalFontEmbedCss = rules.join('\n');
  if (!cachedLocalFontEmbedCss) {
    console.info(
      '[pdfExport] No self-hosted fonts found in /public/fonts/. Using browser/system Myanmar fonts.'
    );
  }
  return cachedLocalFontEmbedCss;
}

/**
 * Renders an inline-styled Burmese Unicode HTML report onto an inner static node
 * inside an off-screen host container (so html-to-image never copies negative offsets
 * into the SVG foreignObject!), waits for Myanmar fonts, embeds local @font-face
 * data URIs when present, captures at 2.5x DPI, and writes to A4 Landscape PDF.
 */
async function renderHtmlToA4LandscapePdf(innerHtml: string, filename: string): Promise<void> {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '1122px';
  host.style.overflow = 'visible';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-9999';

  const captureRoot = document.createElement('div');
  captureRoot.style.position = 'static';
  captureRoot.style.margin = '0';
  captureRoot.style.width = '1122px';
  captureRoot.style.backgroundColor = '#ffffff';
  captureRoot.style.color = '#000000';
  captureRoot.style.padding = '20px 24px';
  captureRoot.style.boxSizing = 'border-box';
  captureRoot.style.fontFamily = FONT_STACK;
  captureRoot.style.fontSize = '10px';
  captureRoot.style.lineHeight = '1.68';
  captureRoot.innerHTML = innerHtml;

  host.appendChild(captureRoot);
  document.body.appendChild(host);

  try {
    const [fontEmbedCSS] = await Promise.all([buildLocalFontEmbedCss(), waitForMyanmarFonts()]);

    const width = 1122;
    const height = Math.max(captureRoot.scrollHeight, captureRoot.offsetHeight, 400);

    const dataUrl = await toPng(captureRoot, {
      width,
      height,
      pixelRatio: 2.5,
      backgroundColor: '#ffffff',
      fontEmbedCSS: fontEmbedCSS || undefined,
      skipFonts: !fontEmbedCSS,
      cacheBust: true,
    });

    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (err) => reject(err);
      img.src = dataUrl;
    });

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidth = 297;
    const pageHeight = 210;
    const margin = 8;
    const contentWidth = pageWidth - margin * 2;
    const contentHeight = pageHeight - margin * 2;

    const imgWidthMm = contentWidth;
    const imgHeightMm = (img.height * imgWidthMm) / img.width;

    if (imgHeightMm <= contentHeight) {
      pdf.addImage(dataUrl, 'PNG', margin, margin, imgWidthMm, imgHeightMm, undefined, 'FAST');
    } else {
      const pxPerMm = img.width / imgWidthMm;
      const pageHeightPx = Math.floor(contentHeight * pxPerMm);
      let offsetY = 0;
      let pageIndex = 0;

      while (offsetY < img.height) {
        const sliceHeightPx = Math.min(pageHeightPx, img.height - offsetY);
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = sliceHeightPx;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(
            img,
            0,
            offsetY,
            img.width,
            sliceHeightPx,
            0,
            0,
            img.width,
            sliceHeightPx
          );
        }
        const sliceDataUrl = canvas.toDataURL('image/png');
        const sliceHeightMm = sliceHeightPx / pxPerMm;

        if (pageIndex > 0) pdf.addPage('a4', 'landscape');
        pdf.addImage(
          sliceDataUrl,
          'PNG',
          margin,
          margin,
          imgWidthMm,
          sliceHeightMm,
          undefined,
          'FAST'
        );

        offsetY += sliceHeightPx;
        pageIndex++;
      }
    }

    pdf.save(filename);
  } finally {
    document.body.removeChild(host);
  }
}

export async function exportTownshipReportPdf(
  report: DailyReport,
  entries: PopulationEntry[]
): Promise<void> {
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

  const s1Rows = entries
    .map((row, idx) => {
      const popTotal = row.pop_male + row.pop_female;
      return `<tr>
        <td style="${TD_C}">${idx + 1}</td>
        <td style="${TD_L}font-weight:700;">${escapeHtml((row.entry_township || '').trim() || report.township_name)}</td>
        <td style="${TD_L}">${escapeHtml(row.ward)}</td>
        <td style="${TD_L}">${escapeHtml(row.village_tract)}</td>
        <td style="${TD_L}">${escapeHtml(row.village)}</td>
        <td style="${TD_R}">${formatNumber(row.households)}</td>
        <td style="${TD_R}">${formatNumber(row.pop_male)}</td>
        <td style="${TD_R}">${formatNumber(row.pop_female)}</td>
        <td style="${TD_RB}">${formatNumber(popTotal)}</td>
        <td style="${TD_R}">${formatNumber(row.u16_male)}</td>
        <td style="${TD_R}">${formatNumber(row.u16_female)}</td>
        <td style="${TD_RB}">${formatNumber(row.u16_male + row.u16_female)}</td>
        <td style="${TD_R}">${formatNumber(row.a16_60_male)}</td>
        <td style="${TD_R}">${formatNumber(row.a16_60_female)}</td>
        <td style="${TD_RB}">${formatNumber(row.a16_60_male + row.a16_60_female)}</td>
        <td style="${TD_R}">${formatNumber(row.o60_male)}</td>
        <td style="${TD_R}">${formatNumber(row.o60_female)}</td>
        <td style="${TD_RB}">${formatNumber(row.o60_male + row.o60_female)}</td>
        <td style="${TD_R}">${formatNumber(row.rel_buddhist)}</td>
        <td style="${TD_R}">${formatNumber(row.rel_christian)}</td>
        <td style="${TD_R}">${formatNumber(row.rel_islam)}</td>
        <td style="${TD_R}">${formatNumber(row.rel_hindu)}</td>
        <td style="${TD_R}">${formatNumber(row.rel_animist)}</td>
        <td style="${TD_L}">${escapeHtml(row.remarks)}</td>
      </tr>`;
    })
    .join('');

  const s2Html =
    activeEthnicities.length === 0
      ? '<p style="font-size:10px;color:#475569;">လူမျိုးစာရင်း မရှိပါ။</p>'
      : `<table style="${TBL_STYLE}">
          <thead>
            <tr>
              <th style="${TH_NAVY}width:28px;">စဉ်</th>
              <th style="${TH_NAVY_L}">မြို့နယ်</th>
              <th style="${TH_NAVY_L}">ရပ်ကွက် / အုပ်စု / ကျေးရွာ</th>
              ${activeEthnicities.map((eth) => `<th style="${TH_SUB}">${escapeHtml(eth)}</th>`).join('')}
              <th style="${TH_NAVY_R}">လူမျိုးပေါင်း</th>
            </tr>
          </thead>
          <tbody>
            ${entries
              .map(
                (row, idx) => `<tr>
                <td style="${TD_C}">${idx + 1}</td>
                <td style="${TD_L}font-weight:700;">${escapeHtml((row.entry_township || '').trim() || report.township_name)}</td>
                <td style="${TD_L}">${escapeHtml([row.ward, row.village_tract, row.village].filter(Boolean).join(' / ') || '-')}</td>
                ${activeEthnicities
                  .map(
                    (eth) => `<td style="${TD_R}">${formatNumber(row.ethnicities?.[eth] || 0)}</td>`
                  )
                  .join('')}
                <td style="${TD_RB}">${formatNumber(sumEthnicities(row.ethnicities))}</td>
              </tr>`
              )
              .join('')}
            <tr>
              <td colspan="3" style="${TD_TOT_C}">စုစုပေါင်း (Total)</td>
              ${activeEthnicities
                .map(
                  (eth) =>
                    `<td style="${TD_TOT_R}">${formatNumber(totals.ethnicities[eth] || 0)}</td>`
                )
                .join('')}
              <td style="${TD_TOT_R}">${formatNumber(sumEthnicities(totals.ethnicities))}</td>
            </tr>
          </tbody>
        </table>`;

  const s1SectionHtml =
    entries.length === 0
      ? '<p style="border:1px solid #94a3b8;background:#f8fafc;padding:6px 8px;font-size:10px;color:#334155;">ယနေ့ အိမ်ထောင်စုလူဦးရေစာရင်း မရှိပါ</p>'
      : `<table style="${TBL_STYLE}">
      <thead>
        <tr>
          <th rowspan="2" style="${TH_NAVY}">စဉ်</th>
          <th rowspan="2" style="${TH_NAVY_L}">မြို့နယ်</th>
          <th rowspan="2" style="${TH_NAVY_L}">ရပ်ကွက်</th>
          <th rowspan="2" style="${TH_NAVY_L}">အုပ်စု</th>
          <th rowspan="2" style="${TH_NAVY_L}">ကျေးရွာ</th>
          <th rowspan="2" style="${TH_NAVY}">အထစ</th>
          <th colspan="3" style="${TH_NAVY}">လူဦးရေပေါင်း</th>
          <th colspan="3" style="${TH_NAVY}">၁၆ နှစ်အောက်</th>
          <th colspan="3" style="${TH_NAVY}">၁၆-၆၀ နှစ်ကြား</th>
          <th colspan="3" style="${TH_NAVY}">၆၀ နှစ်အထက်</th>
          <th colspan="5" style="${TH_NAVY}">ကိုးကွယ်သည့်ဘာသာ</th>
          <th rowspan="2" style="${TH_NAVY_L}">မှတ်ချက်</th>
        </tr>
        <tr>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ဗုဒ္ဓ</th><th style="${TH_SUB}">ခရစ်</th><th style="${TH_SUB}">အစ္စ</th><th style="${TH_SUB}">ဟိန္ဒူ</th><th style="${TH_SUB}">နတ်</th>
        </tr>
      </thead>
      <tbody>
        ${s1Rows}
        <tr>
          <td colspan="5" style="${TD_TOT_C}">စုစုပေါင်း (Total)</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.households)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.pop_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.pop_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.pop_total)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.u16_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.u16_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.u16_male + totals.u16_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.a16_60_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.a16_60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.a16_60_male + totals.a16_60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.o60_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.o60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.o60_male + totals.o60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.rel_buddhist)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.rel_christian)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.rel_islam)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.rel_hindu)}</td>
          <td style="${TD_TOT_R}">${formatNumber(totals.rel_animist)}</td>
          <td style="${TD_TOT_C}"></td>
        </tr>
      </tbody>
    </table>`;

  const logoDataUri = await getOfficialLogoDataUri();
  const html = `
    ${buildOfficialHeaderHtml(
      `${DEPARTMENT_NAME_MM} (${report.township_name})`,
      `${formatDateDDMMYYYY(report.report_date)} ရက်နေ့ ဆောင်ရွက်ပြီးစီးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း တင်ပြခြင်း`,
      logoDataUri
    )}

    <div style="${SEC_TITLE}">၁။ ရပ်ကွက်/ကျေးရွာအလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာစာရင်း</div>
    ${s1SectionHtml}

    <div style="${SEC_TITLE}">၂။ လူမျိုးအလိုက် စာရင်း (အရေအတွက်ရှိသော လူမျိုး ${activeEthnicities.length} မျိုး)</div>
    ${s2Html}

    <div style="${SEC_TITLE}">၃။ Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (ကျပ်)</div>
    <table style="${TBL_STYLE}width:74%;">
      <thead>
        <tr>
          <th style="${TH_NAVY}width:28px;">စဉ်</th>
          <th style="${TH_NAVY_L}">အကြောင်းအရာ</th>
          <th style="${TH_NAVY_R}width:58px;">ကျား</th>
          <th style="${TH_NAVY_R}width:58px;">မ</th>
          <th style="${TH_NAVY_R}width:78px;">အရေအတွက်</th>
          <th style="${TH_NAVY_R}width:90px;">နှုန်းထား (ကျပ်)</th>
          <th style="${TH_NAVY_R}width:118px;">ကောက်ခံရရှိငွေ (ကျပ်)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="${TD_C}">၁</td>
          <td style="${TD_L}">အိမ်ထောင်စုလူဦးရေစာရင်း (အထစ)</td>
          <td style="${TD_C}">-</td><td style="${TD_C}">-</td>
          <td style="${TD_RB}">${formatNumber(fees.households_completed)}</td>
          <td style="${TD_R}">${formatNumber(fees.rate_hh)}</td>
          <td style="${TD_RB}">${formatNumber(fees.household_fee)}</td>
        </tr>
        <tr>
          <td style="${TD_C}">၂</td>
          <td style="${TD_L}">Smart Card ထုတ်ပေးမှု</td>
          <td style="${TD_R}">${formatNumber(fees.sc_male)}</td>
          <td style="${TD_R}">${formatNumber(fees.sc_female)}</td>
          <td style="${TD_RB}">${formatNumber(fees.sc_total)}</td>
          <td style="${TD_R}">${formatNumber(fees.rate_sc)}</td>
          <td style="${TD_RB}">${formatNumber(fees.sc_fee)}</td>
        </tr>
        <tr>
          <td style="${TD_C}">၃</td>
          <td style="${TD_L}">အိမ်ထောင်စုစာရင်း ထည့်အိတ်</td>
          <td style="${TD_C}">-</td><td style="${TD_C}">-</td>
          <td style="${TD_RB}">${formatNumber(fees.hh_bag_qty)}</td>
          <td style="${TD_R}">${formatNumber(fees.rate_hh_bag)}</td>
          <td style="${TD_RB}">${formatNumber(fees.hh_bag_fee)}</td>
        </tr>
        <tr>
          <td style="${TD_C}">၄</td>
          <td style="${TD_L}">Smart Card ထည့်အိတ်</td>
          <td style="${TD_C}">-</td><td style="${TD_C}">-</td>
          <td style="${TD_RB}">${formatNumber(fees.sc_bag_qty)}</td>
          <td style="${TD_R}">${formatNumber(fees.rate_sc_bag)}</td>
          <td style="${TD_RB}">${formatNumber(fees.sc_bag_fee)}</td>
        </tr>
        <tr>
          <td colspan="6" style="${TD_TOT_R}">စုစုပေါင်း ကောက်ခံရရှိငွေ (Grand Total Fee)</td>
          <td style="${TD_TOT_R}">${formatNumber(fees.grand_total_fee)} ကျပ်</td>
        </tr>
      </tbody>
    </table>
    ${report.remarks ? `<div style="margin-top:6px;font-size:10px;"><strong>မှတ်ချက် - </strong>${escapeHtml(report.remarks)}</div>` : ''}

    <div style="display:flex;justify-content:space-between;margin-top:32px;padding-top:10px;font-size:11px;font-weight:700;color:#000000;">
      <div style="width:32%;text-align:center;">စာရင်းပြုစုသူ - ________________________</div>
      <div style="width:32%;text-align:center;">စစ်ဆေးသူ - ________________________</div>
      <div style="width:32%;text-align:center;">မြို့နယ်တာဝန်ခံ - ________________________</div>
    </div>
  `;

  const filename = buildTownshipReportFilename(
    report.report_date,
    report.township_slug || report.township_name,
    'pdf'
  );
  await renderHtmlToA4LandscapePdf(html, filename);
}

export async function exportHqConsolidatedPdf(params: {
  dateLabel: string;
  fromDate: string;
  toDate: string;
  periodType?: HqPeriodType;
  reports: DailyReportWithEntries[];
  viewMode?: 'office' | 'origin';
  originRows?: HqOriginTownshipRow[];
}): Promise<void> {
  const {
    dateLabel,
    fromDate,
    toDate,
    periodType = 'custom',
    reports,
    viewMode = 'office',
    originRows: providedOriginRows,
  } = params;
  const consolidation = buildHqConsolidation(reports);
  const { townshipRows, grandTotals, nonZeroEthnicities } = consolidation;
  const originRows = providedOriginRows || buildOriginTownshipSummary(reports);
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

  const t1Rows = townshipRows
    .map(
      (tr, idx) => `<tr>
      <td style="${TD_C}">${idx + 1}</td>
      <td style="${TD_L}font-weight:700;">${escapeHtml(tr.township_name)}</td>
      <td style="${TD_C}">${escapeHtml(STATUS_LABELS[tr.latest_status].mm)}</td>
      <td style="${TD_R}">${formatNumber(tr.households)}</td>
      <td style="${TD_R}">${formatNumber(tr.pop_male)}</td>
      <td style="${TD_R}">${formatNumber(tr.pop_female)}</td>
      <td style="${TD_RB}">${formatNumber(tr.pop_total)}</td>
      <td style="${TD_R}">${formatNumber(tr.u16_male)}</td>
      <td style="${TD_R}">${formatNumber(tr.u16_female)}</td>
      <td style="${TD_RB}">${formatNumber(tr.u16_male + tr.u16_female)}</td>
      <td style="${TD_R}">${formatNumber(tr.a16_60_male)}</td>
      <td style="${TD_R}">${formatNumber(tr.a16_60_female)}</td>
      <td style="${TD_RB}">${formatNumber(tr.a16_60_male + tr.a16_60_female)}</td>
      <td style="${TD_R}">${formatNumber(tr.o60_male)}</td>
      <td style="${TD_R}">${formatNumber(tr.o60_female)}</td>
      <td style="${TD_RB}">${formatNumber(tr.o60_male + tr.o60_female)}</td>
      <td style="${TD_R}">${formatNumber(tr.rel_buddhist)}</td>
      <td style="${TD_R}">${formatNumber(tr.rel_christian)}</td>
      <td style="${TD_R}">${formatNumber(tr.rel_islam)}</td>
      <td style="${TD_R}">${formatNumber(tr.rel_hindu)}</td>
      <td style="${TD_R}">${formatNumber(tr.rel_animist)}</td>
      <td style="${TD_C}font-weight:700;">${tr.report_count === 0 ? '-' : tr.isValid ? 'OK' : 'စစ်ဆေးရန်'}</td>
    </tr>`
    )
    .join('');

  const t2Rows = townshipRows
    .map(
      (tr, idx) => `<tr>
      <td style="${TD_C}">${idx + 1}</td>
      <td style="${TD_L}font-weight:700;">${escapeHtml(tr.township_name)}</td>
      <td style="${TD_R}">${formatNumber(tr.households_completed)}</td>
      <td style="${TD_R}">${formatNumber(tr.household_fee)}</td>
      <td style="${TD_R}">${formatNumber(tr.sc_male)}</td>
      <td style="${TD_R}">${formatNumber(tr.sc_female)}</td>
      <td style="${TD_RB}">${formatNumber(tr.sc_total)}</td>
      <td style="${TD_R}">${formatNumber(tr.sc_fee)}</td>
      <td style="${TD_R}">${formatNumber(tr.hh_bag_qty)}</td>
      <td style="${TD_R}">${formatNumber(tr.hh_bag_fee)}</td>
      <td style="${TD_R}">${formatNumber(tr.sc_bag_qty)}</td>
      <td style="${TD_R}">${formatNumber(tr.sc_bag_fee)}</td>
      <td style="${TD_RB}">${formatNumber(tr.grand_total_fee)}</td>
    </tr>`
    )
    .join('');

  const t3Html =
    nonZeroEthnicities.length === 0
      ? '<p style="font-size:10px;color:#475569;">လူမျိုးစာရင်း မရှိပါ။</p>'
      : `<table style="${TBL_STYLE}">
          <thead>
            <tr>
              <th style="${TH_NAVY}width:28px;">စဉ်</th>
              <th style="${TH_NAVY_L}">လူမျိုးအမည်</th>
              ${OFFICIAL_TOWNSHIPS.map((tw) => `<th style="${TH_SUB_R}">${escapeHtml(tw)}</th>`).join('')}
              <th style="${TH_NAVY_R}">စုစုပေါင်း</th>
            </tr>
          </thead>
          <tbody>
            ${nonZeroEthnicities
              .map(
                (eth, idx) => `<tr>
                <td style="${TD_C}">${idx + 1}</td>
                <td style="${TD_L}font-weight:700;">${escapeHtml(eth)}</td>
                ${townshipRows
                  .map((tr) => `<td style="${TD_R}">${formatNumber(tr.ethnicities[eth] || 0)}</td>`)
                  .join('')}
                <td style="${TD_RB}">${formatNumber(grandTotals.ethnicities[eth] || 0)}</td>
              </tr>`
              )
              .join('')}
            <tr>
              <td colspan="2" style="${TD_TOT_C}">စုစုပေါင်း (Total)</td>
              ${townshipRows
                .map((tr) => {
                  const sum = Object.values(tr.ethnicities).reduce((a, b) => a + (b || 0), 0);
                  return `<td style="${TD_TOT_R}">${formatNumber(sum)}</td>`;
                })
                .join('')}
              <td style="${TD_TOT_R}">${formatNumber(
                Object.values(grandTotals.ethnicities).reduce((a, b) => a + (b || 0), 0)
              )}</td>
            </tr>
          </tbody>
        </table>`;

  const originT1Rows = originRows
    .map(
      (row, idx) => `<tr>
      <td style="${TD_C}">${idx + 1}</td>
      <td style="${TD_L}font-weight:700;">${escapeHtml(row.entry_township)}</td>
      <td style="${TD_L}">${escapeHtml(row.reporting_offices.map((o) => o.replace(/မြို့နယ်$/, '')).join('၊ '))}</td>
      <td style="${TD_R}">${formatNumber(row.households)}</td>
      <td style="${TD_R}">${formatNumber(row.pop_male)}</td>
      <td style="${TD_R}">${formatNumber(row.pop_female)}</td>
      <td style="${TD_RB}">${formatNumber(row.pop_total)}</td>
      <td style="${TD_R}">${formatNumber(row.u16_male)}</td>
      <td style="${TD_R}">${formatNumber(row.u16_female)}</td>
      <td style="${TD_RB}">${formatNumber(row.u16_male + row.u16_female)}</td>
      <td style="${TD_R}">${formatNumber(row.a16_60_male)}</td>
      <td style="${TD_R}">${formatNumber(row.a16_60_female)}</td>
      <td style="${TD_RB}">${formatNumber(row.a16_60_male + row.a16_60_female)}</td>
      <td style="${TD_R}">${formatNumber(row.o60_male)}</td>
      <td style="${TD_R}">${formatNumber(row.o60_female)}</td>
      <td style="${TD_RB}">${formatNumber(row.o60_male + row.o60_female)}</td>
      <td style="${TD_R}">${formatNumber(row.rel_buddhist)}</td>
      <td style="${TD_R}">${formatNumber(row.rel_christian)}</td>
      <td style="${TD_R}">${formatNumber(row.rel_islam)}</td>
      <td style="${TD_R}">${formatNumber(row.rel_hindu)}</td>
      <td style="${TD_R}">${formatNumber(row.rel_animist)}</td>
    </tr>`
    )
    .join('');

  const t1SectionHtml =
    viewMode === 'origin'
      ? `
    <div style="${SEC_TITLE}">၁။ နေရပ်မြို့နယ်အလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာ စုပေါင်းစာရင်း (${originRows.length} မြို့နယ်)</div>
    <table style="${TBL_STYLE}">
      <thead>
        <tr>
          <th rowspan="2" style="${TH_NAVY}">စဉ်</th>
          <th rowspan="2" style="${TH_NAVY_L}">နေရပ်မြို့နယ်</th>
          <th rowspan="2" style="${TH_NAVY_L}">ဆောင်ရွက်သည့်ရုံးများ</th>
          <th rowspan="2" style="${TH_NAVY}">အထစ</th>
          <th colspan="3" style="${TH_NAVY}">လူဦးရေပေါင်း</th>
          <th colspan="3" style="${TH_NAVY}">၁၆ နှစ်အောက်</th>
          <th colspan="3" style="${TH_NAVY}">၁၆-၆၀ နှစ်ကြား</th>
          <th colspan="3" style="${TH_NAVY}">၆၀ နှစ်အထက်</th>
          <th colspan="5" style="${TH_NAVY}">ကိုးကွယ်သည့်ဘာသာ</th>
        </tr>
        <tr>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ဗုဒ္ဓ</th><th style="${TH_SUB}">ခရစ်</th><th style="${TH_SUB}">အစ္စ</th><th style="${TH_SUB}">ဟိန္ဒူ</th><th style="${TH_SUB}">နတ်</th>
        </tr>
      </thead>
      <tbody>
        ${originT1Rows}
        <tr>
          <td colspan="3" style="${TD_TOT_C}">စုစုပေါင်း (Grand Total)</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.households)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.pop_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.pop_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.pop_total)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.u16_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.u16_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.u16_male + originTotals.u16_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.a16_60_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.a16_60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.a16_60_male + originTotals.a16_60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.o60_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.o60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.o60_male + originTotals.o60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.rel_buddhist)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.rel_christian)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.rel_islam)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.rel_hindu)}</td>
          <td style="${TD_TOT_R}">${formatNumber(originTotals.rel_animist)}</td>
        </tr>
      </tbody>
    </table>`
      : `
    <div style="${SEC_TITLE}">၁။ မြို့နယ်အလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာ စုပေါင်းစာရင်း</div>
    <table style="${TBL_STYLE}">
      <thead>
        <tr>
          <th rowspan="2" style="${TH_NAVY}">စဉ်</th>
          <th rowspan="2" style="${TH_NAVY_L}">မြို့နယ်</th>
          <th rowspan="2" style="${TH_NAVY}">အခြေအနေ</th>
          <th rowspan="2" style="${TH_NAVY}">အထစ</th>
          <th colspan="3" style="${TH_NAVY}">လူဦးရေပေါင်း</th>
          <th colspan="3" style="${TH_NAVY}">၁၆ နှစ်အောက်</th>
          <th colspan="3" style="${TH_NAVY}">၁၆-၆၀ နှစ်ကြား</th>
          <th colspan="3" style="${TH_NAVY}">၆၀ နှစ်အထက်</th>
          <th colspan="5" style="${TH_NAVY}">ကိုးကွယ်သည့်ဘာသာ</th>
          <th rowspan="2" style="${TH_NAVY}">စစ်ဆေး</th>
        </tr>
        <tr>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ကျား</th><th style="${TH_SUB}">မ</th><th style="${TH_SUB}">ပေါင်း</th>
          <th style="${TH_SUB}">ဗုဒ္ဓ</th><th style="${TH_SUB}">ခရစ်</th><th style="${TH_SUB}">အစ္စ</th><th style="${TH_SUB}">ဟိန္ဒူ</th><th style="${TH_SUB}">နတ်</th>
        </tr>
      </thead>
      <tbody>
        ${t1Rows}
        <tr>
          <td colspan="3" style="${TD_TOT_C}">ရုံးချုပ် စုစုပေါင်း (Grand Total)</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.households)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.pop_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.pop_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.pop_total)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.u16_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.u16_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.u16_male + grandTotals.u16_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.a16_60_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.a16_60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.a16_60_male + grandTotals.a16_60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.o60_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.o60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.o60_male + grandTotals.o60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.rel_buddhist)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.rel_christian)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.rel_islam)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.rel_hindu)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.rel_animist)}</td>
          <td style="${TD_TOT_C}">${grandTotals.allValid ? 'OK' : 'စစ်ဆေးရန်'}</td>
        </tr>
      </tbody>
    </table>`;

  const logoDataUri = await getOfficialLogoDataUri();
  const html = `
    ${buildOfficialHeaderHtml(
      `${DEPARTMENT_NAME_MM} (ရုံးချုပ်)`,
      `${dateLabel} ဆောင်ရွက်ပြီးစီးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း တင်ပြခြင်း (မြို့နယ် ၇ ခု စုပေါင်း)`,
      logoDataUri
    )}

    ${t1SectionHtml}

    <div style="${SEC_TITLE}">၂။ မြို့နယ်အလိုက် Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (ကျပ်)</div>
    <table style="${TBL_STYLE}">
      <thead>
        <tr>
          <th style="${TH_NAVY}">စဉ်</th>
          <th style="${TH_NAVY_L}">မြို့နယ်</th>
          <th style="${TH_NAVY_R}">အထစ</th>
          <th style="${TH_NAVY_R}">အထစ ငွေ</th>
          <th style="${TH_NAVY_R}">SC ကျား</th>
          <th style="${TH_NAVY_R}">SC မ</th>
          <th style="${TH_NAVY_R}">SC ပေါင်း</th>
          <th style="${TH_NAVY_R}">SC ငွေ</th>
          <th style="${TH_NAVY_R}">အထစအိတ်</th>
          <th style="${TH_NAVY_R}">အထစအိတ်ငွေ</th>
          <th style="${TH_NAVY_R}">SC အိတ်</th>
          <th style="${TH_NAVY_R}">SC အိတ်ငွေ</th>
          <th style="${TH_NAVY_R}">စုစုပေါင်းငွေ (ကျပ်)</th>
        </tr>
      </thead>
      <tbody>
        ${t2Rows}
        <tr>
          <td colspan="2" style="${TD_TOT_C}">ရုံးချုပ် စုစုပေါင်း (Grand Total)</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.households_completed)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.household_fee)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.sc_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.sc_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.sc_total)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.sc_fee)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.hh_bag_qty)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.hh_bag_fee)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.sc_bag_qty)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.sc_bag_fee)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.grand_total_fee)} ကျပ်</td>
        </tr>
      </tbody>
    </table>

    <div style="${SEC_TITLE}">၃။ မြို့နယ်အလိုက် လူမျိုးစုပေါင်းစာရင်း (အရေအတွက်ရှိသော လူမျိုး ${nonZeroEthnicities.length} မျိုး)</div>
    ${t3Html}

    <div style="display:flex;justify-content:space-between;margin-top:32px;padding-top:10px;font-size:11px;font-weight:700;color:#000000;">
      <div style="width:32%;text-align:center;">စာရင်းပြုစုသူ - ________________________</div>
      <div style="width:32%;text-align:center;">စစ်ဆေးသူ - ________________________</div>
      <div style="width:32%;text-align:center;">ရုံးချုပ်တာဝန်ခံ - ________________________</div>
    </div>
  `;

  const filename = buildHqPeriodFilename(periodType, fromDate, toDate, 'pdf');
  await renderHtmlToA4LandscapePdf(html, filename);
}

/**
 * Generates a dedicated Burmese Glyph & Print QA A4 Landscape PDF containing
 * stacked Myanmar vowels, medials, asat marks, comma numbers, and Burmese numerals.
 */
export async function exportBurmeseGlyphQaPdf(): Promise<void> {
  const logoDataUri = await getOfficialLogoDataUri();
  const html = `
    ${buildOfficialHeaderHtml(
      DEPARTMENT_NAME_MM,
      'မြန်မာယူနီကုဒ် စာလုံးပုံစံနှင့် A4 ပုံနှိပ်/PDF စမ်းသပ်စစ်ဆေးချက် (Burmese Glyph & Print QA)',
      logoDataUri
    )}

    <div style="${SEC_TITLE}">၁။ ခက်ခဲသော မြန်မာစာလုံးပေါင်းနှင့် ပါဌ်ဆင့်စမ်းသပ်ချက်</div>
    <table style="${TBL_STYLE}">
      <thead>
        <tr>
          <th style="${TH_NAVY}width:42px;">စဉ်</th>
          <th style="${TH_NAVY_L}">စမ်းသပ်စာသား (Regular 400)</th>
          <th style="${TH_NAVY_L}">စမ်းသပ်စာသား (Bold 700)</th>
          <th style="${TH_NAVY_R}">ကိန်းဂဏန်း / မြန်မာဂဏန်း</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="${TD_C}">၁</td>
          <td style="${TD_L}">ခိုလုံလီရှော • ဘင်္ဂလားဒေ့ရှ် • ဂေါ်ရခါး</td>
          <td style="${TD_L}font-weight:700;">ခိုလုံလီရှော • ဘင်္ဂလားဒေ့ရှ် • ဂေါ်ရခါး</td>
          <td style="${TD_RB}">12,345,678</td>
        </tr>
        <tr>
          <td style="${TD_C}">၂</td>
          <td style="${TD_L}">မုံးဝန်းဗမာ • ရှမ်းနီ • ခန္တီးရှမ်း • ယင်းဘော်</td>
          <td style="${TD_L}font-weight:700;">မုံးဝန်းဗမာ • ရှမ်းနီ • ခန္တီးရှမ်း • ယင်းဘော်</td>
          <td style="${TD_RB}">၁၆ • ၆၀ • ၁၀,၀၀၀ • ၂,၀၀၀</td>
        </tr>
        <tr>
          <td style="${TD_C}">၃</td>
          <td style="${TD_L}">ကျေးရွာ • ကောက်ခံရရှိငွေ • မှတ်ပုံတင်စိစစ်ထုတ်ပေးရေးဌာန</td>
          <td style="${TD_L}font-weight:700;">ကျေးရွာ • ကောက်ခံရရှိငွေ • မှတ်ပုံတင်စိစစ်ထုတ်ပေးရေးဌာန</td>
          <td style="${TD_RB}">98,765,432 ကျပ်</td>
        </tr>
      </tbody>
    </table>

    <div style="display:flex;justify-content:space-between;margin-top:36px;padding-top:10px;font-size:11px;font-weight:700;color:#000000;">
      <div style="width:32%;text-align:center;">စာရင်းပြုစုသူ - ________________________</div>
      <div style="width:32%;text-align:center;">စစ်ဆေးသူ - ________________________</div>
      <div style="width:32%;text-align:center;">ရုံးချုပ်တာဝန်ခံ - ________________________</div>
    </div>
  `;

  await renderHtmlToA4LandscapePdf(html, 'QA_Burmese_Glyph_Print_Test.pdf');
}

/**
 * Generates an official A4 Landscape PDF for a Township's Monthly/Period Summary
 * with official logo, Village Summary table, Section 3 Fee Totals, Top Ethnicities,
 * and Township Signature Footer.
 */
export async function exportTownshipPeriodPdf(params: {
  townshipName: string;
  periodType: TownshipPeriodType;
  fromDate: string;
  toDate: string;
  periodLabel: string;
  reports: DailyReportWithEntries[];
}): Promise<void> {
  const { townshipName, periodType, fromDate, toDate, periodLabel, reports } = params;
  const stats = computeTownshipPeriodAnalytics(reports);
  const logoDataUri = await getOfficialLogoDataUri();

  const villageRowsHtml =
    stats.villageRows.length === 0
      ? `<tr><td colspan="18" style="${TD_C}">ရွေးချယ်ထားသော ကာလအတွင်း ရပ်ကွက်/ကျေးရွာ စာရင်း မရှိပါ</td></tr>`
      : stats.villageRows
          .map(
            (v, idx) => `
          <tr>
            <td style="${TD_C}">${idx + 1}</td>
            <td style="${TD_L}font-weight:700;">${escapeHtml(v.entry_township || townshipName)}</td>
            <td style="${TD_L}">${escapeHtml(v.ward || '-')}</td>
            <td style="${TD_L}">${escapeHtml(v.village_tract || '-')}</td>
            <td style="${TD_L}font-weight:600;">${escapeHtml(v.village || '-')}</td>
            <td style="${TD_R}">${formatNumber(v.days_worked)}</td>
            <td style="${TD_R}">${formatNumber(v.households)}</td>
            <td style="${TD_R}">${formatNumber(v.pop_male)}</td>
            <td style="${TD_R}">${formatNumber(v.pop_female)}</td>
            <td style="${TD_RB}">${formatNumber(v.pop_total)}</td>
            <td style="${TD_R}">${formatNumber(v.u16_male + v.u16_female)}</td>
            <td style="${TD_R}">${formatNumber(v.a16_60_male + v.a16_60_female)}</td>
            <td style="${TD_R}">${formatNumber(v.o60_male + v.o60_female)}</td>
            <td style="${TD_R}">${formatNumber(v.rel_buddhist)}</td>
            <td style="${TD_R}">${formatNumber(v.rel_christian)}</td>
            <td style="${TD_R}">${formatNumber(v.rel_islam)}</td>
            <td style="${TD_R}">${formatNumber(v.rel_hindu)}</td>
            <td style="${TD_R}">${formatNumber(v.rel_animist)}</td>
          </tr>`
          )
          .join('');

  const ethCells = stats.nonZeroEthnicities
    .map(
      (eth) =>
        `<span style="display:inline-block;border:1px solid #cbd5e1;border-radius:4px;padding:3px 7px;margin:2px 4px 2px 0;font-size:9.5px;background:#f8fafc;"><strong>${escapeHtml(eth)}:</strong> ${formatNumber(stats.ethnicities[eth] || 0)}</span>`
    )
    .join('');

  const html = `
    ${buildOfficialHeaderHtml(
      `${DEPARTMENT_NAME_MM} (${townshipName})`,
      `${periodLabel} — မြို့နယ် လုပ်ငန်းဆောင်ရွက်ပြီးစီးမှုနှင့် ကောက်ခံရရှိငွေ အချုပ်`,
      logoDataUri
    )}

    <div style="display:flex;gap:10px;margin-bottom:10px;font-size:10px;">
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;background:#f8fafc;">
        <div style="color:#475569;">ပေးပို့ပြီးရက် / နေရာ</div>
        <div style="font-size:12px;font-weight:700;color:#0f1f36;">${formatNumber(stats.submittedDays)} ရက် • ${formatNumber(stats.distinctVillagesCount)} နေရာ</div>
      </div>
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;background:#f8fafc;">
        <div style="color:#475569;">စုစုပေါင်း အထစ</div>
        <div style="font-size:12px;font-weight:700;color:#0f1f36;">${formatNumber(stats.households)} စု</div>
      </div>
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;background:#f8fafc;">
        <div style="color:#475569;">စုစုပေါင်း လူဦးရေ</div>
        <div style="font-size:12px;font-weight:700;color:#0f1f36;">${formatNumber(stats.pop_total)} ဦး (ကျား ${formatNumber(stats.pop_male)} / မ ${formatNumber(stats.pop_female)})</div>
      </div>
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;background:#f8fafc;">
        <div style="color:#475569;">Smart Card</div>
        <div style="font-size:12px;font-weight:700;color:#0f1f36;">${formatNumber(stats.sc_total)} ကတ်</div>
      </div>
      <div style="flex:1;border:1px solid #1b365d;border-radius:6px;padding:6px 10px;background:#ebf3fa;">
        <div style="color:#1b365d;">ကောက်ခံရရှိငွေ စုစုပေါင်း</div>
        <div style="font-size:12px;font-weight:700;color:#1b365d;">${formatNumber(stats.grand_total_fee)} ကျပ်</div>
      </div>
    </div>

    <div style="${SEC_TITLE}">၁။ ပြီးစီးသည့် ရပ်ကွက်/အုပ်စု/ကျေးရွာအလိုက် စာရင်းချုပ် (${stats.villageRows.length} နေရာ)</div>
    <table style="${TBL_STYLE}">
      <thead>
        <tr>
          <th style="${TH_NAVY}width:28px;">စဉ်</th>
          <th style="${TH_NAVY_L}">မြို့နယ်</th>
          <th style="${TH_NAVY_L}">ရပ်ကွက်</th>
          <th style="${TH_NAVY_L}">အုပ်စု</th>
          <th style="${TH_NAVY_L}">ကျေးရွာ</th>
          <th style="${TH_NAVY_R}">ရက်</th>
          <th style="${TH_NAVY_R}">အထစ</th>
          <th style="${TH_NAVY_R}">ကျား</th>
          <th style="${TH_NAVY_R}">မ</th>
          <th style="${TH_NAVY_R}">ပေါင်း</th>
          <th style="${TH_NAVY_R}">၁၆ အောက်</th>
          <th style="${TH_NAVY_R}">၁၆-၆၀</th>
          <th style="${TH_NAVY_R}">၆၀ အထက်</th>
          <th style="${TH_NAVY_R}">ဗုဒ္ဓ</th>
          <th style="${TH_NAVY_R}">ခရစ်ယာန်</th>
          <th style="${TH_NAVY_R}">အစ္စလာမ်</th>
          <th style="${TH_NAVY_R}">ဟိန္ဒူ</th>
          <th style="${TH_NAVY_R}">နတ်</th>
        </tr>
      </thead>
      <tbody>
        ${villageRowsHtml}
        <tr>
          <td colspan="5" style="${TD_TOT_C}">စုစုပေါင်း</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.submittedDays)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.households)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.pop_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.pop_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.pop_total)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.u16_male + stats.u16_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.a16_60_male + stats.a16_60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.o60_male + stats.o60_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.rel_buddhist)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.rel_christian)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.rel_islam)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.rel_hindu)}</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.rel_animist)}</td>
        </tr>
      </tbody>
    </table>

    <div style="${SEC_TITLE}">၂။ Smart Card နှင့် ကောက်ခံရရှိငွေ စာရင်းချုပ် (MMK)</div>
    <table style="${TBL_STYLE}">
      <thead>
        <tr>
          <th style="${TH_NAVY_L}">အကြောင်းအရာ</th>
          <th style="${TH_NAVY_R}">ကျား</th>
          <th style="${TH_NAVY_R}">မ</th>
          <th style="${TH_NAVY_R}">စုစုပေါင်း အရေအတွက်</th>
          <th style="${TH_NAVY_R}">ကောက်ခံရရှိငွေ (ကျပ်)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="${TD_L}">၁။ အိမ်ထောင်စုလူဦးရေစာရင်း (အထစ)</td>
          <td style="${TD_C}">-</td>
          <td style="${TD_C}">-</td>
          <td style="${TD_R}">${formatNumber(stats.households_completed)}</td>
          <td style="${TD_RB}">${formatNumber(stats.household_fee)}</td>
        </tr>
        <tr>
          <td style="${TD_L}">၂။ Smart Card ထုတ်ပေးမှု</td>
          <td style="${TD_R}">${formatNumber(stats.sc_male)}</td>
          <td style="${TD_R}">${formatNumber(stats.sc_female)}</td>
          <td style="${TD_R}">${formatNumber(stats.sc_total)}</td>
          <td style="${TD_RB}">${formatNumber(stats.sc_fee)}</td>
        </tr>
        <tr>
          <td style="${TD_L}">၃။ အထစ ထည့်အိတ် (HH Bag)</td>
          <td style="${TD_C}">-</td>
          <td style="${TD_C}">-</td>
          <td style="${TD_R}">${formatNumber(stats.hh_bag_qty)}</td>
          <td style="${TD_RB}">${formatNumber(stats.hh_bag_fee)}</td>
        </tr>
        <tr>
          <td style="${TD_L}">၄။ Smart Card ထည့်အိတ် (SC Bag)</td>
          <td style="${TD_C}">-</td>
          <td style="${TD_C}">-</td>
          <td style="${TD_R}">${formatNumber(stats.sc_bag_qty)}</td>
          <td style="${TD_RB}">${formatNumber(stats.sc_bag_fee)}</td>
        </tr>
        <tr>
          <td colspan="4" style="${TD_TOT_R}">စုစုပေါင်း ကောက်ခံရရှိငွေ (Grand Total Fee)</td>
          <td style="${TD_TOT_R}">${formatNumber(stats.grand_total_fee)} ကျပ်</td>
        </tr>
      </tbody>
    </table>

    <div style="${SEC_TITLE}">၃။ လူမျိုးအလိုက် စုပေါင်းစာရင်း (${stats.nonZeroEthnicities.length} မျိုး)</div>
    <div style="line-height:1.8;">${ethCells || '<span style="font-size:10px;color:#64748b;">လူမျိုးစာရင်း မရှိပါ</span>'}</div>

    <div style="display:flex;justify-content:space-between;margin-top:32px;padding-top:10px;font-size:11px;font-weight:700;color:#000000;break-inside:avoid;">
      <div style="width:32%;text-align:center;">စာရင်းပြုစုသူ - ________________________</div>
      <div style="width:32%;text-align:center;">စစ်ဆေးသူ - ________________________</div>
      <div style="width:32%;text-align:center;">မြို့နယ်တာဝန်ခံ - ________________________</div>
    </div>
  `;

  const filename = buildTownshipPeriodFilename(periodType, fromDate, toDate, townshipName, 'pdf');
  await renderHtmlToA4LandscapePdf(html, filename);
}
