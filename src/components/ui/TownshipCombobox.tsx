'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import { normalizeTownshipOrDistrict } from '@/lib/locationNormalizer';

interface TownshipComboboxProps {
  value: string;
  options: string[];
  disabled?: boolean;
  placeholder?: string;
  onChange: (nextValue: string) => void;
  gridId?: string;
  rowIndex?: number;
  colIndex?: number;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

/**
 * Full-list Township dropdown combobox that ALWAYS shows all master townships
 * when opened (unlike native <datalist>, which hides other options once filled),
 * uses fixed positioning so table overflow-x-auto never clips the menu,
 * and supports searching or entering a custom township name.
 */
export function TownshipCombobox({
  value,
  options,
  disabled = false,
  placeholder = 'မြို့နယ်ရွေးပါ',
  onChange,
  gridId,
  rowIndex,
  colIndex,
  onKeyDown,
}: TownshipComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 240,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const updateMenuPosition = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = Math.max(230, rect.width);
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = 310;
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
        containerRef.current &&
        !containerRef.current.contains(target) &&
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

  const { coreOptions, extraOptions, exactMatch } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const officialSet = new Set<string>(OFFICIAL_TOWNSHIPS);
    const allFiltered = q
      ? options.filter((o) => o.toLowerCase().includes(q))
      : options;

    const core = allFiltered.filter((o) => officialSet.has(o));
    const extra = allFiltered.filter((o) => !officialSet.has(o));
    const exact = options.some(
      (o) => o.trim().toLowerCase() === search.trim().toLowerCase()
    );
    return { coreOptions: core, extraOptions: extra, exactMatch: exact };
  }, [options, search]);

  const handleSelect = (name: string) => {
    const normalized = normalizeTownshipOrDistrict(name) || name.trim();
    onChange(normalized);
    setOpen(false);
    setSearch('');
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <input
          type="text"
          readOnly
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          onClick={() => {
            if (!disabled) setOpen((v) => !v);
          }}
          onKeyDown={(e) => {
            if (e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) {
              e.preventDefault();
              if (!disabled) setOpen(true);
              return;
            }
            onKeyDown?.(e);
          }}
          data-grid-id={gridId}
          data-row={rowIndex !== undefined ? String(rowIndex) : undefined}
          data-col={colIndex !== undefined ? String(colIndex) : undefined}
          className="cell-input-text cursor-pointer pr-6 font-semibold"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => {
            if (!disabled) setOpen((v) => !v);
          }}
          aria-label="မြို့နယ်စာရင်း ဖွင့်ရန်"
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:bg-slate-200/70 hover:text-navy-800 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-700"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && !disabled && (
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            width: menuPos.width,
            zIndex: 70,
          }}
          className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        >
          {/* Search Box */}
          <div className="border-b border-slate-200 p-2 dark:border-slate-700">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && search.trim()) {
                    e.preventDefault();
                    const first = coreOptions[0] || extraOptions[0] || search.trim();
                    handleSelect(first);
                  }
                }}
                placeholder="မြို့နယ် ရှာရန် သို့မဟုတ် အသစ်ရိုက်ထည့်ရန်..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* All Townships List */}
          <div className="max-h-60 overflow-y-auto p-1.5">
            {coreOptions.length > 0 && (
              <div className="mb-1">
                <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  အဓိက ရုံး (၇) ခု
                </div>
                {coreOptions.map((name) => {
                  const selected = value.trim() === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleSelect(name)}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                        selected
                          ? 'bg-navy-700 font-bold text-white'
                          : 'font-medium text-slate-800 hover:bg-navy-50 dark:text-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{name}</span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            {extraOptions.length > 0 && (
              <div>
                <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  အခြား မြို့နယ်များ
                </div>
                {extraOptions.map((name) => {
                  const selected = value.trim() === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleSelect(name)}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                        selected
                          ? 'bg-navy-700 font-bold text-white'
                          : 'font-medium text-slate-800 hover:bg-navy-50 dark:text-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{name}</span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            {coreOptions.length === 0 && extraOptions.length === 0 && !search.trim() && (
              <p className="py-3 text-center text-xs text-slate-400">မြို့နယ်စာရင်း မရှိပါ</p>
            )}

            {/* Custom free-text option when typed name is not in master list */}
            {search.trim() && !exactMatch && (
              <button
                type="button"
                onClick={() => handleSelect(search.trim())}
                className="mt-1 flex w-full items-center gap-1.5 rounded-md border border-dashed border-amber-400 bg-amber-50 px-2.5 py-2 text-left text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>
                  &ldquo;{normalizeTownshipOrDistrict(search.trim()) || search.trim()}&rdquo; ကို ထပ်တိုးအဖြစ် ရွေးမည်
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
