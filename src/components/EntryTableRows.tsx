'use client';

import React from 'react';
import { AlertTriangle, Copy, Plus, Trash2 } from 'lucide-react';
import { ValidationBadge } from '@/components/StatusBadge';
import { LocationSuggestInput } from '@/components/ui/LocationSuggestInput';
import { MyanmarNumericInput } from '@/components/ui/MyanmarNumericInput';
import { TownshipCombobox } from '@/components/ui/TownshipCombobox';
import type { AnomalyWarning } from '@/lib/anomalyWarnings';
import { formatNumber } from '@/lib/format';
import type { FuzzyLocationMatch } from '@/lib/locationFuzzy';
import type { TownshipLocationIndex } from '@/lib/locationSuggestionsApi';
import { sumEthnicities } from '@/lib/validation';
import type { PopulationEntry, RowValidationResult } from '@/types/report';

export type ReligionField =
  | 'rel_buddhist'
  | 'rel_christian'
  | 'rel_islam'
  | 'rel_hindu'
  | 'rel_animist';

const RELIGION_COLS: Array<{ field: ReligionField; colIdx: number; label: string }> = [
  { field: 'rel_buddhist', colIdx: 13, label: 'ဗုဒ္ဓ' },
  { field: 'rel_christian', colIdx: 14, label: 'ခရစ်ယာန်' },
  { field: 'rel_islam', colIdx: 15, label: 'အစ္စလာမ်' },
  { field: 'rel_hindu', colIdx: 16, label: 'ဟိန္ဒူ' },
  { field: 'rel_animist', colIdx: 17, label: 'နတ်' },
];

export interface Section1EntryRowProps {
  row: PopulationEntry;
  idx: number;
  isLocked: boolean;
  townshipName: string;
  masterTownshipNames: string[];
  twIndex?: TownshipLocationIndex;
  wardFuzzy: FuzzyLocationMatch | null;
  tractFuzzy: FuzzyLocationMatch | null;
  villageFuzzy: FuzzyLocationMatch | null;
  tractFlash: boolean;
  res: RowValidationResult;
  rowAnomalies: AnomalyWarning[];
  isExpanded: boolean;
  focusedRelField: ReligionField | null;
  onUpdateField: <K extends keyof PopulationEntry>(
    index: number,
    field: K,
    value: PopulationEntry[K]
  ) => void;
  onLocationCommit: (
    rowIdx: number,
    field: 'ward' | 'village_tract' | 'village',
    normalized: string
  ) => void;
  onAcceptFuzzy: (
    rowIdx: number,
    field: 'ward' | 'village_tract' | 'village',
    suggested: string
  ) => void;
  onDismissFuzzy: (
    clientKey: string,
    field: 'ward' | 'village_tract' | 'village'
  ) => void;
  onQuickFillReligion: (rowIdx: number, field: ReligionField) => void;
  onFocusRelField: (rowIdx: number, field: ReligionField | null) => void;
  onToggleExpand: (clientKey: string) => void;
  onDuplicateRow: (index: number) => void;
  onRemoveRow: (index: number) => void;
  onKeyDown: React.KeyboardEventHandler<HTMLInputElement>;
}

