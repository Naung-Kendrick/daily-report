import ExcelJS from 'exceljs';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';
import { buildMergedEthnicityList, normalizeEthnicityKey } from '@/lib/ethnicityUtils';
import { formatDateDDMMYYYY } from '@/lib/format';
import type { DailyReportWithEntries } from '@/types/report';

// TST Official Report Palette
const FONT_NAME = 'Pyidaungsu';
const NAVY_ARGB = 'FF1F3864'; // Title Banner & Total Border
const ROYAL_BLUE_ARGB = 'FF2F5597'; // Primary Header Row
const SUB_ICE_ARGB = 'FFD9E1F2'; // Sub-Header & Total Row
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

function configureA4Landscape(ws: ExcelJS.Worksheet, repeatRows = '1:5') {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    printTitlesRow: repeatRows,
    margins: {
      left: 0.25,
      right: 0.25,
      top: 0.3,
      bottom: 0.3,
      header: 0.15,
      footer: 0.15,
    },
  };
}

function addTstTitleBanner(
  ws: ExcelJS.Worksheet,
  totalCols: number,
  titleLine1: string,
  titleLine2: string
) {
  const endCol = colLetter(totalCols);
  ws.mergeCells(`A1:${endCol}1`);
  const c1 = ws.getCell('A1');
  c1.value = titleLine1;
  c1.font = { name: FONT_NAME, size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_ARGB } };
  c1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;

  ws.mergeCells(`A2:${endCol}2`);
  const c2 = ws.getCell('A2');
  c2.value = titleLine2;
  c2.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: NAVY_ARGB } };
  c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUB_ICE_ARGB } };
  c2.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 22;

  ws.getRow(3).height = 8;
}

function stylePrimaryHeader(cell: ExcelJS.Cell) {
  cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ROYAL_BLUE_ARGB } };
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  cell.border = THIN_BORDER;
}

function styleSubHeader(cell: ExcelJS.Cell) {
  cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: NAVY_ARGB } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUB_ICE_ARGB } };
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  cell.border = THIN_BORDER;
}

function styleDataCell(
  cell: ExcelJS.Cell,
  align: 'left' | 'center' | 'right',
  isNumber: boolean,
  isBold: boolean,
  isZebra: boolean,
  zeroDash = false
) {
  cell.font = { name: FONT_NAME, size: 10, bold: isBold, color: { argb: 'FF000000' } };
  cell.alignment = { horizontal: align, vertical: 'middle', wrapText: align === 'left' };
  cell.border = THIN_BORDER;
  if (isZebra) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_ARGB } };
  }
  if (isNumber) {
    cell.numFmt = zeroDash ? ZERO_DASH_FMT : '#,##0';
  }
}

function styleTotalRow(
  row: ExcelJS.Row,
  colCount: number,
  textCols: number[],
  zeroDashCols?: Set<number>
) {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: NAVY_ARGB } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUB_ICE_ARGB } };
    cell.border = TOTAL_BORDER;
    if (textCols.includes(c)) {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = zeroDashCols?.has(c) ? ZERO_DASH_FMT : '#,##0';
    }
  }
}

export interface TstSummaryRow {
  periodOrDate: string;
  officeOrLabel: string;
  households: number;
  pop_male: number;
  pop_female: number;
  u16_male: number;
  u16_female: number;
  a16_60_male: number;
  a16_60_female: number;
  o60_male: number;
  o60_female: number;
  rel_buddhist: number;
  rel_christian: number;
  rel_islam: number;
  rel_hindu: number;
  rel_animist: number;
  ethnicities: Record<string, number>;
  households_completed: number;
  household_fee: number;
  sc_male: number;
  sc_female: number;
  sc_fee: number;
  hh_bag_qty: number;
  hh_bag_fee: number;
  sc_bag_qty: number;
  sc_bag_fee: number;
  remarks: string;
}

interface OriginRowWithEth {
  entry_township: string;
  reporting_offices: string[];
  households: number;
  pop_male: number;
  pop_female: number;
  u16_total: number;
  a16_60_total: number;
  o60_total: number;
  rel_buddhist: number;
  rel_christian: number;
  rel_islam: number;
  rel_hindu: number;
  rel_animist: number;
  ethnicities: Record<string, number>;
}

