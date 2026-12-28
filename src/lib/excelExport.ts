import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import {
  DEFAULT_ETHNICITIES,
  DEPARTMENT_NAME_MM,
  FEE_RATES,
} from '@/constants/reportData';
import { buildHqConsolidation } from '@/lib/consolidation';
import { buildTst10SheetWorkbook, type TstSummaryRow } from '@/lib/tstExcelWorkbook';
import {
  buildHqPeriodFilename,
  buildMissingLogFilename,
  buildTownshipPeriodFilename,
  buildTownshipReportFilename,
  type TownshipPeriodType,
} from '@/lib/fileNaming';
import { formatDateDDMMYYYY } from '@/lib/format';
import { sumPopulationEntries } from '@/lib/validation';
import type {
  DailyReport,
  DailyReportWithEntries,
  HqPeriodType,
  PopulationEntry,
} from '@/types/report';

// TST Official Report Palette
const FONT_NAME = 'Pyidaungsu';
const NAVY_ARGB = 'FF1F3864'; // Title Banner & Total Border
const ROYAL_BLUE_ARGB = 'FF2F5597'; // Primary Header Row
const LIGHT_BLUE_ARGB = 'FFD9E1F2'; // Sub-Header & Total Row
const TOTAL_BG_ARGB = 'FFD9E1F2';
const ZEBRA_ARGB = 'FFF7F9FC'; // Alternating Soft Tint Data Rows
const BORDER_COLOR = 'FFCBD5E0';
const ZERO_DASH_FMT = '#,##0;-#,##0;"-"';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: BORDER_COLOR } },
  left: { style: 'thin', color: { argb: BORDER_COLOR } },
  bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
  right: { style: 'thin', color: { argb: BORDER_COLOR } },
};

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: NAVY_ARGB } },
  left: { style: 'thin', color: { argb: BORDER_COLOR } },
  bottom: { style: 'double', color: { argb: NAVY_ARGB } },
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
    size: isSub ? 9.5 : 10.5,
    bold: true,
    color: { argb: isSub ? NAVY_ARGB : 'FFFFFFFF' },
  };
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: isSub ? LIGHT_BLUE_ARGB : ROYAL_BLUE_ARGB },
  };
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  cell.border = THIN_BORDER;
}

function styleDataCell(
  cell: ExcelJS.Cell,
  align: 'left' | 'center' | 'right' = 'right',
  isNumber = true,
  isBold = false,
  isZebra = false,
  zeroDash = false
) {
  cell.font = { name: FONT_NAME, size: 10, bold: isBold, color: { argb: 'FF000000' } };
  cell.alignment = { horizontal: align, vertical: 'middle', wrapText: align === 'left' };
  cell.border = THIN_BORDER;
  if (isZebra) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: ZEBRA_ARGB },
    };
  }
  if (isNumber) {
    cell.numFmt = zeroDash ? ZERO_DASH_FMT : '#,##0';
  }
}

function styleTotalRow(
  row: ExcelJS.Row,
  colCount: number,
  textCols: number[] = [1, 2],
  zeroDash = false
) {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: NAVY_ARGB } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: TOTAL_BG_ARGB },
    };
    cell.border = TOTAL_BORDER;
    if (textCols.includes(c)) {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = zeroDash ? ZERO_DASH_FMT : '#,##0';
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
  c1.font = { name: FONT_NAME, size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_ARGB } };
  c1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;

  ws.mergeCells(`A2:${endCol}2`);
  const c2 = ws.getCell('A2');
  c2.value = line2;
  c2.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: NAVY_ARGB } };
  c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_BLUE_ARGB } };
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

  // ==================== SECTION 4: FOREIGNER TEMPORARY RESIDENT PERMITS ====================
  r += 2;
  addSectionBanner(
    ws,
    r,
    7,
    'အပိုင်း (၄) - နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (Foreigner Permits — ကျပ် နှင့် ယွမ်)'
  );
  r++;

  const fpHeader = ws.getRow(r);
  fpHeader.height = 22;
  [
    'စဉ်',
    'သက်တမ်းအမျိုးအစား',
    'ကျား',
    'မ',
    'ပေါင်း',
    'ကောက်ခံရရှိငွေ (ကျပ်)',
    'ကောက်ခံရရှိငွေ (ယွမ်)',
  ].forEach((h, i) => {
    fpHeader.getCell(i + 1).value = h;
    styleHeaderCell(fpHeader.getCell(i + 1), i >= 2 && i <= 4);
  });
  r++;

  const fpStartRow = r;
  const fpRows: Array<[number, string, number, number, number, number]> = [
    [
      1,
      '၆ လသက်တမ်း',
      Number(report.foreigner_6m_male || 0),
      Number(report.foreigner_6m_female || 0),
      Number(report.foreigner_6m_mmk || 0),
      Number(report.foreigner_6m_cny || 0),
    ],
    [
      2,
      '၁ နှစ်သက်တမ်း',
      Number(report.foreigner_1y_male || 0),
      Number(report.foreigner_1y_female || 0),
      Number(report.foreigner_1y_mmk || 0),
      Number(report.foreigner_1y_cny || 0),
    ],
  ];

  for (const [seq, label, male, female, mmk, cny] of fpRows) {
    const fpRow = ws.getRow(r);
    fpRow.height = 20;
    fpRow.getCell(1).value = seq;
    fpRow.getCell(2).value = label;
    fpRow.getCell(3).value = male;
    fpRow.getCell(4).value = female;
    fpRow.getCell(5).value = { formula: `SUM(C${r}:D${r})` };
    fpRow.getCell(6).value = mmk;
    fpRow.getCell(7).value = cny;
    styleDataCell(fpRow.getCell(1), 'center', false);
    styleDataCell(fpRow.getCell(2), 'left', false, true);
    styleDataCell(fpRow.getCell(3), 'right', true);
    styleDataCell(fpRow.getCell(4), 'right', true);
    styleDataCell(fpRow.getCell(5), 'right', true, true);
    styleDataCell(fpRow.getCell(6), 'right', true, true);
    styleDataCell(fpRow.getCell(7), 'right', true, true);
    r++;
  }

  ws.mergeCells(r, 1, r, 2);
  ws.getCell(r, 1).value = 'စုစုပေါင်း';
  for (let c = 3; c <= 7; c++) {
    const L = colLetter(c);
    ws.getCell(r, c).value = { formula: `SUM(${L}${fpStartRow}:${L}${r - 1})` };
  }
  styleTotalRow(ws.getRow(r), 7, [1, 2]);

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

  const workbook = buildTst10SheetWorkbook({
    mode: 'hq',
    headerOrgTitle: `${DEPARTMENT_NAME_MM} (ရုံးချုပ်)`,
    periodSubtitle: dateLabel,
    summaryRows,
    reports,
  });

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
 * Exports a Township Period Summary workbook (.xlsx) using the unified
 * TST-Standard 10-Sheet color-coded architecture (rows = Daily Dates within the selected period).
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

  const workbook = buildTst10SheetWorkbook({
    mode: 'township',
    headerOrgTitle: `${DEPARTMENT_NAME_MM} (${townshipName})`,
    periodSubtitle: periodLabel,
    summaryRows,
    reports: sortedReports,
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, buildTownshipPeriodFilename(periodType, fromDate, toDate, townshipName, 'xlsx'));
}
