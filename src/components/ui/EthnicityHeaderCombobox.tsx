'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { ADDITIONAL_ETHNICITIES, DEFAULT_ETHNICITIES } from '@/constants/reportData';

interface EthnicityHeaderComboboxProps {
  value: string;
  options: readonly string[];
  usedOptions: readonly string[];
  isPinned?: boolean;
  disabled?: boolean;
  canRemove?: boolean;
  onChange: (nextValue: string) => void;
  onRemove?: () => void;
}

/**
 * Interactive Nationality/Ethnicity column header combobox for Section 2.
 * Allows selecting any of the 50 official ethnicities from a searchable dropdown
 * OR typing a custom nationality name directly, using fixed positioning so
 * horizontal table scrolling never clips the menu.
 */
export function EthnicityHeaderCombobox({
  value,
  options,
  usedOptions,
  isPinned = false,
  disabled = false,
  canRemove = false,
  onChange,
  onRemove,
}: EthnicityHeaderComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 240,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = 248;
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = 320;
    const top =
      spaceBelow >= estimatedHeight || spaceBelow >= rect.top
        ? rect.bottom + 4
        : Math.max(8, rect.top - estimatedHeight - 4);
    const left = Math.min(rect.left, window.innerWidth - menuWidth - 12);
    setMenuPos({ top, left: Math.max(8, left), width: menuWidth });
  };

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
        setSearch('');
      }
    };

    const handleReposition = () => updateMenuPosition();
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setSearch('');
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const { filteredOptions, exactMatch, trimmedQuery } = useMemo(() => {
    const trimmed = search.trim();
    const q = trimmed.toLowerCase();
    const list = q ? options.filter((o) => o.toLowerCase().includes(q)) : options;
    const exact = options.some((o) => o.trim().toLowerCase() === q);
    return { filteredOptions: list, exactMatch: exact, trimmedQuery: trimmed };
  }, [options, search]);

  const usedSet = useMemo(() => new Set(usedOptions), [usedOptions]);
  const defaultSet = useMemo(() => new Set<string>(DEFAULT_ETHNICITIES), []);
  const additionalSet = useMemo(() => new Set<string>(ADDITIONAL_ETHNICITIES), []);

  const handleSelect = (nextName: string) => {
    const cleaned = nextName.trim();
    if (!cleaned) return;
    onChange(cleaned);
    setOpen(false);
    setSearch('');
  };

  if (disabled) {
    return (
      <span className="inline-flex items-center justify-center gap-1 px-1">
        {isPinned && <Pin className="h-2.5 w-2.5 shrink-0 text-amber-600 dark:text-amber-400" />}
        <span>{value}</span>
      </span>
    );
  }

  return (
    <div className="relative inline-flex w-full justify-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="လူမျိုးအမည် ပြောင်းရန် သို့မဟုတ် အသစ်ရိုက်ထည့်ရန် နှိပ်ပါ"
        className="group inline-flex w-full items-center justify-center gap-1 rounded-md px-1.5 py-1 text-center text-xs font-semibold transition-colors hover:bg-navy-100/80 dark:hover:bg-slate-700/80"
      >
        {isPinned && <Pin className="h-2.5 w-2.5 shrink-0 text-amber-600 dark:text-amber-400" />}
        <span className="truncate">{value}</span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-slate-400 transition-transform group-hover:text-navy-700 dark:group-hover:text-slate-200 ${
            open ? 'rotate-180 text-navy-700 dark:text-white' : ''
          }`}
        />
      </button>

      {open && (
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            width: menuPos.width,
          }}
          className="z-50 overflow-hidden rounded-xl border border-slate-200 bg-white text-left font-normal text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {/* Search / Custom Name Input */}
          <div className="border-b border-slate-200 p-2 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && trimmedQuery) {
                    e.preventDefault();
                    if (filteredOptions.length === 1 && !usedSet.has(filteredOptions[0])) {
                      handleSelect(filteredOptions[0]);
                    } else if (!usedSet.has(trimmedQuery)) {
                      handleSelect(trimmedQuery);
                    }
                  }
                }}
                placeholder="ရှာရန် သို့မဟုတ် အမည်အသစ်ရိုက်..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {trimmedQuery && !exactMatch && !usedSet.has(trimmedQuery) && (
              <button
                type="button"
                onClick={() => handleSelect(trimmedQuery)}
                className="mt-1.5 flex w-full items-center gap-1.5 rounded-lg bg-navy-700 px-2.5 py-1.5 text-left text-xs font-semibold text-white transition-colors hover:bg-navy-800"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">အမည်အသစ် သုံးမည်: &ldquo;{trimmedQuery}&rdquo;</span>
              </button>
            )}
          </div>

          {/* Ethnicity Dropdown Options */}
          <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
            {filteredOptions.length === 0 ? (
              <p className="px-2 py-3 text-center text-[11px] text-slate-400">
                စာရင်းထဲတွင် မရှိပါ — အပေါ်မှ အမည်အသစ်ရိုက်၍ Enter နှိပ်ပါ
              </p>
            ) : (
              filteredOptions.map((eth) => {
                const isCurrent = eth === value;
                const isAlreadyUsedElsewhere = !isCurrent && usedSet.has(eth);
                return (
                  <button
                    key={eth}
                    type="button"
                    disabled={isAlreadyUsedElsewhere}
                    onClick={() => handleSelect(eth)}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                      isCurrent
                        ? 'bg-navy-50 font-bold text-navy-900 dark:bg-navy-900/60 dark:text-blue-200'
                        : isAlreadyUsedElsewhere
                          ? 'cursor-not-allowed text-slate-400 dark:text-slate-600'
                          : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{eth}</span>
                    {isCurrent ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-navy-700 dark:text-blue-300" />
                    ) : isAlreadyUsedElsewhere ? (
                      <span className="text-[10px] text-slate-400">ရှိပြီး</span>
                    ) : (
                      <span className="text-[10px] text-slate-400">
                        {defaultSet.has(eth)
                          ? 'Default'
                          : additionalSet.has(eth)
                            ? 'Extra'
                            : 'Custom'}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Optional Remove Column */}
          {canRemove && onRemove && (
            <div className="border-t border-slate-200 p-1.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onRemove();
                  setOpen(false);
                  setSearch('');
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>ဤကော်လံကို ဖယ်ရှားမည်</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
