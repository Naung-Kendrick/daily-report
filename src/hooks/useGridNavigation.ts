'use client';

import { useCallback } from 'react';
import type React from 'react';

interface GridNavigationOptions {
  gridId: string;
  rowCount: number;
  colCount: number;
  onAddRow?: () => void;
  disabled?: boolean;
}

function findGridCell(
  gridId: string,
  row: number,
  col: number
): HTMLInputElement | null {
  if (typeof document === 'undefined') return null;
  const selector = `input[data-grid-id="${gridId}"][data-row="${row}"][data-col="${col}"]:not(:disabled)`;
  return document.querySelector<HTMLInputElement>(selector);
}

/**
 * Provides Excel-like keyboard navigation (Enter, Ctrl+Enter, Arrow keys, Tab)
 * across table inputs marked with data-grid-id, data-row, and data-col.
 */
export function useGridNavigation({
  gridId,
  rowCount,
  colCount,
  onAddRow,
  disabled = false,
}: GridNavigationOptions) {
  const handleGridKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;
      const el = e.currentTarget;
      const row = Number.parseInt(el.dataset.row ?? '-1', 10);
      const col = Number.parseInt(el.dataset.col ?? '-1', 10);
      if (Number.isNaN(row) || Number.isNaN(col) || row < 0 || col < 0) return;

      const isNumeric = el.dataset.gridType === 'numeric';
      const hasDatalist = Boolean(el.getAttribute('list'));

      const focusCell = (targetRow: number, targetCol: number) => {
        const next = findGridCell(gridId, targetRow, targetCol);
        if (next) {
          next.focus();
          next.select();
          return true;
        }
        return false;
      };

      // Ctrl + Enter -> add new row when on last row (or jump to new row)
      if (e.key === 'Enter' && e.ctrlKey && onAddRow) {
        e.preventDefault();
        const targetRow = rowCount;
        onAddRow();
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            focusCell(targetRow, col);
          });
        });
        return;
      }

      // Enter -> move to next row, same column
      if (e.key === 'Enter') {
        e.preventDefault();
        if (row + 1 < rowCount) {
          focusCell(row + 1, col);
        } else if (col + 1 < colCount) {
          focusCell(row, col + 1);
        }
        return;
      }

      // ArrowDown / ArrowUp -> move vertically in same column
      // Preserve native <datalist> selection when user has typed text in a datalist field
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (hasDatalist && el.value.length > 0 && !e.altKey) {
          return;
        }
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const targetRow = row + delta;
        if (targetRow >= 0 && targetRow < rowCount) {
          e.preventDefault();
          focusCell(targetRow, col);
        }
        return;
      }

      // ArrowRight / ArrowLeft -> move horizontally across editable columns
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const isRight = e.key === 'ArrowRight';
        if (!isNumeric) {
          const start = el.selectionStart ?? 0;
          const end = el.selectionEnd ?? 0;
          if (isRight && !(start === el.value.length && end === el.value.length)) {
            return;
          }
          if (!isRight && !(start === 0 && end === 0)) {
            return;
          }
        }
        const delta = isRight ? 1 : -1;
        let nextCol = col + delta;
        while (nextCol >= 0 && nextCol < colCount) {
          if (focusCell(row, nextCol)) {
            e.preventDefault();
            return;
          }
          nextCol += delta;
        }
      }
    },
    [gridId, rowCount, colCount, onAddRow, disabled]
  );

  return { handleGridKeyDown };
}
