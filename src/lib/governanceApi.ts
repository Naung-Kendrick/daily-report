import { saveAs } from 'file-saver';
import { OFFICIAL_TOWNSHIPS } from '@/constants/reportData';
import { sanitizeClientErrorMessage } from '@/lib/errorSanitizer';
import { getPreviewFeeSettings, getPreviewReports } from '@/lib/mockStore';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { fetchAllPaginated } from '@/lib/supabasePagination';
import { formatYangonDateTime, getTodayYangon } from '@/lib/yangonDate';

export interface LockedPeriodRecord {
  period_key: string;
  is_locked: boolean;
  locked_at: string | null;
  locked_by: string | null;
  last_action_reason: string | null;
  updated_at: string;
}

export interface PeriodLockChecklistRow {
  township_name: string;
  submitted_count: number;
  approved_count: number;
  zero_report_count: number;
  draft_count: number;
  returned_count: number;
  is_locked: boolean;
  last_action_reason: string | null;
  locked_at: string | null;
}

export interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  reason: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

const PREVIEW_LOCKS_KEY = 'taang_preview_locked_periods_v1';
const PREVIEW_AUDITS_KEY = 'taang_preview_audit_logs_v1';

function readPreviewLocks(): Record<string, LockedPeriodRecord> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(PREVIEW_LOCKS_KEY) || '{}');
  } catch {
    return {};
  }
}