function buildOriginRowsWithEthnicities(reports: DailyReportWithEntries[]): OriginRowWithEth[] {
  const map = new Map<string, OriginRowWithEth & { officeSet: Set<string> }>();
  for (const rep of reports) {
    for (const e of rep.population_entries) {
      const origin = (e.entry_township || '').trim() || rep.township_name;
      let acc = map.get(origin);
      if (!acc) {
        acc = {
          entry_township: origin,
          reporting_offices: [],
          officeSet: new Set<string>(),
          households: 0,
          pop_male: 0,
          pop_female: 0,
          u16_total: 0,
          a16_60_total: 0,
          o60_total: 0,
          rel_buddhist: 0,
          rel_christian: 0,
          rel_islam: 0,
          rel_hindu: 0,
          rel_animist: 0,
          ethnicities: {},
        };
        map.set(origin, acc);
      }
      acc.officeSet.add(rep.township_name);
      acc.households += Number(e.households || 0);
      acc.pop_male += Number(e.pop_male || 0);
      acc.pop_female += Number(e.pop_female || 0);
      acc.u16_total += Number(e.u16_male || 0) + Number(e.u16_female || 0);
      acc.a16_60_total += Number(e.a16_60_male || 0) + Number(e.a16_60_female || 0);
      acc.o60_total += Number(e.o60_male || 0) + Number(e.o60_female || 0);
      acc.rel_buddhist += Number(e.rel_buddhist || 0);
      acc.rel_christian += Number(e.rel_christian || 0);
      acc.rel_islam += Number(e.rel_islam || 0);
      acc.rel_hindu += Number(e.rel_hindu || 0);
      acc.rel_animist += Number(e.rel_animist || 0);
      for (const [rawK, v] of Object.entries(e.ethnicities || {})) {
        const k = normalizeEthnicityKey(rawK);
        const cnt = Number(v || 0);
        if (k && cnt > 0) {
          acc.ethnicities[k] = (acc.ethnicities[k] || 0) + cnt;
        }
      }
    }
  }
  return Array.from(map.values())
    .map(({ officeSet, ...rest }) => ({
      ...rest,
      reporting_offices: Array.from(officeSet).sort(),
    }))
    .sort((a, b) => b.pop_male + b.pop_female - (a.pop_male + a.pop_female));
}

