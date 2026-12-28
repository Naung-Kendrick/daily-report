import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  ALL_MASTER_ETHNICITIES,
  DEPARTMENT_NAME_MM,
} from '@/constants/reportData';
import { buildHqConsolidation } from '@/lib/consolidation';
import {
  buildExecutiveBriefFilename,
  buildHqPeriodFilename,
  buildTownshipPeriodFilename,
  buildTownshipReportFilename,
  type ExecutivePeriodType,
  type TownshipPeriodType,
} from '@/lib/fileNaming';
import { formatDateDDMMYYYY, formatNumber } from '@/lib/format';
import { buildTstPdfPages } from '@/lib/tstPdfBook';
import type { TstSummaryRow } from '@/lib/tstExcelWorkbook';
import {
  calculateSection3Fees,
  summarizeForeignerPermits,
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

const SAFE_IMAGE_DATA_URI_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function isSafeImageDataUri(uri: string): boolean {
  return Boolean(uri) && SAFE_IMAGE_DATA_URI_RE.test(uri);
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
  const logoImg = isSafeImageDataUri(logoDataUri)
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

/**
 * Renders an array of pre-paginated A4 Landscape HTML pages into a crisp multi-page
 * PDF report book at 2.5x DPI with embedded Myanmar fonts and zero row slicing.
 */
async function renderPagesToA4LandscapePdf(pageHtmls: string[], filename: string): Promise<void> {
  if (pageHtmls.length === 0) return;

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
  captureRoot.style.padding = '16px 20px';
  captureRoot.style.boxSizing = 'border-box';
  captureRoot.style.fontFamily = FONT_STACK;
  captureRoot.style.fontSize = '10px';
  captureRoot.style.lineHeight = '1.68';

  host.appendChild(captureRoot);
  document.body.appendChild(host);

  try {
    const [fontEmbedCSS] = await Promise.all([buildLocalFontEmbedCss(), waitForMyanmarFonts()]);

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidth = 297;
    const pageHeight = 210;
    const margin = 7;
    const maxW = pageWidth - margin * 2;
    const maxH = pageHeight - margin * 2;

    for (let i = 0; i < pageHtmls.length; i++) {
      captureRoot.innerHTML = pageHtmls[i];
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

      const width = 1122;
      const height = Math.max(captureRoot.scrollHeight, captureRoot.offsetHeight, 750);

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

      let drawW = maxW;
      let drawH = (img.height * drawW) / img.width;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = (img.width * drawH) / img.height;
      }
      const xOffset = margin + (maxW - drawW) / 2;

      if (i > 0) pdf.addPage('a4', 'landscape');
      pdf.addImage(dataUrl, 'PNG', xOffset, margin, drawW, drawH, undefined, 'FAST');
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
    ${(() => {
      const fp = summarizeForeignerPermits(report);
      if (fp.foreigner_total === 0 && fp.foreigner_total_mmk === 0 && fp.foreigner_total_cny === 0) {
        return '';
      }
      return `
        <div style="${SEC_TITLE}">၄။ နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (၆ လ / ၁ နှစ် — ကျပ် နှင့် ယွမ်)</div>
        <table style="${TBL_STYLE}width:74%;">
          <thead>
            <tr>
              <th style="${TH_NAVY_L}">သက်တမ်းအမျိုးအစား</th>
              <th style="${TH_NAVY}width:64px;">ကျား</th>
              <th style="${TH_NAVY}width:64px;">မ</th>
              <th style="${TH_NAVY}width:72px;">ပေါင်း</th>
              <th style="${TH_NAVY_R}width:130px;">ကောက်ခံရရှိငွေ (ကျပ်)</th>
              <th style="${TH_NAVY_R}width:130px;">ကောက်ခံရရှိငွေ (ယွမ်)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="${TD_L}">၆ လသက်တမ်း</td>
              <td style="${TD_C}">${formatNumber(fp.foreigner_6m_male)}</td>
              <td style="${TD_C}">${formatNumber(fp.foreigner_6m_female)}</td>
              <td style="${TD_RB}">${formatNumber(fp.foreigner_6m_total)}</td>
              <td style="${TD_R}">${formatNumber(fp.foreigner_6m_mmk)} ကျပ်</td>
              <td style="${TD_R}">${formatNumber(fp.foreigner_6m_cny)} ယွမ်</td>
            </tr>
            <tr>
              <td style="${TD_L}">၁ နှစ်သက်တမ်း</td>
              <td style="${TD_C}">${formatNumber(fp.foreigner_1y_male)}</td>
              <td style="${TD_C}">${formatNumber(fp.foreigner_1y_female)}</td>
              <td style="${TD_RB}">${formatNumber(fp.foreigner_1y_total)}</td>
              <td style="${TD_R}">${formatNumber(fp.foreigner_1y_mmk)} ကျပ်</td>
              <td style="${TD_R}">${formatNumber(fp.foreigner_1y_cny)} ယွမ်</td>
            </tr>
            <tr>
              <td style="${TD_TOT_C}">စုစုပေါင်း</td>
              <td style="${TD_TOT_C}">${formatNumber(fp.foreigner_male_total)}</td>
              <td style="${TD_TOT_C}">${formatNumber(fp.foreigner_female_total)}</td>
              <td style="${TD_TOT_C}">${formatNumber(fp.foreigner_total)} ဦး</td>
              <td style="${TD_TOT_R}">${formatNumber(fp.foreigner_total_mmk)} ကျပ်</td>
              <td style="${TD_TOT_R}">${formatNumber(fp.foreigner_total_cny)} ယွမ်</td>
            </tr>
          </tbody>
        </table>
      `;
    })()}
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
  includeDetails?: boolean;
}): Promise<void> {
  const {
    dateLabel,
    fromDate,
    toDate,
    periodType = 'custom',
    reports,
    includeDetails = false,
  } = params;

  const consolidation = buildHqConsolidation(reports);
  const logoDataUri = await getOfficialLogoDataUri();

  const summaryRows: TstSummaryRow[] = consolidation.townshipRows.map((tr) => ({
    periodOrDate: dateLabel,
    officeOrLabel: tr.township_name,
    households: tr.households,
    pop_male: tr.pop_male,
    pop_female: tr.pop_female,
    u16_male: tr.u16_male,
    u16_female: tr.u16_female,
    a16_60_male: tr.a16_60_male,
    a16_60_female: tr.a16_60_female,
    o60_male: tr.o60_male,
    o60_female: tr.o60_female,
    rel_buddhist: tr.rel_buddhist,
    rel_christian: tr.rel_christian,
    rel_islam: tr.rel_islam,
    rel_hindu: tr.rel_hindu,
    rel_animist: tr.rel_animist,
    ethnicities: tr.ethnicities,
    households_completed: tr.households_completed,
    household_fee: tr.household_fee,
    sc_male: tr.sc_male,
    sc_female: tr.sc_female,
    sc_fee: tr.sc_fee,
    hh_bag_qty: tr.hh_bag_qty,
    hh_bag_fee: tr.hh_bag_fee,
    sc_bag_qty: tr.sc_bag_qty,
    sc_bag_fee: tr.sc_bag_fee,
    foreigner_6m_male: tr.foreigner_6m_male,
    foreigner_6m_female: tr.foreigner_6m_female,
    foreigner_6m_mmk: tr.foreigner_6m_mmk,
    foreigner_6m_cny: tr.foreigner_6m_cny,
    foreigner_1y_male: tr.foreigner_1y_male,
    foreigner_1y_female: tr.foreigner_1y_female,
    foreigner_1y_mmk: tr.foreigner_1y_mmk,
    foreigner_1y_cny: tr.foreigner_1y_cny,
    remarks: '',
  }));

  const pages = buildTstPdfPages({
    mode: 'hq',
    headerOrgTitle: `${DEPARTMENT_NAME_MM} (ရုံးချုပ်)`,
    periodSubtitle: dateLabel,
    summaryRows,
    reports,
    logoDataUri,
    includeDetails,
  });

  const filename = buildHqPeriodFilename(periodType, fromDate, toDate, 'pdf', includeDetails);
  await renderPagesToA4LandscapePdf(pages, filename);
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
  includeDetails?: boolean;
}): Promise<void> {
  const {
    townshipName,
    periodType,
    fromDate,
    toDate,
    periodLabel,
    reports,
    includeDetails = false,
  } = params;

  const logoDataUri = await getOfficialLogoDataUri();
  const sortedReports = [...reports].sort((a, b) => a.report_date.localeCompare(b.report_date));
  const summaryRows: TstSummaryRow[] = sortedReports.map((rep) => {
    const totals = sumPopulationEntries(rep.population_entries);
    return {
      periodOrDate: formatDateDDMMYYYY(rep.report_date),
      officeOrLabel: rep.township_name || townshipName,
      households: totals.households,
      pop_male: totals.pop_male,
      pop_female: totals.pop_female,
      u16_male: totals.u16_male,
      u16_female: totals.u16_female,
      a16_60_male: totals.a16_60_male,
      a16_60_female: totals.a16_60_female,
      o60_male: totals.o60_male,
      o60_female: totals.o60_female,
      rel_buddhist: totals.rel_buddhist,
      rel_christian: totals.rel_christian,
      rel_islam: totals.rel_islam,
      rel_hindu: totals.rel_hindu,
      rel_animist: totals.rel_animist,
      ethnicities: totals.ethnicities,
      households_completed: rep.households_completed,
      household_fee: rep.household_fee,
      sc_male: rep.sc_male,
      sc_female: rep.sc_female,
      sc_fee: rep.sc_fee,
      hh_bag_qty: rep.hh_bag_qty,
      hh_bag_fee: rep.hh_bag_fee,
      sc_bag_qty: rep.sc_bag_qty,
      sc_bag_fee: rep.sc_bag_fee,
      foreigner_6m_male: rep.foreigner_6m_male ?? 0,
      foreigner_6m_female: rep.foreigner_6m_female ?? 0,
      foreigner_6m_mmk: rep.foreigner_6m_mmk ?? 0,
      foreigner_6m_cny: rep.foreigner_6m_cny ?? 0,
      foreigner_1y_male: rep.foreigner_1y_male ?? 0,
      foreigner_1y_female: rep.foreigner_1y_female ?? 0,
      foreigner_1y_mmk: rep.foreigner_1y_mmk ?? 0,
      foreigner_1y_cny: rep.foreigner_1y_cny ?? 0,
      remarks: rep.remarks || '',
    };
  });

  const pages = buildTstPdfPages({
    mode: 'township',
    headerOrgTitle: `${DEPARTMENT_NAME_MM} (${townshipName})`,
    periodSubtitle: periodLabel,
    summaryRows,
    reports: sortedReports,
    logoDataUri,
    includeDetails,
  });

  const filename = buildTownshipPeriodFilename(
    periodType,
    fromDate,
    toDate,
    townshipName,
    'pdf',
    includeDetails
  );
  await renderPagesToA4LandscapePdf(pages, filename);
}

/**
 * Exports a clean, executive Light-Mode A4 Briefing PDF exclusively for the
 * Department Head (Executive Viewer) console.
 */
export async function exportExecutiveBriefingPdf(params: {
  periodType: ExecutivePeriodType;
  fromDate: string;
  toDate: string;
  periodLabel: string;
  briefingSentence: string;
  reports: DailyReportWithEntries[];
}): Promise<void> {
  const { periodType, fromDate, toDate, periodLabel, briefingSentence, reports } = params;
  const consolidation = buildHqConsolidation(reports);
  const { townshipRows, grandTotals } = consolidation;
  const logoDataUri = await getOfficialLogoDataUri();

  const u16Total = grandTotals.u16_male + grandTotals.u16_female;
  const a1660Total = grandTotals.a16_60_male + grandTotals.a16_60_female;
  const o60Total = grandTotals.o60_male + grandTotals.o60_female;
  const popTotal = grandTotals.pop_total;

  const pct = (part: number) =>
    popTotal > 0 ? `${((part / popTotal) * 100).toFixed(1)}%` : '0%';

  const activeEthnicities = Object.entries(grandTotals.ethnicities)
    .filter(([, v]) => Number(v) > 0)
    .sort((a, b) => b[1] - a[1]);

  const topEthChips = activeEthnicities
    .slice(0, 12)
    .map(
      ([eth, cnt]) =>
        `<span style="display:inline-block;margin:2px 4px 2px 0;padding:3px 7px;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;font-size:9.5px;color:#0f172a;"><strong>${escapeHtml(eth)}</strong>: ${formatNumber(cnt)}</span>`
    )
    .join('');

  const townshipTableRows = townshipRows
    .map((tr, idx) => {
      const hasSubmitted =
        tr.latest_status === 'submitted' || tr.latest_status === 'approved';
      const statusHtml = hasSubmitted
        ? `<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#dcfce7;color:#166534;font-weight:700;font-size:9px;">ပေးပို့ပြီး</span>`
        : `<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#f1f5f9;color:#475569;font-weight:700;font-size:9px;">မပေးပို့ရသေး</span>`;

      return `
        <tr>
          <td style="${TD_C}">${idx + 1}</td>
          <td style="${TD_L}font-weight:700;">${escapeHtml(tr.township_name)}</td>
          <td style="${TD_C}">${statusHtml}</td>
          <td style="${TD_R}">${formatNumber(tr.households)}</td>
          <td style="${TD_R}">${formatNumber(tr.pop_male)}</td>
          <td style="${TD_R}">${formatNumber(tr.pop_female)}</td>
          <td style="${TD_RB}">${formatNumber(tr.pop_total)}</td>
          <td style="${TD_R}">${formatNumber(tr.sc_total)}</td>
          <td style="${TD_RB}">${formatNumber(tr.grand_total_fee)}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div style="text-align:center;border-bottom:2px solid #1b365d;padding-bottom:10px;margin-bottom:12px;">
      ${
        isSafeImageDataUri(logoDataUri)
          ? `<img src="${logoDataUri}" alt="Logo" style="width:46px;height:46px;object-fit:contain;margin:0 auto 5px;display:block;" />`
          : ''
      }
      <div style="font-size:15px;font-weight:700;color:#1b365d;line-height:1.6;">${escapeHtml(DEPARTMENT_NAME_MM)}</div>
      <div style="font-size:12px;font-weight:700;color:#0f172a;margin-top:2px;">ဌာနမှူး အနှစ်ချုပ် အစီရင်ခံစာ (Executive Briefing)</div>
      <div style="font-size:10px;color:#475569;margin-top:2px;">ကာလ - ${escapeHtml(periodLabel)}</div>
    </div>

    <div style="border:1px solid #bfdbfe;background:#eff6ff;border-radius:6px;padding:9px 12px;margin-bottom:12px;font-size:10.5px;color:#1e3a8a;line-height:1.75;">
      ${escapeHtml(briefingSentence)}
    </div>

    <div style="display:flex;gap:10px;margin-bottom:14px;">
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;background:#f8fafc;">
        <div style="font-size:9px;color:#475569;font-weight:700;">စုစုပေါင်း အထစ (Households)</div>
        <div style="font-size:16px;font-weight:700;color:#0f172a;margin-top:2px;">${formatNumber(grandTotals.households)}</div>
        <div style="font-size:9px;color:#64748b;">အထစ ငွေ: ${formatNumber(grandTotals.household_fee)} ကျပ်</div>
      </div>
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;background:#f8fafc;">
        <div style="font-size:9px;color:#475569;font-weight:700;">စုစုပေါင်း လူဦးရေ (Population)</div>
        <div style="font-size:16px;font-weight:700;color:#0f172a;margin-top:2px;">${formatNumber(grandTotals.pop_total)}</div>
        <div style="font-size:9px;color:#64748b;">ကျား ${formatNumber(grandTotals.pop_male)} | မ ${formatNumber(grandTotals.pop_female)}</div>
      </div>
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;background:#f8fafc;">
        <div style="font-size:9px;color:#475569;font-weight:700;">Smart Card ထုတ်ပေးမှု</div>
        <div style="font-size:16px;font-weight:700;color:#0f172a;margin-top:2px;">${formatNumber(grandTotals.sc_total)}</div>
        <div style="font-size:9px;color:#64748b;">ကျား ${formatNumber(grandTotals.sc_male)} | မ ${formatNumber(grandTotals.sc_female)}</div>
      </div>
      <div style="flex:1;border:1px solid #1b365d;border-radius:6px;padding:8px 10px;background:#1b365d;color:#ffffff;">
        <div style="font-size:9px;color:#dbeafe;font-weight:700;">စုစုပေါင်း ကောက်ခံရရှိငွေ (MMK)</div>
        <div style="font-size:16px;font-weight:700;color:#fcd34d;margin-top:2px;">${formatNumber(grandTotals.grand_total_fee)} ကျပ်</div>
        <div style="font-size:9px;color:#e2e8f0;">အထစ + SC + အိတ် စုစုပေါင်း</div>
      </div>
    </div>

    <div style="${SEC_TITLE}">၁။ မြို့နယ် (၇) ခု လုပ်ငန်းဆောင်ရွက်မှု အနှစ်ချုပ်</div>
    <table style="${TBL_STYLE}">
      <thead>
        <tr>
          <th style="${TH_NAVY}width:34px;">စဉ်</th>
          <th style="${TH_NAVY_L}">မြို့နယ်ရုံး</th>
          <th style="${TH_NAVY}width:84px;">အခြေအနေ</th>
          <th style="${TH_NAVY_R}">အထစ</th>
          <th style="${TH_NAVY_R}">ကျား</th>
          <th style="${TH_NAVY_R}">မ</th>
          <th style="${TH_NAVY_R}">လူဦးရေပေါင်း</th>
          <th style="${TH_NAVY_R}">Smart Card</th>
          <th style="${TH_NAVY_R}">ကောက်ခံငွေ (ကျပ်)</th>
        </tr>
      </thead>
      <tbody>
        ${townshipTableRows}
        <tr>
          <td colspan="3" style="${TD_TOT_C}">စုစုပေါင်း (${grandTotals.submittedTownshipCount} / 7 မြို့နယ် ပေးပို့ပြီး)</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.households)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.pop_male)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.pop_female)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.pop_total)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.sc_total)}</td>
          <td style="${TD_TOT_R}">${formatNumber(grandTotals.grand_total_fee)}</td>
        </tr>
      </tbody>
    </table>

    <div style="display:flex;gap:12px;margin-top:14px;break-inside:avoid;">
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;">
        <div style="font-size:10px;font-weight:700;color:#1b365d;margin-bottom:5px;">၂။ အသက်အပိုင်းအခြား အချုပ်</div>
        <div style="font-size:9.5px;line-height:1.8;">
          <div>၁၆ နှစ်အောက်: <strong>${formatNumber(u16Total)}</strong> ဦး (${pct(u16Total)})</div>
          <div>၁၆–၆၀ နှစ်ကြား: <strong>${formatNumber(a1660Total)}</strong> ဦး (${pct(a1660Total)})</div>
          <div>၆၀ နှစ်အထက်: <strong>${formatNumber(o60Total)}</strong> ဦး (${pct(o60Total)})</div>
        </div>
      </div>
      <div style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;">
        <div style="font-size:10px;font-weight:700;color:#1b365d;margin-bottom:5px;">၃။ ကိုးကွယ်သည့်ဘာသာ (၅ မျိုး)</div>
        <div style="font-size:9.5px;line-height:1.8;">
          <div>ဗုဒ္ဓ: <strong>${formatNumber(grandTotals.rel_buddhist)}</strong> (${pct(grandTotals.rel_buddhist)}) • ခရစ်ယာန်: <strong>${formatNumber(grandTotals.rel_christian)}</strong> (${pct(grandTotals.rel_christian)})</div>
          <div>အစ္စလာမ်: <strong>${formatNumber(grandTotals.rel_islam)}</strong> (${pct(grandTotals.rel_islam)}) • ဟိန္ဒူ: <strong>${formatNumber(grandTotals.rel_hindu)}</strong> (${pct(grandTotals.rel_hindu)})</div>
          <div>နတ်: <strong>${formatNumber(grandTotals.rel_animist)}</strong> (${pct(grandTotals.rel_animist)})</div>
        </div>
      </div>
    </div>

    <div style="margin-top:12px;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;break-inside:avoid;">
      <div style="font-size:10px;font-weight:700;color:#1b365d;margin-bottom:4px;">၄။ အဓိက လူမျိုးအလိုက် စာရင်း (${activeEthnicities.length} မျိုး)</div>
      <div style="line-height:1.7;">${topEthChips || '<span style="font-size:9.5px;color:#64748b;">လူမျိုးစာရင်း မရှိပါ</span>'}</div>
    </div>

    ${
      grandTotals.foreigner_total > 0 ||
      grandTotals.foreigner_total_mmk > 0 ||
      grandTotals.foreigner_total_cny > 0
        ? `
    <div style="margin-top:12px;break-inside:avoid;">
      <div style="${SEC_TITLE}margin-top:0;">၅။ နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (၆ လ / ၁ နှစ် — ကျပ် နှင့် ယွမ်)</div>
      <table style="${TBL_STYLE}width:78%;">
        <thead>
          <tr>
            <th style="${TH_NAVY_L}">သက်တမ်းအမျိုးအစား</th>
            <th style="${TH_NAVY}width:64px;">ကျား</th>
            <th style="${TH_NAVY}width:64px;">မ</th>
            <th style="${TH_NAVY}width:72px;">ပေါင်း</th>
            <th style="${TH_NAVY_R}width:130px;">ကောက်ခံရရှိငွေ (ကျပ်)</th>
            <th style="${TH_NAVY_R}width:130px;">ကောက်ခံရရှိငွေ (ယွမ်)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="${TD_L}">၆ လသက်တမ်း</td>
            <td style="${TD_C}">${formatNumber(grandTotals.foreigner_6m_male)}</td>
            <td style="${TD_C}">${formatNumber(grandTotals.foreigner_6m_female)}</td>
            <td style="${TD_RB}">${formatNumber(grandTotals.foreigner_6m_total)}</td>
            <td style="${TD_R}">${formatNumber(grandTotals.foreigner_6m_mmk)} ကျပ်</td>
            <td style="${TD_R}">${formatNumber(grandTotals.foreigner_6m_cny)} ယွမ်</td>
          </tr>
          <tr>
            <td style="${TD_L}">၁ နှစ်သက်တမ်း</td>
            <td style="${TD_C}">${formatNumber(grandTotals.foreigner_1y_male)}</td>
            <td style="${TD_C}">${formatNumber(grandTotals.foreigner_1y_female)}</td>
            <td style="${TD_RB}">${formatNumber(grandTotals.foreigner_1y_total)}</td>
            <td style="${TD_R}">${formatNumber(grandTotals.foreigner_1y_mmk)} ကျပ်</td>
            <td style="${TD_R}">${formatNumber(grandTotals.foreigner_1y_cny)} ယွမ်</td>
          </tr>
          <tr>
            <td style="${TD_TOT_C}">စုစုပေါင်း</td>
            <td style="${TD_TOT_C}">${formatNumber(grandTotals.foreigner_6m_male + grandTotals.foreigner_1y_male)}</td>
            <td style="${TD_TOT_C}">${formatNumber(grandTotals.foreigner_6m_female + grandTotals.foreigner_1y_female)}</td>
            <td style="${TD_TOT_C}">${formatNumber(grandTotals.foreigner_total)} ဦး</td>
            <td style="${TD_TOT_R}">${formatNumber(grandTotals.foreigner_total_mmk)} ကျပ်</td>
            <td style="${TD_TOT_R}">${formatNumber(grandTotals.foreigner_total_cny)} ယွမ်</td>
          </tr>
        </tbody>
      </table>
    </div>`
        : ''
    }
  `;

  const filename = buildExecutiveBriefFilename(periodType, fromDate, toDate);
  await renderHtmlToA4LandscapePdf(html, filename);
}
