import ExcelJS from 'exceljs';
import { DEPARTMENT_NAME_MM } from '@/constants/reportData';
import { buildMergedEthnicityList, normalizeEthnicityKey } from '@/lib/ethnicityUtils';
import { formatDateDDMMYYYY } from '@/lib/format';
import type { DailyReportWithEntries } from '@/types/report';

// TST Official Report Palette
const FONT_NAME = 'Pyidaungsu';
const NAVY_ARGB = 'FF1F3864'; // Title Banner, Total Border & Group 1 Tab Color
const ROYAL_BLUE_ARGB = 'FF2F5597'; // Primary Header Row
const SUB_ICE_ARGB = 'FFD9E1F2'; // Sub-Header & Total Row
const ZEBRA_ARGB = 'FFF7F9FC'; // Alternating Soft Tint Data Rows
const BORDER_COLOR = 'FFCBD5E0';
const ZERO_DASH_FMT = '#,##0;-#,##0;"-"';

// Group Tab Colors
const TAB_COLOR_GROUP1 = 'FF1F3864'; // Deep Navy — Reporting Office Summary (Sheets 1-4)
const TAB_COLOR_GROUP2 = 'FF1B5E20'; // Deep Emerald — Origin Township Summary (Sheets 5-7)
const TAB_COLOR_GROUP3 = 'FFB45309'; // Warm Amber — Village Daily Log (Sheets 8-10)
const TAB_COLOR_GROUP4 = 'FF5B21B6'; // Deep Purple — Foreigner Temporary Resident Permits (Sheet 11)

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

function createColoredSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  tabArgb: string
): ExcelJS.Worksheet {
  const ws = workbook.addWorksheet(name, {
    properties: {
      tabColor: { argb: tabArgb },
    },
  });
  configureA4Landscape(ws, '1:5');
  return ws;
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
  cell.alignment = {
    horizontal: isNumber ? 'center' : align,
    vertical: 'middle',
    wrapText: !isNumber,
  };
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
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    if (!textCols.includes(c)) {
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
  foreigner_6m_male?: number;
  foreigner_6m_female?: number;
  foreigner_6m_mmk?: number;
  foreigner_6m_cny?: number;
  foreigner_1y_male?: number;
  foreigner_1y_female?: number;
  foreigner_1y_mmk?: number;
  foreigner_1y_cny?: number;
  remarks: string;
}

export interface OriginRowDetailed {
  entry_township: string;
  reporting_offices: string[];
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
}

export interface DailyLogEntry {
  id: string;
  row_order: number;
  report_date: string;
  reporting_office: string;
  entry_township: string;
  ward: string;
  village_tract: string;
  village: string;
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
  remarks: string;
}

/**
 * Aggregates population_entries grouped by origin township (`entry_township`),
 * ordered by total population DESC. Shared by both 10-sheet Excel and Split PDF.
 */
export function buildOriginRowsDetailed(
  reports: DailyReportWithEntries[]
): OriginRowDetailed[] {
  const map = new Map<string, OriginRowDetailed & { officeSet: Set<string> }>();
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
        };
        map.set(origin, acc);
      }
      acc.officeSet.add(rep.township_name);
      acc.households += Number(e.households || 0);
      acc.pop_male += Number(e.pop_male || 0);
      acc.pop_female += Number(e.pop_female || 0);
      acc.u16_male += Number(e.u16_male || 0);
      acc.u16_female += Number(e.u16_female || 0);
      acc.a16_60_male += Number(e.a16_60_male || 0);
      acc.a16_60_female += Number(e.a16_60_female || 0);
      acc.o60_male += Number(e.o60_male || 0);
      acc.o60_female += Number(e.o60_female || 0);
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

/**
 * Flattens all population_entries into an ungrouped Daily Log ordered deterministically by:
 * report_date ASC, reporting_office ASC, entry_township ASC, id ASC.
 * Never merges rows across dates so daily audit trails remain exact.
 */
export function flattenDailyLogRows(
  reports: DailyReportWithEntries[]
): DailyLogEntry[] {
  const rows: DailyLogEntry[] = [];
  for (const rep of reports) {
    for (const e of rep.population_entries) {
      const normalizedEth: Record<string, number> = {};
      for (const [rawK, v] of Object.entries(e.ethnicities || {})) {
        const k = normalizeEthnicityKey(rawK);
        const cnt = Number(v || 0);
        if (k && cnt > 0) {
          normalizedEth[k] = (normalizedEth[k] || 0) + cnt;
        }
      }
      rows.push({
        id: e.id || `${rep.id || rep.report_date}-${e.row_order}`,
        row_order: Number(e.row_order || 0),
        report_date: rep.report_date,
        reporting_office: rep.township_name,
        entry_township: (e.entry_township || '').trim() || rep.township_name,
        ward: (e.ward || '').trim(),
        village_tract: (e.village_tract || '').trim(),
        village: (e.village || '').trim(),
        households: Number(e.households || 0),
        pop_male: Number(e.pop_male || 0),
        pop_female: Number(e.pop_female || 0),
        u16_male: Number(e.u16_male || 0),
        u16_female: Number(e.u16_female || 0),
        a16_60_male: Number(e.a16_60_male || 0),
        a16_60_female: Number(e.a16_60_female || 0),
        o60_male: Number(e.o60_male || 0),
        o60_female: Number(e.o60_female || 0),
        rel_buddhist: Number(e.rel_buddhist || 0),
        rel_christian: Number(e.rel_christian || 0),
        rel_islam: Number(e.rel_islam || 0),
        rel_hindu: Number(e.rel_hindu || 0),
        rel_animist: Number(e.rel_animist || 0),
        ethnicities: normalizedEth,
        remarks: (e.remarks || '').trim(),
      });
    }
  }

  return rows.sort(
    (a, b) =>
      a.report_date.localeCompare(b.report_date) ||
      a.reporting_office.localeCompare(b.reporting_office) ||
      a.entry_township.localeCompare(b.entry_township) ||
      a.id.localeCompare(b.id) ||
      a.row_order - b.row_order
  );
}

