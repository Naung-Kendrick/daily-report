'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitMerge,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import { CACHE_KEYS, invalidateCachedKeys } from '@/lib/clientCache';
import { findNearDuplicateLocationNames } from '@/lib/locationFuzzy';
import { normalizeLocationByField } from '@/lib/locationNormalizer';
import {
  buildTownshipLocationIndexMap,
  fetchSharedLocationSuggestions,
  mergeLocationValues,
  type LocationSuggestionRecord,
} from '@/lib/locationSuggestionsApi';
import { toMyanmarDigits } from '@/lib/numberUtils';

type MergeField = 'village' | 'village_tract' | 'ward';

const FIELD_TABS: Array<{ key: MergeField; label: string }> = [
  { key: 'village', label: 'ကျေးရွာ' },
  { key: 'village_tract', label: 'အုပ်စု' },
  { key: 'ward', label: 'ရပ်ကွက်' },
];

export function HqLocationMergeCard() {
  const [records, setRecords] = useState<LocationSuggestionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTownship, setSelectedTownship] = useState<string>(OFFICIAL_TOWNSHIPS[0]);
  const [selectedField, setSelectedField] = useState<MergeField>('village');
  const [searchQuery, setSearchQuery] = useState('');

  const [oldValue, setOldValue] = useState('');
  const [targetRaw, setTargetRaw] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [merging, setMerging] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSharedLocationSuggestions();
      setRecords(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions]);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !merging) setConfirmOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, merging]);

  const indexMap = useMemo(() => buildTownshipLocationIndexMap(records), [records]);

  const availableTownships = useMemo(() => {
    const set = new Set<string>(OFFICIAL_TOWNSHIPS);
    for (const tw of indexMap.keys()) {
      if (tw) set.add(tw);
    }
    return Array.from(set);
  }, [indexMap]);

  const currentItems = useMemo(() => {
    const idx = indexMap.get(selectedTownship);
    if (!idx) return [];
    if (selectedField === 'ward') return idx.wards;
    if (selectedField === 'village_tract') return idx.villageTracts;
    return idx.villages;
  }, [indexMap, selectedTownship, selectedField]);

  const nearDuplicates = useMemo(
    () => findNearDuplicateLocationNames(currentItems, selectedField),
    [currentItems, selectedField]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? currentItems.filter((item) => item.name.toLowerCase().includes(q))
      : currentItems;
    // Surface near-duplicate candidates first so admins spot typos immediately
    return [...list].sort((a, b) => {
      const dupA = nearDuplicates.has(a.name) ? 1 : 0;
      const dupB = nearDuplicates.has(b.name) ? 1 : 0;
      if (dupA !== dupB) return dupB - dupA;
      return b.count - a.count || a.name.localeCompare(b.name);
    });
  }, [currentItems, searchQuery, nearDuplicates]);

  const normalizedTarget = useMemo(
    () => (targetRaw.trim() ? normalizeLocationByField(selectedField, targetRaw) : ''),
    [targetRaw, selectedField]
  );

  const oldValueRecordCount = useMemo(() => {
    const found = currentItems.find((i) => i.name === oldValue);
    return found ? found.count : 0;
  }, [currentItems, oldValue]);

  const canMerge =
    Boolean(oldValue) &&
    Boolean(normalizedTarget) &&
    oldValue !== normalizedTarget &&
    !merging;

  const activeFieldLabel =
    FIELD_TABS.find((t) => t.key === selectedField)?.label || 'ကျေးရွာ';

  const handleConfirmMerge = async () => {
    if (!canMerge) return;
    setMerging(true);
    setFeedback(null);
    try {
      const { updatedCount } = await mergeLocationValues({
        field: selectedField,
        entryTownship: selectedTownship,
        oldValue,
        newValue: normalizedTarget,
      });
      setConfirmOpen(false);
      setOldValue('');
      setTargetRaw('');
      setFeedback({
        type: 'success',
        message: `"${oldValue}" → "${normalizedTarget}" သို့ စာရင်းကြောင်း (${toMyanmarDigits(String(updatedCount))}) ကြောင်း အောင်မြင်စွာ ပေါင်းစည်းပြင်ဆင်ပြီးပါပြီ။`,
      });
      await loadSuggestions();
    } catch (err) {
      setConfirmOpen(false);
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'စာလုံးပေါင်း ပေါင်းစည်းရာတွင် အမှားဖြစ်ပွားပါသည်။',
      });
    } finally {
      setMerging(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center gap-2">
          <GitMerge className="h-4 w-4 text-navy-700 dark:text-blue-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              ရပ်ကွက် / အုပ်စု / ကျေးရွာ စာလုံးပေါင်း ပေါင်းစည်းရန် (Location Merge Tool)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              စာလုံးပေါင်းကွဲနေသော အမည်ဟောင်းများကို အမှန်အမည်တစ်ခုတည်းအဖြစ် စုစည်းပြင်ဆင်နိုင်ပါသည်
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            invalidateCachedKeys(CACHE_KEYS.LOCATION_SUGGESTIONS);
            loadSuggestions();
          }}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>ပြန်လည်စစ်ဆေးမည်</span>
        </button>
      </div>

      <div className="space-y-5 p-5">
        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
              feedback.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              မြို့နယ်:
            </label>
            <select
              value={selectedTownship}
              onChange={(e) => {
                setSelectedTownship(e.target.value);
                setOldValue('');
                setTargetRaw('');
              }}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {availableTownships.map((tw) => (
                <option key={tw} value={tw}>
                  {tw}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800/80">
              {FIELD_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setSelectedField(tab.key);
                    setOldValue('');
                    setTargetRaw('');
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    selectedField === tab.key
                      ? 'bg-navy-700 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`${activeFieldLabel} အမည် ရှာရန်...`}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Existing Names & Near-Duplicate Detection List */}
        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              ရှိပြီးသား {activeFieldLabel} စာရင်း ({toMyanmarDigits(String(currentItems.length))} ခု)
            </span>
            {nearDuplicates.size > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                <AlertTriangle className="h-3 w-3" />
                စာလုံးပေါင်းဆင်တူ ({toMyanmarDigits(String(nearDuplicates.size))} ခု) တွေ့ရှိသည်
              </span>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/50 p-2 dark:border-slate-800 dark:bg-slate-900/40">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>စာရင်းများ ဖတ်ရှုနေပါသည်...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-400">
                {selectedTownship} အတွက် {activeFieldLabel} စာရင်း မတွေ့ရှိပါ
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {filteredItems.map((item) => {
                  const isDup = nearDuplicates.has(item.name);
                  const isSelectedOld = oldValue === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => {
                        if (!oldValue) {
                          setOldValue(item.name);
                        } else if (oldValue === item.name) {
                          setOldValue('');
                        } else {
                          setTargetRaw(item.name);
                        }
                      }}
                      title="ပထမကလစ် = မှားနေသောအမည် (Old) ရွေးရန် • ဒုတိယကလစ် = အမှန်အမည် (Target) ရွေးရန်"
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition ${
                        isSelectedOld
                          ? 'border-red-400 bg-red-50 font-bold text-red-800 dark:border-red-700 dark:bg-red-950/50 dark:text-red-200'
                          : isDup
                            ? 'border-amber-300 bg-amber-50/90 text-amber-950 hover:bg-amber-100 dark:border-amber-700/80 dark:bg-amber-950/40 dark:text-amber-200'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{item.name}</span>
                      <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        ({toMyanmarDigits(String(item.count))} ကြိမ်)
                      </span>
                      {isDup && (
                        <span className="rounded bg-amber-200/80 px-1 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-900/70 dark:text-amber-200">
                          စာလုံးပေါင်းဆင်တူ
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Merge Form */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_auto_1fr_auto]">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                မှားနေသော အမည် (Old)
              </label>
              <select
                value={oldValue}
                onChange={(e) => setOldValue(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">-- ပြင်ဆင်လိုသော အမည်ရွေးပါ --</option>
                {currentItems.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name} ({toMyanmarDigits(String(item.count))} ကြိမ်)
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden pb-2 text-slate-400 md:block">
              <ArrowRight className="h-4 w-4" />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                အမှန်အမည် (Target — Auto-Normalized)
              </label>
              <input
                type="text"
                list="hq-merge-target-options"
                value={targetRaw}
                onChange={(e) => setTargetRaw(e.target.value)}
                placeholder={`အမှန် ${activeFieldLabel} အမည် ရွေးပါ သို့မဟုတ် ရိုက်ထည့်ပါ`}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <datalist id="hq-merge-target-options">
                {currentItems
                  .filter((i) => i.name !== oldValue)
                  .map((i) => (
                    <option key={i.name} value={i.name} />
                  ))}
              </datalist>
            </div>

            <button
              type="button"
              disabled={!canMerge}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-navy-700 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <GitMerge className="h-3.5 w-3.5" />
              <span>ပေါင်းစည်းမည် (Merge)</span>
            </button>
          </div>

          {normalizedTarget && normalizedTarget !== targetRaw.trim() && (
            <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">
              အလိုအလျောက် စံသတ်မှတ်ပြီး အမည်:{' '}
              <strong className="font-bold text-navy-800 dark:text-blue-300">
                {normalizedTarget}
              </strong>
            </p>
          )}
        </div>
      </div>

      {/* Confirmation Dialog */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="စာလုံးပေါင်း ပေါင်းစည်းရန် အတည်ပြုချက်"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                စာလုံးပေါင်း ပေါင်းစည်းရန် အတည်ပြုပါ
              </h3>
              <button
                type="button"
                disabled={merging}
                onClick={() => setConfirmOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs text-slate-700 dark:text-slate-300">
              <p>
                <strong>{selectedTownship}</strong> အတွင်းရှိ{' '}
                <strong>{activeFieldLabel}</strong> စာရင်းများကို အောက်ပါအတိုင်း
                ပြောင်းလဲပေါင်းစည်းမည် ဖြစ်ပါသည်:
              </p>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/70">
                <span className="font-semibold text-red-700 line-through dark:text-red-300">
                  {oldValue}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  {normalizedTarget}
                </span>
              </div>
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 font-semibold text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                စုစုပေါင်း စာရင်းကြောင်း ({toMyanmarDigits(String(oldValueRecordCount))}) ကြောင်း
                ပြင်ဆင်မွမ်းမံခံရမည် ဖြစ်ပါသည်။
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <button
                type="button"
                disabled={merging}
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                မလုပ်တော့ပါ
              </button>
              <button
                type="button"
                disabled={merging}
                onClick={handleConfirmMerge}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                {merging && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{merging ? 'ပေါင်းစည်းနေသည်...' : 'အတည်ပြုပြီး ပေါင်းစည်းမည်'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
