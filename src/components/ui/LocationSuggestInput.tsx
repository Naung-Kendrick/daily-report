'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { FuzzyLocationMatch, LocationCandidate } from '@/lib/locationFuzzy';
import {
  normalizeLocationByField,
  sanitizeMyanmarLocationText,
} from '@/lib/locationNormalizer';

interface LocationSuggestInputProps {
  field: 'ward' | 'village_tract' | 'village';
  value: string;
  disabled?: boolean;
  placeholder: string;
  suggestions: LocationCandidate[];
  prioritizedSuggestions?: LocationCandidate[];
  fuzzyMatch?: FuzzyLocationMatch | null;
  highlightFlash?: boolean;
  onChange: (nextValue: string) => void;
  onCommit: (normalizedValue: string, source: 'blur' | 'enter' | 'select') => void;
  onAcceptFuzzy?: (suggestedName: string) => void;
  onDismissFuzzy?: () => void;
  gridId?: string;
  rowIndex?: number;
  colIndex?: number;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

/**
 * Free-text Myanmar location input with:
 * - Fixed-position DB-backed auto-suggest (never clipped by table overflow)
 * - Prioritized tract-matched suggestions for villages (top-down cascading)
 * - Auto-suffix + Unicode normalization strictly on onBlur / Enter (never mid-keystroke)
 * - Non-blocking amber fuzzy spelling suggestion chip with 1-click accept & dismiss
 * - Preserves Excel-like grid keyboard navigation (Tab / Enter / Arrow keys)
 */
export function LocationSuggestInput({
  field,
  value,
  disabled = false,
  placeholder,
  suggestions,
  prioritizedSuggestions = [],
  fuzzyMatch = null,
  highlightFlash = false,
  onChange,
  onCommit,
  onAcceptFuzzy,
  onDismissFuzzy,
  gridId,
  rowIndex,
  colIndex,
  onKeyDown,
}: LocationSuggestInputProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 210,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const skipNextBlurCommitRef = useRef(false);

  const updateMenuPosition = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = Math.max(210, rect.width);
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = 220;
    const top =
      spaceBelow >= estimatedHeight || spaceBelow >= rect.top
        ? rect.bottom + 3
        : Math.max(8, rect.top - estimatedHeight - 3);
    const left = Math.min(rect.left, window.innerWidth - menuWidth - 12);
    setMenuPos({ top, left: Math.max(8, left), width: menuWidth });
  };

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();
    const handleReposition = () => updateMenuPosition();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open]);

  const { prioritizedFiltered, regularFiltered } = useMemo(() => {
    const q = sanitizeMyanmarLocationText(value).toLowerCase();
    const matchFn = (cand: LocationCandidate) =>
      !q || cand.name.toLowerCase().includes(q);

    const prio = prioritizedSuggestions.filter(matchFn).slice(0, 12);
    const prioSet = new Set(prio.map((c) => c.name));
    const reg = suggestions
      .filter((c) => !prioSet.has(c.name) && matchFn(c))
      .slice(0, Math.max(8, 20 - prio.length));

    return { prioritizedFiltered: prio, regularFiltered: reg };
  }, [value, suggestions, prioritizedSuggestions]);

  const hasDropdownItems =
    prioritizedFiltered.length > 0 || regularFiltered.length > 0;

  const commitNormalized = (raw: string, source: 'blur' | 'enter' | 'select') => {
    const normalized = normalizeLocationByField(field, raw);
    onCommit(normalized, source);
  };

  const handleSelectOption = (name: string) => {
    skipNextBlurCommitRef.current = true;
    setOpen(false);
    commitNormalized(name, 'select');
    window.setTimeout(() => {
      skipNextBlurCommitRef.current = false;
    }, 0);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        type="text"
        disabled={disabled}
        value={value}
        autoComplete="off"
        placeholder={placeholder}
        onFocus={() => {
          if (!disabled) setOpen(true);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          if (!open && !disabled) setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
          if (skipNextBlurCommitRef.current) return;
          commitNormalized(value, 'blur');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
            return;
          }
          if (e.key === 'Enter') {
            setOpen(false);
            skipNextBlurCommitRef.current = true;
            commitNormalized(value, 'enter');
            window.setTimeout(() => {
              skipNextBlurCommitRef.current = false;
            }, 0);
          }
          onKeyDown?.(e);
        }}
        data-grid-id={gridId}
        data-row={rowIndex !== undefined ? String(rowIndex) : undefined}
        data-col={colIndex !== undefined ? String(colIndex) : undefined}
        className={`cell-input-text transition-colors ${
          highlightFlash
            ? 'bg-emerald-50 ring-2 ring-emerald-400/70 dark:bg-emerald-950/50 dark:ring-emerald-500/60'
            : ''
        }`}
      />

      {/* Shared DB Auto-Suggest Dropdown */}
      {open && !disabled && hasDropdownItems && (
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            width: menuPos.width,
            zIndex: 65,
          }}
          className="max-h-56 overflow-y-auto rounded-lg border border-slate-300 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          {prioritizedFiltered.length > 0 && (
            <div className="mb-1">
              <div className="px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                ဤအုပ်စုတွင်း ကျေးရွာများ
              </div>
              {prioritizedFiltered.map((cand) => (
                <button
                  key={`prio-${cand.name}`}
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectOption(cand.name);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs text-slate-900 hover:bg-emerald-50 dark:text-slate-100 dark:hover:bg-emerald-950/50"
                >
                  <span className="truncate font-semibold">{cand.name}</span>
                  <span className="shrink-0 text-[10px] tabular-nums text-emerald-700 dark:text-emerald-400">
                    {cand.count}
                  </span>
                </button>
              ))}
            </div>
          )}

          {regularFiltered.length > 0 && (
            <div>
              {prioritizedFiltered.length > 0 && (
                <div className="mt-1 border-t border-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  မြို့နယ်တွင်း အခြားအမည်များ
                </div>
              )}
              {regularFiltered.map((cand) => (
                <button
                  key={`reg-${cand.name}`}
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectOption(cand.name);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="truncate">{cand.name}</span>
                  <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                    {cand.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Non-Blocking Root-Name Fuzzy Spelling Suggestion Chip */}
      {!disabled && fuzzyMatch && (
        <div className="mt-1 flex items-start justify-between gap-1 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-1 text-[10.5px] leading-snug text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
          <div className="min-w-0 flex-1">
            <span>
              အရင်ရှိပြီးသား &lsquo;
              <strong className="font-bold">{fuzzyMatch.suggestedName}</strong>
              &rsquo; ကို ဆိုလိုတာလား?
            </span>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => onAcceptFuzzy?.(fuzzyMatch.suggestedName)}
              className="ml-1.5 inline-flex items-center rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-white transition hover:bg-amber-700"
            >
              ပြောင်းမည်
            </button>
          </div>
          <button
            type="button"
            tabIndex={-1}
            onClick={() => onDismissFuzzy?.()}
            aria-label="ပိတ်ရန်"
            className="shrink-0 rounded p-0.5 text-amber-700 hover:bg-amber-200/70 dark:text-amber-300 dark:hover:bg-amber-900/60"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
}