export function buildTst10SheetWorkbook(params: {
  mode: 'hq' | 'township';
  headerOrgTitle: string;
  periodSubtitle: string;
  summaryRows: TstSummaryRow[];
  reports: DailyReportWithEntries[];
}): ExcelJS.Workbook {
  const { mode, headerOrgTitle, periodSubtitle, summaryRows, reports } = params;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = headerOrgTitle || DEPARTMENT_NAME_MM;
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

  // Ordered by Master List (50) + Dynamic Custom Ethnicities
  const allEthnicities = buildMergedEthnicityList(Object.keys(ethTotalsMap));
  const activeEthnicities = allEthnicities.filter((k) => (ethTotalsMap[k] || 0) > 0);
  const entityColLabel = mode === 'hq' ? 'မြို့နယ်' : 'ဆောင်ရွက်သည့်ရုံး';
  const signOfficerLabel = mode === 'hq' ? 'ရုံးချုပ်တာဝန်ခံ' : 'မြို့နယ်တာဝန်ခံ';

  const originRows = buildOriginRowsDetailed(reports);
  const dailyLogRows = flattenDailyLogRows(reports);
  const showOfficeColInLog = mode === 'hq';

  // ===========================================================================
  // GROUP 1: REPORTING OFFICE SUMMARY (Tab Color: Deep Navy #1F3864)
  // ===========================================================================

  // ---------------------------------------------------------------------------
  // SHEET 1: ၁_အသက်အပိုင်းအခြား
  // ---------------------------------------------------------------------------
  const ws1 = createColoredSheet(workbook, '၁_အသက်အပိုင်းအခြား', TAB_COLOR_GROUP1);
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
      row.height = 24;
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
        styleDataCell(row.getCell(c), 'center', true, c === 7 || c === 10 || c === 13 || c === 16, zebra);
      }
      styleDataCell(row.getCell(17), item.remarks ? 'left' : 'center', false, false, zebra);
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
  ws1.getColumn(2).width = 32;
  ws1.getColumn(3).width = 20;
  for (let c = 4; c <= 16; c++) ws1.getColumn(c).width = 11;
  ws1.getColumn(17).width = 18;

  // ---------------------------------------------------------------------------
  // SHEET 2: ၂_ကိုးကွယ်သည့်ဘာသာ
  // ---------------------------------------------------------------------------
  const ws2 = createColoredSheet(workbook, '၂_ကိုးကွယ်သည့်ဘာသာ', TAB_COLOR_GROUP1);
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
      row.height = 24;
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
        styleDataCell(row.getCell(c), 'center', true, c === 7, zebra);
      }
      styleDataCell(row.getCell(13), item.remarks ? 'left' : 'center', false, false, zebra);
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
  ws2.getColumn(2).width = 32;
  ws2.getColumn(3).width = 20;
  for (let c = 4; c <= 12; c++) ws2.getColumn(c).width = 12;
  ws2.getColumn(13).width = 18;

  // ---------------------------------------------------------------------------
  // SHEET 3: ၃_လူမျိုးအလိုက် (ALL 50 Master + Dynamic Custom Ethnicities)
  // ---------------------------------------------------------------------------
  const ws3 = createColoredSheet(workbook, '၃_လူမျိုးအလိုက်', TAB_COLOR_GROUP1);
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
      row.height = 24;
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
      styleDataCell(row.getCell(4), 'center', true, false, zebra);
      styleDataCell(row.getCell(5), 'center', true, false, zebra);
      styleDataCell(row.getCell(6), 'center', true, true, zebra);

      allEthnicities.forEach((eth, i) => {
        const c = ethStartCol + i;
        row.getCell(c).value = Number(item.ethnicities[eth] || 0);
        styleDataCell(row.getCell(c), 'center', true, false, zebra, true);
      });

      row.getCell(s3TotalCol).value = { formula: `SUM(${startEthL}${r3}:${endEthL}${r3})` };
      styleDataCell(row.getCell(s3TotalCol), 'center', true, true, zebra);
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
  ws3.getColumn(2).width = 32;
  ws3.getColumn(3).width = 20;
  for (let c = 4; c <= 6; c++) ws3.getColumn(c).width = 11;
  for (let c = ethStartCol; c <= ethEndCol; c++) ws3.getColumn(c).width = 11;
  ws3.getColumn(s3TotalCol).width = 13;

  // ---------------------------------------------------------------------------
  // SHEET 4: ၄_SmartCard_ငွေစာရင်း
  // ---------------------------------------------------------------------------
  const ws4 = createColoredSheet(workbook, '၄_SmartCard_ငွေစာရင်း', TAB_COLOR_GROUP1);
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
      row.height = 24;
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
        styleDataCell(row.getCell(c), 'center', true, c === 8 || c === 14, zebra);
      }
      styleDataCell(row.getCell(15), item.remarks ? 'left' : 'center', false, false, zebra);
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
  ws4.getColumn(2).width = 32;
  ws4.getColumn(3).width = 20;
  for (let c = 4; c <= 13; c++) ws4.getColumn(c).width = 13;
  ws4.getColumn(14).width = 18;
  ws4.getColumn(15).width = 18;

  // ===========================================================================
  // GROUP 2: ORIGIN TOWNSHIP SUMMARY (Tab Color: Deep Emerald #1B5E20)
  // ===========================================================================

  // ---------------------------------------------------------------------------
  // SHEET 5: ၅_နေရပ်_အသက် (Origin Township — Age Groups)
  // ---------------------------------------------------------------------------
  const ws5 = createColoredSheet(workbook, '၅_နေရပ်_အသက်', TAB_COLOR_GROUP2);
  const s5Cols = 16;
  addTstTitleBanner(
    ws5,
    s5Cols,
    headerOrgTitle,
    `${periodSubtitle} — နေရပ်မြို့နယ်အလိုက် အသက်အပိုင်းအခြား စာရင်းချုပ် (${originRows.length} မြို့နယ်)`
  );

  ws5.getRow(4).height = 24;
  ws5.getRow(5).height = 22;
  const s5Singles: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'နေရပ်မြို့နယ်'],
    [3, 'ဆောင်ရွက်ခဲ့သည့်ရုံးများ'],
    [4, 'အထစ'],
  ];
  for (const [c, lbl] of s5Singles) {
    ws5.mergeCells(4, c, 5, c);
    ws5.getCell(4, c).value = lbl;
    stylePrimaryHeader(ws5.getCell(4, c));
    ws5.getCell(5, c).border = THIN_BORDER;
  }
  const s5Groups: Array<[number, number, string]> = [
    [5, 7, 'လူဦးရေပေါင်း'],
    [8, 10, '၁၆ နှစ်အောက်'],
    [11, 13, '၁၆-၆၀ နှစ်ကြား'],
    [14, 16, '၆၀ နှစ်အထက်'],
  ];
  for (const [sc, ec, lbl] of s5Groups) {
    ws5.mergeCells(4, sc, 4, ec);
    ws5.getCell(4, sc).value = lbl;
    stylePrimaryHeader(ws5.getCell(4, sc));
    ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
      ws5.getCell(4, sc + i).border = THIN_BORDER;
      ws5.getCell(5, sc + i).value = sub;
      styleSubHeader(ws5.getCell(5, sc + i));
    });
  }

  let r5 = 6;
  if (originRows.length === 0) {
    ws5.mergeCells(r5, 1, r5, s5Cols);
    ws5.getCell(r5, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws5.getCell(r5, 1), 'center', false, false, false);
  } else {
    originRows.forEach((item, idx) => {
      const row = ws5.getRow(r5);
      row.height = 24;
      const zebra = idx % 2 === 1;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.entry_township);
      row.getCell(3).value = sanitizeExcelText(item.reporting_offices.join('၊ '));
      row.getCell(4).value = item.households;
      row.getCell(5).value = item.pop_male;
      row.getCell(6).value = item.pop_female;
      row.getCell(7).value = { formula: `SUM(E${r5}:F${r5})` };
      row.getCell(8).value = item.u16_male;
      row.getCell(9).value = item.u16_female;
      row.getCell(10).value = { formula: `SUM(H${r5}:I${r5})` };
      row.getCell(11).value = item.a16_60_male;
      row.getCell(12).value = item.a16_60_female;
      row.getCell(13).value = { formula: `SUM(K${r5}:L${r5})` };
      row.getCell(14).value = item.o60_male;
      row.getCell(15).value = item.o60_female;
      row.getCell(16).value = { formula: `SUM(N${r5}:O${r5})` };

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'left', false, true, zebra);
      styleDataCell(row.getCell(3), 'left', false, false, zebra);
      for (let c = 4; c <= 16; c++) {
        styleDataCell(row.getCell(c), 'center', true, c === 7 || c === 10 || c === 13 || c === 16, zebra);
      }
      r5++;
    });

    ws5.mergeCells(r5, 1, r5, 3);
    ws5.getCell(r5, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= 16; c++) {
      const L = colLetter(c);
      ws5.getCell(r5, c).value = { formula: `SUM(${L}6:${L}${r5 - 1})` };
    }
    styleTotalRow(ws5.getRow(r5), s5Cols, [1, 2, 3]);
  }

  ws5.getColumn(1).width = 6;
  ws5.getColumn(2).width = 20;
  ws5.getColumn(3).width = 28;
  for (let c = 4; c <= 16; c++) ws5.getColumn(c).width = 11;

  // ---------------------------------------------------------------------------
  // SHEET 6: ၆_နေရပ်_ဘာသာ (Origin Township — Religions)
  // ---------------------------------------------------------------------------
  const ws6 = createColoredSheet(workbook, '၆_နေရပ်_ဘာသာ', TAB_COLOR_GROUP2);
  const s6Cols = 12;
  addTstTitleBanner(
    ws6,
    s6Cols,
    headerOrgTitle,
    `${periodSubtitle} — နေရပ်မြို့နယ်အလိုက် ကိုးကွယ်သည့်ဘာသာ စာရင်းချုပ် (${originRows.length} မြို့နယ်)`
  );

  ws6.getRow(4).height = 24;
  ws6.getRow(5).height = 22;
  const s6Singles: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'နေရပ်မြို့နယ်'],
    [3, 'ဆောင်ရွက်ခဲ့သည့်ရုံးများ'],
    [4, 'အထစ'],
  ];
  for (const [c, lbl] of s6Singles) {
    ws6.mergeCells(4, c, 5, c);
    ws6.getCell(4, c).value = lbl;
    stylePrimaryHeader(ws6.getCell(4, c));
    ws6.getCell(5, c).border = THIN_BORDER;
  }
  ws6.mergeCells(4, 5, 4, 7);
  ws6.getCell(4, 5).value = 'လူဦးရေပေါင်း';
  stylePrimaryHeader(ws6.getCell(4, 5));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws6.getCell(4, 5 + i).border = THIN_BORDER;
    ws6.getCell(5, 5 + i).value = sub;
    styleSubHeader(ws6.getCell(5, 5 + i));
  });

  ws6.mergeCells(4, 8, 4, 12);
  ws6.getCell(4, 8).value = 'ကိုးကွယ်သည့်ဘာသာ';
  stylePrimaryHeader(ws6.getCell(4, 8));
  ['ဗုဒ္ဓ', 'ခရစ်ယာန်', 'အစ္စလာမ်', 'ဟိန္ဒူ', 'နတ်'].forEach((sub, i) => {
    ws6.getCell(4, 8 + i).border = THIN_BORDER;
    ws6.getCell(5, 8 + i).value = sub;
    styleSubHeader(ws6.getCell(5, 8 + i));
  });

  let r6 = 6;
  if (originRows.length === 0) {
    ws6.mergeCells(r6, 1, r6, s6Cols);
    ws6.getCell(r6, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws6.getCell(r6, 1), 'center', false, false, false);
  } else {
    originRows.forEach((item, idx) => {
      const row = ws6.getRow(r6);
      row.height = 24;
      const zebra = idx % 2 === 1;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.entry_township);
      row.getCell(3).value = sanitizeExcelText(item.reporting_offices.join('၊ '));
      row.getCell(4).value = item.households;
      row.getCell(5).value = item.pop_male;
      row.getCell(6).value = item.pop_female;
      row.getCell(7).value = { formula: `SUM(E${r6}:F${r6})` };
      row.getCell(8).value = item.rel_buddhist;
      row.getCell(9).value = item.rel_christian;
      row.getCell(10).value = item.rel_islam;
      row.getCell(11).value = item.rel_hindu;
      row.getCell(12).value = item.rel_animist;

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'left', false, true, zebra);
      styleDataCell(row.getCell(3), 'left', false, false, zebra);
      for (let c = 4; c <= 12; c++) {
        styleDataCell(row.getCell(c), 'center', true, c === 7, zebra);
      }
      r6++;
    });

    ws6.mergeCells(r6, 1, r6, 3);
    ws6.getCell(r6, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= 12; c++) {
      const L = colLetter(c);
      ws6.getCell(r6, c).value = { formula: `SUM(${L}6:${L}${r6 - 1})` };
    }
    styleTotalRow(ws6.getRow(r6), s6Cols, [1, 2, 3]);
  }

  ws6.getColumn(1).width = 6;
  ws6.getColumn(2).width = 20;
  ws6.getColumn(3).width = 28;
  for (let c = 4; c <= 12; c++) ws6.getColumn(c).width = 12;

  // ---------------------------------------------------------------------------
  // SHEET 7: ၇_နေရပ်_လူမျိုး (Origin Township — Active Ethnicities)
  // ---------------------------------------------------------------------------
  const ws7 = createColoredSheet(workbook, '၇_နေရပ်_လူမျိုး', TAB_COLOR_GROUP2);
  const s7EthStart = 7;
  const s7EthEnd = activeEthnicities.length > 0 ? s7EthStart + activeEthnicities.length - 1 : 6;
  const s7TotalEthCol = activeEthnicities.length > 0 ? s7EthEnd + 1 : 7;
  const s7Cols = s7TotalEthCol;

  addTstTitleBanner(
    ws7,
    s7Cols,
    headerOrgTitle,
    `${periodSubtitle} — နေရပ်မြို့နယ်အလိုက် လူမျိုးစာရင်းချုပ် (${originRows.length} မြို့နယ် • လူမျိုး ${activeEthnicities.length} မျိုး)`
  );

  ws7.getRow(4).height = 24;
  ws7.getRow(5).height = 24;
  [
    [1, 'စဉ်'],
    [2, 'နေရပ်မြို့နယ်'],
    [3, 'ဆောင်ရွက်ခဲ့သည့်ရုံးများ'],
    [s7TotalEthCol, 'လူမျိုးပေါင်း'],
  ].forEach(([c, lbl]) => {
    ws7.mergeCells(4, c as number, 5, c as number);
    ws7.getCell(4, c as number).value = lbl as string;
    stylePrimaryHeader(ws7.getCell(4, c as number));
    ws7.getCell(5, c as number).border = THIN_BORDER;
  });

  ws7.mergeCells(4, 4, 4, 6);
  ws7.getCell(4, 4).value = 'လူဦးရေပေါင်း';
  stylePrimaryHeader(ws7.getCell(4, 4));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws7.getCell(4, 4 + i).border = THIN_BORDER;
    ws7.getCell(5, 4 + i).value = sub;
    styleSubHeader(ws7.getCell(5, 4 + i));
  });

  const s7ZeroDashCols = new Set<number>();
  if (activeEthnicities.length > 0) {
    ws7.mergeCells(4, s7EthStart, 4, s7EthEnd);
    ws7.getCell(4, s7EthStart).value = 'လူမျိုးအလိုက်';
    stylePrimaryHeader(ws7.getCell(4, s7EthStart));
    activeEthnicities.forEach((eth, i) => {
      const c = s7EthStart + i;
      s7ZeroDashCols.add(c);
      ws7.getCell(4, c).border = THIN_BORDER;
      ws7.getCell(5, c).value = sanitizeExcelText(eth);
      styleSubHeader(ws7.getCell(5, c));
    });
  }

  let r7 = 6;
  if (originRows.length === 0) {
    ws7.mergeCells(r7, 1, r7, s7Cols);
    ws7.getCell(r7, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws7.getCell(r7, 1), 'center', false, false, false);
  } else {
    const s7EthL1 = colLetter(s7EthStart);
    const s7EthL2 = colLetter(s7EthEnd);
    originRows.forEach((item, idx) => {
      const row = ws7.getRow(r7);
      row.height = 24;
      const zebra = idx % 2 === 1;
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.entry_township);
      row.getCell(3).value = sanitizeExcelText(item.reporting_offices.join('၊ '));
      row.getCell(4).value = item.pop_male;
      row.getCell(5).value = item.pop_female;
      row.getCell(6).value = { formula: `SUM(D${r7}:E${r7})` };

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'left', false, true, zebra);
      styleDataCell(row.getCell(3), 'left', false, false, zebra);
      styleDataCell(row.getCell(4), 'center', true, false, zebra);
      styleDataCell(row.getCell(5), 'center', true, false, zebra);
      styleDataCell(row.getCell(6), 'center', true, true, zebra);

      if (activeEthnicities.length > 0) {
        activeEthnicities.forEach((eth, i) => {
          const c = s7EthStart + i;
          row.getCell(c).value = Number(item.ethnicities[eth] || 0);
          styleDataCell(row.getCell(c), 'center', true, false, zebra, true);
        });
        row.getCell(s7TotalEthCol).value = { formula: `SUM(${s7EthL1}${r7}:${s7EthL2}${r7})` };
      } else {
        row.getCell(s7TotalEthCol).value = 0;
      }
      styleDataCell(row.getCell(s7TotalEthCol), 'center', true, true, zebra);
      r7++;
    });

    ws7.mergeCells(r7, 1, r7, 3);
    ws7.getCell(r7, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= s7Cols; c++) {
      const L = colLetter(c);
      ws7.getCell(r7, c).value = { formula: `SUM(${L}6:${L}${r7 - 1})` };
    }
    styleTotalRow(ws7.getRow(r7), s7Cols, [1, 2, 3], s7ZeroDashCols);
  }

  ws7.getColumn(1).width = 6;
  ws7.getColumn(2).width = 20;
  ws7.getColumn(3).width = 28;
  for (let c = 4; c <= 6; c++) ws7.getColumn(c).width = 11;
  for (let c = s7EthStart; c <= s7EthEnd; c++) ws7.getColumn(c).width = 11;
  ws7.getColumn(s7TotalEthCol).width = 13;

  // ===========================================================================
  // GROUP 3: WARD / VILLAGE TRACT / VILLAGE DAILY LOG (Tab Color: Warm Amber #B45309)
  // Ungrouped by date (report_date ASC, reporting_office ASC, entry_township ASC, id ASC)
  // Township mode omits redundant ဆောင်ရွက်သည့်ရုံး column
  // ===========================================================================

  const logPrefixCols: Array<{ label: string; width: number }> = showOfficeColInLog
    ? [
        { label: 'စဉ်', width: 6 },
        { label: 'ရက်စွဲ', width: 13 },
        { label: 'ဆောင်ရွက်သည့်ရုံး', width: 18 },
        { label: 'နေရပ်မြို့နယ်', width: 18 },
        { label: 'ရပ်ကွက်', width: 15 },
        { label: 'အုပ်စု', width: 15 },
        { label: 'ကျေးရွာ', width: 15 },
      ]
    : [
        { label: 'စဉ်', width: 6 },
        { label: 'ရက်စွဲ', width: 13 },
        { label: 'နေရပ်မြို့နယ်', width: 18 },
        { label: 'ရပ်ကွက်', width: 16 },
        { label: 'အုပ်စု', width: 16 },
        { label: 'ကျေးရွာ', width: 16 },
      ];
  const P = logPrefixCols.length; // 7 for HQ, 6 for Township
  const prefixColIndices = Array.from({ length: P }, (_, i) => i + 1);

  const writeLogPrefixCells = (
    row: ExcelJS.Row,
    seqNum: number,
    entry: DailyLogEntry,
    zebra: boolean
  ) => {
    let col = 1;
    row.getCell(col).value = seqNum;
    styleDataCell(row.getCell(col++), 'center', false, false, zebra);

    row.getCell(col).value = formatDateDDMMYYYY(entry.report_date);
    styleDataCell(row.getCell(col++), 'center', false, false, zebra);

    if (showOfficeColInLog) {
      row.getCell(col).value = sanitizeExcelText(entry.reporting_office);
      styleDataCell(row.getCell(col++), 'left', false, false, zebra);
    }

    row.getCell(col).value = sanitizeExcelText(entry.entry_township);
    styleDataCell(row.getCell(col++), 'left', false, true, zebra);

    row.getCell(col).value = sanitizeExcelText(entry.ward || '');
    styleDataCell(row.getCell(col++), 'left', false, false, zebra);

    row.getCell(col).value = sanitizeExcelText(entry.village_tract || '');
    styleDataCell(row.getCell(col++), 'left', false, false, zebra);

    row.getCell(col).value = sanitizeExcelText(entry.village || '');
    styleDataCell(row.getCell(col++), 'left', false, false, zebra);
  };

  // ---------------------------------------------------------------------------
  // SHEET 8: ၈_ရွာအသေးစိတ်_အသက် (Village Daily Log — Age Groups)
  // ---------------------------------------------------------------------------
  const ws8 = createColoredSheet(workbook, '၈_ရွာအသေးစိတ်_အသက်', TAB_COLOR_GROUP3);
  const s8HhCol = P + 1;
  const s8PopStart = P + 2;
  const s8U16Start = P + 5;
  const s8A1660Start = P + 8;
  const s8O60Start = P + 11;
  const s8RemarksCol = P + 14;
  const s8Cols = s8RemarksCol;

  addTstTitleBanner(
    ws8,
    s8Cols,
    headerOrgTitle,
    `${periodSubtitle} — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် အသက်အပိုင်းအခြား နေ့စဉ်မှတ်တမ်း (${dailyLogRows.length} ကြောင်း)`
  );

  ws8.getRow(4).height = 24;
  ws8.getRow(5).height = 22;
  logPrefixCols.forEach((cfg, i) => {
    const c = i + 1;
    ws8.mergeCells(4, c, 5, c);
    ws8.getCell(4, c).value = cfg.label;
    stylePrimaryHeader(ws8.getCell(4, c));
    ws8.getCell(5, c).border = THIN_BORDER;
    ws8.getColumn(c).width = cfg.width;
  });
  [
    [s8HhCol, 'အထစ'],
    [s8RemarksCol, 'မှတ်ချက်'],
  ].forEach(([c, lbl]) => {
    ws8.mergeCells(4, c as number, 5, c as number);
    ws8.getCell(4, c as number).value = lbl as string;
    stylePrimaryHeader(ws8.getCell(4, c as number));
    ws8.getCell(5, c as number).border = THIN_BORDER;
  });

  const s8Groups: Array<[number, string]> = [
    [s8PopStart, 'လူဦးရေပေါင်း'],
    [s8U16Start, '၁၆ နှစ်အောက်'],
    [s8A1660Start, '၁၆-၆၀ နှစ်ကြား'],
    [s8O60Start, '၆၀ နှစ်အထက်'],
  ];
  for (const [sc, lbl] of s8Groups) {
    ws8.mergeCells(4, sc, 4, sc + 2);
    ws8.getCell(4, sc).value = lbl;
    stylePrimaryHeader(ws8.getCell(4, sc));
    ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
      ws8.getCell(4, sc + i).border = THIN_BORDER;
      ws8.getCell(5, sc + i).value = sub;
      styleSubHeader(ws8.getCell(5, sc + i));
    });
  }

  let r8 = 6;
  if (dailyLogRows.length === 0) {
    ws8.mergeCells(r8, 1, r8, s8Cols);
    ws8.getCell(r8, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws8.getCell(r8, 1), 'center', false, false, false);
  } else {
    const pML = colLetter(s8PopStart);
    const pFL = colLetter(s8PopStart + 1);
    const uML = colLetter(s8U16Start);
    const uFL = colLetter(s8U16Start + 1);
    const aML = colLetter(s8A1660Start);
    const aFL = colLetter(s8A1660Start + 1);
    const oML = colLetter(s8O60Start);
    const oFL = colLetter(s8O60Start + 1);

    dailyLogRows.forEach((entry, idx) => {
      const row = ws8.getRow(r8);
      row.height = 22;
      const zebra = idx % 2 === 1;
      writeLogPrefixCells(row, idx + 1, entry, zebra);

      row.getCell(s8HhCol).value = entry.households;
      row.getCell(s8PopStart).value = entry.pop_male;
      row.getCell(s8PopStart + 1).value = entry.pop_female;
      row.getCell(s8PopStart + 2).value = { formula: `SUM(${pML}${r8}:${pFL}${r8})` };

      row.getCell(s8U16Start).value = entry.u16_male;
      row.getCell(s8U16Start + 1).value = entry.u16_female;
      row.getCell(s8U16Start + 2).value = { formula: `SUM(${uML}${r8}:${uFL}${r8})` };

      row.getCell(s8A1660Start).value = entry.a16_60_male;
      row.getCell(s8A1660Start + 1).value = entry.a16_60_female;
      row.getCell(s8A1660Start + 2).value = { formula: `SUM(${aML}${r8}:${aFL}${r8})` };

      row.getCell(s8O60Start).value = entry.o60_male;
      row.getCell(s8O60Start + 1).value = entry.o60_female;
      row.getCell(s8O60Start + 2).value = { formula: `SUM(${oML}${r8}:${oFL}${r8})` };

      row.getCell(s8RemarksCol).value = sanitizeExcelText(entry.remarks);

      for (let c = s8HhCol; c < s8RemarksCol; c++) {
        const isSumCol =
          c === s8PopStart + 2 ||
          c === s8U16Start + 2 ||
          c === s8A1660Start + 2 ||
          c === s8O60Start + 2;
        styleDataCell(row.getCell(c), 'center', true, isSumCol, zebra);
      }
      styleDataCell(
        row.getCell(s8RemarksCol),
        entry.remarks ? 'left' : 'center',
        false,
        false,
        zebra
      );
      r8++;
    });

    ws8.mergeCells(r8, 1, r8, P);
    ws8.getCell(r8, 1).value = 'စုစုပေါင်း';
    for (let c = s8HhCol; c < s8RemarksCol; c++) {
      const L = colLetter(c);
      ws8.getCell(r8, c).value = { formula: `SUM(${L}6:${L}${r8 - 1})` };
    }
    ws8.getCell(r8, s8RemarksCol).value = '';
    styleTotalRow(ws8.getRow(r8), s8Cols, [...prefixColIndices, s8RemarksCol]);
  }

  for (let c = s8HhCol; c < s8RemarksCol; c++) ws8.getColumn(c).width = 10.5;
  ws8.getColumn(s8RemarksCol).width = 18;

  // ---------------------------------------------------------------------------
  // SHEET 9: ၉_ရွာအသေးစိတ်_ဘာသာ (Village Daily Log — Religions)
  // ---------------------------------------------------------------------------
  const ws9 = createColoredSheet(workbook, '၉_ရွာအသေးစိတ်_ဘာသာ', TAB_COLOR_GROUP3);
  const s9HhCol = P + 1;
  const s9PopStart = P + 2;
  const s9RelStart = P + 5;
  const s9RemarksCol = P + 10;
  const s9Cols = s9RemarksCol;

  addTstTitleBanner(
    ws9,
    s9Cols,
    headerOrgTitle,
    `${periodSubtitle} — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် ကိုးကွယ်သည့်ဘာသာ နေ့စဉ်မှတ်တမ်း (${dailyLogRows.length} ကြောင်း)`
  );

  ws9.getRow(4).height = 24;
  ws9.getRow(5).height = 22;
  logPrefixCols.forEach((cfg, i) => {
    const c = i + 1;
    ws9.mergeCells(4, c, 5, c);
    ws9.getCell(4, c).value = cfg.label;
    stylePrimaryHeader(ws9.getCell(4, c));
    ws9.getCell(5, c).border = THIN_BORDER;
    ws9.getColumn(c).width = cfg.width;
  });
  [
    [s9HhCol, 'အထစ'],
    [s9RemarksCol, 'မှတ်ချက်'],
  ].forEach(([c, lbl]) => {
    ws9.mergeCells(4, c as number, 5, c as number);
    ws9.getCell(4, c as number).value = lbl as string;
    stylePrimaryHeader(ws9.getCell(4, c as number));
    ws9.getCell(5, c as number).border = THIN_BORDER;
  });

  ws9.mergeCells(4, s9PopStart, 4, s9PopStart + 2);
  ws9.getCell(4, s9PopStart).value = 'လူဦးရေပေါင်း';
  stylePrimaryHeader(ws9.getCell(4, s9PopStart));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws9.getCell(4, s9PopStart + i).border = THIN_BORDER;
    ws9.getCell(5, s9PopStart + i).value = sub;
    styleSubHeader(ws9.getCell(5, s9PopStart + i));
  });

  ws9.mergeCells(4, s9RelStart, 4, s9RelStart + 4);
  ws9.getCell(4, s9RelStart).value = 'ကိုးကွယ်သည့်ဘာသာ';
  stylePrimaryHeader(ws9.getCell(4, s9RelStart));
  ['ဗုဒ္ဓ', 'ခရစ်ယာန်', 'အစ္စလာမ်', 'ဟိန္ဒူ', 'နတ်'].forEach((sub, i) => {
    ws9.getCell(4, s9RelStart + i).border = THIN_BORDER;
    ws9.getCell(5, s9RelStart + i).value = sub;
    styleSubHeader(ws9.getCell(5, s9RelStart + i));
  });

  let r9 = 6;
  if (dailyLogRows.length === 0) {
    ws9.mergeCells(r9, 1, r9, s9Cols);
    ws9.getCell(r9, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws9.getCell(r9, 1), 'center', false, false, false);
  } else {
    const pML = colLetter(s9PopStart);
    const pFL = colLetter(s9PopStart + 1);
    dailyLogRows.forEach((entry, idx) => {
      const row = ws9.getRow(r9);
      row.height = 22;
      const zebra = idx % 2 === 1;
      writeLogPrefixCells(row, idx + 1, entry, zebra);

      row.getCell(s9HhCol).value = entry.households;
      row.getCell(s9PopStart).value = entry.pop_male;
      row.getCell(s9PopStart + 1).value = entry.pop_female;
      row.getCell(s9PopStart + 2).value = { formula: `SUM(${pML}${r9}:${pFL}${r9})` };
      row.getCell(s9RelStart).value = entry.rel_buddhist;
      row.getCell(s9RelStart + 1).value = entry.rel_christian;
      row.getCell(s9RelStart + 2).value = entry.rel_islam;
      row.getCell(s9RelStart + 3).value = entry.rel_hindu;
      row.getCell(s9RelStart + 4).value = entry.rel_animist;
      row.getCell(s9RemarksCol).value = sanitizeExcelText(entry.remarks);

      for (let c = s9HhCol; c < s9RemarksCol; c++) {
        styleDataCell(row.getCell(c), 'center', true, c === s9PopStart + 2, zebra);
      }
      styleDataCell(
        row.getCell(s9RemarksCol),
        entry.remarks ? 'left' : 'center',
        false,
        false,
        zebra
      );
      r9++;
    });

    ws9.mergeCells(r9, 1, r9, P);
    ws9.getCell(r9, 1).value = 'စုစုပေါင်း';
    for (let c = s9HhCol; c < s9RemarksCol; c++) {
      const L = colLetter(c);
      ws9.getCell(r9, c).value = { formula: `SUM(${L}6:${L}${r9 - 1})` };
    }
    ws9.getCell(r9, s9RemarksCol).value = '';
    styleTotalRow(ws9.getRow(r9), s9Cols, [...prefixColIndices, s9RemarksCol]);
  }

  for (let c = s9HhCol; c < s9RemarksCol; c++) ws9.getColumn(c).width = 11.5;
  ws9.getColumn(s9RemarksCol).width = 18;

  // ---------------------------------------------------------------------------
  // SHEET 10: ၁၀_ရွာအသေးစိတ်_လူမျိုး (Village Daily Log — Active Ethnicities)
  // ---------------------------------------------------------------------------
  const ws10 = createColoredSheet(workbook, '၁၀_ရွာအသေးစိတ်_လူမျိုး', TAB_COLOR_GROUP3);
  const s10PopStart = P + 1;
  const s10EthStart = P + 4;
  const s10EthEnd =
    activeEthnicities.length > 0 ? s10EthStart + activeEthnicities.length - 1 : s10EthStart - 1;
  const s10TotalEthCol =
    activeEthnicities.length > 0 ? s10EthEnd + 1 : s10EthStart;
  const s10RemarksCol = s10TotalEthCol + 1;
  const s10Cols = s10RemarksCol;

  addTstTitleBanner(
    ws10,
    s10Cols,
    headerOrgTitle,
    `${periodSubtitle} — ရပ်ကွက် / အုပ်စု / ကျေးရွာအလိုက် လူမျိုးနေ့စဉ်မှတ်တမ်း (${dailyLogRows.length} ကြောင်း • လူမျိုး ${activeEthnicities.length} မျိုး)`
  );

  ws10.getRow(4).height = 24;
  ws10.getRow(5).height = 24;
  logPrefixCols.forEach((cfg, i) => {
    const c = i + 1;
    ws10.mergeCells(4, c, 5, c);
    ws10.getCell(4, c).value = cfg.label;
    stylePrimaryHeader(ws10.getCell(4, c));
    ws10.getCell(5, c).border = THIN_BORDER;
    ws10.getColumn(c).width = cfg.width;
  });
  [
    [s10TotalEthCol, 'လူမျိုးပေါင်း'],
    [s10RemarksCol, 'မှတ်ချက်'],
  ].forEach(([c, lbl]) => {
    ws10.mergeCells(4, c as number, 5, c as number);
    ws10.getCell(4, c as number).value = lbl as string;
    stylePrimaryHeader(ws10.getCell(4, c as number));
    ws10.getCell(5, c as number).border = THIN_BORDER;
  });

  ws10.mergeCells(4, s10PopStart, 4, s10PopStart + 2);
  ws10.getCell(4, s10PopStart).value = 'လူဦးရေပေါင်း';
  stylePrimaryHeader(ws10.getCell(4, s10PopStart));
  ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
    ws10.getCell(4, s10PopStart + i).border = THIN_BORDER;
    ws10.getCell(5, s10PopStart + i).value = sub;
    styleSubHeader(ws10.getCell(5, s10PopStart + i));
  });

  const s10ZeroDashCols = new Set<number>();
  if (activeEthnicities.length > 0) {
    ws10.mergeCells(4, s10EthStart, 4, s10EthEnd);
    ws10.getCell(4, s10EthStart).value = 'လူမျိုးအလိုက်';
    stylePrimaryHeader(ws10.getCell(4, s10EthStart));
    activeEthnicities.forEach((eth, i) => {
      const c = s10EthStart + i;
      s10ZeroDashCols.add(c);
      ws10.getCell(4, c).border = THIN_BORDER;
      ws10.getCell(5, c).value = sanitizeExcelText(eth);
      styleSubHeader(ws10.getCell(5, c));
    });
  }

  let r10 = 6;
  if (dailyLogRows.length === 0) {
    ws10.mergeCells(r10, 1, r10, s10Cols);
    ws10.getCell(r10, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws10.getCell(r10, 1), 'center', false, false, false);
  } else {
    const pML = colLetter(s10PopStart);
    const pFL = colLetter(s10PopStart + 1);
    const eL1 = colLetter(s10EthStart);
    const eL2 = colLetter(s10EthEnd);

    dailyLogRows.forEach((entry, idx) => {
      const row = ws10.getRow(r10);
      row.height = 22;
      const zebra = idx % 2 === 1;
      writeLogPrefixCells(row, idx + 1, entry, zebra);

      row.getCell(s10PopStart).value = entry.pop_male;
      row.getCell(s10PopStart + 1).value = entry.pop_female;
      row.getCell(s10PopStart + 2).value = { formula: `SUM(${pML}${r10}:${pFL}${r10})` };

      styleDataCell(row.getCell(s10PopStart), 'center', true, false, zebra);
      styleDataCell(row.getCell(s10PopStart + 1), 'center', true, false, zebra);
      styleDataCell(row.getCell(s10PopStart + 2), 'center', true, true, zebra);

      if (activeEthnicities.length > 0) {
        activeEthnicities.forEach((eth, i) => {
          const c = s10EthStart + i;
          row.getCell(c).value = Number(entry.ethnicities[eth] || 0);
          styleDataCell(row.getCell(c), 'center', true, false, zebra, true);
        });
        row.getCell(s10TotalEthCol).value = { formula: `SUM(${eL1}${r10}:${eL2}${r10})` };
      } else {
        row.getCell(s10TotalEthCol).value = 0;
      }
      styleDataCell(row.getCell(s10TotalEthCol), 'center', true, true, zebra);

      row.getCell(s10RemarksCol).value = sanitizeExcelText(entry.remarks);
      styleDataCell(
        row.getCell(s10RemarksCol),
        entry.remarks ? 'left' : 'center',
        false,
        false,
        zebra
      );
      r10++;
    });

    ws10.mergeCells(r10, 1, r10, P);
    ws10.getCell(r10, 1).value = 'စုစုပေါင်း';
    for (let c = s10PopStart; c < s10RemarksCol; c++) {
      const L = colLetter(c);
      ws10.getCell(r10, c).value = { formula: `SUM(${L}6:${L}${r10 - 1})` };
    }
    ws10.getCell(r10, s10RemarksCol).value = '';
    styleTotalRow(
      ws10.getRow(r10),
      s10Cols,
      [...prefixColIndices, s10RemarksCol],
      s10ZeroDashCols
    );
  }

  for (let c = s10PopStart; c <= s10TotalEthCol; c++) ws10.getColumn(c).width = 11;
  ws10.getColumn(s10TotalEthCol).width = 13;
  ws10.getColumn(s10RemarksCol).width = 18;

  // =========================================================================
  // GROUP 4 — FOREIGNER TEMPORARY RESIDENT PERMITS (Deep Purple #5B21B6)
  // =========================================================================

  // =========================================================================
  // SHEET 11: ၁၁_နိုင်ငံခြားသား (6-Month & 1-Year, Dual Currency MMK & CNY)
  // =========================================================================
  const ws11 = createColoredSheet(workbook, '၁၁_နိုင်ငံခြားသား', TAB_COLOR_GROUP4);
  const s11Cols = 16;
  addTstTitleBanner(
    ws11,
    s11Cols,
    headerOrgTitle,
    `${periodSubtitle} — နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် စာရင်းချုပ် (၆ လ / ၁ နှစ် — ကျပ် နှင့် ယွမ်)`
  );

  ws11.getRow(4).height = 26;
  ws11.getRow(5).height = 24;

  const s11SingleHeaders: Array<[number, string]> = [
    [1, 'စဉ်'],
    [2, 'ကာလ / ရက်စွဲ'],
    [3, entityColLabel],
    [7, '၆ လ ငွေ (ကျပ်)'],
    [8, '၆ လ ငွေ (ယွမ်)'],
    [12, '၁ နှစ် ငွေ (ကျပ်)'],
    [13, '၁ နှစ် ငွေ (ယွမ်)'],
    [14, 'စုစုပေါင်း ဦးရေ'],
    [15, 'စုစုပေါင်း (ကျပ်)'],
    [16, 'စုစုပေါင်း (ယွမ်)'],
  ];
  for (const [c, lbl] of s11SingleHeaders) {
    ws11.mergeCells(4, c, 5, c);
    ws11.getCell(4, c).value = lbl;
    stylePrimaryHeader(ws11.getCell(4, c));
    ws11.getCell(5, c).border = THIN_BORDER;
  }

  const s11Groups: Array<[number, number, string]> = [
    [4, 6, '၆ လသက်တမ်း'],
    [9, 11, '၁ နှစ်သက်တမ်း'],
  ];
  for (const [startC, endC, grpTitle] of s11Groups) {
    ws11.mergeCells(4, startC, 4, endC);
    ws11.getCell(4, startC).value = grpTitle;
    stylePrimaryHeader(ws11.getCell(4, startC));
    ['ကျား', 'မ', 'ပေါင်း'].forEach((sub, i) => {
      ws11.getCell(4, startC + i).border = THIN_BORDER;
      ws11.getCell(5, startC + i).value = sub;
      styleSubHeader(ws11.getCell(5, startC + i));
    });
  }

  let r11 = 6;
  if (summaryRows.length === 0) {
    ws11.mergeCells(r11, 1, r11, s11Cols);
    ws11.getCell(r11, 1).value = 'ရွေးချယ်ထားသော ကာလအတွင်း စာရင်းမရှိပါ';
    styleDataCell(ws11.getCell(r11, 1), 'center', false, false, false);
  } else {
    summaryRows.forEach((item, idx) => {
      const row = ws11.getRow(r11);
      row.height = 22;
      const zebra = idx % 2 === 1;

      row.getCell(1).value = idx + 1;
      row.getCell(2).value = sanitizeExcelText(item.periodOrDate);
      row.getCell(3).value = sanitizeExcelText(item.officeOrLabel);
      row.getCell(4).value = Number(item.foreigner_6m_male || 0);
      row.getCell(5).value = Number(item.foreigner_6m_female || 0);
      row.getCell(6).value = { formula: `SUM(D${r11}:E${r11})` };
      row.getCell(7).value = Number(item.foreigner_6m_mmk || 0);
      row.getCell(8).value = Number(item.foreigner_6m_cny || 0);
      row.getCell(9).value = Number(item.foreigner_1y_male || 0);
      row.getCell(10).value = Number(item.foreigner_1y_female || 0);
      row.getCell(11).value = { formula: `SUM(I${r11}:J${r11})` };
      row.getCell(12).value = Number(item.foreigner_1y_mmk || 0);
      row.getCell(13).value = Number(item.foreigner_1y_cny || 0);
      row.getCell(14).value = { formula: `SUM(F${r11},K${r11})` };
      row.getCell(15).value = { formula: `SUM(G${r11},L${r11})` };
      row.getCell(16).value = { formula: `SUM(H${r11},M${r11})` };

      styleDataCell(row.getCell(1), 'center', false, false, zebra);
      styleDataCell(row.getCell(2), 'center', false, false, zebra);
      styleDataCell(row.getCell(3), 'left', false, true, zebra);
      for (let c = 4; c <= 16; c++) {
        styleDataCell(
          row.getCell(c),
          'center',
          true,
          c === 6 || c === 11 || c >= 14,
          zebra
        );
      }
      r11++;
    });

    ws11.mergeCells(r11, 1, r11, 3);
    ws11.getCell(r11, 1).value = 'စုစုပေါင်း';
    for (let c = 4; c <= 16; c++) {
      const L = colLetter(c);
      ws11.getCell(r11, c).value = { formula: `SUM(${L}6:${L}${r11 - 1})` };
    }
    styleTotalRow(ws11.getRow(r11), s11Cols, [1, 2, 3]);
  }

  ws11.getColumn(1).width = 6;
  ws11.getColumn(2).width = 22;
  ws11.getColumn(3).width = 20;
  [4, 5, 6, 9, 10, 11].forEach((c) => {
    ws11.getColumn(c).width = 10;
  });
  [7, 8, 12, 13, 14, 15, 16].forEach((c) => {
    ws11.getColumn(c).width = 15;
  });

  return workbook;
}

// Aliases (11-sheet unified workbook)
export const buildTst11SheetWorkbook = buildTst10SheetWorkbook;
export const buildTst6SheetWorkbook = buildTst10SheetWorkbook;
