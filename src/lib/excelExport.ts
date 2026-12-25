import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import {
  DEFAULT_ETHNICITIES,
  DEPARTMENT_NAME_MM,
  FEE_RATES,
  OFFICIAL_TOWNSHIPS,
  STATUS_LABELS,
} from '@/constants/reportData';
import { buildHqConsolidation } from '@/lib/consolidation';
import {
  buildHqPeriodFilename,
  buildMissingLogFilename,
  buildTownshipPeriodFilename,
  buildTownshipReportFilename,
  type TownshipPeriodType,
} from '@/lib/fileNaming';
import { formatDateDDMMYYYY } from '@/lib/format';
import { buildOriginTownshipSummary } from '@/lib/reportsApi';
import { computeTownshipPeriodAnalytics } from '@/lib/townshipDashboardStats';
import { sumPopulationEntries } from '@/lib/validation';
import type {
  DailyReport,
  DailyReportWithEntries,
  HqPeriodType,
  PopulationEntry,
} from '@/types/report';

const FONT_NAME = 'Pyidaungsu';
const NAVY_ARGB = 'FF1B365D';
const LIGHT_BLUE_ARGB = 'FFEBF3FA';
const TOTAL_BG_ARGB = 'FFDDEAF6';
const BORDER_COLOR = 'FF64748B';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: BORDER_COLOR } },
  left: { style: 'thin', color: { argb: BORDER_COLOR } },
  bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
  right: { style: 'thin', color: { argb: BORDER_COLOR } },
};

/**
 * Neutralizes Excel/CSV Formula Injection (CWE-1236) for user-entered text cells
 * by prefixing leading =, +, -, @, tab, or CR characters with a single quote.
 * Preserves the intentional '-' empty placeholder.
 */
function sanitizeExcelText(value: string | null | undefined): string {
  const text = value ?? '';
  if (!text || text === '-') return text;
  if (/^[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

function colLetter(colNumber: number): string {
  let num = colNumber;
  let letter = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    num = Math.floor((num - 1) / 26);
  }
  return letter;
}

function configureA4Landscape(ws: ExcelJS.Worksheet) {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.35,
      bottom: 0.35,
      header: 0.2,
      footer: 0.2,
    },
  };
}

function styleHeaderCell(cell: ExcelJS.Cell, isSub = false) {
  cell.font = {
    name: FONT_NAME,
    size: isSub ? 9 : 10,
    bold: true,
    color: { argb: isSub ? 'FF0F1F36' : 'FFFFFFFF' },
  };
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: isSub ? LIGHT_BLUE_ARGB : NAVY_ARGB },
  };
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  cell.border = THIN_BORDER;
}

function styleDataCell(
  cell: ExcelJS.Cell,
  align: 'left' | 'center' | 'right' = 'right',
  isNumber = true,
  isBold = false
) {
  cell.font = { name: FONT_NAME, size: 9.5, bold: isBold, color: { argb: 'FF0F172A' } };
  cell.alignment = { horizontal: align, vertical: 'middle', wrapText: align === 'left' };
  cell.border = THIN_BORDER;
  if (isNumber) {
    cell.numFmt = '#,##0';
  }
}

function styleTotalRow(row: ExcelJS.Row, colCount: number, textCols: number[] = [1, 2]) {
  row.height = 22;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: 'FF0F1F36' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: TOTAL_BG_ARGB },
    };
    cell.border = THIN_BORDER;
    if (textCols.includes(c)) {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = '#,##0';
    }
  }
}

function addTitleBlock(
  ws: ExcelJS.Worksheet,
  totalCols: number,
  line1: string,
  line2: string
) {
  const endCol = colLetter(totalCols);
  ws.mergeCells(`A1:${endCol}1`);
  const c1 = ws.getCell('A1');
  c1.value = line1;
  c1.font = { name: FONT_NAME, size: 13, bold: true, color: { argb: NAVY_ARGB } };
  c1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 26;

  ws.mergeCells(`A2:${endCol}2`);
  const c2 = ws.getCell('A2');
  c2.value = line2;
  c2.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: 'FF1E293B' } };
  c2.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 22;
}

function addSectionBanner(ws: ExcelJS.Worksheet, rowNum: number, totalCols: number, title: string) {
  ws.mergeCells(`A${rowNum}:${colLetter(totalCols)}${rowNum}`);
  const cell = ws.getCell(`A${rowNum}`);
  cell.value = title;
  cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_ARGB } };
  cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  ws.getRow(rowNum).height = 23;
}