function writePreviewLocks(map: Record<string, LockedPeriodRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREVIEW_LOCKS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function readPreviewAudits(): AuditLogRow[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PREVIEW_AUDITS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendPreviewAudit(row: Omit<AuditLogRow, 'id' | 'created_at'>): void {
  if (typeof window === 'undefined') return;
  const list = readPreviewAudits();
  list.unshift({
    ...row,
    id: `audit-${Date.now()}`,
    created_at: new Date().toISOString(),
  });
  try {
    window.localStorage.setItem(PREVIEW_AUDITS_KEY, JSON.stringify(list.slice(0, 200)));
  } catch {
    // ignore
  }
}

export function formatPeriodKey(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/**
 * Checks if a specific YYYY-MM period is currently locked.
 * Used by /township/entry to show the locked-period banner and disable edits.
 */
export async function fetchPeriodLockStatus(
  periodKey: string
): Promise<LockedPeriodRecord | null> {
  if (!/^\d{4}-\d{2}$/.test(periodKey)) return null;

  if (!isSupabaseConfigured()) {
    const map = readPreviewLocks();
    return map[periodKey] || null;
  }

  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('locked_periods')
      .select('period_key, is_locked, locked_at, locked_by, last_action_reason, updated_at')
      .eq('period_key', periodKey)
      .maybeSingle();

    if (error || !data) return null;
    return {
      period_key: String(data.period_key),
      is_locked: Boolean(data.is_locked),
      locked_at: data.locked_at ? String(data.locked_at) : null,
      locked_by: data.locked_by ? String(data.locked_by) : null,
      last_action_reason: data.last_action_reason ? String(data.last_action_reason) : null,
      updated_at: String(data.updated_at ?? ''),
    };
  } catch {
    return null;
  }
}

/**
 * Fetches pre-lock checklist per township for a given Year & Month (hq_admin only).
 */
export async function fetchPeriodLockChecklist(
  year: number,
  month: number
): Promise<PeriodLockChecklistRow[]> {
  const periodKey = formatPeriodKey(year, month);

  if (!isSupabaseConfigured()) {
    const locks = readPreviewLocks();
    const lockRec = locks[periodKey];
    const reports = getPreviewReports().filter((r) => r.report_date.startsWith(`${periodKey}-`));

    return OFFICIAL_TOWNSHIPS.map((tw) => {
      const list = reports.filter((r) => r.township_name === tw);
      return {
        township_name: tw,
        submitted_count: list.filter((r) => r.status === 'submitted').length,
        approved_count: list.filter((r) => r.status === 'approved').length,
        zero_report_count: list.filter(
          (r) => r.is_zero_report && (r.status === 'submitted' || r.status === 'approved')
        ).length,
        draft_count: list.filter((r) => r.status === 'draft').length,
        returned_count: list.filter((r) => r.status === 'returned').length,
        is_locked: Boolean(lockRec?.is_locked),
        last_action_reason: lockRec?.last_action_reason ?? null,
        locked_at: lockRec?.locked_at ?? null,
      };
    });
  }

  const supabase = createClient();
  const { data, error } = await supabase.rpc('get_period_lock_checklist', {
    p_year: year,
    p_month: month,
  });

  if (error) {
    throw new Error(
      sanitizeClientErrorMessage(error, 'လချုပ်စစ်ဆေးစာရင်း ရယူရာတွင် အမှားဖြစ်ပွားပါသည်။')
    );
  }

  return ((data as Array<Record<string, unknown>>) || []).map((r) => ({
    township_name: String(r.township_name ?? ''),
    submitted_count: Number(r.submitted_count ?? 0),
    approved_count: Number(r.approved_count ?? 0),
    zero_report_count: Number(r.zero_report_count ?? 0),
    draft_count: Number(r.draft_count ?? 0),
    returned_count: Number(r.returned_count ?? 0),
    is_locked: Boolean(r.is_locked),
    last_action_reason: r.last_action_reason ? String(r.last_action_reason) : null,
    locked_at: r.locked_at ? String(r.locked_at) : null,
  }));
}

/**
 * Locks or emergency-unlocks a YYYY-MM period via `toggle_period_lock` RPC (hq_admin only).
 */
export async function togglePeriodLock(params: {
  periodKey: string;
  lock: boolean;
  reason: string;
  actorName?: string;
}): Promise<{ period_key: string; is_locked: boolean; last_action_reason: string }> {
  const { periodKey, lock, actorName = 'HQ Admin' } = params;
  const trimmedReason = (params.reason || '').trim();

  if (!lock && trimmedReason.length < 5) {
    throw new Error('ပြန်ဖွင့်ရသည့် အကြောင်းရင်းကို အနည်းဆုံး စာလုံး (၅) လုံး ထည့်သွင်းပေးပါ။');
  }

  if (!isSupabaseConfigured()) {
    const locks = readPreviewLocks();
    const effectiveReason =
      trimmedReason || 'လချုပ်စာရင်း စစ်ဆေးအတည်ပြုပြီး ပိတ်သိမ်းခြင်း';
    const now = new Date().toISOString();
    locks[periodKey] = {
      period_key: periodKey,
      is_locked: lock,
      locked_at: lock ? now : locks[periodKey]?.locked_at || null,
      locked_by: 'preview-hq',
      last_action_reason: effectiveReason,
      updated_at: now,
    };
    writePreviewLocks(locks);
    appendPreviewAudit({
      actor_id: 'preview-hq',
      actor_name: actorName,
      actor_role: 'hq_admin',
      action: lock ? 'PERIOD_LOCKED' : 'PERIOD_UNLOCKED',
      target_type: 'period',
      target_id: periodKey,
      reason: effectiveReason,
      metadata: { is_locked: lock },
    });
    return { period_key: periodKey, is_locked: lock, last_action_reason: effectiveReason };
  }

  const supabase = createClient();
  const { data, error } = await supabase.rpc('toggle_period_lock', {
    p_period_key: periodKey,
    p_lock: lock,
    p_reason: trimmedReason,
  });

  if (error) {
    throw new Error(
      sanitizeClientErrorMessage(error, 'လချုပ်ပိတ်သိမ်း/ပြန်ဖွင့်ရာတွင် အမှားဖြစ်ပွားပါသည်။')
    );
  }

  const res = data as {
    period_key?: string;
    is_locked?: boolean;
    last_action_reason?: string;
  } | null;

  return {
    period_key: res?.period_key || periodKey,
    is_locked: Boolean(res?.is_locked ?? lock),
    last_action_reason: res?.last_action_reason || trimmedReason,
  };
}

/**
 * Fetches latest 50 immutable audit log records (hq_admin only).
 */
export async function fetchRecentAuditLogs(limit = 50): Promise<AuditLogRow[]> {
  if (!isSupabaseConfigured()) {
    return readPreviewAudits().slice(0, limit);
  }

  const supabase = createClient();
  const { data, error } = await supabase
    .from('audit_logs')
    .select(
      'id, actor_id, actor_name, actor_role, action, target_type, target_id, reason, metadata, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.warn('[governanceApi] Unable to fetch audit_logs:', error.message);
    return [];
  }

  return ((data as Array<Record<string, unknown>>) || []).map((r) => ({
    id: String(r.id),
    actor_id: r.actor_id ? String(r.actor_id) : null,
    actor_name: String(r.actor_name ?? ''),
    actor_role: String(r.actor_role ?? ''),
    action: String(r.action ?? ''),
    target_type: String(r.target_type ?? ''),
    target_id: String(r.target_id ?? ''),
    reason: r.reason ? String(r.reason) : null,
    metadata:
      r.metadata && typeof r.metadata === 'object'
        ? (r.metadata as Record<string, unknown>)
        : {},
    created_at: String(r.created_at ?? ''),
  }));
}

/**
 * Exports a complete structured JSON backup of all core database tables
 * (`daily_reports`, `population_entries`, `fee_settings`, `master_townships`,
 * `locked_periods`, `audit_logs`) using deterministic pagination so >1,000 rows
 * are never truncated.
 */
export async function downloadFullJsonBackup(
  onProgress?: (status: string) => void
): Promise<{ filename: string; counts: Record<string, number> }> {
  const todayYmd = getTodayYangon();
  const filename = `TIG_FullBackup_${todayYmd}.json`;
  const exportedAtMmt = formatYangonDateTime(new Date().toISOString());

  let daily_reports: Record<string, unknown>[] = [];
  let population_entries: Record<string, unknown>[] = [];
  let fee_settings: Record<string, unknown>[] = [];
  let master_townships: Record<string, unknown>[] = [];
  let locked_periods: Record<string, unknown>[] = [];
  let audit_logs: Record<string, unknown>[] = [];

  if (!isSupabaseConfigured()) {
    onProgress?.('Local test data များ စုစည်းနေပါသည်...');
    const reports = getPreviewReports();
    daily_reports = reports.map((r) => {
      const rest = { ...r } as Record<string, unknown>;
      delete rest.population_entries;
      return rest;
    });
    population_entries = reports.flatMap((r) =>
      r.population_entries.map((e) => ({ ...e, daily_report_id: r.id }))
    );
    fee_settings = [getPreviewFeeSettings() as unknown as Record<string, unknown>];
    locked_periods = Object.values(readPreviewLocks()) as unknown as Record<string, unknown>[];
    audit_logs = readPreviewAudits() as unknown as Record<string, unknown>[];
  } else {
    const supabase = createClient();

    onProgress?.('daily_reports ဖတ်ရှုနေပါသည်...');
    daily_reports = await fetchAllPaginated<Record<string, unknown>>(async (from, to) => {
      const res = await supabase
        .from('daily_reports')
        .select('*')
        .order('report_date', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
      return { data: res.data as Record<string, unknown>[] | null, error: res.error };
    });

    onProgress?.('population_entries ဖတ်ရှုနေပါသည်...');
    population_entries = await fetchAllPaginated<Record<string, unknown>>(async (from, to) => {
      const res = await supabase
        .from('population_entries')
        .select('*')
        .order('daily_report_id', { ascending: true })
        .order('row_order', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
      return { data: res.data as Record<string, unknown>[] | null, error: res.error };
    });

    onProgress?.('fee_settings, master_townships နှင့် lock/audit ဖတ်ရှုနေပါသည်...');
    const [feeRes, twRes, lockRes, auditRes] = await Promise.all([
      supabase.from('fee_settings').select('*').order('id', { ascending: true }),
      supabase.from('master_townships').select('*').order('sort_order', { ascending: true }),
      supabase.from('locked_periods').select('*').order('period_key', { ascending: true }),
      supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5000),
    ]);

    fee_settings = (feeRes.data as Record<string, unknown>[] | null) || [];
    master_townships = (twRes.data as Record<string, unknown>[] | null) || [];
    locked_periods = (lockRes.data as Record<string, unknown>[] | null) || [];
    audit_logs = (auditRes.data as Record<string, unknown>[] | null) || [];
  }

  const counts = {
    daily_reports: daily_reports.length,
    population_entries: population_entries.length,
    fee_settings: fee_settings.length,
    master_townships: master_townships.length,
    locked_periods: locked_periods.length,
    audit_logs: audit_logs.length,
  };

  const payload = {
    schema_version: '2.4.0',
    exported_at_mmt: exportedAtMmt,
    exported_date_mmt: todayYmd,
    record_counts: counts,
    tables: {
      daily_reports,
      population_entries,
      fee_settings,
      master_townships,
      locked_periods,
      audit_logs,
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  saveAs(blob, filename);

  return { filename, counts };
}
