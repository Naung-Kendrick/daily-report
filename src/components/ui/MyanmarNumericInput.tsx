'use client';

import React from 'react';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import { parseMyanmarInt } from '@/lib/numberUtils';

export interface MyanmarNumericInputProps {
  value: number;
  onValueChange: (nextValue: number) => void;
  stepperMode?: 'compact' | 'full' | 'none';
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  gridId?: string;
  rowIndex?: number;
  colIndex?: number;
  ariaLabel?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  onFocus?: React.FocusEventHandler<HTMLInputElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
}

/**
 * Numeric input that accepts both English (0-9) and Myanmar (၀-၉) digits,
 * supports pasting comma-formatted values ("1,250" or "၁,၂၅၀" -> 1250),
 * highlights filled (> 0) vs empty (0) states clearly, and provides
 * compact (hover/focus micro-stepper) or full ([-] [+]) stepper controls.
 */
export function MyanmarNumericInput({
  value,
  onValueChange,
  stepperMode = 'compact',
  disabled = false,
  placeholder = '0',
  className,
  gridId,
  rowIndex,
  colIndex,
  ariaLabel,
  onKeyDown,
  onFocus,
  onBlur,
}: MyanmarNumericInputProps) {
  const isFilled = value > 0;
  const displayValue = value === 0 ? '' : String(value);

  const stepBy = (delta: number) => {
    if (disabled) return;
    onValueChange(Math.max(0, value + delta));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const parsed = parseMyanmarInt(e.target.value);
    onValueChange(parsed);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.select();
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const parsed = parseMyanmarInt(e.currentTarget.value);
    if (parsed !== value) {
      onValueChange(parsed);
    }
    onBlur?.(e);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!disabled) {
      if (
        (e.shiftKey && e.key === 'ArrowUp') ||
        (!e.ctrlKey && !e.altKey && !e.metaKey && (e.key === '+' || e.key === '='))
      ) {
        e.preventDefault();
        stepBy(1);
        return;
      }
      if (
        (e.shiftKey && e.key === 'ArrowDown') ||
        (!e.ctrlKey && !e.altKey && !e.metaKey && e.key === '-')
      ) {
        e.preventDefault();
        stepBy(-1);
        return;
      }
    }
    onKeyDown?.(e);
  };

  const stateClasses = isFilled
    ? 'border-blue-300 bg-blue-50/70 font-semibold text-slate-900 dark:border-blue-700 dark:bg-blue-950/40 dark:text-white'
    : 'border-slate-200 bg-white font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

  const baseInputClasses = [
    'w-full rounded border py-1 text-right text-xs tabular-nums transition-colors',
    'placeholder:text-slate-300 dark:placeholder:text-slate-600',
    'focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:bg-slate-900',
    'disabled:cursor-not-allowed disabled:opacity-60',
    stateClasses,
  ].join(' ');

  if (stepperMode === 'full') {
    return (
      <div className="flex items-center gap-1">
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || value <= 0}
          aria-label="လျှော့ရန်"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(-1)}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          <Minus className="h-3 w-3" />
        </button>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          disabled={disabled}
          value={displayValue}
          placeholder={placeholder}
          aria-label={ariaLabel}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          data-grid-id={gridId}
          data-row={rowIndex !== undefined ? String(rowIndex) : undefined}
          data-col={colIndex !== undefined ? String(colIndex) : undefined}
          data-grid-type="numeric"
          className={`${baseInputClasses} px-2 ${className || ''}`}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label="တိုးရန်"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(1)}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
    );
  }

  if (stepperMode === 'none' || disabled) {
    return (
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        disabled={disabled}
        value={displayValue}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        data-grid-id={gridId}
        data-row={rowIndex !== undefined ? String(rowIndex) : undefined}
        data-col={colIndex !== undefined ? String(colIndex) : undefined}
        data-grid-type="numeric"
        className={`${baseInputClasses} px-1.5 ${className || ''}`}
      />
    );
  }

  // Default: stepperMode="compact" (hover/focus stacked ▲/▼ micro-stepper inside right edge)
  return (
    <div className="group relative w-full">
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        disabled={disabled}
        value={displayValue}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        data-grid-id={gridId}
        data-row={rowIndex !== undefined ? String(rowIndex) : undefined}
        data-col={colIndex !== undefined ? String(colIndex) : undefined}
        data-grid-type="numeric"
        className={`${baseInputClasses} px-1.5 group-hover:pr-4 group-focus-within:pr-4 ${className || ''}`}
      />
      <div className="hidden flex-col justify-center overflow-hidden rounded-r border-l border-slate-200/80 bg-slate-50/95 group-hover:flex group-focus-within:flex dark:border-slate-700 dark:bg-slate-800/95 absolute inset-y-[1px] right-[1px] w-3.5">
        <button
          type="button"
          tabIndex={-1}
          aria-label="တိုးရန်"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(1)}
          className="flex flex-1 items-center justify-center text-slate-500 hover:bg-blue-100 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-900/60 dark:hover:text-blue-300"
        >
          <ChevronUp className="h-2.5 w-2.5" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={value <= 0}
          aria-label="လျှော့ရန်"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(-1)}
          className="flex flex-1 items-center justify-center border-t border-slate-200/80 text-slate-500 hover:bg-blue-100 hover:text-blue-700 disabled:opacity-35 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-blue-900/60 dark:hover:text-blue-300"
        >
          <ChevronDown className="h-2.5 w-2.5" />
        </button>
      </div>
    </div>
  );
}
