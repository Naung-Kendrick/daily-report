'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  MapPin,
  Plus,
  Power,
  ShieldCheck,
} from 'lucide-react';
import {
  addMasterTownship,
  fetchMasterTownships,
  toggleMasterTownshipActive,
} from '@/lib/masterTownships';
import type { MasterTownship } from '@/types/report';

export function MasterTownshipsManagerCard() {
  const [townships, setTownships] = useState<MasterTownship[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMasterTownships(true);
      setTownships(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || saving) return;
    setSaving(true);
    setToast(null);
    try {
      await addMasterTownship(newName);
      setNewName('');
      await loadList();
      setToast({
        type: 'success',
        message: 'မြို့နယ်အမည်အသစ်ကို စာရင်းထဲသို့ အောင်မြင်စွာ ထည့်သွင်းပြီးပါပြီ။',
      });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'မြို့နယ် ထပ်ထည့်၍မရပါ။',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: MasterTownship) => {
    if (item.is_reporting_office) return;
    setTogglingId(item.id);
    setToast(null);
    try {
      await toggleMasterTownshipActive(item.id, !item.is_active);
      await loadList();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'အခြေအနေ ပြောင်းလဲ၍မရပါ။',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const reportingOffices = townships.filter((t) => t.is_reporting_office);
  const extraTownships = townships.filter((t) => !t.is_reporting_office);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111b2e]">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
          <MapPin className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            မြို့နယ်စာရင်း စီမံခန့်ခွဲရန် (Master Township List)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            နေ့စဉ်စာရင်း အပိုင်း (၁) ရှိ မြို့နယ် Dropdown စာရင်းအတွက် စံသတ်မှတ်ထားသော
            မြို့နယ်အမည်များ
          </p>
        </div>
      </div>

      {toast && (
        <div
          className={`mt-4 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
            toast.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Add New Origin Township Form */}
      <form onSubmit={handleAdd} className="mt-4 flex flex-wrap gap-2">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="မြို့နယ်အမည်အသစ် ထည့်ရန် (ဥပမာ - မိုးမိတ်မြို့နယ်)..."
          className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={saving || !newName.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-navy-700 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          <span>{saving ? 'ထည့်နေသည်...' : 'မြို့နယ်အသစ် ထည့်မည်'}</span>
        </button>
      </form>

      {loading ? (
        <p className="mt-4 text-xs text-slate-400">မြို့နယ်စာရင်း ဖတ်ရှုနေပါသည်...</p>
      ) : (
        <div className="mt-5 space-y-4">
          {/* 7 Core Reporting Offices (Protected) */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-navy-800 dark:text-navy-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>အဓိက စာရင်းတင်ရုံး (၇) ခု — Protected Core Reporting Offices</span>
            </p>
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {reportingOffices.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg border border-navy-200 bg-navy-50/60 px-3 py-2 text-xs dark:border-navy-800 dark:bg-navy-950/50"
                >
                  <span className="flex items-center gap-1.5 font-semibold text-navy-900 dark:text-white">
                    <Building2 className="h-3.5 w-3.5 text-navy-600 dark:text-navy-300" />
                    {t.name}
                  </span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Core
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Additional Origin Townships (Toggle Active/Inactive) */}
          <div>
            <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
              အခြား နေရပ်မြို့နယ်များ ({extraTownships.length} မြို့နယ်)
            </p>
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {extraTownships.map((t) => (
                <div
                  key={t.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                    t.is_active
                      ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60'
                      : 'border-slate-200 bg-slate-100 opacity-60 dark:border-slate-800 dark:bg-slate-900/30'
                  }`}
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {t.name}
                  </span>
                  <button
                    type="button"
                    disabled={togglingId === t.id}
                    onClick={() => handleToggleActive(t)}
                    title={t.is_active ? 'ပိတ်ထားမည် (Deactivate)' : 'ပြန်ဖွင့်မည် (Activate)'}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold transition ${
                      t.is_active
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-red-50 hover:text-red-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <Power className="h-3 w-3" />
                    <span>{t.is_active ? 'Active' : 'Inactive'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