export function buildTst6SheetWorkbook(params: {
  mode: 'hq' | 'township';
  headerOrgTitle: string;
  periodSubtitle: string;
  summaryRows: TstSummaryRow[];
  reports: DailyReportWithEntries[];
}): ExcelJS.Workbook {
  const { mode, headerOrgTitle, periodSubtitle, summaryRows, reports } = params;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = headerOrgTitle;
  workbook.created = new Date();

  // Collect all observed ethnicity keys & active ethnicities (total > 0)
  const ethTotalsMap: Record<string, number> = {};
  for (const row of summaryRows) {
    for (const [rawK, v] of Object.entries(row.ethnicities || {})) {
      const k = normalizeEthnicityKey(rawK);
      const cnt = Number(v || 0);
      if (k && cnt > 0) {
        ethTotalsMap[k] = (ethTotalsMap[k] || 0) + cnt;
      }
    }
  }
  for (const rep of reports) {
    for (const e of rep.population_entries) {
      for (const [rawK, v] of Object.entries(e.ethnicities || {})) {
        const k = normalizeEthnicityKey(rawK);
        const cnt = Number(v || 0);
        if (k && cnt > 0 && !(k in ethTotalsMap)) {
          ethTotalsMap[k] = cnt;
        }
      }
    }
  }

  const allEthnicities = buildMergedEthnicityList(Object.keys(ethTotalsMap));
  const activeEthnicities = allEthnicities.filter((k) => (ethTotalsMap[k] || 0) > 0);
  const entityColLabel = mode === 'hq' ? 'မြို့နယ်' : 'ဆောင်ရွက်သည့်ရုံး';
  const signOfficerLabel = mode === 'hq' ? 'ရုံးချုပ်တာဝန်ခံ' : 'မြို့နယ်တာဝန်ခံ';

  // ===========================================================================
  // SHEET 1: အသက်အပိုင်းအခြား (Age Groups)
  // ===========================================================================
  const ws1 = workbook.addWorksheet('အသက်အပိုင်းအခြား');
  configureA4Landscape(ws1, '1:5');
  const s1Cols = 17;
  addTstTitleBanner(ws1, s1Cols, headerOrgTitle, `${periodSubtitle} — အသက်အပိုင်းအခြား စာရင်းချုပ်`);

  ws1.getRow(4).height = 24;
  ws1.getRow(5).height = 22;
  const s1Singles: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'ကာလ / ရက်စွဲ'],
    [3, entityColLabel],
    [4, 'အထစ'],
    [17, 'မှတ်ချက်'],
  ];
  for (const [c, lbl] of s1Singles) {
    ws1.mergeCells(4, c, 5, c);
    ws1.getCell(4, c).value = lbl;
    stylePrimaryHeader(ws1.getCell(4, c));
    ws1.getCell(5, c).border = THIN_BORDER;
  }
  const s1Groups: Array<[number, number, string]> = [
    [5, 7, 'လူဦးရေပေါင်း'],
    [8, 10, '၁၆ နှစ်အောက်'],
    [11, 13, '၁၆-၆၀ နှစ်ကြား'],
    [14, 16, '၆၀ နှစ်အထက်'],
  ];
  for (const [sc, ec, lbl] of s1Groups) {
    ws1.mergeCells(4, sc, 4, ec);
    ws1.getCell(4, sc).value = lbl;
    stylePrimaryHeader(ws1.getCell(4, sc));
    ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
      ws1.getCell(4, sc + i).border = THIN_BORDER;
      ws1.getCell(5, sc + i).value = sub;
      styleSubHeader(ws1.getCell(5, sc + i));
    });
  }

  let r1 = 6;
  if (summaryRows.length === 0) {
    ws1.mergeCells(r1, 1, r1, s1Cols);
    ws1.getCell(r1, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws1.getCell(r1, 1), 'center', false, false, false);
  } else {
    summaryRows.forEach((item, idx) => {
      const row = ws1.getRow(r1);
      row.height = 21;
      const zebra = idx % 2 === 1;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.periodOrDate);
      row.getCell(3).value = sanitizeExcelText(item.officeOrLabel);
      row.getCell(4).value = item.households;
      row.getCell(5).value = item.pop_male;
      row.getCell(6).value = item.pop_female;
      row.getCell(7).value = { formula: `SUM(E${r1}:F${r1})` };
      row.getCell(8).value = item.u16_male;
      row.getCell(9).value = item.u16_female;
      row.getCell(10).value = { formula: `SUM(H${r1}:I${r1})` };
      row.getCell(11).value = item.a16_60_male;
      row.getCell(12).value = item.a16_60_female;
      row.getCell(13).value = { formula: `SUM(K${r1}:L${r1})` };
      row.getCell(14).value = item.o60_male;
      row.getCell(15).value = item.o60_female;
      row.getCell(16).value = { formula: `SUM(N${r1}:O${r1})` };
      row.getCell(17).value = sanitizeExcelText(item.remarks);

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'center', false, false, zebra);
      styleDataCell(row.getCell(3), 'left', false, true, zebra);
      for (let c = 4; c <= 16; c++) {
        styleDataCell(row.getCell(c), 'right', true, c === 7 || c === 10 || c === 13 || c === 16, zebra);
      }
      styleDataCell(row.getCell(17), 'left', false, false, zebra);
      r1++;
    });

    ws1.mergeCells(r1, 1, r1, 3);
    ws1.getCell(r1, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= 16; c++) {
      const L = colLetter(c);
      ws1.getCell(r1, c).value = { formula: `SUM(${L}6:${L}${r1 - 1})` };
    }
    ws1.getCell(r1, 17).value = '';
    styleTotalRow(ws1.getRow(r1), s1Cols, [1, 2, 3, 17]);
  }

  ws1.getColumn(1).width = 6;
  ws1.getColumn(2).width = 22;
  ws1.getColumn(3).width = 20;
  for (let c = 4; c <= 16; c++) ws1.getColumn(c).width = 11;
  ws1.getColumn(17).width = 18;

  // ===========================================================================
  // SHEET 2: ကိုးကွယ်သည့်ဘာသာ (Religions)
  // ===========================================================================
  const ws2 = workbook.addWorksheet('ကိုးကွယ်သည့်ဘာသာ');
  configureA4Landscape(ws2, '1:5');
  const s2Cols = 13;
  addTstTitleBanner(ws2, s2Cols, headerOrgTitle, `${periodSubtitle} — ကိုးကွယ်သည့်ဘာသာ စာရင်းချုပ်`);

  ws2.getRow(4).height = 24;
  ws2.getRow(5).height = 22;
  const s2Singles: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'ကာလ / ရက်စွဲ'],
    [3, entityColLabel],
    [4, 'အထစ'],
    [13, 'မှတ်ချက်'],
  ];
  for (const [c, lbl] of s2Singles) {
    ws2.mergeCells(4, c, 5, c);
    ws2.getCell(4, c).value = lbl;
    stylePrimaryHeader(ws2.getCell(4, c));
    ws2.getCell(5, c).border = THIN_BORDER;
  }
  ws2.mergeCells(4, 5, 4, 7);
  ws2.getCell(4, 5).value = 'လူဦးရေပေါင်း';
  stylePrimaryHeader(ws2.getCell(4, 5));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws2.getCell(4, 5 + i).border = THIN_BORDER;
    ws2.getCell(5, 5 + i).value = sub;
    styleSubHeader(ws2.getCell(5, 5 + i));
  });

  ws2.mergeCells(4, 8, 4, 12);
  ws2.getCell(4, 8).value = 'ကိုးကွယ်သည့်ဘာသာ';
  stylePrimaryHeader(ws2.getCell(4, 8));
  ['ဗုဒ္ဓ', 'ခရစ်ယာန်', 'အစ္စလာမ်', 'ဟိန္ဒူ', 'နတ်'].forEach((sub, i) => {
    ws2.getCell(4, 8 + i).border = THIN_BORDER;
    ws2.getCell(5, 8 + i).value = sub;
    styleSubHeader(ws2.getCell(5, 8 + i));
  });

  let r2 = 6;
  if (summaryRows.length === 0) {
    ws2.mergeCells(r2, 1, r2, s2Cols);
    ws2.getCell(r2, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws2.getCell(r2, 1), 'center', false, false, false);
  } else {
    summaryRows.forEach((item, idx) => {
      const row = ws2.getRow(r2);
      row.height = 21;
      const zebra = idx % 2 === 1;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.periodOrDate);
      row.getCell(3).value = sanitizeExcelText(item.officeOrLabel);
      row.getCell(4).value = item.households;
      row.getCell(5).value = item.pop_male;
      row.getCell(6).value = item.pop_female;
      row.getCell(7).value = { formula: `SUM(E${r2}:F${r2})` };
      row.getCell(8).value = item.rel_buddhist;
      row.getCell(9).value = item.rel_christian;
      row.getCell(10).value = item.rel_islam;
      row.getCell(11).value = item.rel_hindu;
      row.getCell(12).value = item.rel_animist;
      row.getCell(13).value = sanitizeExcelText(item.remarks);

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'center', false, false, zebra);
      styleDataCell(row.getCell(3), 'left', false, true, zebra);
      for (let c = 4; c <= 12; c++) {
        styleDataCell(row.getCell(c), 'right', true, c === 7, zebra);
      }
      styleDataCell(row.getCell(13), 'left', false, false, zebra);
      r2++;
    });

    ws2.mergeCells(r2, 1, r2, 3);
    ws2.getCell(r2, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= 12; c++) {
      const L = colLetter(c);
      ws2.getCell(r2, c).value = { formula: `SUM(${L}6:${L}${r2 - 1})` };
    }
    ws2.getCell(r2, 13).value = '';
    styleTotalRow(ws2.getRow(r2), s2Cols, [1, 2, 3, 13]);
  }

  ws2.getColumn(1).width = 6;
  ws2.getColumn(2).width = 22;
  ws2.getColumn(3).width = 20;
  for (let c = 4; c <= 12; c++) ws2.getColumn(c).width = 12;
  ws2.getColumn(13).width = 18;

  // ===========================================================================
  // SHEET 3: လူမျိုးအလိုက် (Horizontal Matrix — ALL 50 Master + Dynamic Custom)
  // ===========================================================================
  const ws3 = workbook.addWorksheet('လူမျိုးအလိုက်');
  configureA4Landscape(ws3, '1:5');
  const ethStartCol = 7;
  const ethEndCol = ethStartCol + allEthnicities.length - 1;
  const s3TotalCol = ethEndCol + 1;
  addTstTitleBanner(
    ws3,
    s3TotalCol,
    headerOrgTitle,
    `${periodSubtitle} — လူမျိုးအလိုက် စုပေါင်းစာရင်း (လူမျိုး ${allEthnicities.length} မျိုး)`
  );

  ws3.getRow(4).height = 24;
  ws3.getRow(5).height = 24;
  [
    [1, 'စဉ်'],
    [2, 'ကာလ / ရက်စွဲ'],
    [3, entityColLabel],
    [s3TotalCol, 'လူမျိုးပေါင်း'],
  ].forEach(([c, lbl]) => {
    ws3.mergeCells(4, c as number, 5, c as number);
    ws3.getCell(4, c as number).value = lbl as string;
    stylePrimaryHeader(ws3.getCell(4, c as number));
    ws3.getCell(5, c as number).border = THIN_BORDER;
  });

  ws3.mergeCells(4, 4, 4, 6);
  ws3.getCell(4, 4).value = 'လူဦးရေပေါင်း';
  stylePrimaryHeader(ws3.getCell(4, 4));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws3.getCell(4, 4 + i).border = THIN_BORDER;
    ws3.getCell(5, 4 + i).value = sub;
    styleSubHeader(ws3.getCell(5, 4 + i));
  });

  ws3.mergeCells(4, ethStartCol, 4, ethEndCol);
  ws3.getCell(4, ethStartCol).value = 'လူမျိုးအလိုက်';
  stylePrimaryHeader(ws3.getCell(4, ethStartCol));
  allEthnicities.forEach((eth, i) => {
    const c = ethStartCol + i;
    ws3.getCell(4, c).border = THIN_BORDER;
    ws3.getCell(5, c).value = sanitizeExcelText(eth);
    styleSubHeader(ws3.getCell(5, c));
  });

  const ethZeroDashCols = new Set<number>();
  for (let c = ethStartCol; c <= ethEndCol; c++) ethZeroDashCols.add(c);

  let r3 = 6;
  if (summaryRows.length === 0) {
    ws3.mergeCells(r3, 1, r3, s3TotalCol);
    ws3.getCell(r3, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws3.getCell(r3, 1), 'center', false, false, false);
  } else {
    const startEthL = colLetter(ethStartCol);
    const endEthL = colLetter(ethEndCol);
    summaryRows.forEach((item, idx) => {
      const row = ws3.getRow(r3);
      row.height = 21;
      const zebra = idx % 2 === 1;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.periodOrDate);
      row.getCell(3).value = sanitizeExcelText(item.officeOrLabel);
      row.getCell(4).value = item.pop_male;
      row.getCell(5).value = item.pop_female;
      row.getCell(6).value = { formula: `SUM(D${r3}:E${r3})` };

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'center', false, false, zebra);
      styleDataCell(row.getCell(3), 'left', false, true, zebra);
      styleDataCell(row.getCell(4), 'right', true, false, zebra);
      styleDataCell(row.getCell(5), 'right', true, false, zebra);
      styleDataCell(row.getCell(6), 'right', true, true, zebra);

      allEthnicities.forEach((eth, i) => {
        const c = ethStartCol + i;
        row.getCell(c).value = Number(item.ethnicities[eth] || 0);
        styleDataCell(row.getCell(c), 'right', true, false, zebra, true);
      });

      row.getCell(s3TotalCol).value = { formula: `SUM(${startEthL}${r3}:${endEthL}${r3})` };
      styleDataCell(row.getCell(s3TotalCol), 'right', true, true, zebra);
      r3++;
    });

    ws3.mergeCells(r3, 1, r3, 3);
    ws3.getCell(r3, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= s3TotalCol; c++) {
      const L = colLetter(c);
      ws3.getCell(r3, c).value = { formula: `SUM(${L}6:${L}${r3 - 1})` };
    }
    styleTotalRow(ws3.getRow(r3), s3TotalCol, [1, 2, 3], ethZeroDashCols);
  }

  ws3.getColumn(1).width = 6;
  ws3.getColumn(2).width = 22;
  ws3.getColumn(3).width = 20;
  for (let c = 4; c <= 6; c++) ws3.getColumn(c).width = 11;
  for (let c = ethStartCol; c <= ethEndCol; c++) ws3.getColumn(c).width = 11;
  ws3.getColumn(s3TotalCol).width = 13;

  // ===========================================================================
  // SHEET 4: SmartCard_ငွေစာရင်း (Smart Card & Fee Collection)
  // ===========================================================================
  const ws4 = workbook.addWorksheet('SmartCard_ငွေစာရင်း');
  configureA4Landscape(ws4, '1:5');
  const s4Cols = 15;
  addTstTitleBanner(
    ws4,
    s4Cols,
    headerOrgTitle,
    `${periodSubtitle} — Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (ကျပ်)`
  );

  ws4.getRow(4).height = 24;
  ws4.getRow(5).height = 22;
  const s4Singles: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'ကာလ / ရက်စွဲ'],
    [3, entityColLabel],
    [4, 'အထစ ပြီးစီးမှု'],
    [5, 'အထစ ကောက်ခံငွေ'],
    [9, 'Smart Card ကောက်ခံငွေ'],
    [10, 'အထစအိတ် (ခု)'],
    [11, 'အထစအိတ်ငွေ'],
    [12, 'SC အိတ် (ခု)'],
    [13, 'SC အိတ်ငွေ'],
    [14, 'စုစုပေါင်း ကောက်ခံရရှိငွေ (ကျပ်)'],
    [15, 'မှတ်ချက်'],
  ];
  for (const [c, lbl] of s4Singles) {
    ws4.mergeCells(4, c, 5, c);
    ws4.getCell(4, c).value = lbl;
    stylePrimaryHeader(ws4.getCell(4, c));
    ws4.getCell(5, c).border = THIN_BORDER;
  }
  ws4.mergeCells(4, 6, 4, 8);
  ws4.getCell(4, 6).value = 'Smart Card ထုတ်ပေးမှု';
  stylePrimaryHeader(ws4.getCell(4, 6));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws4.getCell(4, 6 + i).border = THIN_BORDER;
    ws4.getCell(5, 6 + i).value = sub;
    styleSubHeader(ws4.getCell(5, 6 + i));
  });

  let r4 = 6;
  if (summaryRows.length === 0) {
    ws4.mergeCells(r4, 1, r4, s4Cols);
    ws4.getCell(r4, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws4.getCell(r4, 1), 'center', false, false, false);
    r4++;
  } else {
    summaryRows.forEach((item, idx) => {
      const row = ws4.getRow(r4);
      row.height = 21;
      const zebra = idx % 2 === 1;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.periodOrDate);
      row.getCell(3).value = sanitizeExcelText(item.officeOrLabel);
      row.getCell(4).value = item.households_completed;
      row.getCell(5).value = item.household_fee;
      row.getCell(6).value = item.sc_male;
      row.getCell(7).value = item.sc_female;
      row.getCell(8).value = { formula: `SUM(F${r4}:G${r4})` };
      row.getCell(9).value = item.sc_fee;
      row.getCell(10).value = item.hh_bag_qty;
      row.getCell(11).value = item.hh_bag_fee;
      row.getCell(12).value = item.sc_bag_qty;
      row.getCell(13).value = item.sc_bag_fee;
      row.getCell(14).value = { formula: `E${r4}+I${r4}+K${r4}+M${r4}` };
      row.getCell(15).value = sanitizeExcelText(item.remarks);

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'center', false, false, zebra);
      styleDataCell(row.getCell(3), 'left', false, true, zebra);
      for (let c = 4; c <= 14; c++) {
        styleDataCell(row.getCell(c), 'right', true, c === 8 || c === 14, zebra);
      }
      styleDataCell(row.getCell(15), 'left', false, false, zebra);
      r4++;
    });

    ws4.mergeCells(r4, 1, r4, 3);
    ws4.getCell(r4, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= 14; c++) {
      const L = colLetter(c);
      ws4.getCell(r4, c).value = { formula: `SUM(${L}6:${L}${r4 - 1})` };
    }
    ws4.getCell(r4, 15).value = '';
    styleTotalRow(ws4.getRow(r4), s4Cols, [1, 2, 3, 15]);
    r4++;
  }

  // Official Signature Footer on Sheet 4
  const sigRow = r4 + 2;
  ws4.mergeCells(sigRow, 1, sigRow, 4);
  ws4.getCell(sigRow, 1).value = 'စာရင်းပြုစုသူ - ________________________';
  ws4.getCell(sigRow, 1).font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: NAVY_ARGB } };
  ws4.getCell(sigRow, 1).alignment = { horizontal: 'center', vertical: 'middle' };

  ws4.mergeCells(sigRow, 6, sigRow, 10);
  ws4.getCell(sigRow, 6).value = 'စစ်ဆေးသူ - ________________________';
  ws4.getCell(sigRow, 6).font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: NAVY_ARGB } };
  ws4.getCell(sigRow, 6).alignment = { horizontal: 'center', vertical: 'middle' };

  ws4.mergeCells(sigRow, 12, sigRow, 15);
  ws4.getCell(sigRow, 12).value = `${signOfficerLabel} - ________________________`;
  ws4.getCell(sigRow, 12).font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: NAVY_ARGB } };
  ws4.getCell(sigRow, 12).alignment = { horizontal: 'center', vertical: 'middle' };
  ws4.getRow(sigRow).height = 26;

  ws4.getColumn(1).width = 6;
  ws4.getColumn(2).width = 22;
  ws4.getColumn(3).width = 20;
  for (let c = 4; c <= 13; c++) ws4.getColumn(c).width = 13;
  ws4.getColumn(14).width = 18;
  ws4.getColumn(15).width = 18;

  // ===========================================================================
  // SHEET 5: နေရပ်မြို့နယ်အလိုက် (Origin Township Summary + Active Ethnicities)
  // ===========================================================================
  const ws5 = workbook.addWorksheet('နေရပ်မြို့နယ်အလိုက်');
  configureA4Landscape(ws5, '1:5');
  const originRows = buildOriginRowsWithEthnicities(reports);
  const s5EthStart = 16;
  const s5EthEnd = activeEthnicities.length > 0 ? s5EthStart + activeEthnicities.length - 1 : 15;
  const s5TotalEthCol = activeEthnicities.length > 0 ? s5EthEnd + 1 : 0;
  const s5Cols = activeEthnicities.length > 0 ? s5TotalEthCol : 15;

  addTstTitleBanner(
    ws5,
    s5Cols,
    headerOrgTitle,
    `${periodSubtitle} — နေရပ်မြို့နယ်အလိုက် စုပေါင်းစာရင်း (${originRows.length} မြို့နယ်)`
  );

  ws5.getRow(4).height = 24;
  ws5.getRow(5).height = 24;
  const s5Singles: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'နေရပ်မြို့နယ်'],
    [3, 'ဆောင်ရွက်ခဲ့သည့်ရုံးများ'],
    [4, 'အထစ'],
    [8, '၁၆ အောက် (ပေါင်း)'],
    [9, '၁၆-၆၀ ကြား (ပေါင်း)'],
    [10, '၆၀ အထက် (ပေါင်း)'],
  ];
  if (s5TotalEthCol > 0) s5Singles.push([s5TotalEthCol, 'လူမျိုးပေါင်း']);
  for (const [c, lbl] of s5Singles) {
    ws5.mergeCells(4, c, 5, c);
    ws5.getCell(4, c).value = lbl;
    stylePrimaryHeader(ws5.getCell(4, c));
    ws5.getCell(5, c).border = THIN_BORDER;
  }

  ws5.mergeCells(4, 5, 4, 7);
  ws5.getCell(4, 5).value = 'လူဦးရေပေါင်း';
  stylePrimaryHeader(ws5.getCell(4, 5));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws5.getCell(4, 5 + i).border = THIN_BORDER;
    ws5.getCell(5, 5 + i).value = sub;
    styleSubHeader(ws5.getCell(5, 5 + i));
  });

  ws5.mergeCells(4, 11, 4, 15);
  ws5.getCell(4, 11).value = 'ကိုးကွယ်သည့်ဘာသာ';
  stylePrimaryHeader(ws5.getCell(4, 11));
  ['ဗုဒ္ဓ', 'ခရစ်ယာန်', 'အစ္စလာမ်', 'ဟိန္ဒူ', 'နတ်'].forEach((sub, i) => {
    ws5.getCell(4, 11 + i).border = THIN_BORDER;
    ws5.getCell(5, 11 + i).value = sub;
    styleSubHeader(ws5.getCell(5, 11 + i));
  });

  const s5ZeroDashCols = new Set<number>();
  if (activeEthnicities.length > 0) {
    ws5.mergeCells(4, s5EthStart, 4, s5EthEnd);
    ws5.getCell(4, s5EthStart).value = 'လူမျိုးအလိုက်';
    stylePrimaryHeader(ws5.getCell(4, s5EthStart));
    activeEthnicities.forEach((eth, i) => {
      const c = s5EthStart + i;
      s5ZeroDashCols.add(c);
      ws5.getCell(4, c).border = THIN_BORDER;
      ws5.getCell(5, c).value = sanitizeExcelText(eth);
      styleSubHeader(ws5.getCell(5, c));
    });
  }

  let r5 = 6;
  if (originRows.length === 0) {
    ws5.mergeCells(r5, 1, r5, s5Cols);
    ws5.getCell(r5, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း နေရပ်မြို့နယ် စာရင်းမရှိပါ';
    styleDataCell(ws5.getCell(r5, 1), 'center', false, false, false);
  } else {
    const s5EthL1 = colLetter(s5EthStart);
    const s5EthL2 = colLetter(s5EthEnd);
    originRows.forEach((item, idx) => {
      const row = ws5.getRow(r5);
      row.height = 21;
      const zebra = idx % 2 === 1;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.entry_township);
      row.getCell(3).value = sanitizeExcelText(item.reporting_offices.join('၊ '));
      row.getCell(4).value = item.households;
      row.getCell(5).value = item.pop_male;
      row.getCell(6).value = item.pop_female;
      row.getCell(7).value = { formula: `SUM(E${r5}:F${r5})` };
      row.getCell(8).value = item.u16_total;
      row.getCell(9).value = item.a16_60_total;
      row.getCell(10).value = item.o60_total;
      row.getCell(11).value = item.rel_buddhist;
      row.getCell(12).value = item.rel_christian;
      row.getCell(13).value = item.rel_islam;
      row.getCell(14).value = item.rel_hindu;
      row.getCell(15).value = item.rel_animist;

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'left', false, true, zebra);
      styleDataCell(row.getCell(3), 'left', false, false, zebra);
      for (let c = 4; c <= 15; c++) {
        styleDataCell(row.getCell(c), 'right', true, c === 7, zebra);
      }

      if (activeEthnicities.length > 0) {
        activeEthnicities.forEach((eth, i) => {
          const c = s5EthStart + i;
          row.getCell(c).value = Number(item.ethnicities[eth] || 0);
          styleDataCell(row.getCell(c), 'right', true, false, zebra, true);
        });
        row.getCell(s5TotalEthCol).value = { formula: `SUM(${s5EthL1}${r5}:${s5EthL2}${r5})` };
        styleDataCell(row.getCell(s5TotalEthCol), 'right', true, true, zebra);
      }
      r5++;
    });

    ws5.mergeCells(r5, 1, r5, 3);
    ws5.getCell(r5, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= s5Cols; c++) {
      const L = colLetter(c);
      ws5.getCell(r5, c).value = { formula: `SUM(${L}6:${L}${r5 - 1})` };
    }
    styleTotalRow(ws5.getRow(r5), s5Cols, [1, 2, 3], s5ZeroDashCols);
  }

  ws5.getColumn(1).width = 6;
  ws5.getColumn(2).width = 20;
  ws5.getColumn(3).width = 26;
  for (let c = 4; c <= s5Cols; c++) ws5.getColumn(c).width = 11.5;

  // ===========================================================================
  // SHEET 6: ရပ်ကွက်_ကျေးရွာ_အသေးစိတ် (Full Ward/Village Tract/Village Log)
  // ===========================================================================
  const ws6 = workbook.addWorksheet('ရပ်ကွက်_ကျေးရွာ_အသေးစိတ်');
  configureA4Landscape(ws6, '1:5');
  const s6EthStart = 23;
  const s6EthEnd = activeEthnicities.length > 0 ? s6EthStart + activeEthnicities.length - 1 : 22;
  const s6TotalEthCol = activeEthnicities.length > 0 ? s6EthEnd + 1 : 0;
  const s6RemarksCol = activeEthnicities.length > 0 ? s6TotalEthCol + 1 : 23;
  const s6Cols = s6RemarksCol;

  addTstTitleBanner(
    ws6,
    s6Cols,
    headerOrgTitle,
    `${periodSubtitle} — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် အသေးစိတ်မှတ်တမ်း`
  );

  ws6.getRow(4).height = 24;
  ws6.getRow(5).height = 24;
  const s6Singles: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'ရက်စွဲ'],
    [3, 'ဆောင်ရွက်သည့်ရုံး'],
    [4, 'နေရပ်မြို့နယ်'],
    [5, 'ရပ်ကွက်'],
    [6, 'အုပ်စု'],
    [7, 'ကျေးရွာ'],
    [8, 'အထစ'],
    [s6RemarksCol, 'မှတ်ချက်'],
  ];
  if (s6TotalEthCol > 0) s6Singles.push([s6TotalEthCol, 'လူမျိုးပေါင်း']);
  for (const [c, lbl] of s6Singles) {
    ws6.mergeCells(4, c, 5, c);
    ws6.getCell(4, c).value = lbl;
    stylePrimaryHeader(ws6.getCell(4, c));
    ws6.getCell(5, c).border = THIN_BORDER;
  }

  ws6.mergeCells(4, 9, 4, 11);
  ws6.getCell(4, 9).value = 'လူဦးရေပေါင်း';
  stylePrimaryHeader(ws6.getCell(4, 9));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws6.getCell(4, 9 + i).border = THIN_BORDER;
    ws6.getCell(5, 9 + i).value = sub;
    styleSubHeader(ws6.getCell(5, 9 + i));
  });

  const s6AgeGroups: Array<[number, number, string]> = [
    [12, 13, '၁၆ နှစ်အောက်'],
    [14, 15, '၁၆-၆၀ နှစ်ကြား'],
    [16, 17, '၆၀ နှစ်အထက်'],
  ];
  for (const [sc, ec, lbl] of s6AgeGroups) {
    ws6.mergeCells(4, sc, 4, ec);
    ws6.getCell(4, sc).value = lbl;
    stylePrimaryHeader(ws6.getCell(4, sc));
    ['ကျား', 'မ'].forEach((sub, i) => {
      ws6.getCell(4, sc + i).border = THIN_BORDER;
      ws6.getCell(5, sc + i).value = sub;
      styleSubHeader(ws6.getCell(5, sc + i));
    });
  }

  ws6.mergeCells(4, 18, 4, 22);
  ws6.getCell(4, 18).value = 'ကိုးကွယ်သည့်ဘာသာ';
  stylePrimaryHeader(ws6.getCell(4, 18));
  ['ဗုဒ္ဓ', 'ခရစ်ယာန်', 'အစ္စလာမ်', 'ဟိန္ဒူ', 'နတ်'].forEach((sub, i) => {
    ws6.getCell(4, 18 + i).border = THIN_BORDER;
    ws6.getCell(5, 18 + i).value = sub;
    styleSubHeader(ws6.getCell(5, 18 + i));
  });

  const s6ZeroDashCols = new Set<number>();
  if (activeEthnicities.length > 0) {
    ws6.mergeCells(4, s6EthStart, 4, s6EthEnd);
    ws6.getCell(4, s6EthStart).value = 'လူမျိုးအလိုက်';
    stylePrimaryHeader(ws6.getCell(4, s6EthStart));
    activeEthnicities.forEach((eth, i) => {
      const c = s6EthStart + i;
      s6ZeroDashCols.add(c);
      ws6.getCell(4, c).border = THIN_BORDER;
      ws6.getCell(5, c).value = sanitizeExcelText(eth);
      styleSubHeader(ws6.getCell(5, c));
    });
  }

  const sortedReports = [...reports].sort(
    (a, b) =>
      a.report_date.localeCompare(b.report_date) ||
      a.township_name.localeCompare(b.township_name)
  );

  let r6 = 6;
  let seq = 1;
  const s6EthL1 = colLetter(s6EthStart);
  const s6EthL2 = colLetter(s6EthEnd);

  for (const rep of sortedReports) {
    for (const entry of rep.population_entries) {
      const row = ws6.getRow(r6);
      row.height = 20;
      const zebra = (seq - 1) % 2 === 1;
      row.getCell(1).value = seq++;
      row.getCell(2).value = formatDateDDMMYYYY(rep.report_date);
      row.getCell(3).value = sanitizeExcelText(rep.township_name);
      row.getCell(4).value = sanitizeExcelText(
        (entry.entry_township || '').trim() || rep.township_name
      );
      row.getCell(5).value = sanitizeExcelText(entry.ward || '');
      row.getCell(6).value = sanitizeExcelText(entry.village_tract || '');
      row.getCell(7).value = sanitizeExcelText(entry.village || '');
      row.getCell(8).value = Number(entry.households || 0);
      row.getCell(9).value = Number(entry.pop_male || 0);
      row.getCell(10).value = Number(entry.pop_female || 0);
      row.getCell(11).value = { formula: `SUM(I${r6}:J${r6})` };
      row.getCell(12).value = Number(entry.u16_male || 0);
      row.getCell(13).value = Number(entry.u16_female || 0);
      row.getCell(14).value = Number(entry.a16_60_male || 0);
      row.getCell(15).value = Number(entry.a16_60_female || 0);
      row.getCell(16).value = Number(entry.o60_male || 0);
      row.getCell(17).value = Number(entry.o60_female || 0);
      row.getCell(18).value = Number(entry.rel_buddhist || 0);
      row.getCell(19).value = Number(entry.rel_christian || 0);
      row.getCell(20).value = Number(entry.rel_islam || 0);
      row.getCell(21).value = Number(entry.rel_hindu || 0);
      row.getCell(22).value = Number(entry.rel_animist || 0);

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'center', false, false, zebra);
      styleDataCell(row.getCell(3), 'left', false, false, zebra);
      styleDataCell(row.getCell(4), 'left', false, true, zebra);
      styleDataCell(row.getCell(5), 'left', false, false, zebra);
      styleDataCell(row.getCell(6), 'left', false, false, zebra);
      styleDataCell(row.getCell(7), 'left', false, false, zebra);
      for (let c = 8; c <= 22; c++) {
        styleDataCell(row.getCell(c), 'right', true, c === 11, zebra);
      }

      if (activeEthnicities.length > 0) {
        activeEthnicities.forEach((eth, i) => {
          const c = s6EthStart + i;
          row.getCell(c).value = Number(entry.ethnicities?.[eth] || 0);
          styleDataCell(row.getCell(c), 'right', true, false, zebra, true);
        });
        row.getCell(s6TotalEthCol).value = { formula: `SUM(${s6EthL1}${r6}:${s6EthL2}${r6})` };
        styleDataCell(row.getCell(s6TotalEthCol), 'right', true, true, zebra);
      }

      row.getCell(s6RemarksCol).value = sanitizeExcelText(entry.remarks || '');
      styleDataCell(row.getCell(s6RemarksCol), 'left', false, false, zebra);
      r6++;
    }
  }

  if (r6 === 6) {
    ws6.mergeCells(r6, 1, r6, s6Cols);
    ws6.getCell(r6, 1).value =
      'ရွေးချယ်ထားသော ကာလအတွင်း ရပ်ကွက်/ကျေးရွာ လူဦးရေစာရင်း မရှိပါ (Smart Card သီးသန့်ဖြစ်နိုင်ပါသည်)';
    styleDataCell(ws6.getCell(r6, 1), 'center', false, false, false);
  } else {
    ws6.mergeCells(r6, 1, r6, 7);
    ws6.getCell(r6, 1).value = 'စုစုပေါင်း';
    for (let c = 8; c < s6RemarksCol; c++) {
      const L = colLetter(c);
      ws6.getCell(r6, c).value = { formula: `SUM(${L}6:${L}${r6 - 1})` };
    }
    ws6.getCell(r6, s6RemarksCol).value = '';
    styleTotalRow(
      ws6.getRow(r6),
      s6Cols,
      [1, 2, 3, 4, 5, 6, 7, s6RemarksCol],
      s6ZeroDashCols
    );
  }

  ws6.getColumn(1).width = 6;
  ws6.getColumn(2).width = 12;
  ws6.getColumn(3).width = 18;
  ws6.getColumn(4).width = 18;
  ws6.getColumn(5).width = 15;
  ws6.getColumn(6).width = 15;
  ws6.getColumn(7).width = 15;
  for (let c = 8; c < s6RemarksCol; c++) ws6.getColumn(c).width = 10.5;
  ws6.getColumn(s6RemarksCol).width = 18;

  // Keep DEPARTMENT_NAME_MM referenced if caller passes custom title
  if (!workbook.creator) workbook.creator = DEPARTMENT_NAME_MM;

  return workbook;
}