export const Section1EntryRow = React.memo(function Section1EntryRow({
  row,
  idx,
  isLocked,
  townshipName,
  masterTownshipNames,
  twIndex,
  wardFuzzy,
  tractFuzzy,
  villageFuzzy,
  tractFlash,
  res,
  rowAnomalies,
  isExpanded,
  focusedRelField,
  onUpdateField,
  onLocationCommit,
  onAcceptFuzzy,
  onDismissFuzzy,
  onQuickFillReligion,
  onFocusRelField,
  onToggleExpand,
  onDuplicateRow,
  onRemoveRow,
  onKeyDown,
}: Section1EntryRowProps) {
  const hasRowAnomalies = rowAnomalies.length > 0;
  const u16Total = (row.u16_male || 0) + (row.u16_female || 0);
  const a1660Total = (row.a16_60_male || 0) + (row.a16_60_female || 0);
  const o60Total = (row.o60_male || 0) + (row.o60_female || 0);
  const relRemaining = res.popTotal - res.religionSum;

  const prioritizedVillages =
    (row.village_tract || '').trim()
      ? twIndex?.villagesByTract.get((row.village_tract || '').trim()) || []
      : [];

  return (
    <React.Fragment>
      <tr
        className={`transition ${
          !res.isValid
            ? 'bg-red-50/50 dark:bg-red-950/20'
            : hasRowAnomalies
              ? 'bg-amber-50/40 dark:bg-amber-950/15'
              : idx % 2 === 1
                ? 'bg-slate-50/60 dark:bg-slate-900/30'
                : 'bg-white dark:bg-transparent'
        }`}
      >
        <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:text-slate-300">
          {idx + 1}
        </td>
        <td className="min-w-[168px] border border-slate-300 bg-amber-50/30 p-1 align-top dark:border-slate-700 dark:bg-amber-950/10">
          <TownshipCombobox
            disabled={isLocked}
            value={row.entry_township ?? ''}
            options={masterTownshipNames}
            placeholder={townshipName}
            onChange={(nextVal) => onUpdateField(idx, 'entry_township', nextVal)}
            gridId="s1"
            rowIndex={idx}
            colIndex={0}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 p-1 align-top dark:border-slate-700">
          <LocationSuggestInput
            field="ward"
            disabled={isLocked}
            value={row.ward}
            placeholder="ရပ်ကွက်"
            suggestions={twIndex?.wards || []}
            fuzzyMatch={wardFuzzy}
            onChange={(nextVal) => onUpdateField(idx, 'ward', nextVal)}
            onCommit={(normalized) => onLocationCommit(idx, 'ward', normalized)}
            onAcceptFuzzy={(suggested) => onAcceptFuzzy(idx, 'ward', suggested)}
            onDismissFuzzy={() => onDismissFuzzy(row.clientKey, 'ward')}
            gridId="s1"
            rowIndex={idx}
            colIndex={1}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 p-1 align-top dark:border-slate-700">
          <LocationSuggestInput
            field="village_tract"
            disabled={isLocked}
            value={row.village_tract}
            placeholder="အုပ်စု"
            suggestions={twIndex?.villageTracts || []}
            fuzzyMatch={tractFuzzy}
            highlightFlash={tractFlash}
            onChange={(nextVal) => onUpdateField(idx, 'village_tract', nextVal)}
            onCommit={(normalized) => onLocationCommit(idx, 'village_tract', normalized)}
            onAcceptFuzzy={(suggested) => onAcceptFuzzy(idx, 'village_tract', suggested)}
            onDismissFuzzy={() => onDismissFuzzy(row.clientKey, 'village_tract')}
            gridId="s1"
            rowIndex={idx}
            colIndex={2}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 p-1 align-top dark:border-slate-700">
          <LocationSuggestInput
            field="village"
            disabled={isLocked}
            value={row.village}
            placeholder="ကျေးရွာ"
            suggestions={twIndex?.villages || []}
            prioritizedSuggestions={prioritizedVillages}
            fuzzyMatch={villageFuzzy}
            onChange={(nextVal) => onUpdateField(idx, 'village', nextVal)}
            onCommit={(normalized) => onLocationCommit(idx, 'village', normalized)}
            onAcceptFuzzy={(suggested) => onAcceptFuzzy(idx, 'village', suggested)}
            onDismissFuzzy={() => onDismissFuzzy(row.clientKey, 'village')}
            gridId="s1"
            rowIndex={idx}
            colIndex={3}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 border-r-2 border-r-slate-300 p-1 dark:border-slate-700 dark:border-r-slate-600">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.households}
            onValueChange={(v) => onUpdateField(idx, 'households', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={4}
            onKeyDown={onKeyDown}
          />
        </td>

        {/* Population M/F/Total */}
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.pop_male}
            onValueChange={(v) => onUpdateField(idx, 'pop_male', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={5}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.pop_female}
            onValueChange={(v) => onUpdateField(idx, 'pop_female', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={6}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/60 px-1.5 py-1.5 text-center tabular-nums dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/50">
          {res.popTotal > 0 ? (
            <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-navy-700/10 px-2 py-0.5 text-sm font-bold text-blue-900 dark:bg-blue-800/60 dark:text-blue-100">
              {formatNumber(res.popTotal)}
            </span>
          ) : (
            <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
          )}
        </td>

        {/* U16 */}
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.u16_male}
            onValueChange={(v) => onUpdateField(idx, 'u16_male', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={7}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.u16_female}
            onValueChange={(v) => onUpdateField(idx, 'u16_female', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={8}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-slate-100 px-1.5 py-1.5 text-center tabular-nums dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800/70">
          {u16Total > 0 ? (
            <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-200/90 px-2 py-0.5 text-sm font-bold text-slate-900 dark:bg-slate-700 dark:text-white">
              {formatNumber(u16Total)}
            </span>
          ) : (
            <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
          )}
        </td>

        {/* 16-60 */}
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.a16_60_male}
            onValueChange={(v) => onUpdateField(idx, 'a16_60_male', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={9}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.a16_60_female}
            onValueChange={(v) => onUpdateField(idx, 'a16_60_female', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={10}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-slate-100 px-1.5 py-1.5 text-center tabular-nums dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800/70">
          {a1660Total > 0 ? (
            <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-200/90 px-2 py-0.5 text-sm font-bold text-slate-900 dark:bg-slate-700 dark:text-white">
              {formatNumber(a1660Total)}
            </span>
          ) : (
            <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
          )}
        </td>

        {/* Over 60 */}
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.o60_male}
            onValueChange={(v) => onUpdateField(idx, 'o60_male', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={11}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <MyanmarNumericInput
            disabled={isLocked}
            value={row.o60_female}
            onValueChange={(v) => onUpdateField(idx, 'o60_female', v)}
            gridId="s1"
            rowIndex={idx}
            colIndex={12}
            onKeyDown={onKeyDown}
          />
        </td>
        <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-slate-100 px-1.5 py-1.5 text-center tabular-nums dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800/70">
          {o60Total > 0 ? (
            <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-200/90 px-2 py-0.5 text-sm font-bold text-slate-900 dark:bg-slate-700 dark:text-white">
              {formatNumber(o60Total)}
            </span>
          ) : (
            <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
          )}
        </td>

        {/* 5 Religions with Quick Fill Remainder (+X ဖြည့်) */}
        {RELIGION_COLS.map(({ field, colIdx, label }, relIndex) => {
          const isFocused = focusedRelField === field;
          const showQuickFill = !isLocked && isFocused && res.popTotal > 0 && relRemaining > 0;
          const isLastReligion = relIndex === RELIGION_COLS.length - 1;
          return (
            <td
              key={field}
              className={`relative border border-slate-300 p-1 dark:border-slate-700 ${
                isLastReligion ? 'border-r-2 border-r-slate-300 dark:border-r-slate-600' : ''
              }`}
            >
              {showQuickFill && (
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onQuickFillReligion(idx, field);
                  }}
                  title={`လက်ကျန် +${relRemaining} ဦးကို ${label} ထဲသို့ ဖြည့်မည် (Alt+F)`}
                  className="absolute -top-6 right-0.5 z-20 inline-flex items-center gap-0.5 whitespace-nowrap rounded-md bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm hover:bg-emerald-800"
                >
                  <Plus className="h-2.5 w-2.5" />
                  <span>{formatNumber(relRemaining)} ဖြည့်</span>
                </button>
              )}
              <MyanmarNumericInput
                disabled={isLocked}
                value={row[field]}
                onValueChange={(v) => onUpdateField(idx, field, v)}
                gridId="s1"
                rowIndex={idx}
                colIndex={colIdx}
                ariaLabel={label}
                onFocus={() => onFocusRelField(idx, field)}
                onBlur={() => onFocusRelField(idx, null)}
                onKeyDown={(e) => {
                  if (e.altKey && e.key.toLowerCase() === 'f') {
                    e.preventDefault();
                    onQuickFillReligion(idx, field);
                    return;
                  }
                  onKeyDown(e);
                }}
              />
            </td>
          );
        })}

        {/* Row Validation Status + Soft Amber Warning Badge */}
        <td className="border border-slate-300 px-1.5 py-1 text-center dark:border-slate-700">
          <div className="flex flex-col items-center justify-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={() => onToggleExpand(row.clientKey)}
              title={
                res.isValid
                  ? 'စစ်ဆေးချက် ၅ ချက်လုံး ကိုက်ညီပါသည်'
                  : res.issues.map((i) => i.message).join('\n')
              }
              className="inline-flex items-center justify-center"
            >
              <ValidationBadge isValid={res.isValid} compact />
            </button>
            {hasRowAnomalies && (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onToggleExpand(row.clientKey)}
                title={rowAnomalies.map((w) => w.message).join('\n')}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300"
              >
                <AlertTriangle className="h-3 w-3" />
                <span>သတိပြုရန် ({rowAnomalies.length})</span>
              </button>
            )}
          </div>
        </td>

        {/* Remarks */}
        <td className="border border-slate-300 p-1 dark:border-slate-700">
          <input
            type="text"
            disabled={isLocked}
            value={row.remarks}
            onChange={(e) => onUpdateField(idx, 'remarks', e.target.value)}
            onKeyDown={onKeyDown}
            data-grid-id="s1"
            data-row={String(idx)}
            data-col="18"
            placeholder="မှတ်ချက်"
            className="cell-input-text"
          />
        </td>

        {/* Actions */}
        {!isLocked && (
          <td className="border border-slate-300 px-1 py-1 text-center dark:border-slate-700">
            <div className="flex items-center justify-center gap-1">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onDuplicateRow(idx)}
                title="Duplicate location row"
                className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-navy-700 dark:hover:bg-slate-700"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onRemoveRow(idx)}
                title="Remove row"
                className="rounded p-1 text-slate-500 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-950"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </td>
        )}
      </tr>

      {(!res.isValid || hasRowAnomalies) && isExpanded && (
        <tr
          className={
            !res.isValid ? 'bg-red-50 dark:bg-red-950/40' : 'bg-amber-50 dark:bg-amber-950/30'
          }
        >
          <td
            colSpan={isLocked ? 25 : 26}
            className="border border-slate-300 px-4 py-2 text-xs dark:border-slate-700"
          >
            <div className="space-y-1.5">
              {!res.isValid && (
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-red-800 dark:text-red-200">
                  {res.issues.map((issue) => (
                    <span key={issue.code} className="inline-flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {issue.message}
                    </span>
                  ))}
                </div>
              )}
              {hasRowAnomalies && (
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-amber-900 dark:text-amber-200">
                  {rowAnomalies.map((w, wi) => (
                    <span key={`${w.code}-${wi}`} className="inline-flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>[သတိပြုရန်] {w.message}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </React.Fragment>
  );
});

export interface Section2EthnicityRowProps {
  row: PopulationEntry;
  idx: number;
  isLocked: boolean;
  townshipName: string;
  popTotal: number;
  visibleEthnicities: string[];
  focusedEth: string | null;
  onUpdateEthnicity: (index: number, ethName: string, num: number) => void;
  onQuickFillEthnicity: (rowIdx: number, ethName: string) => void;
  onFocusEth: (rowIdx: number, eth: string | null) => void;
  onKeyDown: React.KeyboardEventHandler<HTMLInputElement>;
}

export const Section2EthnicityRow = React.memo(function Section2EthnicityRow({
  row,
  idx,
  isLocked,
  townshipName,
  popTotal,
  visibleEthnicities,
  focusedEth,
  onUpdateEthnicity,
  onQuickFillEthnicity,
  onFocusEth,
  onKeyDown,
}: Section2EthnicityRowProps) {
  const ethSum = sumEthnicities(row.ethnicities);
  const ethMatch = ethSum === popTotal;
  const diff = ethSum - popTotal;
  const ethRemaining = popTotal - ethSum;
  const defaultFillEth = focusedEth || visibleEthnicities[0];

  return (
    <tr
      className={
        !ethMatch
          ? 'bg-red-50/40 dark:bg-red-950/20'
          : idx % 2 === 1
            ? 'bg-slate-50/60 dark:bg-slate-900/30'
            : 'bg-white dark:bg-transparent'
      }
    >
      <td className="sticky left-0 z-20 w-10 min-w-[40px] border border-slate-300 bg-white px-2 py-1.5 text-center font-semibold tabular-nums dark:border-slate-700 dark:bg-[#0c1322]">
        {idx + 1}
      </td>
      <td className="sticky left-10 z-20 min-w-[136px] border border-slate-300 border-r-2 border-r-slate-300 bg-white px-2.5 py-1.5 text-left font-semibold text-navy-800 dark:border-slate-700 dark:border-r-slate-600 dark:bg-[#0c1322] dark:text-navy-200">
        <span className="line-clamp-1">
          {(row.entry_township || '').trim() || townshipName}
        </span>
      </td>
      <td className="border border-slate-300 px-2.5 py-1.5 text-left font-medium text-slate-800 dark:border-slate-700 dark:text-slate-200">
        <span className="line-clamp-1">
          {[row.ward, row.village_tract, row.village].filter(Boolean).join(' / ') || '-'}
        </span>
      </td>
      <td className="border border-slate-300 bg-slate-100 px-1.5 py-1.5 text-center tabular-nums dark:border-slate-700 dark:bg-slate-800/70">
        {popTotal > 0 ? (
          <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-200/90 px-2 py-0.5 text-sm font-bold text-slate-900 dark:bg-slate-700 dark:text-white">
            {formatNumber(popTotal)}
          </span>
        ) : (
          <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
        )}
      </td>
      <td
        className={`border border-slate-300 border-r-2 border-r-slate-300 px-1.5 py-1.5 text-center tabular-nums dark:border-slate-700 dark:border-r-slate-600 ${
          ethMatch ? 'bg-blue-100/60 dark:bg-blue-950/50' : 'bg-red-100/80 dark:bg-red-950/60'
        }`}
      >
        <div className="flex flex-col items-center gap-0.5">
          {ethSum > 0 || !ethMatch ? (
            <span
              className={`inline-flex min-w-[2rem] items-center justify-center rounded-full px-2 py-0.5 text-sm font-bold ${
                ethMatch
                  ? 'bg-navy-700/10 text-blue-900 dark:bg-blue-800/60 dark:text-blue-100'
                  : 'bg-red-200/90 text-red-900 dark:bg-red-900/80 dark:text-red-100'
              }`}
            >
              {formatNumber(ethSum)}
              {!ethMatch && (
                <span className="ml-1 text-[10px]">({diff > 0 ? `+${diff}` : diff})</span>
              )}
            </span>
          ) : (
            <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
          )}
          {!isLocked && popTotal > 0 && ethRemaining > 0 && defaultFillEth && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => onQuickFillEthnicity(idx, defaultFillEth)}
              title={`လက်ကျန် +${ethRemaining} ဦးကို ${defaultFillEth} ထဲသို့ ဖြည့်မည်`}
              className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-emerald-700"
            >
              +{formatNumber(ethRemaining)} ({defaultFillEth})
            </button>
          )}
        </div>
      </td>
      {visibleEthnicities.map((eth, ethColIdx) => {
        const val = Number(row.ethnicities?.[eth] || 0);
        const isFocused = focusedEth === eth;
        const showQuickFill = !isLocked && isFocused && popTotal > 0 && ethRemaining > 0;
        return (
          <td key={eth} className="relative border border-slate-300 p-1 dark:border-slate-700">
            {showQuickFill && (
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onQuickFillEthnicity(idx, eth);
                }}
                title={`လက်ကျန် +${ethRemaining} ဦးကို ${eth} ထဲသို့ ဖြည့်မည် (Alt+F)`}
                className="absolute -top-6 right-0.5 z-20 inline-flex items-center gap-0.5 whitespace-nowrap rounded-md bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm hover:bg-emerald-800"
              >
                <Plus className="h-2.5 w-2.5" />
                <span>{formatNumber(ethRemaining)} ဖြည့်</span>
              </button>
            )}
            <MyanmarNumericInput
              disabled={isLocked}
              value={val}
              onValueChange={(v) => onUpdateEthnicity(idx, eth, v)}
              gridId="s2"
              rowIndex={idx}
              colIndex={ethColIdx}
              ariaLabel={eth}
              onFocus={() => onFocusEth(idx, eth)}
              onBlur={() => onFocusEth(idx, null)}
              onKeyDown={(e) => {
                if (e.altKey && e.key.toLowerCase() === 'f') {
                  e.preventDefault();
                  onQuickFillEthnicity(idx, eth);
                  return;
                }
                onKeyDown(e);
              }}
            />
          </td>
        );
      })}
    </tr>
  );
});