function writeTownshipWorksheet(
  ws: ExcelJS.Worksheet,
  report: DailyReport,
  entries: PopulationEntry[],
  ethnicityColumns: string[],
  includeSignatures: boolean
) {
  configureA4Landscape(ws);

  const s1ColCount = 24;
  const maxCols = Math.max(s1ColCount, ethnicityColumns.length + 4);

  addTitleBlock(
    ws,
    s1ColCount,
    `${DEPARTMENT_NAME_MM} (${report.township_name})`,
    `${formatDateDDMMYYYY(report.report_date)} ရက်နေ့ ဆောင်ရွက်ပြီးစီးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း တင်ပြခြင်း`
  );

  // ==================== SECTION 1: POPULATION ====================
  let r = 4;
  addSectionBanner(ws, r, s1ColCount, 'အပိုင်း (၁) - ရပ်ကွက်/ကျေးရွာအလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာစာရင်း');
  r++;

  const h1 = r;
  const h2 = r + 1;
  ws.getRow(h1).height = 22;
  ws.getRow(h2).height = 22;

  // Vertical merges for single columns
  const singleHeaders: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'မြို့နယ်'],
    [3, 'ရပ်ကွက်'],
    [4, 'အုပ်စု'],
    [5, 'ကျေးရွာ'],
    [6, 'အထစ'],
    [24, 'မှတ်ချက်'],
  ];
  for (const [c, label] of singleHeaders) {
    ws.mergeCells(h1, c, h2, c);
    const cell = ws.getCell(h1, c);
    cell.value = label;
    styleHeaderCell(cell, false);
    ws.getCell(h2, c).border = THIN_BORDER;
  }

  // Group headers
  const groups: Array<[number, number, string, string[]]> = [
    [7, 9, 'လူဦးရေပေါင်း', ['ကျား', 'မ', 'ပေါင်း']],
    [10, 12, '၁၆ နှစ်အောက်', ['ကျား', 'မ', 'ပေါင်း']],
    [13, 15, '၁၆ နှစ်နှင့် ၆၀ နှစ်ကြား', ['ကျား', 'မ', 'ပေါင်း']],
    [16, 18, '၆၀ နှစ်အထက်', ['ကျား', 'မ', 'ပေါင်း']],
    [19, 23, 'ကိုးကွယ်သည့်ဘာသာ', ['ဗုဒ္ဓ', 'ခရစ်ယာန်', 'အစ္စလာမ်', 'ဟိန္ဒူ', 'နတ်']],
  ];

  for (const [startC, endC, label, subs] of groups) {
    ws.mergeCells(h1, startC, h1, endC);
    const topCell = ws.getCell(h1, startC);
    topCell.value = label;
    styleHeaderCell(topCell, false);
    for (let c = startC; c <= endC; c++) {
      ws.getCell(h1, c).border = THIN_BORDER;
      const subCell = ws.getCell(h2, c);
      subCell.value = subs[c - startC];
      styleHeaderCell(subCell, true);
    }
  }

  r = h2 + 1;
  const s1StartRow = r;

  const safeEntries: PopulationEntry[] =
    entries.length > 0
      ? entries
      : [
          {
            clientKey: 'empty',
            row_order: 0,
            entry_township: report.township_name,
            ward: '-',
            village_tract: '',
            village: '',
            households: 0,
            pop_male: 0,
            pop_female: 0,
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
            ethnicities: {},
            remarks: '',
          },
        ];

  safeEntries.forEach((entry, idx) => {
    const row = ws.getRow(r);
    row.height = 20;
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = sanitizeExcelText(
      (entry.entry_township || '').trim() || report.township_name
    );
    row.getCell(3).value = sanitizeExcelText(entry.ward || '');
    row.getCell(4).value = sanitizeExcelText(entry.village_tract || '');
    row.getCell(5).value = sanitizeExcelText(entry.village || '');
    row.getCell(6).value = entry.households || 0;
    row.getCell(7).value = entry.pop_male || 0;
    row.getCell(8).value = entry.pop_female || 0;
    row.getCell(9).value = { formula: `SUM(G${r}:H${r})` };
    row.getCell(10).value = entry.u16_male || 0;
    row.getCell(11).value = entry.u16_female || 0;
    row.getCell(12).value = { formula: `SUM(J${r}:K${r})` };
    row.getCell(13).value = entry.a16_60_male || 0;
    row.getCell(14).value = entry.a16_60_female || 0;
    row.getCell(15).value = { formula: `SUM(M${r}:N${r})` };
    row.getCell(16).value = entry.o60_male || 0;
    row.getCell(17).value = entry.o60_female || 0;
    row.getCell(18).value = { formula: `SUM(P${r}:Q${r})` };
    row.getCell(19).value = entry.rel_buddhist || 0;
    row.getCell(20).value = entry.rel_christian || 0;
    row.getCell(21).value = entry.rel_islam || 0;
    row.getCell(22).value = entry.rel_hindu || 0;
    row.getCell(23).value = entry.rel_animist || 0;
    row.getCell(24).value = sanitizeExcelText(entry.remarks || '');

    styleDataCell(row.getCell(1), 'center', false);
    styleDataCell(row.getCell(2), 'left', false, true);
    styleDataCell(row.getCell(3), 'left', false);
    styleDataCell(row.getCell(4), 'left', false);
    styleDataCell(row.getCell(5), 'left', false);
    for (let c = 6; c <= 23; c++) {
      styleDataCell(row.getCell(c), 'right', true, c === 9 || c === 12 || c === 15 || c === 18);
    }
    styleDataCell(row.getCell(24), 'left', false);
    r++;
  });

  const s1EndRow = r - 1;
  const s1TotalRow = r;
  ws.mergeCells(s1TotalRow, 1, s1TotalRow, 5);
  ws.getCell(s1TotalRow, 1).value = 'စုစုပေါင်း (Total)';
  for (let c = 6; c <= 23; c++) {
    const L = colLetter(c);
    ws.getCell(s1TotalRow, c).value = { formula: `SUM(${L}${s1StartRow}:${L}${s1EndRow})` };
  }
  ws.getCell(s1TotalRow, 24).value = '';
  styleTotalRow(ws.getRow(s1TotalRow), s1ColCount, [1, 2, 3, 4, 5, 24]);

  // ==================== SECTION 2: ETHNICITIES ====================
  r += 2;
  const ethCols = ethnicityColumns.length > 0 ? ethnicityColumns : ['တအာင်း'];
  const s2ColCount = ethCols.length + 4; // No, Township, Location, ...ethnicities, Total
  addSectionBanner(
    ws,
    r,
    Math.max(s2ColCount, 8),
    'အပိုင်း (၂) - လူမျိုးအလိုက် စာရင်း (Section 2 - Ethnicity Breakdown)'
  );
  r++;

  const ethHeaderRow = ws.getRow(r);
  ethHeaderRow.height = 24;
  ethHeaderRow.getCell(1).value = 'စဉ်';
  ethHeaderRow.getCell(2).value = 'မြို့နယ်';
  ethHeaderRow.getCell(3).value = 'ရပ်ကွက် / အုပ်စု / ကျေးရွာ';
  styleHeaderCell(ethHeaderRow.getCell(1), false);
  styleHeaderCell(ethHeaderRow.getCell(2), false);
  styleHeaderCell(ethHeaderRow.getCell(3), false);

  ethCols.forEach((eth, i) => {
    const cell = ethHeaderRow.getCell(4 + i);
    cell.value = sanitizeExcelText(eth);
    styleHeaderCell(cell, true);
  });
  const ethTotalHeader = ethHeaderRow.getCell(s2ColCount);
  ethTotalHeader.value = 'လူမျိုးပေါင်း';
  styleHeaderCell(ethTotalHeader, false);
  r++;

  const s2StartRow = r;
  safeEntries.forEach((entry, idx) => {
    const row = ws.getRow(r);
    row.height = 20;
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = sanitizeExcelText(
      (entry.entry_township || '').trim() || report.township_name
    );
    row.getCell(3).value = sanitizeExcelText(
      [entry.ward, entry.village_tract, entry.village].filter(Boolean).join(' / ') || '-'
    );
    styleDataCell(row.getCell(1), 'center', false);
    styleDataCell(row.getCell(2), 'left', false, true);
    styleDataCell(row.getCell(3), 'left', false);

    ethCols.forEach((eth, i) => {
      const val = Number(entry.ethnicities?.[eth] || 0);
      const cell = row.getCell(4 + i);
      cell.value = val;
      styleDataCell(cell, 'right', true);
    });

    const sumCell = row.getCell(s2ColCount);
    sumCell.value = {
      formula: `SUM(${colLetter(4)}${r}:${colLetter(s2ColCount - 1)}${r})`,
    };
    styleDataCell(sumCell, 'right', true, true);
    r++;
  });

  const s2EndRow = r - 1;
  const s2TotalRow = r;
  ws.mergeCells(s2TotalRow, 1, s2TotalRow, 3);
  ws.getCell(s2TotalRow, 1).value = 'စုစုပေါင်း (Total)';
  for (let c = 4; c <= s2ColCount; c++) {
    const L = colLetter(c);
    ws.getCell(s2TotalRow, c).value = { formula: `SUM(${L}${s2StartRow}:${L}${s2EndRow})` };
  }
  styleTotalRow(ws.getRow(s2TotalRow), s2ColCount, [1, 2, 3]);

  // ==================== SECTION 3: SMART CARD & FEES ====================
  r += 2;
  addSectionBanner(
    ws,
    r,
    8,
    'အပိုင်း (၃) - Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (Section 3 - Fees in MMK)'
  );
  r++;

  const feeHeader = ws.getRow(r);
  feeHeader.height = 22;
  const feeHeaders = [
    'စဉ်',
    'အကြောင်းအရာ',
    'ကျား',
    'မ',
    'စုစုပေါင်း အရေအတွက်',
    'နှုန်းထား (ကျပ်)',
    'ကောက်ခံရရှိငွေ (ကျပ်)',
    'မှတ်ချက်',
  ];
  feeHeaders.forEach((h, i) => {
    feeHeader.getCell(i + 1).value = h;
    styleHeaderCell(feeHeader.getCell(i + 1), i >= 2 && i <= 5);
  });
  r++;

  const feeStartRow = r;

  const rateHh = report.rate_hh || FEE_RATES.HOUSEHOLD_MMK;
  const rateSc = report.rate_sc || FEE_RATES.SMART_CARD_MMK;
  const rateHhBag = report.rate_hh_bag || FEE_RATES.HH_BAG_MMK;
  const rateScBag = report.rate_sc_bag || FEE_RATES.SC_BAG_MMK;

  // Row 1: Households
  const f1 = ws.getRow(r);
  f1.height = 20;
  f1.getCell(1).value = 1;
  f1.getCell(2).value = 'အိမ်ထောင်စုလူဦးရေစာရင်း (အထစ)';
  f1.getCell(3).value = '-';
  f1.getCell(4).value = '-';
  f1.getCell(5).value = { formula: `F${s1TotalRow}` };
  f1.getCell(6).value = rateHh;
  f1.getCell(7).value = { formula: `E${r}*F${r}` };
  f1.getCell(8).value = '';
  styleDataCell(f1.getCell(1), 'center', false);
  styleDataCell(f1.getCell(2), 'left', false);
  styleDataCell(f1.getCell(3), 'center', false);
  styleDataCell(f1.getCell(4), 'center', false);
  styleDataCell(f1.getCell(5), 'right', true);
  styleDataCell(f1.getCell(6), 'right', true);
  styleDataCell(f1.getCell(7), 'right', true, true);
  styleDataCell(f1.getCell(8), 'left', false);
  r++;

  // Row 2: Smart Cards
  const f2 = ws.getRow(r);
  f2.height = 20;
  f2.getCell(1).value = 2;
  f2.getCell(2).value = 'Smart Card ထုတ်ပေးမှု';
  f2.getCell(3).value = report.sc_male || 0;
  f2.getCell(4).value = report.sc_female || 0;
  f2.getCell(5).value = { formula: `SUM(C${r}:D${r})` };
  f2.getCell(6).value = rateSc;
  f2.getCell(7).value = { formula: `E${r}*F${r}` };
  f2.getCell(8).value = '';
  styleDataCell(f2.getCell(1), 'center', false);
  styleDataCell(f2.getCell(2), 'left', false);
  styleDataCell(f2.getCell(3), 'right', true);
  styleDataCell(f2.getCell(4), 'right', true);
  styleDataCell(f2.getCell(5), 'right', true, true);
  styleDataCell(f2.getCell(6), 'right', true);
  styleDataCell(f2.getCell(7), 'right', true, true);
  styleDataCell(f2.getCell(8), 'left', false);
  r++;

  // Row 3: Household Bags
  const f3 = ws.getRow(r);
  f3.height = 20;
  f3.getCell(1).value = 3;
  f3.getCell(2).value = 'အိမ်ထောင်စုစာရင်း ထည့်အိတ်';
  f3.getCell(3).value = '-';
  f3.getCell(4).value = '-';
  f3.getCell(5).value = report.hh_bag_qty || 0;
  f3.getCell(6).value = rateHhBag;
  f3.getCell(7).value = { formula: `E${r}*F${r}` };
  f3.getCell(8).value = '';
  styleDataCell(f3.getCell(1), 'center', false);
  styleDataCell(f3.getCell(2), 'left', false);
  styleDataCell(f3.getCell(3), 'center', false);
  styleDataCell(f3.getCell(4), 'center', false);
  styleDataCell(f3.getCell(5), 'right', true);
  styleDataCell(f3.getCell(6), 'right', true);
  styleDataCell(f3.getCell(7), 'right', true, true);
  styleDataCell(f3.getCell(8), 'left', false);
  r++;

  // Row 4: Smart Card Bags
  const f4 = ws.getRow(r);
  f4.height = 20;
  f4.getCell(1).value = 4;
  f4.getCell(2).value = 'Smart Card ထည့်အိတ်';
  f4.getCell(3).value = '-';
  f4.getCell(4).value = '-';
  f4.getCell(5).value = report.sc_bag_qty || 0;
  f4.getCell(6).value = rateScBag;
  f4.getCell(7).value = { formula: `E${r}*F${r}` };
  f4.getCell(8).value = sanitizeExcelText(report.remarks || '');
  styleDataCell(f4.getCell(1), 'center', false);
  styleDataCell(f4.getCell(2), 'left', false);
  styleDataCell(f4.getCell(3), 'center', false);
  styleDataCell(f4.getCell(4), 'center', false);
  styleDataCell(f4.getCell(5), 'right', true);
  styleDataCell(f4.getCell(6), 'right', true);
  styleDataCell(f4.getCell(7), 'right', true, true);
  styleDataCell(f4.getCell(8), 'left', false);
  r++;

  // Grand total fee row
  ws.mergeCells(r, 1, r, 6);
  ws.getCell(r, 1).value = 'စုစုပေါင်း ကောက်ခံရရှိငွေ (Grand Total Fee - MMK)';
  ws.getCell(r, 7).value = { formula: `SUM(G${feeStartRow}:G${r - 1})` };
  ws.getCell(r, 8).value = 'ကျပ်';
  styleTotalRow(ws.getRow(r), 8, [1, 2, 3, 4, 5, 6, 8]);

  if (includeSignatures) {
    r += 3;
    ws.mergeCells(r, 1, r, 6);
    ws.getCell(r, 1).value = 'စာရင်းပြုစုသူ - ________________________';
    ws.getCell(r, 1).font = { name: FONT_NAME, size: 10, bold: true };
    ws.getCell(r, 1).alignment = { horizontal: 'center' };

    ws.mergeCells(r, 8, r, 14);
    ws.getCell(r, 8).value = 'စစ်ဆေးသူ - ________________________';
    ws.getCell(r, 8).font = { name: FONT_NAME, size: 10, bold: true };
    ws.getCell(r, 8).alignment = { horizontal: 'center' };

    ws.mergeCells(r, 16, r, 23);
    ws.getCell(r, 16).value = 'မြို့နယ်တာဝန်ခံ - ________________________';
    ws.getCell(r, 16).font = { name: FONT_NAME, size: 10, bold: true };
    ws.getCell(r, 16).alignment = { horizontal: 'center' };
  }

  // Column widths
  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 24;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 14;
  ws.getColumn(5).width = 11;
  for (let c = 6; c <= maxCols; c++) {
    ws.getColumn(c).width = c === 7 ? 16 : c === 23 ? 18 : 9.5;
  }
}

