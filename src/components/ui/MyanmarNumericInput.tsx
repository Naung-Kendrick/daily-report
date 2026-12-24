'use client';

import React from 'react';
import { parseMyanmarInt } from '@/lib/numberUtils';

export interface MyanmarNumericInputProps {
  value: number;
  onValueChange: (nextValue: number) => void;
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
 * prevents accidental mouse-wheel increments, and avoids leading-zero traps.
 */
export function MyanmarNumericInput({
  value,
  onValueChange,
  disabled = false,
  placeholder = '0',
  className = 'cell-input',
  gridId,
  rowIndex,
  colIndex,
  ariaLabel,
  onKeyDown,
  onFocus,
  onBlur,
}: MyanmarNumericInputProps) {
  const displayValue = value === 0 ? '' : String(value);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const parsed = parseMyanmarInt(e.target.value);
    onValueChange(parsed);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    // Select all on focus so typing immediately replaces existing digits cleanly
    e.currentTarget.select();
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    // Ensure non-negative normalized integer on blur
    const parsed = parseMyanmarInt(e.currentTarget.value);
    if (parsed !== value) {
      onValueChange(parsed);
    }
    onBlur?.(e);
  };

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
      onKeyDown={onKeyDown}
      data-grid-id={gridId}
      data-row={rowIndex !== undefined ? String(rowIndex) : undefined}
      data-col={colIndex !== undefined ? String(colIndex) : undefined}
      data-grid-type="numeric"
      className={className}
    />
  );
}