export async function exportTownshipReportExcel(
  report: DailyReport,
  entries: PopulationEntry[]
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = DEPARTMENT_NAME_MM;
  workbook.created = new Date();

  const sums = sumPopulationEntries(entries);
  const extraEthnicities = Object.keys(sums.ethnicities).filter(
    (e) => sums.ethnicities[e] > 0 && !(DEFAULT_ETHNICITIES as readonly string[]).includes(e)
  );
  const fullEthnicityCols = [...DEFAULT_ETHNICITIES, ...extraEthnicities];
  const activeEthnicityCols = fullEthnicityCols.filter((e) => (sums.ethnicities[e] || 0) > 0);

  // Sheet 1: Daily_Report (Full)
  const wsDaily = workbook.addWorksheet('Daily_Report');
  writeTownshipWorksheet(wsDaily, report, entries, fullEthnicityCols, false);

  // Sheet 2: Print_View (Non-Zero Ethnicities + Signatures)
  const wsPrint = workbook.addWorksheet('Print_View');
  writeTownshipWorksheet(wsPrint, report, entries, activeEthnicityCols, true);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(
    blob,
    buildTownshipReportFilename(report.report_date, report.township_slug || report.township_name, 'xlsx')
  );
}

export async function exportHqConsolidatedExcel(params: {
  dateLabel: string;
  fromDate: string;
  toDate: string;
  periodType?: HqPeriodType;
  reports: DailyReportWithEntries[];
}): Promise<void> {
  const { dateLabel, fromDate, toDate, periodType = 'custom', reports } = params;
  const consolidation = buildHqConsolidation(reports);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${DEPARTMENT_NAME_MM} (ရုံးချုပ်)`;
  workbook.created = new Date();

  // ==================== SHEET 1: HQ_Summary ====================
  const wsSummary = workbook.addWorksheet('HQ_Summary');
  configureA4Landscape(wsSummary);

  const s1Cols = 23;
  addTitleBlock(
    wsSummary,
    s1Cols,
    `${DEPARTMENT_NAME_MM} (ရုံးချုပ်)`,
    `${dateLabel} ဆောင်ရွက်ပြီးစီးမှုနှင့် ကောက်ခံရရှိငွေ စုပေါင်းစာရင်းချုပ်`
  );

  let r = 4;
  addSectionBanner(
    wsSummary,
    r,
    s1Cols,
    'ဇယား (၁) - မြို့နယ်အလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာ စုပေါင်းစာရင်း'
  );
  r++;

  const h1 = r;
  const h2 = r + 1;
  wsSummary.getRow(h1).height = 22;
  wsSummary.getRow(h2).height = 22;

  const singleCols: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'မြို့နယ်'],
    [3, 'အခြေအနေ'],
    [4, 'စာရင်းကြောင်း'],
    [5, 'အထစ'],
    [23, 'စစ်ဆေးချက်'],
  ];
  for (const [c, label] of singleCols) {
    wsSummary.mergeCells(h1, c, h2, c);
    wsSummary.getCell(h1, c).value = label;
    styleHeaderCell(wsSummary.getCell(h1, c), false);
    wsSummary.getCell(h2, c).border = THIN_BORDER;
  }

  const hqGroups: Array<[number, number, string, string[]]> = [
    [6, 8, 'လူဦးရေပေါင်း', ['ကျား', 'မ', 'ပေါင်း']],
    [9, 11, '၁၆ နှစ်အောက်', ['ကျား', 'မ', 'ပေါင်း']],
    [12, 14, '၁၆-၆၀ နှစ်ကြား', ['ကျား', 'မ', 'ပေါင်း']],
    [15, 17, '၆၀ နှစ်အထက်', ['ကျား', 'မ', 'ပေါင်း']],
    [18, 22, 'ကိုးကွယ်သည့်ဘာသာ', ['ဗုဒ္ဓ', 'ခရစ်ယာန်', 'အစ္စလာမ်', 'ဟိန္ဒူ', 'နတ်']],
  ];
  for (const [startC, endC, label, subs] of hqGroups) {
    wsSummary.mergeCells(h1, startC, h1, endC);
    wsSummary.getCell(h1, startC).value = label;
    styleHeaderCell(wsSummary.getCell(h1, startC), false);
    for (let c = startC; c <= endC; c++) {
      wsSummary.getCell(h1, c).border = THIN_BORDER;
      wsSummary.getCell(h2, c).value = subs[c - startC];
      styleHeaderCell(wsSummary.getCell(h2, c), true);
    }
  }

  r = h2 + 1;
  const t1Start = r;
  consolidation.townshipRows.forEach((tr, idx) => {
    const row = wsSummary.getRow(r);
    row.height = 20;
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = tr.township_name;
    row.getCell(3).value = STATUS_LABELS[tr.latest_status].mm;
    row.getCell(4).value = tr.entry_count;
    row.getCell(5).value = tr.households;
    row.getCell(6).value = tr.pop_male;
    row.getCell(7).value = tr.pop_female;
    row.getCell(8).value = { formula: `SUM(F${r}:G${r})` };
    row.getCell(9).value = tr.u16_male;
    row.getCell(10).value = tr.u16_female;
    row.getCell(11).value = { formula: `SUM(I${r}:J${r})` };
    row.getCell(12).value = tr.a16_60_male;
    row.getCell(13).value = tr.a16_60_female;
    row.getCell(14).value = { formula: `SUM(L${r}:M${r})` };
    row.getCell(15).value = tr.o60_male;
    row.getCell(16).value = tr.o60_female;
    row.getCell(17).value = { formula: `SUM(O${r}:P${r})` };
    row.getCell(18).value = tr.rel_buddhist;
    row.getCell(19).value = tr.rel_christian;
    row.getCell(20).value = tr.rel_islam;
    row.getCell(21).value = tr.rel_hindu;
    row.getCell(22).value = tr.rel_animist;
    row.getCell(23).value = tr.report_count === 0 ? '-' : tr.isValid ? 'OK' : 'စစ်ဆေးရန်';

    styleDataCell(row.getCell(1), 'center', false);
    styleDataCell(row.getCell(2), 'left', false, true);
    styleDataCell(row.getCell(3), 'center', false);
    for (let c = 4; c <= 22; c++) {
      styleDataCell(row.getCell(c), 'right', true, c === 8 || c === 11 || c === 14 || c === 17);
    }
    styleDataCell(row.getCell(23), 'center', false, true);
    r++;
  });

  const t1End = r - 1;
  wsSummary.mergeCells(r, 1, r, 3);
  wsSummary.getCell(r, 1).value = 'ရုံးချုပ် စုစုပေါင်း (Grand Total)';
  for (let c = 4; c <= 22; c++) {
    const L = colLetter(c);
    wsSummary.getCell(r, c).value = { formula: `SUM(${L}${t1Start}:${L}${t1End})` };
  }
  wsSummary.getCell(r, 23).value = consolidation.grandTotals.allValid ? 'OK' : 'စစ်ဆေးရန်';
  styleTotalRow(wsSummary.getRow(r), s1Cols, [1, 2, 3, 23]);

  // Table 2: Smart Card & Fees Breakdown
  r += 2;
  const t2Cols = 13;
  addSectionBanner(
    wsSummary,
    r,
    t2Cols,
    'ဇယား (၂) - မြို့နယ်အလိုက် Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေ စုပေါင်းစာရင်း (MMK)'
  );
  r++;

  const t2Header = wsSummary.getRow(r);
  t2Header.height = 24;
  const t2Labels = [
    'စဉ်',
    'မြို့နယ်',
    'အထစ',
    'အထစ ကျသင့်ငွေ',
    'SC ကျား',
    'SC မ',
    'SC ပေါင်း',
    'SC ကျသင့်ငွေ',
    'အထစအိတ်',
    'အထစအိတ်ငွေ',
    'SCအိတ်',
    'SCအိတ်ငွေ',
    'စုစုပေါင်းငွေ (ကျပ်)',
  ];
  t2Labels.forEach((lbl, idx) => {
    t2Header.getCell(idx + 1).value = lbl;
    styleHeaderCell(t2Header.getCell(idx + 1), idx >= 2 && idx <= 11);
  });
  r++;

  const t2Start = r;
  consolidation.townshipRows.forEach((tr, idx) => {
    const row = wsSummary.getRow(r);
    row.height = 20;
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = tr.township_name;
    row.getCell(3).value = tr.households_completed;
    row.getCell(4).value = tr.household_fee;
    row.getCell(5).value = tr.sc_male;
    row.getCell(6).value = tr.sc_female;
    row.getCell(7).value = { formula: `SUM(E${r}:F${r})` };
    row.getCell(8).value = tr.sc_fee;
    row.getCell(9).value = tr.hh_bag_qty;
    row.getCell(10).value = tr.hh_bag_fee;
    row.getCell(11).value = tr.sc_bag_qty;
    row.getCell(12).value = tr.sc_bag_fee;
    row.getCell(13).value = { formula: `D${r}+H${r}+J${r}+L${r}` };

    styleDataCell(row.getCell(1), 'center', false);
    styleDataCell(row.getCell(2), 'left', false, true);
    for (let c = 3; c <= 13; c++) {
      styleDataCell(row.getCell(c), 'right', true, c === 7 || c === 13);
    }
    r++;
  });

  const t2End = r - 1;
  wsSummary.mergeCells(r, 1, r, 2);
  wsSummary.getCell(r, 1).value = 'ရုံးချုပ် စုစုပေါင်း (Grand Total)';
  for (let c = 3; c <= 13; c++) {
    const L = colLetter(c);
    wsSummary.getCell(r, c).value = { formula: `SUM(${L}${t2Start}:${L}${t2End})` };
  }
  styleTotalRow(wsSummary.getRow(r), t2Cols, [1, 2]);

  // HQ Signatures
  r += 3;
  wsSummary.mergeCells(r, 1, r, 5);
  wsSummary.getCell(r, 1).value = 'စာရင်းပြုစုသူ - ________________________';
  wsSummary.getCell(r, 1).font = { name: FONT_NAME, size: 10, bold: true };
  wsSummary.getCell(r, 1).alignment = { horizontal: 'center' };

  wsSummary.mergeCells(r, 7, r, 13);
  wsSummary.getCell(r, 7).value = 'စစ်ဆေးသူ - ________________________';
  wsSummary.getCell(r, 7).font = { name: FONT_NAME, size: 10, bold: true };
  wsSummary.getCell(r, 7).alignment = { horizontal: 'center' };

  wsSummary.mergeCells(r, 15, r, 23);
  wsSummary.getCell(r, 15).value = 'ရုံးချုပ်တာဝန်ခံ - ________________________';
  wsSummary.getCell(r, 15).font = { name: FONT_NAME, size: 10, bold: true };
  wsSummary.getCell(r, 15).alignment = { horizontal: 'center' };

  wsSummary.getColumn(1).width = 6;
  wsSummary.getColumn(2).width = 20;
  wsSummary.getColumn(3).width = 14;
  wsSummary.getColumn(4).width = 14;
  for (let c = 5; c <= s1Cols; c++) {
    wsSummary.getColumn(c).width = c === 13 ? 18 : c === 8 || c === 23 ? 13 : 10.5;
  }

  // ==================== SHEET 2: Ethnicity_Summary ====================
  const wsEth = workbook.addWorksheet('Ethnicity_Summary');
  configureA4Landscape(wsEth);
  const ethSheetCols = OFFICIAL_TOWNSHIPS.length + 3; // No, Ethnicity, 7 Townships, Grand Total
  addTitleBlock(
    wsEth,
    ethSheetCols,
    `${DEPARTMENT_NAME_MM} (ရုံးချုပ်) - လူမျိုးအလိုက် စုပေါင်းစာရင်း`,
    `${dateLabel} (မြို့နယ် ၇ ခု စုပေါင်း)`
  );

  const ehRow = wsEth.getRow(4);
  ehRow.height = 24;
  ehRow.getCell(1).value = 'စဉ်';
  ehRow.getCell(2).value = 'လူမျိုးအမည်';
  styleHeaderCell(ehRow.getCell(1), false);
  styleHeaderCell(ehRow.getCell(2), false);

  OFFICIAL_TOWNSHIPS.forEach((tw, i) => {
    ehRow.getCell(3 + i).value = tw;
    styleHeaderCell(ehRow.getCell(3 + i), true);
  });
  ehRow.getCell(ethSheetCols).value = 'စုစုပေါင်း';
  styleHeaderCell(ehRow.getCell(ethSheetCols), false);

  let er = 5;
  const erStart = er;
  consolidation.allEthnicitiesOrder.forEach((eth, idx) => {
    const row = wsEth.getRow(er);
    row.height = 19;
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = sanitizeExcelText(eth);
    styleDataCell(row.getCell(1), 'center', false);
    styleDataCell(row.getCell(2), 'left', false, true);

    consolidation.townshipRows.forEach((tr, i) => {
      const cell = row.getCell(3 + i);
      cell.value = tr.ethnicities[eth] || 0;
      styleDataCell(cell, 'right', true);
    });

    const totalCell = row.getCell(ethSheetCols);
    totalCell.value = {
      formula: `SUM(${colLetter(3)}${er}:${colLetter(ethSheetCols - 1)}${er})`,
    };
    styleDataCell(totalCell, 'right', true, true);
    er++;
  });

  wsEth.mergeCells(er, 1, er, 2);
  wsEth.getCell(er, 1).value = 'စုစုပေါင်း (Grand Total)';
  for (let c = 3; c <= ethSheetCols; c++) {
    const L = colLetter(c);
    wsEth.getCell(er, c).value = { formula: `SUM(${L}${erStart}:${L}${er - 1})` };
  }
  styleTotalRow(wsEth.getRow(er), ethSheetCols, [1, 2]);

  wsEth.getColumn(1).width = 6;
  wsEth.getColumn(2).width = 22;
  for (let c = 3; c <= ethSheetCols; c++) {
    wsEth.getColumn(c).width = 15;
  }

  // ==================== SHEET 3: Origin_Township_Summary ====================
  const originRows = buildOriginTownshipSummary(reports);
  const wsOrigin = workbook.addWorksheet('Origin_Township_Summary');
  configureA4Landscape(wsOrigin);

  const originHeaders = [
    'စဉ်',
    'နေရပ်မြို့နယ် (Origin Township)',
    'ဆောင်ရွက်ခဲ့သည့်ရုံးများ',
    'ကြောင်း',
    'အထစ',
    'ကျား',
    'မ',
    'လူဦးရေပေါင်း',
    '၁၆အောက်(ကျား)',
    '၁၆အောက်(မ)',
    '၁၆-၆၀(ကျား)',
    '၁၆-၆၀(မ)',
    '၆၀အထက်(ကျား)',
    '၆၀အထက်(မ)',
    'ဗုဒ္ဓ',
    'ခရစ်ယာန်',
    'အစ္စလာမ်',
    'ဟိန္ဒူ',
    'နတ်',
  ];

  addTitleBlock(
    wsOrigin,
    originHeaders.length,
    `${DEPARTMENT_NAME_MM} (ရုံးချုပ်) - နေရပ်မြို့နယ်အလိုက် စုပေါင်းစာရင်း (By Origin Township)`,
    `${dateLabel}`
  );

  const ohRow = wsOrigin.getRow(4);
  ohRow.height = 24;
  originHeaders.forEach((h, i) => {
    ohRow.getCell(i + 1).value = h;
    styleHeaderCell(ohRow.getCell(i + 1), i >= 3);
  });

  let or = 5;
  if (originRows.length === 0) {
    wsOrigin.mergeCells(or, 1, or, originHeaders.length);
    wsOrigin.getCell(or, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း နေရပ်မြို့နယ် စာရင်း မရှိပါ';
    styleDataCell(wsOrigin.getCell(or, 1), 'center', false);
    or++;
  } else {
    originRows.forEach((item, idx) => {
      const row = wsOrigin.getRow(or);
      row.height = 20;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.entry_township);
      row.getCell(3).value = item.reporting_offices.join('၊ ');
      row.getCell(4).value = item.entry_count;
      row.getCell(5).value = item.households;
      row.getCell(6).value = item.pop_male;
      row.getCell(7).value = item.pop_female;
      row.getCell(8).value = { formula: `SUM(F${or}:G${or})` };
      row.getCell(9).value = item.u16_male;
      row.getCell(10).value = item.u16_female;
      row.getCell(11).value = item.a16_60_male;
      row.getCell(12).value = item.a16_60_female;
      row.getCell(13).value = item.o60_male;
      row.getCell(14).value = item.o60_female;
      row.getCell(15).value = item.rel_buddhist;
      row.getCell(16).value = item.rel_christian;
      row.getCell(17).value = item.rel_islam;
      row.getCell(18).value = item.rel_hindu;
      row.getCell(19).value = item.rel_animist;

      styleDataCell(row.getCell(1), 'center', false);
      styleDataCell(row.getCell(2), 'left', false, true);
      styleDataCell(row.getCell(3), 'left', false);
      for (let c = 4; c <= 19; c++) {
        styleDataCell(row.getCell(c), 'right', true, c === 8);
      }
      or++;
    });

    wsOrigin.mergeCells(or, 1, or, 3);
    wsOrigin.getCell(or, 1).value = `စုစုပေါင်း (${originRows.length} မြို့နယ်)`;
    for (let c = 4; c <= 19; c++) {
      const L = colLetter(c);
      wsOrigin.getCell(or, c).value = { formula: `SUM(${L}5:${L}${or - 1})` };
    }
    styleTotalRow(wsOrigin.getRow(or), originHeaders.length, [1, 2, 3]);
  }

  wsOrigin.getColumn(1).width = 6;
  wsOrigin.getColumn(2).width = 22;
  wsOrigin.getColumn(3).width = 28;
  for (let c = 4; c <= 19; c++) wsOrigin.getColumn(c).width = 11;

  // ==================== SHEET 4: All_Village_Details ====================
  const wsLog = workbook.addWorksheet('All_Village_Details');
  configureA4Landscape(wsLog);

  const logHeaders = [
    'စဉ်',
    'ရက်စွဲ',
    'ဆောင်ရွက်သည့်ရုံး',
    'နေရပ်မြို့နယ်',
    'အခြေအနေ',
    'ရပ်ကွက်',
    'အုပ်စု',
    'ကျေးရွာ',
    'အထစ',
    'ကျား',
    'မ',
    'လူဦးရေပေါင်း',
    '၁၆အောက်(ကျား)',
    '၁၆အောက်(မ)',
    '၁၆-၆၀(ကျား)',
    '၁၆-၆၀(မ)',
    '၆၀အထက်(ကျား)',
    '၆၀အထက်(မ)',
    'ဗုဒ္ဓ',
    'ခရစ်ယာန်',
    'အစ္စလာမ်',
    'ဟိန္ဒူ',
    'နတ်',
    'လူမျိုးအသေးစိတ်',
    'မှတ်ချက်',
  ];

  addTitleBlock(
    wsLog,
    logHeaders.length,
    `${DEPARTMENT_NAME_MM} (ရုံးချုပ်) - ရပ်ကွက်/ကျေးရွာအလိုက် အသေးစိတ်မှတ်တမ်း`,
    `${dateLabel}`
  );

  const lhRow = wsLog.getRow(4);
  lhRow.height = 24;
  logHeaders.forEach((h, i) => {
    lhRow.getCell(i + 1).value = h;
    styleHeaderCell(lhRow.getCell(i + 1), i >= 8 && i <= 22);
  });

  let lr = 5;
  let seq = 1;
  for (const rep of reports) {
    for (const entry of rep.population_entries) {
      const row = wsLog.getRow(lr);
      row.height = 20;
      const ethSummary = Object.entries(entry.ethnicities || {})
        .filter(([, v]) => Number(v) > 0)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');

      row.getCell(1).value = seq++;
      row.getCell(2).value = formatDateDDMMYYYY(rep.report_date);
      row.getCell(3).value = rep.township_name;
      row.getCell(4).value = sanitizeExcelText(
        (entry.entry_township || '').trim() || rep.township_name
      );
      row.getCell(5).value = STATUS_LABELS[rep.status].mm;
      row.getCell(6).value = sanitizeExcelText(entry.ward);
      row.getCell(7).value = sanitizeExcelText(entry.village_tract);
      row.getCell(8).value = sanitizeExcelText(entry.village);
      row.getCell(9).value = entry.households;
      row.getCell(10).value = entry.pop_male;
      row.getCell(11).value = entry.pop_female;
      row.getCell(12).value = { formula: `SUM(J${lr}:K${lr})` };
      row.getCell(13).value = entry.u16_male;
      row.getCell(14).value = entry.u16_female;
      row.getCell(15).value = entry.a16_60_male;
      row.getCell(16).value = entry.a16_60_female;
      row.getCell(17).value = entry.o60_male;
      row.getCell(18).value = entry.o60_female;
      row.getCell(19).value = entry.rel_buddhist;
      row.getCell(20).value = entry.rel_christian;
      row.getCell(21).value = entry.rel_islam;
      row.getCell(22).value = entry.rel_hindu;
      row.getCell(23).value = entry.rel_animist;
      row.getCell(24).value = sanitizeExcelText(ethSummary);
      row.getCell(25).value = sanitizeExcelText(entry.remarks);

      styleDataCell(row.getCell(1), 'center', false);
      styleDataCell(row.getCell(2), 'center', false);
      styleDataCell(row.getCell(3), 'left', false);
      styleDataCell(row.getCell(4), 'left', false, true);
      styleDataCell(row.getCell(5), 'center', false);
      styleDataCell(row.getCell(6), 'left', false);
      styleDataCell(row.getCell(7), 'left', false);
      styleDataCell(row.getCell(8), 'left', false);
      for (let c = 9; c <= 23; c++) {
        styleDataCell(row.getCell(c), 'right', true, c === 12);
      }
      styleDataCell(row.getCell(24), 'left', false);
      styleDataCell(row.getCell(25), 'left', false);
      lr++;
    }
  }

  if (lr > 5) {
    wsLog.mergeCells(lr, 1, lr, 8);
    wsLog.getCell(lr, 1).value = 'စုစုပေါင်း (Total)';
    for (let c = 9; c <= 23; c++) {
      const L = colLetter(c);
      wsLog.getCell(lr, c).value = { formula: `SUM(${L}5:${L}${lr - 1})` };
    }
    wsLog.getCell(lr, 24).value = '';
    wsLog.getCell(lr, 25).value = '';
    styleTotalRow(wsLog.getRow(lr), logHeaders.length, [1, 2, 3, 4, 5, 6, 7, 8, 24, 25]);
  }

  wsLog.getColumn(1).width = 6;
  wsLog.getColumn(2).width = 12;
  wsLog.getColumn(3).width = 18;
  wsLog.getColumn(4).width = 18;
  wsLog.getColumn(5).width = 13;
  wsLog.getColumn(6).width = 15;
  wsLog.getColumn(7).width = 15;
  wsLog.getColumn(8).width = 15;
  for (let c = 9; c <= 23; c++) {
    wsLog.getColumn(c).width = 10;
  }
  wsLog.getColumn(24).width = 32;
  wsLog.getColumn(25).width = 18;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, buildHqPeriodFilename(periodType, fromDate, toDate, 'xlsx'));
}

export interface MissingLogTownshipSummary {
  township_name: string;
  submitted_days: number;
  late_days: number;
  missing_days: number;
  missed_dates: string[];
}

export async function exportMissingTrackerExcel(params: {
  year: number;
  monthLabel: string;
  monthToken: string;
  summaries: MissingLogTownshipSummary[];
}): Promise<void> {
  const { year, monthLabel, monthToken, summaries } = params;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${DEPARTMENT_NAME_MM} (ရုံးချုပ်)`;
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Missing_Submission_Log');
  configureA4Landscape(ws);

  addTitleBlock(
    ws,
    6,
    `${DEPARTMENT_NAME_MM} (ရုံးချုပ်) - မပေးပို့ရသေး / မေ့ကျန်စာရင်း မှတ်တမ်း`,
    `${year} ခုနှစ် (${monthLabel}) — မြို့နယ်အလိုက် ပေးပို့မှု စစ်ဆေးချက်`
  );

  const headerRow = ws.getRow(4);
  headerRow.height = 24;
  const headers = [
    'စဉ်',
    'မြို့နယ်',
    'ပေးပို့ပြီး ရက်ပေါင်း',
    'နောက်ကျပေးပို့ ရက်ပေါင်း',
    'မပေးပို့ရသေး / မေ့ကျန် ရက်ပေါင်း',
    'မပေးပို့ရသေးသည့် ရက်စွဲများ (DD.MM.YYYY)',
  ];
  headers.forEach((h, idx) => {
    headerRow.getCell(idx + 1).value = h;
    styleHeaderCell(headerRow.getCell(idx + 1), idx >= 2 && idx <= 4);
  });

  let r = 5;
  summaries.forEach((item, idx) => {
    const row = ws.getRow(r);
    row.height = Math.max(22, Math.ceil(item.missed_dates.length / 8) * 16);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = item.township_name;
    row.getCell(3).value = item.submitted_days;
    row.getCell(4).value = item.late_days;
    row.getCell(5).value = item.missing_days;
    row.getCell(6).value =
      item.missed_dates.length > 0
        ? item.missed_dates.map(formatDateDDMMYYYY).join(', ')
        : 'မေ့ကျန်ရက် မရှိပါ';

    styleDataCell(row.getCell(1), 'center', false);
    styleDataCell(row.getCell(2), 'left', false, true);
    styleDataCell(row.getCell(3), 'right', true);
    styleDataCell(row.getCell(4), 'right', true);
    styleDataCell(row.getCell(5), 'right', true, true);
    styleDataCell(row.getCell(6), 'left', false);
    r++;
  });

  ws.mergeCells(r, 1, r, 2);
  ws.getCell(r, 1).value = 'စုစုပေါင်း (Total)';
  ws.getCell(r, 3).value = { formula: `SUM(C5:C${r - 1})` };
  ws.getCell(r, 4).value = { formula: `SUM(D5:D${r - 1})` };
  ws.getCell(r, 5).value = { formula: `SUM(E5:E${r - 1})` };
  ws.getCell(r, 6).value = '';
  styleTotalRow(ws.getRow(r), 6, [1, 2, 6]);

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 20;
  ws.getColumn(3).width = 18;
  ws.getColumn(4).width = 20;
  ws.getColumn(5).width = 22;
  ws.getColumn(6).width = 68;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, buildMissingLogFilename(year, monthToken));
}

/**
 * Exports a Township Period Summary workbook (.xlsx) with 3 sheets:
 * 1. Township_Summary (KPI & Section 3 Fee Summary)
 * 2. Village_Summary (Completed Wards/Village Tracts/Villages breakdown with =SUM formulas)
 * 3. Ethnicity_Summary (Dynamic 50 master + custom ethnicities with =SUM formula)
 */
export async function exportTownshipPeriodExcel(params: {
  townshipName: string;
  periodType: TownshipPeriodType;
  fromDate: string;
  toDate: string;
  periodLabel: string;
  reports: DailyReportWithEntries[];
}): Promise<void> {
  const { townshipName, periodType, fromDate, toDate, periodLabel, reports } = params;
  const stats = computeTownshipPeriodAnalytics(reports);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${DEPARTMENT_NAME_MM} - ${townshipName}`;
  workbook.created = new Date();

  // ==================== SHEET 1: Township_Summary ====================
  const ws1 = workbook.addWorksheet('Township_Summary');
  configureA4Landscape(ws1);

  addTitleBlock(
    ws1,
    6,
    `${DEPARTMENT_NAME_MM} (${townshipName})`,
    `${periodLabel} — မြို့နယ် လုပ်ငန်းဆောင်ရွက်ပြီးစီးမှုနှင့် ကောက်ခံရရှိငွေ အချုပ်`
  );

  addSectionBanner(ws1, 4, 6, '၁။ ကာလအလိုက် အဓိက လုပ်ငန်းပြီးစီးမှု အချုပ်');
  const kpiHeader = ws1.getRow(5);
  kpiHeader.height = 22;
  ['အကြောင်းအရာ', 'ကျား', 'မ', 'စုစုပေါင်း', 'မှတ်ချက်', 'အခြေအနေ'].forEach((h, i) => {
    kpiHeader.getCell(i + 1).value = h;
    styleHeaderCell(kpiHeader.getCell(i + 1), false);
  });

  const kpiRows: Array<[string, number | string, number | string, number, string, string]> = [
    ['ပေးပို့ပြီး ရက်ပေါင်း (Submitted Days)', '-', '-', stats.submittedDays, 'Submitted / Approved', 'OK'],
    ['ပြီးစီးသည့် ရပ်ကွက်/ကျေးရွာ အရေအတွက်', '-', '-', stats.distinctVillagesCount, 'Distinct Locations', 'OK'],
    ['စုစုပေါင်း အိမ်ထောင်စု (အထစ)', '-', '-', stats.households, '', 'OK'],
    ['စုစုပေါင်း လူဦးရေ', stats.pop_male, stats.pop_female, stats.pop_total, '', 'OK'],
    ['၁၆ နှစ်အောက်', stats.u16_male, stats.u16_female, stats.u16_male + stats.u16_female, '', ''],
    ['၁၆ - ၆၀ နှစ်ကြား', stats.a16_60_male, stats.a16_60_female, stats.a16_60_male + stats.a16_60_female, '', ''],
    ['၆၀ နှစ်အထက်', stats.o60_male, stats.o60_female, stats.o60_male + stats.o60_female, '', ''],
  ];

  let r1 = 6;
  kpiRows.forEach(([label, m, f, tot, note, st]) => {
    const row = ws1.getRow(r1);
    row.height = 20;
    row.getCell(1).value = label;
    row.getCell(2).value = m;
    row.getCell(3).value = f;
    row.getCell(4).value = tot;
    row.getCell(5).value = note;
    row.getCell(6).value = st;
    styleDataCell(row.getCell(1), 'left', false, true);
    styleDataCell(row.getCell(2), typeof m === 'number' ? 'right' : 'center', typeof m === 'number');
    styleDataCell(row.getCell(3), typeof f === 'number' ? 'right' : 'center', typeof f === 'number');
    styleDataCell(row.getCell(4), 'right', true, true);
    styleDataCell(row.getCell(5), 'left', false);
    styleDataCell(row.getCell(6), 'center', false);
    r1++;
  });

  r1 += 1;
  addSectionBanner(ws1, r1, 6, '၂။ Smart Card နှင့် ကောက်ခံရရှိငွေ အချုပ် (MMK)');
  r1++;
  const feeHeader = ws1.getRow(r1);
  feeHeader.height = 22;
  ['အကြောင်းအရာ', 'ကျား', 'မ', 'စုစုပေါင်း အရေအတွက်', 'ကောက်ခံရရှိငွေ (ကျပ်)', 'မှတ်ချက်'].forEach(
    (h, i) => {
      feeHeader.getCell(i + 1).value = h;
      styleHeaderCell(feeHeader.getCell(i + 1), false);
    }
  );
  r1++;

  const feeStart = r1;
  const feeData: Array<[string, number | string, number | string, number, number, string]> = [
    ['၁။ အိမ်ထောင်စုလူဦးရေစာရင်း (အထစ)', '-', '-', stats.households_completed, stats.household_fee, ''],
    ['၂။ Smart Card ထုတ်ပေးမှု', stats.sc_male, stats.sc_female, stats.sc_total, stats.sc_fee, ''],
    ['၃။ အထစ ထည့်အိတ် (HH Bag)', '-', '-', stats.hh_bag_qty, stats.hh_bag_fee, ''],
    ['၄။ Smart Card ထည့်အိတ် (SC Bag)', '-', '-', stats.sc_bag_qty, stats.sc_bag_fee, ''],
  ];

  feeData.forEach(([label, m, f, qty, amt, note]) => {
    const row = ws1.getRow(r1);
    row.height = 20;
    row.getCell(1).value = label;
    row.getCell(2).value = m;
    row.getCell(3).value = f;
    row.getCell(4).value = qty;
    row.getCell(5).value = amt;
    row.getCell(6).value = note;
    styleDataCell(row.getCell(1), 'left', false, true);
    styleDataCell(row.getCell(2), typeof m === 'number' ? 'right' : 'center', typeof m === 'number');
    styleDataCell(row.getCell(3), typeof f === 'number' ? 'right' : 'center', typeof f === 'number');
    styleDataCell(row.getCell(4), 'right', true);
    styleDataCell(row.getCell(5), 'right', true, true);
    styleDataCell(row.getCell(6), 'left', false);
    r1++;
  });

  ws1.mergeCells(r1, 1, r1, 4);
  ws1.getCell(r1, 1).value = 'စုစုပေါင်း ကောက်ခံရရှိငွေ (Grand Total MMK)';
  ws1.getCell(r1, 5).value = { formula: `SUM(E${feeStart}:E${r1 - 1})` };
  ws1.getCell(r1, 6).value = 'ကျပ်';
  styleTotalRow(ws1.getRow(r1), 6, [1, 2, 3, 4, 6]);

  ws1.getColumn(1).width = 38;
  ws1.getColumn(2).width = 14;
  ws1.getColumn(3).width = 14;
  ws1.getColumn(4).width = 20;
  ws1.getColumn(5).width = 24;
  ws1.getColumn(6).width = 22;

  // ==================== SHEET 2: Village_Summary ====================
  const ws2 = workbook.addWorksheet('Village_Summary');
  configureA4Landscape(ws2);

  addTitleBlock(
    ws2,
    18,
    `${DEPARTMENT_NAME_MM} (${townshipName})`,
    `${periodLabel} — ပြီးစီးသည့် ရပ်ကွက်/အုပ်စု/ကျေးရွာအလိုက် စာရင်းချုပ်`
  );

  const vHeader = ws2.getRow(4);
  vHeader.height = 24;
  [
    'စဉ်',
    'မြို့နယ်',
    'ရပ်ကွက်',
    'အုပ်စု',
    'ကျေးရွာ',
    'ဆောင်ရွက်ရက်',
    'အထစ',
    'ကျား',
    'မ',
    'လူဦးရေပေါင်း',
    '၁၆ နှစ်အောက်',
    '၁၆-၆၀ နှစ်',
    '၆၀ နှစ်အထက်',
    'ဗုဒ္ဓ',
    'ခရစ်ယာန်',
    'အစ္စလာမ်',
    'ဟိန္ဒူ',
    'နတ်',
  ].forEach((h, i) => {
    vHeader.getCell(i + 1).value = h;
    styleHeaderCell(vHeader.getCell(i + 1), false);
  });

  let r2 = 5;
  const vStart = r2;
  if (stats.villageRows.length === 0) {
    ws2.mergeCells(r2, 1, r2, 18);
    ws2.getCell(r2, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း ရပ်ကွက်/ကျေးရွာ စာရင်း မရှိပါ';
    styleDataCell(ws2.getCell(r2, 1), 'center', false);
    r2++;
  } else {
    stats.villageRows.forEach((v, idx) => {
      const row = ws2.getRow(r2);
      row.height = 20;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(v.entry_township || townshipName);
      row.getCell(3).value = sanitizeExcelText(v.ward || '-');
      row.getCell(4).value = sanitizeExcelText(v.village_tract || '-');
      row.getCell(5).value = sanitizeExcelText(v.village || '-');
      row.getCell(6).value = v.days_worked;
      row.getCell(7).value = v.households;
      row.getCell(8).value = v.pop_male;
      row.getCell(9).value = v.pop_female;
      row.getCell(10).value = { formula: `H${r2}+I${r2}` };
      row.getCell(11).value = v.u16_male + v.u16_female;
      row.getCell(12).value = v.a16_60_male + v.a16_60_female;
      row.getCell(13).value = v.o60_male + v.o60_female;
      row.getCell(14).value = v.rel_buddhist;
      row.getCell(15).value = v.rel_christian;
      row.getCell(16).value = v.rel_islam;
      row.getCell(17).value = v.rel_hindu;
      row.getCell(18).value = v.rel_animist;

      styleDataCell(row.getCell(1), 'center', false);
      styleDataCell(row.getCell(2), 'left', false, true);
      styleDataCell(row.getCell(3), 'left', false);
      styleDataCell(row.getCell(4), 'left', false);
      styleDataCell(row.getCell(5), 'left', false, true);
      for (let c = 6; c <= 18; c++) {
        styleDataCell(row.getCell(c), 'right', true, c === 10);
      }
      r2++;
    });

    ws2.mergeCells(r2, 1, r2, 5);
    ws2.getCell(r2, 1).value = `စုစုပေါင်း (${stats.villageRows.length} နေရာ)`;
    for (let c = 6; c <= 18; c++) {
      const col = colLetter(c);
      ws2.getCell(r2, c).value = { formula: `SUM(${col}${vStart}:${col}${r2 - 1})` };
    }
    styleTotalRow(ws2.getRow(r2), 18, [1, 2, 3, 4, 5]);
  }

  ws2.getColumn(1).width = 6;
  ws2.getColumn(2).width = 18;
  ws2.getColumn(3).width = 16;
  ws2.getColumn(4).width = 16;
  ws2.getColumn(5).width = 18;
  for (let c = 6; c <= 18; c++) ws2.getColumn(c).width = 11;

  // ==================== SHEET 3: Ethnicity_Summary ====================
  const ws3 = workbook.addWorksheet('Ethnicity_Summary');
  configureA4Landscape(ws3);

  addTitleBlock(
    ws3,
    4,
    `${DEPARTMENT_NAME_MM} (${townshipName})`,
    `${periodLabel} — လူမျိုးအလိုက် စုပေါင်းစာရင်း`
  );

  const eHeader = ws3.getRow(4);
  eHeader.height = 24;
  ['စဉ်', 'လူမျိုးအမည်', 'လူဦးရေ', 'ရာခိုင်နှုန်း (%)'].forEach((h, i) => {
    eHeader.getCell(i + 1).value = h;
    styleHeaderCell(eHeader.getCell(i + 1), false);
  });

  let r3 = 5;
  const eStart = r3;
  const ethList = stats.nonZeroEthnicities.length > 0 ? stats.nonZeroEthnicities : stats.allEthnicitiesOrder;
  ethList.forEach((eth, idx) => {
    const cnt = stats.ethnicities[eth] || 0;
    const pct = stats.pop_total > 0 ? Number(((cnt / stats.pop_total) * 100).toFixed(2)) : 0;
    const row = ws3.getRow(r3);
    row.height = 20;
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = sanitizeExcelText(eth);
    row.getCell(3).value = cnt;
    row.getCell(4).value = `${pct}%`;
    styleDataCell(row.getCell(1), 'center', false);
    styleDataCell(row.getCell(2), 'left', false, true);
    styleDataCell(row.getCell(3), 'right', true);
    styleDataCell(row.getCell(4), 'right', false);
    r3++;
  });

  ws3.mergeCells(r3, 1, r3, 2);
  ws3.getCell(r3, 1).value = 'စုစုပေါင်း လူမျိုးပေါင်း';
  ws3.getCell(r3, 3).value = { formula: `SUM(C${eStart}:C${r3 - 1})` };
  ws3.getCell(r3, 4).value = '100%';
  styleTotalRow(ws3.getRow(r3), 4, [1, 2, 4]);

  ws3.getColumn(1).width = 8;
  ws3.getColumn(2).width = 28;
  ws3.getColumn(3).width = 18;
  ws3.getColumn(4).width = 16;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, buildTownshipPeriodFilename(periodType, fromDate, toDate, townshipName, 'xlsx'));
}
