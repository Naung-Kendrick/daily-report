'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileDown,
  FileSpreadsheet,
  History,
  Info,
  Keyboard,
  Loader2,
  Lock,
  MessageSquareText,
  Pin,
  PinOff,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Table2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  Section1EntryRow,
  Section2EthnicityRow,
  type ReligionField,
} from '@/components/EntryTableRows';
import {
  LateBadge,
  ReportStatusBadge,
  ValidationBadge,
  ZeroReportBadge,
} from '@/components/StatusBadge';
import { TownshipPreviewModal } from '@/components/TownshipPreviewModal';
import { EthnicityHeaderCombobox } from '@/components/ui/EthnicityHeaderCombobox';
import { MyanmarNumericInput } from '@/components/ui/MyanmarNumericInput';
import { useGridNavigation } from '@/hooks/useGridNavigation';
import {
  ADDITIONAL_ETHNICITIES,
  ALL_MASTER_ETHNICITIES,
  COMPACT_STARTER_ETHNICITIES,
  DEFAULT_ETHNICITIES,
  FEE_RATES,
  getTownshipSlug,
  OFFICIAL_TOWNSHIPS,
} from '@/constants/reportData';
import {
  detectReportAnomalies,
  fetchTownshipBaselineStats,
  type TownshipBaselineStats,
} from '@/lib/anomalyWarnings';
import { buildTownshipReportFilename } from '@/lib/fileNaming';
import {
  formatNumber,
  formatTimeHHMMSS,
  getLocationLabel,
  getTodayIsoDate,
} from '@/lib/format';
import { formatTownshipTelegramSummary } from '@/lib/textSummary';
import {
  fetchPeriodLockStatus,
  type LockedPeriodRecord,
} from '@/lib/governanceApi';
import {
  findFuzzyLocationSuggestion,
  type FuzzyLocationMatch,
} from '@/lib/locationFuzzy';
import {
  buildTownshipLocationIndexMap,
  fetchSharedLocationSuggestions,
  type LocationSuggestionRecord,
} from '@/lib/locationSuggestionsApi';
import { fetchMasterTownships } from '@/lib/masterTownships';
import {
  cacheTownshipLocations,
  fetchPreviousDayLocations,
  makeLocationKey,
  type LocationItem,
} from '@/lib/previousLocations';
import {
  ConflictError,
  fetchFeeSettings,
  fetchReportByDateAndTownship,
  saveDailyReport,
  type ConflictCode,
} from '@/lib/reportsApi';
import { normalizeEthnicityKey } from '@/lib/ethnicityUtils';
import {
  calculateSection3Fees,
  createEmptyPopulationEntry,
  filterActivePopulationRows,
  hasAnyReportActivity,
  sumEthnicities,
  sumPopulationEntries,
  validateReportEntries,
} from '@/lib/validation';
import { formatDisplayDateDDMMYYYY } from '@/lib/yangonDate';
import type {
  DailyReportWithEntries,
  FeeSettings,
  PopulationEntry,
  Profile,
  ReportStatus,
} from '@/types/report';

interface TownshipEntryFormProps {
  profile: Profile;
  initialReport?: DailyReportWithEntries | null;
  initialDate?: string;
  initialTownship?: string;
}

export function TownshipEntryForm({
  profile,
  initialReport,
  initialDate,
  initialTownship,
}: TownshipEntryFormProps) {
  const router = useRouter();
  const isHq = profile.role === 'hq_admin';

  const validProfileTownship =
    profile.township_name &&
    (OFFICIAL_TOWNSHIPS as readonly string[]).includes(profile.township_name)
      ? profile.township_name
      : undefined;

  const defaultTownship =
    initialReport?.township_name ||
    initialTownship ||
    validProfileTownship ||
    OFFICIAL_TOWNSHIPS[0];

  const [reportId, setReportId] = useState<string | undefined>(initialReport?.id);
  const [reportDate, setReportDate] = useState<string>(
    initialReport?.report_date || initialDate || getTodayIsoDate()
  );
  const [townshipName, setTownshipName] = useState<string>(defaultTownship);
  const [status, setStatus] = useState<ReportStatus>(initialReport?.status || 'draft');

  const [entries, setEntries] = useState<PopulationEntry[]>(() => {
    if (initialReport && initialReport.population_entries.length > 0) {
      return initialReport.population_entries.map((e) => ({
        ...e,
        entry_township: (e.entry_township || '').trim() || defaultTownship,
      }));
    }
    return [createEmptyPopulationEntry(0, defaultTownship)];
  });

  const [scMale, setScMale] = useState<number>(initialReport?.sc_male ?? 0);
  const [scFemale, setScFemale] = useState<number>(initialReport?.sc_female ?? 0);
  const [hhBagQty, setHhBagQty] = useState<number>(initialReport?.hh_bag_qty ?? 0);
  const [scBagQty, setScBagQty] = useState<number>(initialReport?.sc_bag_qty ?? 0);
  const [foreigner6mMale, setForeigner6mMale] = useState<number>(
    initialReport?.foreigner_6m_male ?? 0
  );
  const [foreigner6mFemale, setForeigner6mFemale] = useState<number>(
    initialReport?.foreigner_6m_female ?? 0
  );
  const [foreigner6mMmk, setForeigner6mMmk] = useState<number>(
    initialReport?.foreigner_6m_mmk ?? 0
  );
  const [foreigner6mCny, setForeigner6mCny] = useState<number>(
    initialReport?.foreigner_6m_cny ?? 0
  );
  const [foreigner1yMale, setForeigner1yMale] = useState<number>(
    initialReport?.foreigner_1y_male ?? 0
  );
  const [foreigner1yFemale, setForeigner1yFemale] = useState<number>(
    initialReport?.foreigner_1y_female ?? 0
  );
  const [foreigner1yMmk, setForeigner1yMmk] = useState<number>(
    initialReport?.foreigner_1y_mmk ?? 0
  );
  const [foreigner1yCny, setForeigner1yCny] = useState<number>(
    initialReport?.foreigner_1y_cny ?? 0
  );
  const [remarks, setRemarks] = useState<string>(initialReport?.remarks ?? '');
  const [hqNote, setHqNote] = useState<string>(initialReport?.hq_note ?? '');
  const [isLateReport, setIsLateReport] = useState<boolean>(Boolean(initialReport?.is_late));
  const [isZeroReport, setIsZeroReport] = useState<boolean>(
    Boolean(initialReport?.is_zero_report)
  );
  const [periodLockInfo, setPeriodLockInfo] = useState<LockedPeriodRecord | null>(null);
  const [zeroModalOpen, setZeroModalOpen] = useState<boolean>(false);
  const [zeroReason, setZeroReason] = useState<string>('ယနေ့ လုပ်ငန်းဆောင်ရွက်မှု မရှိပါ');

  // Snapshot / Active Fee Rates
  const [feeRates, setFeeRates] = useState<FeeSettings>({
    rate_hh: initialReport?.rate_hh ?? FEE_RATES.HOUSEHOLD_MMK,
    rate_sc: initialReport?.rate_sc ?? FEE_RATES.SMART_CARD_MMK,
    rate_hh_bag: initialReport?.rate_hh_bag ?? FEE_RATES.HH_BAG_MMK,
    rate_sc_bag: initialReport?.rate_sc_bag ?? FEE_RATES.SC_BAG_MMK,
  });

  // Shared DB Location Autocomplete Suggestions, Session Memory & Master Township List
  const [masterTownshipNames, setMasterTownshipNames] = useState<string[]>([
    ...OFFICIAL_TOWNSHIPS,
  ]);
  const [sharedLocationRecords, setSharedLocationRecords] = useState<LocationSuggestionRecord[]>(
    []
  );
  const [sessionLocationRecords, setSessionLocationRecords] = useState<LocationSuggestionRecord[]>(
    []
  );
  const [fuzzyHints, setFuzzyHints] = useState<Record<string, FuzzyLocationMatch>>({});
  const [tractFlashKeys, setTractFlashKeys] = useState<Record<string, boolean>>({});

  // Offline Auto-Save & Online Status
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [lastLocalSaved, setLastLocalSaved] = useState<string | null>(null);
  const [restoredFromLocal, setRestoredFromLocal] = useState<boolean>(false);

  // Preview & Post-Submit Confirmation
  const [previewOpen, setPreviewOpen] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Feature 1: Copy Previous Day Locations
  const [copyingPrev, setCopyingPrev] = useState(false);
  const [copyConflictModal, setCopyConflictModal] = useState<{
    sourceDate: string | null;
    locations: LocationItem[];
  } | null>(null);

  // Feature 2: Soft Anomaly / Typo Warnings
  const [baselineStats, setBaselineStats] = useState<TownshipBaselineStats | null>(null);
  const [issuesDrawerOpen, setIssuesDrawerOpen] = useState(false);

  // Optimistic Locking (Multi-Device Overwrite Protection)
  const [serverUpdatedAt, setServerUpdatedAt] = useState<string | null>(
    initialReport?.updated_at ?? null
  );
  const [conflictModal, setConflictModal] = useState<ConflictCode | null>(null);

  const todayMyanmar = getTodayIsoDate();
  const isBackdated = reportDate < todayMyanmar;
  const userDraftScope = (profile.id || 'user').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || 'user';
  const legacyDraftStorageKey = `draft_${getTownshipSlug(townshipName)}_${reportDate}`;
  const draftStorageKey = `draft_${userDraftScope}_${getTownshipSlug(townshipName)}_${reportDate}`;

  // Ethnicity matrix UX state
  const DEFAULT_PINNED_ETHNICITIES = useMemo(
    () => ['တအာင်း', 'ရှမ်း', 'ဗမာ', 'တရုတ်', 'လီဆူ'],
    []
  );
  const pinnedStorageKey = `pinned_ethnicities_${getTownshipSlug(townshipName)}`;
  const [pinnedEthnicities, setPinnedEthnicities] = useState<string[]>(DEFAULT_PINNED_ETHNICITIES);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinSearch, setPinSearch] = useState('');

  const [ethViewMode, setEthViewMode] = useState<'compact' | 'full'>('compact');
  const [selectedCompactEthnicities, setSelectedCompactEthnicities] = useState<string[]>(() => {
    const base = new Set<string>(COMPACT_STARTER_ETHNICITIES);
    if (initialReport) {
      for (const e of initialReport.population_entries) {
        for (const [k, v] of Object.entries(e.ethnicities || {})) {
          if (Number(v) > 0) base.add(k);
        }
      }
    }
    return Array.from(base);
  });
  const [ethSearch, setEthSearch] = useState('');
  const [ethDropdownOpen, setEthDropdownOpen] = useState(false);
  const [customEthName, setCustomEthName] = useState('');

  // Quick Fill Remainder focus tracking
  const [focusedRelCell, setFocusedRelCell] = useState<{
    rowIdx: number;
    field: ReligionField;
  } | null>(null);
  const [focusedEthCell, setFocusedEthCell] = useState<{
    rowIdx: number;
    eth: string;
  } | null>(null);

  // Telegram/Viber Summary copy state
  const [summaryMyanmarDigits, setSummaryMyanmarDigits] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Status feedback
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'submitted' | null>(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );
  const [expandedIssueRow, setExpandedIssueRow] = useState<string | null>(null);

  const isPeriodLocked = Boolean(periodLockInfo?.is_locked);
  const isLocked =
    profile.role === 'viewer' ||
    isPeriodLocked ||
    (!isHq && (status === 'submitted' || status === 'approved'));

  // Escape key closes active utility modals
  useEffect(() => {
    if (
      !copyConflictModal &&
      !pinModalOpen &&
      !zeroModalOpen &&
      conflictModal !== 'CONFLICT_STALE_VERSION'
    )
      return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (copyConflictModal) setCopyConflictModal(null);
      if (pinModalOpen) setPinModalOpen(false);
      if (zeroModalOpen && savingMode === null) setZeroModalOpen(false);
      if (conflictModal === 'CONFLICT_STALE_VERSION') setConflictModal(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [copyConflictModal, pinModalOpen, zeroModalOpen, savingMode, conflictModal]);

  // Check if selected report_date falls inside a Month-End Locked period
  useEffect(() => {
    let cancelled = false;
    const periodKey = reportDate.slice(0, 7);
    fetchPeriodLockStatus(periodKey).then((info) => {
      if (!cancelled) setPeriodLockInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, [reportDate]);

  // Online / Offline listener
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(window.navigator.onLine);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Load pinned ethnicities for current township from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(pinnedStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
          setPinnedEthnicities(parsed);
          return;
        }
      }
    } catch {
      // ignore invalid storage
    }
    setPinnedEthnicities(DEFAULT_PINNED_ETHNICITIES);
  }, [pinnedStorageKey, DEFAULT_PINNED_ETHNICITIES]);

  const togglePinnedEthnicity = (ethName: string) => {
    const normalized = normalizeEthnicityKey(ethName);
    if (!normalized) return;
    setPinnedEthnicities((prev) => {
      const next = prev.includes(normalized)
        ? prev.filter((item) => item !== normalized)
        : [...prev, normalized];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(pinnedStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  // Load master townships for entry_township combobox (with offline cache)
  useEffect(() => {
    let cancelled = false;
    fetchMasterTownships(false).then((list) => {
      if (!cancelled && list.length > 0) {
        setMasterTownshipNames(list.map((t) => t.name));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load shared DB-backed location autocomplete suggestions (with localStorage offline cache)
  useEffect(() => {
    let cancelled = false;
    fetchSharedLocationSuggestions().then((records) => {
      if (!cancelled) setSharedLocationRecords(records);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const dbLocationIndexByTownship = useMemo(
    () => buildTownshipLocationIndexMap(sharedLocationRecords),
    [sharedLocationRecords]
  );

  const locationIndexByTownship = useMemo(
    () => buildTownshipLocationIndexMap([...sharedLocationRecords, ...sessionLocationRecords]),
    [sharedLocationRecords, sessionLocationRecords]
  );

  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const triggerTractFlash = useCallback((clientKey: string) => {
    setTractFlashKeys((prev) => ({ ...prev, [clientKey]: true }));
    window.setTimeout(() => {
      setTractFlashKeys((prev) => {
        if (!prev[clientKey]) return prev;
        const next = { ...prev };
        delete next[clientKey];
        return next;
      });
    }, 1600);
  }, []);

  const handleLocationCommit = useCallback(
    (
      rowIdx: number,
      field: 'ward' | 'village_tract' | 'village',
      normalizedValue: string
    ) => {
      const currentRow = entriesRef.current[rowIdx];
      if (!currentRow) return;
      const rowTw = (currentRow.entry_township || '').trim() || townshipName;
      const hintKey = `${currentRow.clientKey}:${field}`;

      let autoFilledTract = '';
      if (
        field === 'village' &&
        normalizedValue &&
        !(currentRow.village_tract || '').trim()
      ) {
        const twIdx = locationIndexByTownship.get(rowTw);
        const uniqueTract = twIdx?.uniqueTractByVillage.get(normalizedValue);
        if (uniqueTract) {
          autoFilledTract = uniqueTract;
        }
      }

      setEntries((prev) =>
        prev.map((r, i) => {
          if (i !== rowIdx) return r;
          const updated = { ...r, [field]: normalizedValue };
          if (autoFilledTract && !(r.village_tract || '').trim()) {
            updated.village_tract = autoFilledTract;
          }
          return updated;
        })
      );

      if (autoFilledTract) {
        triggerTractFlash(currentRow.clientKey);
      }

      // Root-name fuzzy spelling warning (checked against existing DB records in same township)
      if (!normalizedValue) {
        setFuzzyHints((prev) => {
          if (!(hintKey in prev)) return prev;
          const next = { ...prev };
          delete next[hintKey];
          return next;
        });
        return;
      }

      const dbTwIdx = dbLocationIndexByTownship.get(rowTw);
      const dbCandidates =
        field === 'ward'
          ? dbTwIdx?.wards || []
          : field === 'village_tract'
            ? dbTwIdx?.villageTracts || []
            : dbTwIdx?.villages || [];

      const match = findFuzzyLocationSuggestion({
        field,
        value: normalizedValue,
        candidates: dbCandidates,
      });

      setFuzzyHints((prev) => {
        const next = { ...prev };
        if (match) {
          next[hintKey] = match;
        } else {
          delete next[hintKey];
        }
        return next;
      });

      // Immediately include newly entered location in current session's in-memory suggestions
      const nextWard = field === 'ward' ? normalizedValue : currentRow.ward;
      const nextTract =
        field === 'village_tract'
          ? normalizedValue
          : autoFilledTract || currentRow.village_tract;
      const nextVillage = field === 'village' ? normalizedValue : currentRow.village;

      setSessionLocationRecords((prev) => [
        ...prev,
        {
          entry_township: rowTw,
          ward: nextWard,
          village_tract: nextTract,
          village: nextVillage,
          usage_count: 1,
        },
      ]);
    },
    [townshipName, locationIndexByTownship, dbLocationIndexByTownship, triggerTractFlash]
  );

  const handleAcceptFuzzyHint = useCallback(
    (
      rowIdx: number,
      field: 'ward' | 'village_tract' | 'village',
      suggestedName: string
    ) => {
      const currentRow = entriesRef.current[rowIdx];
      if (!currentRow) return;
      const hintKey = `${currentRow.clientKey}:${field}`;
      const rowTw = (currentRow.entry_township || '').trim() || townshipName;

      let autoFilledTract = '';
      if (field === 'village' && !(currentRow.village_tract || '').trim()) {
        const uniqueTract = locationIndexByTownship
          .get(rowTw)
          ?.uniqueTractByVillage.get(suggestedName);
        if (uniqueTract) autoFilledTract = uniqueTract;
      }

      setEntries((prev) =>
        prev.map((r, i) => {
          if (i !== rowIdx) return r;
          const updated = { ...r, [field]: suggestedName };
          if (autoFilledTract && !(r.village_tract || '').trim()) {
            updated.village_tract = autoFilledTract;
          }
          return updated;
        })
      );

      if (autoFilledTract) {
        triggerTractFlash(currentRow.clientKey);
      }

      setFuzzyHints((prev) => {
        const next = { ...prev };
        delete next[hintKey];
        return next;
      });
    },
    [townshipName, locationIndexByTownship, triggerTractFlash]
  );

  const handleDismissFuzzyHint = useCallback(
    (clientKey: string, field: 'ward' | 'village_tract' | 'village') => {
      const hintKey = `${clientKey}:${field}`;
      setFuzzyHints((prev) => {
        const next = { ...prev };
        delete next[hintKey];
        return next;
      });
    },
    []
  );

  // Load 30-day historical baseline stats for soft anomaly spike detection
  useEffect(() => {
    let cancelled = false;
    fetchTownshipBaselineStats(townshipName, reportDate).then((stats) => {
      if (!cancelled) setBaselineStats(stats);
    });
    return () => {
      cancelled = true;
    };
  }, [townshipName, reportDate]);

  // Load active fee_settings for new reports
  useEffect(() => {
    if (initialReport?.id) return;
    let cancelled = false;
    fetchFeeSettings().then((fs) => {
      if (!cancelled) setFeeRates(fs);
    });
    return () => {
      cancelled = true;
    };
  }, [initialReport?.id]);

  // Stale localStorage draft cleanup on mount (purge drafts older than 30 days)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const MAX_DRAFT_AGE_MS = 30 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    try {
      const staleKeys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key || !key.startsWith('draft_')) continue;
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as { savedAt?: string };
          const ts = parsed?.savedAt ? Date.parse(parsed.savedAt) : NaN;
          if (!Number.isFinite(ts) || now - ts > MAX_DRAFT_AGE_MS) {
            staleKeys.push(key);
          }
        } catch {
          staleKeys.push(key);
        }
      }
      for (const k of staleKeys) {
        window.localStorage.removeItem(k);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // Keep latest draft snapshot in a ref so beforeunload/visibilitychange flushes synchronously
  const latestDraftSnapshotRef = useRef<{
    key: string;
    canSave: boolean;
    payload: {
      entries: PopulationEntry[];
      scMale: number;
      scFemale: number;
      hhBagQty: number;
      scBagQty: number;
      foreigner6mMale: number;
      foreigner6mFemale: number;
      foreigner6mMmk: number;
      foreigner6mCny: number;
      foreigner1yMale: number;
      foreigner1yFemale: number;
      foreigner1yMmk: number;
      foreigner1yCny: number;
      remarks: string;
      baseServerUpdatedAt: string | null;
    };
  } | null>(null);

  latestDraftSnapshotRef.current = {
    key: draftStorageKey,
    canSave: !isLocked && !loadingExisting,
    payload: {
      entries,
      scMale,
      scFemale,
      hhBagQty,
      scBagQty,
      foreigner6mMale,
      foreigner6mFemale,
      foreigner6mMmk,
      foreigner6mCny,
      foreigner1yMale,
      foreigner1yFemale,
      foreigner1yMmk,
      foreigner1yCny,
      remarks,
      baseServerUpdatedAt: serverUpdatedAt,
    },
  };

  // Flush pending offline draft immediately when user closes/hides the tab
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushDraftNow = () => {
      const snap = latestDraftSnapshotRef.current;
      if (!snap || !snap.canSave) return;
      try {
        window.localStorage.setItem(
          snap.key,
          JSON.stringify({ ...snap.payload, savedAt: new Date().toISOString() })
        );
      } catch {
        // Ignore storage quota errors
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushDraftNow();
    };
    window.addEventListener('beforeunload', flushDraftNow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', flushDraftNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Debounced offline draft auto-save (600ms) so typing never blocks on synchronous JSON.stringify
  useEffect(() => {
    if (typeof window === 'undefined' || isLocked || loadingExisting) return;
    const timer = window.setTimeout(() => {
      try {
        const payload = {
          entries,
          scMale,
          scFemale,
          hhBagQty,
          scBagQty,
          foreigner6mMale,
          foreigner6mFemale,
          foreigner6mMmk,
          foreigner6mCny,
          foreigner1yMale,
          foreigner1yFemale,
          foreigner1yMmk,
          foreigner1yCny,
          remarks,
          baseServerUpdatedAt: serverUpdatedAt,
          savedAt: new Date().toISOString(),
        };
        window.localStorage.setItem(draftStorageKey, JSON.stringify(payload));
        setLastLocalSaved(formatTimeHHMMSS(new Date()));
      } catch {
        // Ignore storage quota errors
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    entries,
    scMale,
    scFemale,
    hhBagQty,
    scBagQty,
    foreigner6mMale,
    foreigner6mFemale,
    foreigner6mMmk,
    foreigner6mCny,
    foreigner1yMale,
    foreigner1yFemale,
    foreigner1yMmk,
    foreigner1yCny,
    remarks,
    serverUpdatedAt,
    draftStorageKey,
    isLocked,
    loadingExisting,
  ]);

  const handleClearLocalDraft = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(draftStorageKey);
      window.localStorage.removeItem(legacyDraftStorageKey);
    }
    setRestoredFromLocal(false);
    setLastLocalSaved(null);
    if (!reportId) {
      setEntries([createEmptyPopulationEntry(0, townshipName)]);
      setScMale(0);
      setScFemale(0);
      setHhBagQty(0);
      setScBagQty(0);
      setForeigner6mMale(0);
      setForeigner6mFemale(0);
      setForeigner6mMmk(0);
      setForeigner6mCny(0);
      setForeigner1yMale(0);
      setForeigner1yFemale(0);
      setForeigner1yMmk(0);
      setForeigner1yCny(0);
      setRemarks('');
    }
  };

  // Auto-load existing report when date or township changes on /entry (not when editing by explicit ID)
  useEffect(() => {
    if (initialReport?.id) return;
    let cancelled = false;
    async function loadExisting() {
      setLoadingExisting(true);
      setRestoredFromLocal(false);
      try {
        const [existing, activeFees] = await Promise.all([
          fetchReportByDateAndTownship(reportDate, townshipName),
          fetchFeeSettings(),
        ]);
        if (cancelled) return;
        if (existing) {
          setReportId(existing.id);
          setStatus(existing.status);
          setServerUpdatedAt(existing.updated_at || null);
          setIsLateReport(Boolean(existing.is_late));
          setIsZeroReport(Boolean(existing.is_zero_report));
          setFeeRates({
            rate_hh: existing.rate_hh,
            rate_sc: existing.rate_sc,
            rate_hh_bag: existing.rate_hh_bag,
            rate_sc_bag: existing.rate_sc_bag,
          });
          setEntries(
            existing.population_entries.length > 0
              ? existing.population_entries.map((e) => ({
                ...e,
                entry_township: (e.entry_township || '').trim() || townshipName,
              }))
              : [createEmptyPopulationEntry(0, townshipName)]
          );
          setScMale(existing.sc_male);
          setScFemale(existing.sc_female);
          setHhBagQty(existing.hh_bag_qty);
          setScBagQty(existing.sc_bag_qty);
          setForeigner6mMale(existing.foreigner_6m_male ?? 0);
          setForeigner6mFemale(existing.foreigner_6m_female ?? 0);
          setForeigner6mMmk(existing.foreigner_6m_mmk ?? 0);
          setForeigner6mCny(existing.foreigner_6m_cny ?? 0);
          setForeigner1yMale(existing.foreigner_1y_male ?? 0);
          setForeigner1yFemale(existing.foreigner_1y_female ?? 0);
          setForeigner1yMmk(existing.foreigner_1y_mmk ?? 0);
          setForeigner1yCny(existing.foreigner_1y_cny ?? 0);
          setRemarks(existing.remarks || '');
          setHqNote(existing.hq_note || '');
          setJustSubmitted(false);
          const ethSet = new Set<string>(COMPACT_STARTER_ETHNICITIES);
          for (const e of existing.population_entries) {
            for (const [k, v] of Object.entries(e.ethnicities || {})) {
              if (Number(v) > 0) ethSet.add(k);
            }
          }
          setSelectedCompactEthnicities(Array.from(ethSet));
          setToast({
            type: 'info',
            message: `${townshipName} (${reportDate}) အတွက် သိမ်းဆည်းထားပြီးသော စာရင်းကို ဖွင့်ပေးထားပါသည်။`,
          });
        } else {
          setReportId(undefined);
          setStatus('draft');
          setServerUpdatedAt(null);
          setIsLateReport(false);
          setIsZeroReport(false);
          setFeeRates(activeFees);
          setHqNote('');
          setJustSubmitted(false);

          // Check for offline localStorage draft
          let restored = false;
          if (typeof window !== 'undefined') {
            try {
              const raw =
                window.localStorage.getItem(draftStorageKey) ||
                window.localStorage.getItem(legacyDraftStorageKey);
              if (raw) {
                const parsed = JSON.parse(raw) as {
                  entries?: PopulationEntry[];
                  scMale?: number;
                  scFemale?: number;
                  hhBagQty?: number;
                  scBagQty?: number;
                  foreigner6mMale?: number;
                  foreigner6mFemale?: number;
                  foreigner6mMmk?: number;
                  foreigner6mCny?: number;
                  foreigner1yMale?: number;
                  foreigner1yFemale?: number;
                  foreigner1yMmk?: number;
                  foreigner1yCny?: number;
                  remarks?: string;
                };
                if (parsed.entries && parsed.entries.length > 0) {
                  setEntries(
                    parsed.entries.map((e) => ({
                      ...e,
                      entry_township: (e.entry_township || '').trim() || townshipName,
                    }))
                  );
                  setScMale(Number(parsed.scMale || 0));
                  setScFemale(Number(parsed.scFemale || 0));
                  setHhBagQty(Number(parsed.hhBagQty || 0));
                  setScBagQty(Number(parsed.scBagQty || 0));
                  setForeigner6mMale(Number(parsed.foreigner6mMale || 0));
                  setForeigner6mFemale(Number(parsed.foreigner6mFemale || 0));
                  setForeigner6mMmk(Number(parsed.foreigner6mMmk || 0));
                  setForeigner6mCny(Number(parsed.foreigner6mCny || 0));
                  setForeigner1yMale(Number(parsed.foreigner1yMale || 0));
                  setForeigner1yFemale(Number(parsed.foreigner1yFemale || 0));
                  setForeigner1yMmk(Number(parsed.foreigner1yMmk || 0));
                  setForeigner1yCny(Number(parsed.foreigner1yCny || 0));
                  setRemarks(String(parsed.remarks || ''));
                  const ethSet = new Set<string>(COMPACT_STARTER_ETHNICITIES);
                  for (const e of parsed.entries) {
                    for (const [k, v] of Object.entries(e.ethnicities || {})) {
                      if (Number(v) > 0) ethSet.add(k);
                    }
                  }
                  setSelectedCompactEthnicities(Array.from(ethSet));
                  setRestoredFromLocal(true);
                  restored = true;
                }
              }
            } catch {
              // ignore corrupt draft
            }
          }

          if (!restored) {
            setEntries([createEmptyPopulationEntry(0, townshipName)]);
            setScMale(0);
            setScFemale(0);
            setHhBagQty(0);
            setScBagQty(0);
            setForeigner6mMale(0);
            setForeigner6mFemale(0);
            setForeigner6mMmk(0);
            setForeigner6mCny(0);
            setForeigner1yMale(0);
            setForeigner1yFemale(0);
            setForeigner1yMmk(0);
            setForeigner1yCny(0);
            setRemarks('');
            setSelectedCompactEthnicities([...COMPACT_STARTER_ETHNICITIES]);
          }
          setToast(null);
        }
      } catch (err) {
        if (!cancelled) {
          setToast({
            type: 'error',
            message:
              err instanceof Error ? err.message : 'ရှိပြီးသားစာရင်း စစ်ဆေးရာတွင် အမှားဖြစ်ပွားပါသည်။',
          });
        }
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    }
    loadExisting();
    return () => {
      cancelled = true;
    };
  }, [reportDate, townshipName, initialReport?.id, draftStorageKey, legacyDraftStorageKey]);

  // Real-time Validation, Smart Card–Only Detection, Soft Anomaly Warnings & Sums
  const activeEntries = useMemo(() => filterActivePopulationRows(entries), [entries]);
  const validation = useMemo(() => validateReportEntries(activeEntries), [activeEntries]);
  const fullRowValidation = useMemo(() => validateReportEntries(entries), [entries]);
  const totals = useMemo(() => sumPopulationEntries(activeEntries), [activeEntries]);
  const hasAnyActivity = useMemo(
    () =>
      hasAnyReportActivity({
        entries,
        sc_male: scMale,
        sc_female: scFemale,
        hh_bag_qty: hhBagQty,
        sc_bag_qty: scBagQty,
        foreigner_6m_male: foreigner6mMale,
        foreigner_6m_female: foreigner6mFemale,
        foreigner_1y_male: foreigner1yMale,
        foreigner_1y_female: foreigner1yFemale,
      }),
    [
      entries,
      scMale,
      scFemale,
      hhBagQty,
      scBagQty,
      foreigner6mMale,
      foreigner6mFemale,
      foreigner1yMale,
      foreigner1yFemale,
    ]
  );
  const foreigner6mTotal = foreigner6mMale + foreigner6mFemale;
  const foreigner1yTotal = foreigner1yMale + foreigner1yFemale;
  const foreignerMaleTotal = foreigner6mMale + foreigner1yMale;
  const foreignerFemaleTotal = foreigner6mFemale + foreigner1yFemale;
  const foreignerTotal = foreigner6mTotal + foreigner1yTotal;
  const foreignerTotalMmk = foreigner6mMmk + foreigner1yMmk;
  const foreignerTotalCny = foreigner6mCny + foreigner1yCny;
  const isSmartCardOnly = activeEntries.length === 0 && hasAnyActivity;
  const anomalies = useMemo(
    () =>
      detectReportAnomalies({
        entries: activeEntries,
        scTotal: scMale + scFemale,
        baseline: baselineStats,
      }),
    [activeEntries, scMale, scFemale, baselineStats]
  );
  const fees = useMemo(
    () =>
      calculateSection3Fees({
        households_completed: totals.households,
        sc_male: scMale,
        sc_female: scFemale,
        hh_bag_qty: hhBagQty,
        sc_bag_qty: scBagQty,
        rate_hh: feeRates.rate_hh,
        rate_sc: feeRates.rate_sc,
        rate_hh_bag: feeRates.rate_hh_bag,
        rate_sc_bag: feeRates.rate_sc_bag,
      }),
    [totals.households, scMale, scFemale, hhBagQty, scBagQty, feeRates]
  );

  // Visible Ethnicity columns for Section 2 (Pinned first, then active/selected)
  const visibleEthnicities = useMemo(() => {
    const customInEntries = new Set<string>();
    for (const e of entries) {
      for (const k of Object.keys(e.ethnicities || {})) {
        if (!ALL_MASTER_ETHNICITIES.includes(k)) customInEntries.add(k);
      }
    }
    const customSelected = selectedCompactEthnicities.filter(
      (k) => !ALL_MASTER_ETHNICITIES.includes(k)
    );
    const customPinned = pinnedEthnicities.filter(
      (k) => !ALL_MASTER_ETHNICITIES.includes(k)
    );
    const allCustom = Array.from(
      new Set([...customPinned, ...customInEntries, ...customSelected])
    );

    if (ethViewMode === 'full') {
      const restMaster = ALL_MASTER_ETHNICITIES.filter((k) => !pinnedEthnicities.includes(k));
      const restCustom = allCustom.filter((k) => !pinnedEthnicities.includes(k));
      return [...pinnedEthnicities, ...restMaster, ...restCustom];
    }

    const ordered: string[] = [];
    const seen = new Set<string>();
    const pushUnique = (k: string) => {
      if (!seen.has(k)) {
        seen.add(k);
        ordered.push(k);
      }
    };

    // 1. Pinned ethnicities always appear first
    for (const k of pinnedEthnicities) pushUnique(k);

    // 2. Non-zero ethnicities in current report
    for (const e of entries) {
      for (const [k, v] of Object.entries(e.ethnicities || {})) {
        if (Number(v) > 0) pushUnique(k);
      }
    }

    // 3. Manually added compact ethnicities (excluding unselected defaults if user unpinned them)
    for (const k of selectedCompactEthnicities) {
      if (!DEFAULT_PINNED_ETHNICITIES.includes(k) || pinnedEthnicities.includes(k)) {
        pushUnique(k);
      }
    }

    return ordered;
  }, [
    ethViewMode,
    pinnedEthnicities,
    selectedCompactEthnicities,
    entries,
    DEFAULT_PINNED_ETHNICITIES,
  ]);

  const allPinnableEthnicities = useMemo(() => {
    const customSet = new Set<string>();
    for (const k of pinnedEthnicities) {
      if (!ALL_MASTER_ETHNICITIES.includes(k)) customSet.add(k);
    }
    for (const e of entries) {
      for (const k of Object.keys(e.ethnicities || {})) {
        if (!ALL_MASTER_ETHNICITIES.includes(k)) customSet.add(k);
      }
    }
    const q = pinSearch.trim().toLowerCase();
    const list = [...ALL_MASTER_ETHNICITIES, ...Array.from(customSet)];
    if (!q) return list;
    return list.filter((e) => e.toLowerCase().includes(q));
  }, [pinnedEthnicities, entries, pinSearch]);

  const filteredMasterEthnicities = useMemo(() => {
    const q = ethSearch.trim().toLowerCase();
    const list = ALL_MASTER_ETHNICITIES.filter((e) => !visibleEthnicities.includes(e));
    if (!q) return list;
    return list.filter((e) => e.toLowerCase().includes(q));
  }, [ethSearch, visibleEthnicities]);

  const updateRowField = useCallback(
    <K extends keyof PopulationEntry>(
      index: number,
      field: K,
      value: PopulationEntry[K]
    ) => {
      if (isLocked) return;
      setEntries((prev) =>
        prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
      );
    },
    [isLocked]
  );

  const updateRowEthnicityNumber = useCallback(
    (index: number, ethName: string, num: number) => {
      if (isLocked) return;
      setEntries((prev) =>
        prev.map((row, idx) => {
          if (idx !== index) return row;
          const nextEth = { ...(row.ethnicities || {}) };
          if (num > 0) {
            nextEth[ethName] = num;
          } else {
            delete nextEth[ethName];
          }
          return { ...row, ethnicities: nextEth };
        })
      );
    },
    [isLocked]
  );

  const handleQuickFillReligion = useCallback(
    (rowIdx: number, field: ReligionField) => {
      if (isLocked) return;
      setEntries((prev) =>
        prev.map((row, idx) => {
          if (idx !== rowIdx) return row;
          const popTotal = (row.pop_male || 0) + (row.pop_female || 0);
          const relSum =
            (row.rel_buddhist || 0) +
            (row.rel_christian || 0) +
            (row.rel_islam || 0) +
            (row.rel_hindu || 0) +
            (row.rel_animist || 0);
          const remaining = popTotal - relSum;
          if (remaining <= 0) return row;
          return { ...row, [field]: (row[field] || 0) + remaining };
        })
      );
    },
    [isLocked]
  );

  const handleQuickFillEthnicity = useCallback(
    (rowIdx: number, ethName: string) => {
      if (isLocked) return;
      setEntries((prev) =>
        prev.map((row, idx) => {
          if (idx !== rowIdx) return row;
          const popTotal = (row.pop_male || 0) + (row.pop_female || 0);
          const ethSum = sumEthnicities(row.ethnicities);
          const remaining = popTotal - ethSum;
          if (remaining <= 0) return row;
          const nextEth = { ...(row.ethnicities || {}) };
          nextEth[ethName] = (Number(nextEth[ethName]) || 0) + remaining;
          return { ...row, ethnicities: nextEth };
        })
      );
    },
    [isLocked]
  );

  const handleFocusRelField = useCallback(
    (rowIdx: number, field: ReligionField | null) => {
      if (field === null) {
        setFocusedRelCell((prev) => (prev?.rowIdx === rowIdx ? null : prev));
      } else {
        setFocusedRelCell({ rowIdx, field });
      }
    },
    []
  );

  const handleFocusEth = useCallback((rowIdx: number, eth: string | null) => {
    if (eth === null) {
      setFocusedEthCell((prev) => (prev?.rowIdx === rowIdx ? null : prev));
    } else {
      setFocusedEthCell({ rowIdx, eth });
    }
  }, []);

  const handleToggleExpandRow = useCallback((clientKey: string) => {
    setExpandedIssueRow((prev) => (prev === clientKey ? null : clientKey));
  }, []);

  const handleAddRow = useCallback(() => {
    if (isLocked) return;
    setEntries((prev) => [...prev, createEmptyPopulationEntry(prev.length, townshipName)]);
  }, [isLocked, townshipName]);

  const { handleGridKeyDown: handleSection1KeyDown } = useGridNavigation({
    gridId: 's1',
    rowCount: entries.length,
    colCount: 19,
    onAddRow: handleAddRow,
    disabled: isLocked,
  });

  const { handleGridKeyDown: handleSection2KeyDown } = useGridNavigation({
    gridId: 's2',
    rowCount: entries.length,
    colCount: visibleEthnicities.length,
    onAddRow: handleAddRow,
    disabled: isLocked,
  });

  const handleCopyTelegramSummary = async () => {
    const summaryText = formatTownshipTelegramSummary(
      buildCurrentReportObject(),
      activeEntries,
      summaryMyanmarDigits
    );
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      setToast({
        type: 'success',
        message: 'စာသားကူးယူပြီးပါပြီ — Telegram/Viber တွင် Paste ချနိုင်ပါသည်',
      });
      window.setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setToast({
        type: 'error',
        message: 'Clipboard သို့ ကူးယူ၍မရပါ။',
      });
    }
  };

  const hasUserEnteredRows = (rows: PopulationEntry[]): boolean => {
    return rows.some(
      (r) =>
        Boolean(r.ward.trim() || r.village_tract.trim() || r.village.trim() || r.remarks.trim()) ||
        r.households > 0 ||
        r.pop_male > 0 ||
        r.pop_female > 0 ||
        r.u16_male > 0 ||
        r.u16_female > 0 ||
        r.a16_60_male > 0 ||
        r.a16_60_female > 0 ||
        r.o60_male > 0 ||
        r.o60_female > 0 ||
        r.rel_buddhist > 0 ||
        r.rel_christian > 0 ||
        r.rel_islam > 0 ||
        r.rel_hindu > 0 ||
        r.rel_animist > 0 ||
        sumEthnicities(r.ethnicities) > 0
    );
  };

  const buildZeroedRowsFromLocations = (
    locations: LocationItem[],
    startOrder = 0
  ): PopulationEntry[] => {
    return locations.map((loc, i) => ({
      ...createEmptyPopulationEntry(startOrder + i, loc.entry_township || townshipName),
      entry_township: loc.entry_township || townshipName,
      ward: loc.ward,
      village_tract: loc.village_tract,
      village: loc.village,
    }));
  };

  const applyCopiedLocations = (
    mode: 'replace' | 'append',
    locations: LocationItem[],
    sourceDate: string | null
  ) => {
    const dateLabel = sourceDate ? formatDisplayDateDDMMYYYY(sourceDate) : 'ယခင်';

    if (mode === 'replace') {
      const fresh = buildZeroedRowsFromLocations(locations, 0);
      setEntries(fresh);
      setToast({
        type: 'success',
        message: `${dateLabel} ရက်နေ့မှ ရပ်ကွက်/ကျေးရွာ (${fresh.length}) ခု ကူးယူပြီးပါပြီ (ဂဏန်းများ ၀ ထားပေးပါသည်)`,
      });
    } else {
      const existingKeys = new Set(entries.map((e) => makeLocationKey(e)).filter(Boolean));
      const newLocations = locations.filter((loc) => !existingKeys.has(makeLocationKey(loc)));
      if (newLocations.length === 0) {
        setToast({
          type: 'info',
          message: 'ယခင်ရက်စွဲမှ ရပ်ကွက်/ကျေးရွာအမည်များအားလုံး ယနေ့စာရင်းတွင် ပါဝင်ပြီးဖြစ်ပါသည်။',
        });
      } else {
        setEntries((prev) => [
          ...prev,
          ...buildZeroedRowsFromLocations(newLocations, prev.length),
        ]);
        setToast({
          type: 'success',
          message: `${dateLabel} ရက်နေ့မှ ရပ်ကွက်/ကျေးရွာ (${newLocations.length}) ခု ထပ်ပေါင်းကူးယူပြီးပါပြီ (ဂဏန်းများ ၀ ထားပေးပါသည်)`,
        });
      }
    }
    setCopyConflictModal(null);
  };

  const handleCopyPreviousLocations = async () => {
    if (isLocked || copyingPrev) return;
    setCopyingPrev(true);
    setToast(null);
    try {
      const res = await fetchPreviousDayLocations(townshipName, reportDate);
      if (res.locations.length === 0) {
        setToast({
          type: 'info',
          message: 'ယခင်ရက်စွဲများတွင် သိမ်းဆည်းထားသည့် ရပ်ကွက်/ကျေးရွာ စာရင်း မတွေ့ရှိပါ',
        });
        return;
      }

      if (!hasUserEnteredRows(entries)) {
        applyCopiedLocations('replace', res.locations, res.sourceDate);
      } else {
        setCopyConflictModal({
          sourceDate: res.sourceDate,
          locations: res.locations,
        });
      }
    } catch (err) {
      setToast({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'ယခင်ရက်စွဲ ရပ်ကွက်/ကျေးရွာစာရင်း ဖတ်ရှု၍မရပါ။',
      });
    } finally {
      setCopyingPrev(false);
    }
  };

  const handleDuplicateRow = useCallback(
    (index: number) => {
      if (isLocked) return;
      setEntries((prev) => {
        const src = prev[index];
        const copy = {
          ...createEmptyPopulationEntry(prev.length, src.entry_township || townshipName),
          entry_township: src.entry_township || townshipName,
          ward: src.ward,
          village_tract: src.village_tract,
          village: src.village,
        };
        const next = [...prev];
        next.splice(index + 1, 0, copy);
        return next.map((r, i) => ({ ...r, row_order: i }));
      });
    },
    [isLocked, townshipName]
  );

  const handleRemoveRow = useCallback(
    (index: number) => {
      if (isLocked) return;
      setEntries((prev) => {
        if (prev.length <= 1) {
          return [createEmptyPopulationEntry(0, townshipName)];
        }
        return prev.filter((_, i) => i !== index).map((r, i) => ({ ...r, row_order: i }));
      });
    },
    [isLocked, townshipName]
  );

  const handleAddEthnicityColumn = (ethName: string) => {
    const trimmed = normalizeEthnicityKey(ethName);
    if (!trimmed) return;
    setSelectedCompactEthnicities((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setEthSearch('');
    setCustomEthName('');
    setEthDropdownOpen(false);
  };

  const handleChangeEthnicityColumn = (oldEth: string, nextEthRaw: string) => {
    if (isLocked) return;
    const nextEth = normalizeEthnicityKey(nextEthRaw);
    if (!nextEth || nextEth === oldEth) return;
    if (visibleEthnicities.includes(nextEth)) {
      setToast({
        type: 'error',
        message: `"${nextEth}" လူမျိုးကော်လံ ရှိပြီးဖြစ်ပါသည်။`,
      });
      return;
    }

    // 1. Migrate any counts from oldEth -> nextEth so entered data is preserved
    setEntries((prev) =>
      prev.map((row) => {
        if (!row.ethnicities || !(oldEth in row.ethnicities)) return row;
        const nextMap = { ...row.ethnicities };
        const val = Number(nextMap[oldEth] || 0);
        delete nextMap[oldEth];
        if (val > 0) {
          nextMap[nextEth] = val;
        }
        return { ...row, ethnicities: nextMap };
      })
    );

    // 2. Replace in pinnedEthnicities if pinned (keeps exact column order)
    setPinnedEthnicities((prev) => {
      if (!prev.includes(oldEth)) return prev;
      const next = prev.map((e) => (e === oldEth ? nextEth : e));
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(pinnedStorageKey, JSON.stringify(next));
        } catch {
          // ignore quota error
        }
      }
      return next;
    });

    // 3. Replace in selectedCompactEthnicities (or add if not present)
    setSelectedCompactEthnicities((prev) => {
      if (prev.includes(oldEth)) {
        return prev.map((e) => (e === oldEth ? nextEth : e));
      }
      return prev.includes(nextEth) ? prev : [...prev, nextEth];
    });
  };

  const handleRemoveEthnicityColumn = (ethToRemove: string) => {
    if (isLocked || visibleEthnicities.length <= 1) return;

    setEntries((prev) =>
      prev.map((row) => {
        if (!row.ethnicities || !(ethToRemove in row.ethnicities)) return row;
        const nextMap = { ...row.ethnicities };
        delete nextMap[ethToRemove];
        return { ...row, ethnicities: nextMap };
      })
    );

    setPinnedEthnicities((prev) => {
      if (!prev.includes(ethToRemove)) return prev;
      const next = prev.filter((e) => e !== ethToRemove);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(pinnedStorageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });

    setSelectedCompactEthnicities((prev) => prev.filter((e) => e !== ethToRemove));
  };

  const handleReloadLatestFromServer = async () => {
    setConflictModal(null);
    setPreviewOpen(false);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(draftStorageKey);
      window.localStorage.removeItem(legacyDraftStorageKey);
    }
    setRestoredFromLocal(false);
    setLoadingExisting(true);
    try {
      const latest = await fetchReportByDateAndTownship(reportDate, townshipName);
      if (latest) {
        setReportId(latest.id);
        setStatus(latest.status);
        setServerUpdatedAt(latest.updated_at || null);
        setIsLateReport(Boolean(latest.is_late));
        setIsZeroReport(Boolean(latest.is_zero_report));
        setFeeRates({
          rate_hh: latest.rate_hh,
          rate_sc: latest.rate_sc,
          rate_hh_bag: latest.rate_hh_bag,
          rate_sc_bag: latest.rate_sc_bag,
        });
        setEntries(
          latest.population_entries.length > 0
            ? latest.population_entries.map((e) => ({
              ...e,
              entry_township: (e.entry_township || '').trim() || townshipName,
            }))
            : [createEmptyPopulationEntry(0, townshipName)]
        );
        setScMale(latest.sc_male);
        setScFemale(latest.sc_female);
        setHhBagQty(latest.hh_bag_qty);
        setScBagQty(latest.sc_bag_qty);
        setForeigner6mMale(latest.foreigner_6m_male ?? 0);
        setForeigner6mFemale(latest.foreigner_6m_female ?? 0);
        setForeigner6mMmk(latest.foreigner_6m_mmk ?? 0);
        setForeigner6mCny(latest.foreigner_6m_cny ?? 0);
        setForeigner1yMale(latest.foreigner_1y_male ?? 0);
        setForeigner1yFemale(latest.foreigner_1y_female ?? 0);
        setForeigner1yMmk(latest.foreigner_1y_mmk ?? 0);
        setForeigner1yCny(latest.foreigner_1y_cny ?? 0);
        setRemarks(latest.remarks || '');
        setHqNote(latest.hq_note || '');
        setToast({
          type: 'info',
          message: 'Server မှ နောက်ဆုံးဗားရှင်းကို ပြန်လည်ရယူပြီးပါပြီ။',
        });
      }
    } finally {
      setLoadingExisting(false);
    }
  };

  const handleSave = async (targetStatus: 'draft' | 'submitted') => {
    if (isLocked) return;
    setToast(null);

    if (targetStatus === 'submitted') {
      if (!hasAnyActivity) {
        setToast({
          type: 'error',
          message:
            'တင်ပြမည့် စာရင်းအချက်အလက် မရှိသေးပါ (အပိုင်း ၁၊ Smart Card သို့မဟုတ် နိုင်ငံခြားသားစာရင်း အနည်းဆုံးတစ်ခု ဖြည့်သွင်းပါ)',
        });
        return;
      }
      if (!validation.isValid) {
        setToast({
          type: 'error',
          message: `စစ်ဆေးချက် မကိုက်ညီသော အကြောင်း ${validation.errorRowCount} ကြောင်း ရှိနေပါသဖြင့် ရုံးချုပ်သို့ ပေးပို့၍မရသေးပါ။ အနီရောင်ပြထားသော အကွက်များကို ပြန်လည်စစ်ဆေးပြင်ဆင်ပါ။`,
        });
        return;
      }
    }

    setSavingMode(targetStatus);
    try {
      const saved = await saveDailyReport({
        reportId,
        report_date: reportDate,
        township_name: townshipName,
        status: targetStatus,
        rate_hh: feeRates.rate_hh,
        rate_sc: feeRates.rate_sc,
        rate_hh_bag: feeRates.rate_hh_bag,
        rate_sc_bag: feeRates.rate_sc_bag,
        sc_male: scMale,
        sc_female: scFemale,
        hh_bag_qty: hhBagQty,
        sc_bag_qty: scBagQty,
        foreigner_6m_male: foreigner6mMale,
        foreigner_6m_female: foreigner6mFemale,
        foreigner_6m_mmk: foreigner6mMmk,
        foreigner_6m_cny: foreigner6mCny,
        foreigner_1y_male: foreigner1yMale,
        foreigner_1y_female: foreigner1yFemale,
        foreigner_1y_mmk: foreigner1yMmk,
        foreigner_1y_cny: foreigner1yCny,
        remarks,
        submitted_by: profile.id,
        entries: activeEntries,
        expectedUpdatedAt: serverUpdatedAt,
        callerRole: profile.role,
      });

      setReportId(saved.id);
      setStatus(saved.status);
      setServerUpdatedAt(saved.updated_at || null);
      setIsLateReport(Boolean(saved.is_late));
      setIsZeroReport(Boolean(saved.is_zero_report));
      setHqNote(saved.hq_note || '');
      cacheTownshipLocations(townshipName, reportDate, activeEntries);
      setEntries(
        saved.population_entries.length > 0
          ? saved.population_entries.map((e) => ({
            ...e,
            entry_township: (e.entry_township || '').trim() || townshipName,
          }))
          : [createEmptyPopulationEntry(0, townshipName)]
      );

      if (targetStatus === 'submitted') {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(draftStorageKey);
          window.localStorage.removeItem(legacyDraftStorageKey);
        }
        setRestoredFromLocal(false);
        setLastLocalSaved(null);
        setPreviewOpen(false);
        setJustSubmitted(true);
      }

      setToast({
        type: 'success',
        message:
          targetStatus === 'submitted'
            ? `${townshipName} (${reportDate}) နေ့စဉ်အစီရင်ခံစာကို ရုံးချုပ်သို့ အောင်မြင်စွာ ပေးပို့ပြီးပါပြီ။`
            : `${townshipName} (${reportDate}) စာရင်းကို မူကြမ်း (Draft) အဖြစ် သိမ်းဆည်းပြီးပါပြီ။`,
      });
      router.refresh();
    } catch (err) {
      if (err instanceof ConflictError) {
        setPreviewOpen(false);
        if (err.code === 'ERROR_PERIOD_LOCKED') {
          setPeriodLockInfo({
            period_key: reportDate.slice(0, 7),
            is_locked: true,
            locked_at: new Date().toISOString(),
            locked_by: null,
            last_action_reason: null,
            updated_at: new Date().toISOString(),
          });
          setToast({
            type: 'error',
            message: `${reportDate.slice(0, 4)} ခုနှစ် ${Number(reportDate.slice(5, 7))} လပိုင်း လချုပ်စာရင်းကို ရုံးချုပ်မှ ပိတ်သိမ်းပြီးဖြစ်၍ ထည့်သွင်း/ပြင်ဆင်၍ မရပါ။`,
          });
        } else {
          setConflictModal(err.code);
        }
      } else {
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : 'သိမ်းဆည်းရာတွင် အမှားဖြစ်ပွားပါသည်။',
        });
      }
    } finally {
      setSavingMode(null);
    }
  };

  const buildCurrentReportObject = () => ({
    id: reportId || 'draft',
    report_date: reportDate,
    township_name: townshipName,
    township_slug: getTownshipSlug(townshipName),
    status,
    is_late: isLateReport,
    is_zero_report: isZeroReport,
    ...fees,
    foreigner_6m_male: foreigner6mMale,
    foreigner_6m_female: foreigner6mFemale,
    foreigner_6m_mmk: foreigner6mMmk,
    foreigner_6m_cny: foreigner6mCny,
    foreigner_1y_male: foreigner1yMale,
    foreigner_1y_female: foreigner1yFemale,
    foreigner_1y_mmk: foreigner1yMmk,
    foreigner_1y_cny: foreigner1yCny,
    remarks,
    hq_note: hqNote,
    submitted_by: profile.id,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  const handleSubmitZeroReport = async () => {
    if (isLocked || savingMode !== null) return;
    setToast(null);
    setSavingMode('submitted');
    try {
      const cleanReason =
        zeroReason.trim() || 'ယနေ့ လုပ်ငန်းဆောင်ရွက်မှု မရှိပါ';
      const saved = await saveDailyReport({
        reportId,
        report_date: reportDate,
        township_name: townshipName,
        status: 'submitted',
        rate_hh: feeRates.rate_hh,
        rate_sc: feeRates.rate_sc,
        rate_hh_bag: feeRates.rate_hh_bag,
        rate_sc_bag: feeRates.rate_sc_bag,
        sc_male: 0,
        sc_female: 0,
        hh_bag_qty: 0,
        sc_bag_qty: 0,
        remarks: cleanReason,
        submitted_by: profile.id,
        entries: [],
        expectedUpdatedAt: serverUpdatedAt,
        callerRole: profile.role,
        isZeroReport: true,
      });

      setReportId(saved.id);
      setStatus(saved.status);
      setServerUpdatedAt(saved.updated_at || null);
      setIsLateReport(Boolean(saved.is_late));
      setIsZeroReport(true);
      setEntries([createEmptyPopulationEntry(0, townshipName)]);
      setScMale(0);
      setScFemale(0);
      setHhBagQty(0);
      setScBagQty(0);
      setForeigner6mMale(0);
      setForeigner6mFemale(0);
      setForeigner6mMmk(0);
      setForeigner6mCny(0);
      setForeigner1yMale(0);
      setForeigner1yFemale(0);
      setForeigner1yMmk(0);
      setForeigner1yCny(0);
      setRemarks(saved.remarks || cleanReason);
      setHqNote('');
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(draftStorageKey);
        window.localStorage.removeItem(legacyDraftStorageKey);
      }
      setRestoredFromLocal(false);
      setLastLocalSaved(null);
      setZeroModalOpen(false);
      setJustSubmitted(true);
      setToast({
        type: 'success',
        message: `${townshipName} (${reportDate}) — လုပ်ငန်းမရှိ (Zero Report) အဖြစ် ရုံးချုပ်သို့ ပေးပို့ပြီးပါပြီ။`,
      });
      router.refresh();
    } catch (err) {
      setZeroModalOpen(false);
      if (err instanceof ConflictError && err.code === 'ERROR_PERIOD_LOCKED') {
        setPeriodLockInfo({
          period_key: reportDate.slice(0, 7),
          is_locked: true,
          locked_at: new Date().toISOString(),
          locked_by: null,
          last_action_reason: null,
          updated_at: new Date().toISOString(),
        });
        setToast({
          type: 'error',
          message: `${reportDate.slice(0, 4)} ခုနှစ် ${Number(reportDate.slice(5, 7))} လပိုင်း လချုပ်စာရင်းကို ရုံးချုပ်မှ ပိတ်သိမ်းပြီးဖြစ်၍ ထည့်သွင်း/ပြင်ဆင်၍ မရပါ။`,
        });
      } else if (err instanceof ConflictError) {
        setConflictModal(err.code);
      } else {
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : 'Zero Report ပေးပို့၍မရပါ။',
        });
      }
    } finally {
      setSavingMode(null);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const { exportTownshipReportExcel } = await import('@/lib/excelExport');
      await exportTownshipReportExcel(buildCurrentReportObject(), entries);
    } finally {
      setExporting(false);
    }
  };

  const handleOpenPrintA4 = async () => {
    if (reportId) {
      window.open(`/print/township/${reportId}`, '_blank', 'noopener,noreferrer');
      return;
    }
    // Auto-save as draft first so even brand-new entries can be printed on A4 immediately
    setSavingMode('draft');
    try {
      const saved = await saveDailyReport({
        reportId,
        report_date: reportDate,
        township_name: townshipName,
        status: 'draft',
        rate_hh: feeRates.rate_hh,
        rate_sc: feeRates.rate_sc,
        rate_hh_bag: feeRates.rate_hh_bag,
        rate_sc_bag: feeRates.rate_sc_bag,
        sc_male: scMale,
        sc_female: scFemale,
        hh_bag_qty: hhBagQty,
        sc_bag_qty: scBagQty,
        foreigner_6m_male: foreigner6mMale,
        foreigner_6m_female: foreigner6mFemale,
        foreigner_6m_mmk: foreigner6mMmk,
        foreigner_6m_cny: foreigner6mCny,
        foreigner_1y_male: foreigner1yMale,
        foreigner_1y_female: foreigner1yFemale,
        foreigner_1y_mmk: foreigner1yMmk,
        foreigner_1y_cny: foreigner1yCny,
        remarks,
        submitted_by: profile.id,
        entries: activeEntries,
        expectedUpdatedAt: serverUpdatedAt,
        callerRole: profile.role,
      });
      setReportId(saved.id);
      setServerUpdatedAt(saved.updated_at || null);
      window.open(`/print/township/${saved.id}`, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Print A4 ဖွင့်၍မရပါ။',
      });
    } finally {
      setSavingMode(null);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const { exportTownshipReportPdf } = await import('@/lib/pdfExport');
      await exportTownshipReportPdf(buildCurrentReportObject(), entries);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'PDF ထုတ်ယူရာတွင် အမှားဖြစ်ပွားပါသည်။',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* ==================== TOP CONTROL BAR ==================== */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        {/* Row 1: Date & Township Pickers (Left) + Grouped Actions (Right) */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          {/* Date & Township Pickers */}
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                အစီရင်ခံစာ ရက်စွဲ (Date)
              </label>
              <input
                type="date"
                value={reportDate}
                max={todayMyanmar}
                disabled={Boolean(initialReport?.id) || isLocked}
                onChange={(e) => setReportDate(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-navy-600 focus:outline-none focus:ring-1 focus:ring-navy-500 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                မြို့နယ် (Township)
              </label>
              <select
                value={townshipName}
                disabled={!isHq || Boolean(initialReport?.id) || isLocked}
                onChange={(e) => setTownshipName(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-navy-600 focus:outline-none focus:ring-1 focus:ring-navy-500 disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800"
              >
                {OFFICIAL_TOWNSHIPS.map((tw) => (
                  <option key={tw} value={tw}>
                    {tw}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Action Buttons: Exports | Primary Workflow */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>{exporting ? 'Exporting...' : 'Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileDown className="h-4 w-4 text-red-600 dark:text-red-400" />
              <span>{exportingPdf ? 'Generating...' : 'PDF (.pdf)'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenPrintA4}
              disabled={savingMode !== null}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Printer className="h-4 w-4 text-navy-600 dark:text-navy-300" />
              <span>Print A4</span>
            </button>

            {!isLocked && (
              <>
                <span className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" />

                <button
                  type="button"
                  onClick={() => {
                    setZeroReason(remarks.trim() || 'ယနေ့ လုပ်ငန်းဆောင်ရွက်မှု မရှိပါ');
                    setZeroModalOpen(true);
                  }}
                  disabled={savingMode !== null || status === 'submitted' || status === 'approved'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50/80 px-3 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 disabled:opacity-50 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-900/50"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>ယနေ့ လုပ်ငန်းမရှိပါ (Zero Report)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSave('draft')}
                  disabled={savingMode !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Save className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  <span>
                    {savingMode === 'draft' ? 'သိမ်းနေသည်...' : 'မူကြမ်းသိမ်းမည်'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  disabled={savingMode !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-700 px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-navy-800 disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
                >
                  <Eye className="h-4 w-4" />
                  <span>အကြိုကြည့်ရှုစစ်ဆေးရန်</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Row 2: Clean Status & Sync Meta Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <ReportStatusBadge status={status} />
            {isZeroReport && <ZeroReportBadge />}
            {isLateReport && <LateBadge />}
            <ValidationBadge
              isValid={validation.isValid}
              errorCount={validation.errorRowCount}
            />
            {loadingExisting && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                စာရင်းစစ်ဆေးနေသည်...
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {lastLocalSaved && !isLocked && (
              <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                Offline Draft သိမ်းပြီး ({lastLocalSaved})
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                isOnline
                  ? 'text-slate-600 dark:text-slate-400'
                  : 'rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300'
              }`}
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {isOnline ? 'Online' : 'Offline Mode'}
            </span>
          </div>
        </div>

        {/* Backdating Warning */}
        {isBackdated && !isLocked && (
          <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              ယခင်ရက်စွဲဖြင့် စာရင်းတင်ပါက ရုံးချုပ်တွင်{' '}
              <strong>နောက်ကျပေးပို့မှု</strong> အဖြစ် မှတ်သားပါမည်။
            </span>
          </div>
        )}

        {/* Restored Offline Local Draft Banner */}
        {restoredFromLocal && !isLocked && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-navy-200 bg-navy-50/80 px-3.5 py-2.5 text-xs text-navy-900 dark:border-navy-800 dark:bg-navy-950/50 dark:text-navy-200">
            <span>
              မီးပျက်/အင်တာနက်ပြတ်တောက်မှုကြောင့် မသိမ်းရသေးသော <strong>Offline Draft</strong>{' '}
              ကို အလိုအလျောက် ပြန်ဖော်ပေးထားပါသည်။
            </span>
            <button
              type="button"
              onClick={handleClearLocalDraft}
              className="rounded border border-navy-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-800 transition-colors hover:bg-navy-100 dark:border-navy-700 dark:bg-slate-900 dark:text-navy-200"
            >
              Clear Local Draft
            </button>
          </div>
        )}

        {/* Returned by HQ Notice */}
        {status === 'returned' && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-3 text-xs text-orange-950 dark:border-orange-800 dark:bg-orange-950/50 dark:text-orange-200">
            <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
            <div>
              <p className="font-bold">
                ရုံးချုပ်မှ ပြန်လည်ပြင်ဆင်ရန် ပြန်ပို့ထားပါသည် (Returned for Correction)
              </p>
              {hqNote && (
                <p className="mt-1">
                  <strong>ရုံးချုပ်မှတ်ချက် - </strong>
                  {hqNote}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Month-End Locked Period Banner */}
        {isPeriodLocked && (
          <div className="mt-4 flex items-center gap-2.5 rounded-lg border-2 border-red-300 bg-red-50 px-3.5 py-3 text-xs font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200">
            <Lock className="h-4 w-4 shrink-0 text-red-700 dark:text-red-300" />
            <span>
              {reportDate.slice(0, 4)} ခုနှစ် {reportDate.slice(5, 7)} လပိုင်း
              လချုပ်စာရင်းကို ရုံးချုပ်မှ ပိတ်သိမ်းပြီးဖြစ်၍ ထည့်သွင်း/ပြင်ဆင်၍ မရပါ
            </span>
          </div>
        )}

        {/* Locked Notice (Submitted/Approved by Township) */}
        {isLocked && !isPeriodLocked && (
          <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-blue-300 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              {status === 'approved'
                ? 'ဤအစီရင်ခံစာကို ရုံးချုပ်မှ အတည်ပြု (Approved) ပြီးဖြစ်သောကြောင့် ပြင်ဆင်၍မရပါ။'
                : 'ဤအစီရင်ခံစာကို ရုံးချုပ်သို့ ပေးပို့ (Submitted) ပြီးဖြစ်သောကြောင့် ပြင်ဆင်မှုပိတ်ထားပါသည်။ ပြင်ဆင်ရန်လိုအပ်ပါက ရုံးချုပ်မှ ပြန်ပြင်ခိုင်း (Return) ပေးရန် ဆက်သွယ်ပါ။'}
            </span>
          </div>
        )}

        {/* Post-Submit Confirmation Card with Direct Dual Exports */}
        {justSubmitted && reportId && (
          <div className="mt-4 rounded-xl border-2 border-emerald-400 bg-emerald-50 p-4 dark:border-emerald-700 dark:bg-emerald-950/50">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="text-sm font-bold">
                    ရုံးချုပ်သို့ အောင်မြင်စွာ ပေးပို့ပြီးပါပြီ (Submitted to HQ)
                  </p>
                  <p className="mt-0.5 text-xs">
                    ဖိုင်အမည်:{' '}
                    <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-[11px] dark:bg-black/30">
                      {buildTownshipReportFilename(reportDate, townshipName, 'pdf')}
                    </code>{' '}
                    /{' '}
                    <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-[11px] dark:bg-black/30">
                      {buildTownshipReportFilename(reportDate, townshipName, 'xlsx')}
                    </code>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center overflow-hidden rounded-lg border border-sky-300 bg-white dark:border-sky-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={handleCopyTelegramSummary}
                    className="inline-flex items-center gap-1.5 bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                  >
                    {copiedSummary ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <MessageSquareText className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedSummary
                        ? 'ကူးယူပြီးပါပြီ'
                        : 'Telegram / Viber ပို့ရန် စာသားကူးမည်'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryMyanmarDigits((v) => !v)}
                    title="မြန်မာဂဏန်း (၁၂၃) / အင်္ဂလိပ်ဂဏန်း (123) ပြောင်းရန်"
                    className="px-2 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-50 dark:text-sky-200 dark:hover:bg-slate-800"
                  >
                    {summaryMyanmarDigits ? '၁၂၃' : '123'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exportingPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>{exportingPdf ? 'Generating...' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={exporting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>{exporting ? 'Exporting...' : 'Download Excel'}</span>
                </button>
                <Link
                  href={`/print/township/${reportId}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print A4</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div
            role={toast.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`mt-4 flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${toast.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                : toast.type === 'error'
                  ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
                  : 'border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200'
              }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        )}
      </div>

      {/* ==================== COMPACT UNIFIED VALIDATION & WARNING STRIP ==================== */}
      {(!validation.isValid || anomalies.warningCount > 0) && (
        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0c1322]">
          <button
            type="button"
            onClick={() => setIssuesDrawerOpen((v) => !v)}
            aria-expanded={issuesDrawerOpen}
            className="flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
          >
            <div className="flex flex-wrap items-center gap-2">
              {!validation.isValid && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  စစ်ဆေးရန် ({validation.errorRowCount} ကြောင်း)
                </span>
              )}
              {anomalies.warningCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  သတိပြုရန် ({anomalies.warningCount} ချက်)
                </span>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {!validation.isValid
                  ? 'ကိန်းဂဏန်းကွာဟမှုရှိနေသည် — အသေးစိတ်ကြည့်ရန် နှိပ်ပါ'
                  : 'Submit တင်ခြင်းကို မပိတ်ပါ — အသေးစိတ်ကြည့်ရန် နှိပ်ပါ'}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{issuesDrawerOpen ? 'ပိတ်ရန်' : 'အသေးစိတ်ကြည့်ရန်'}</span>
              {issuesDrawerOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" />
              )}
            </span>
          </button>

          {issuesDrawerOpen && (
            <div className="max-h-48 space-y-2.5 overflow-y-auto border-t border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800">
              {!validation.isValid && (
                <div className="space-y-1">
                  <div className="font-semibold text-red-700 dark:text-red-300">
                    ကိန်းဂဏန်းကွာဟမှု စစ်ဆေးရန် ({validation.errorRowCount} ကြောင်း)
                  </div>
                  <ul className="space-y-1 text-red-700/90 dark:text-red-200">
                    {validation.rowResults.map((res, idx) => {
                      if (res.isValid) return null;
                      return (
                        <li key={entries[idx]?.clientKey || idx} className="leading-relaxed">
                          <span className="font-semibold">
                            အမှတ်စဉ် ({idx + 1}) [{getLocationLabel(entries[idx])}]:
                          </span>{' '}
                          {res.issues.map((iss) => iss.message).join(' • ')}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {anomalies.warningCount > 0 && (
                <div
                  className={
                    !validation.isValid
                      ? 'space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800/80'
                      : 'space-y-1'
                  }
                >
                  <div className="font-semibold text-amber-800 dark:text-amber-300">
                    သတိပြုရန် ({anomalies.warningCount} ချက် — Submit တင်ခြင်းကို မပိတ်ပါ)
                  </div>
                  <ul className="space-y-1 text-amber-900/90 dark:text-amber-100">
                    {anomalies.allWarnings.map((w, i) => (
                      <li key={`${w.code}-${w.rowIndex ?? 'rep'}-${i}`} className="leading-relaxed">
                        {w.scope === 'row' && typeof w.rowIndex === 'number' ? (
                          <>
                            <span className="font-semibold">
                              အမှတ်စဉ် ({w.rowIndex + 1}) [{getLocationLabel(entries[w.rowIndex])}]:
                            </span>{' '}
                            {w.message}
                          </>
                        ) : (
                          <>
                            <span className="font-semibold">နေ့စဉ်စုစုပေါင်း သတိပေးချက်:</span>{' '}
                            {w.message}
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== SMART CARD-ONLY INFO BANNER ==================== */}
      {isSmartCardOnly && (
        <div className="flex items-center gap-2.5 rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-900 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200">
          <Info className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <span>
            ယနေ့ အိမ်ထောင်စုစာရင်း (အပိုင်း ၁) မရှိဘဲ Smart Card / အိတ် စာရင်းသီးသန့်
            တင်ပြခြင်း ဖြစ်ပါသည်
          </span>
        </div>
      )}

      {/* ==================== SECTION 1: POPULATION, AGE & RELIGION ==================== */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-navy-700 px-4 py-3 text-white dark:border-slate-800">
          <h2 className="text-sm font-bold">
            အပိုင်း (၁) — ရပ်ကွက်/ကျေးရွာအလိုက် လူဦးရေ၊ အသက်အုပ်စုနှင့် ကိုးကွယ်သည့်ဘာသာစာရင်း
          </h2>
          {!isLocked && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPreviousLocations}
                disabled={copyingPrev}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400/20 px-3 py-1.5 text-xs font-semibold text-amber-100 ring-1 ring-amber-300/40 transition hover:bg-amber-400/30 disabled:opacity-60"
              >
                {copyingPrev ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <History className="h-3.5 w-3.5" />
                )}
                <span>မနေ့က ရပ်ကွက်/ရွာအမည်များ ပြန်ကူးမည်</span>
              </button>

              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/25"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>စာရင်းကြောင်း ထပ်ထည့်မည်</span>
              </button>
            </div>
          )}
        </div>

        <div className="table-scroll overflow-x-auto">
          <table className="w-full min-w-[1520px] border-collapse text-xs">
            <thead>
              <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800/90 dark:text-slate-100">
                <th rowSpan={2} className="w-10 border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                  စဉ်
                </th>
                <th rowSpan={2} className="min-w-[168px] border border-slate-300 bg-amber-50/70 px-2 py-2 text-left dark:border-slate-700 dark:bg-amber-950/30">
                  မြို့နယ်
                </th>
                <th rowSpan={2} className="w-32 border border-slate-300 px-2 py-2 text-left dark:border-slate-700">
                  ရပ်ကွက်
                </th>
                <th rowSpan={2} className="w-32 border border-slate-300 px-2 py-2 text-left dark:border-slate-700">
                  အုပ်စု
                </th>
                <th rowSpan={2} className="w-32 border border-slate-300 px-2 py-2 text-left dark:border-slate-700">
                  ကျေးရွာ
                </th>
                <th
                  rowSpan={2}
                  className="w-16 border border-slate-300 border-r-2 border-r-slate-300 px-2 py-2 text-center dark:border-slate-700 dark:border-r-slate-600"
                >
                  အထစ
                </th>
                <th
                  colSpan={3}
                  className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/60 px-2 py-1.5 text-center font-bold text-blue-950 dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/50 dark:text-blue-100"
                >
                  လူဦးရေပေါင်း
                </th>
                <th
                  colSpan={3}
                  className="border border-slate-300 border-r-2 border-r-slate-300 px-2 py-1.5 text-center font-bold dark:border-slate-700 dark:border-r-slate-600"
                >
                  ၁၆ နှစ်အောက်
                </th>
                <th
                  colSpan={3}
                  className="border border-slate-300 border-r-2 border-r-slate-300 px-2 py-1.5 text-center font-bold dark:border-slate-700 dark:border-r-slate-600"
                >
                  ၁၆-၆၀ နှစ်ကြား
                </th>
                <th
                  colSpan={3}
                  className="border border-slate-300 border-r-2 border-r-slate-300 px-2 py-1.5 text-center font-bold dark:border-slate-700 dark:border-r-slate-600"
                >
                  ၆၀ နှစ်အထက်
                </th>
                <th
                  colSpan={5}
                  className="border border-slate-300 border-r-2 border-r-slate-300 bg-navy-100/50 px-2 py-1.5 text-center font-bold dark:border-slate-700 dark:border-r-slate-600 dark:bg-navy-900/40"
                >
                  ကိုးကွယ်သည့်ဘာသာ (၅ မျိုး)
                </th>
                <th rowSpan={2} className="w-28 border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                  စစ်ဆေးချက်
                </th>
                <th rowSpan={2} className="w-32 border border-slate-300 px-2 py-2 text-left dark:border-slate-700">
                  မှတ်ချက်
                </th>
                {!isLocked && (
                  <th rowSpan={2} className="w-16 border border-slate-300 px-1 py-2 text-center dark:border-slate-700">
                    Action
                  </th>
                )}
              </tr>
              <tr className="bg-slate-100 text-[11px] font-semibold text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">ကျား</th>
                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">မ</th>
                <th className="w-16 border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/60 px-1 py-1.5 text-center font-bold text-blue-950 dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/50 dark:text-blue-100">
                  ပေါင်း
                </th>

                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">ကျား</th>
                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">မ</th>
                <th className="w-16 border border-slate-300 border-r-2 border-r-slate-300 bg-slate-100 px-1 py-1.5 text-center font-bold text-slate-800 dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800/70 dark:text-slate-100">
                  ပေါင်း
                </th>

                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">ကျား</th>
                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">မ</th>
                <th className="w-16 border border-slate-300 border-r-2 border-r-slate-300 bg-slate-100 px-1 py-1.5 text-center font-bold text-slate-800 dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800/70 dark:text-slate-100">
                  ပေါင်း
                </th>

                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">ကျား</th>
                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">မ</th>
                <th className="w-16 border border-slate-300 border-r-2 border-r-slate-300 bg-slate-100 px-1 py-1.5 text-center font-bold text-slate-800 dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800/70 dark:text-slate-100">
                  ပေါင်း
                </th>

                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">ဗုဒ္ဓ</th>
                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">ခရစ်ယာန်</th>
                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">အစ္စလာမ်</th>
                <th className="w-14 border border-slate-300 px-1 py-1.5 text-center dark:border-slate-700">ဟိန္ဒူ</th>
                <th className="w-14 border border-slate-300 border-r-2 border-r-slate-300 px-1 py-1.5 text-center dark:border-slate-700 dark:border-r-slate-600">
                  နတ်
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((row, idx) => {
                const rowTw = (row.entry_township || '').trim() || townshipName;
                return (
                  <Section1EntryRow
                    key={row.clientKey}
                    row={row}
                    idx={idx}
                    isLocked={isLocked}
                    townshipName={townshipName}
                    masterTownshipNames={masterTownshipNames}
                    twIndex={locationIndexByTownship.get(rowTw)}
                    wardFuzzy={fuzzyHints[`${row.clientKey}:ward`] || null}
                    tractFuzzy={fuzzyHints[`${row.clientKey}:village_tract`] || null}
                    villageFuzzy={fuzzyHints[`${row.clientKey}:village`] || null}
                    tractFlash={Boolean(tractFlashKeys[row.clientKey])}
                    res={fullRowValidation.rowResults[idx]}
                    rowAnomalies={anomalies.rowWarnings[idx] || []}
                    isExpanded={expandedIssueRow === row.clientKey}
                    focusedRelField={
                      focusedRelCell?.rowIdx === idx ? focusedRelCell.field : null
                    }
                    onUpdateField={updateRowField}
                    onLocationCommit={handleLocationCommit}
                    onAcceptFuzzy={handleAcceptFuzzyHint}
                    onDismissFuzzy={handleDismissFuzzyHint}
                    onQuickFillReligion={handleQuickFillReligion}
                    onFocusRelField={handleFocusRelField}
                    onToggleExpand={handleToggleExpandRow}
                    onDuplicateRow={handleDuplicateRow}
                    onRemoveRow={handleRemoveRow}
                    onKeyDown={handleSection1KeyDown}
                  />
                );
              })}
            </tbody>

            {/* Section 1 Total Row */}
            <tfoot>
              <tr className="border-t-2 border-t-slate-400 bg-slate-200/70 font-bold text-slate-900 tabular-nums dark:border-t-slate-500 dark:bg-slate-800 dark:text-white">
                <td colSpan={5} className="border border-slate-300 px-3 py-2 text-center dark:border-slate-700">
                  စုစုပေါင်း (Total — {entries.length} ကြောင်း)
                </td>
                <td className="border border-slate-300 border-r-2 border-r-slate-300 px-2 py-2 text-right dark:border-slate-700 dark:border-r-slate-600">
                  {formatNumber(totals.households)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.pop_male)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.pop_female)}
                </td>
                <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/80 px-1.5 py-2 text-center dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/70">
                  {totals.pop_total > 0 ? (
                    <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-navy-700/15 px-2 py-0.5 text-sm font-bold text-blue-950 dark:bg-blue-800/80 dark:text-blue-50">
                      {formatNumber(totals.pop_total)}
                    </span>
                  ) : (
                    <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
                  )}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.u16_male)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.u16_female)}
                </td>
                <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-slate-200/90 px-1.5 py-2 text-center dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-700/80">
                  {totals.u16_male + totals.u16_female > 0 ? (
                    <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-300/80 px-2 py-0.5 text-sm font-bold text-slate-900 dark:bg-slate-600 dark:text-white">
                      {formatNumber(totals.u16_male + totals.u16_female)}
                    </span>
                  ) : (
                    <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
                  )}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.a16_60_male)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.a16_60_female)}
                </td>
                <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-slate-200/90 px-1.5 py-2 text-center dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-700/80">
                  {totals.a16_60_male + totals.a16_60_female > 0 ? (
                    <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-300/80 px-2 py-0.5 text-sm font-bold text-slate-900 dark:bg-slate-600 dark:text-white">
                      {formatNumber(totals.a16_60_male + totals.a16_60_female)}
                    </span>
                  ) : (
                    <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
                  )}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.o60_male)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.o60_female)}
                </td>
                <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-slate-200/90 px-1.5 py-2 text-center dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-700/80">
                  {totals.o60_male + totals.o60_female > 0 ? (
                    <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-300/80 px-2 py-0.5 text-sm font-bold text-slate-900 dark:bg-slate-600 dark:text-white">
                      {formatNumber(totals.o60_male + totals.o60_female)}
                    </span>
                  ) : (
                    <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
                  )}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.rel_buddhist)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.rel_christian)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.rel_islam)}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                  {formatNumber(totals.rel_hindu)}
                </td>
                <td className="border border-slate-300 border-r-2 border-r-slate-300 px-2 py-2 text-right dark:border-slate-700 dark:border-r-slate-600">
                  {formatNumber(totals.rel_animist)}
                </td>
                <td colSpan={isLocked ? 2 : 3} className="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                  <ValidationBadge isValid={validation.isValid} compact />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Clean Section 1 Utility Footer: Descriptor + Tactile Keyboard Keycaps */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
          <span className="font-medium">
            Section 1 · Population, Age Groups &amp; 5 Religions
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Keyboard className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Tab
              </kbd>
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Enter
              </kbd>
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                ↑↓←→
              </kbd>
              <span>အကွက်ကူးရန်</span>
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Alt+F
              </kbd>
              <span>လက်ကျန်ဖြည့်ရန်</span>
            </span>
          </div>
        </div>
      </section>

      {/* ==================== SECTION 2: ETHNICITY MATRIX ==================== */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-navy-700 px-4 py-3 text-white dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold">
              အပိုင်း (၂) — လူမျိုးအလိုက် စာရင်း (Section 1 နှင့် အလိုအလျောက် ချိတ်ဆက်ထားသည်)
            </h2>
            <p className="text-[11px] text-navy-100">
              Section 2: Ethnicity Matrix — 50 Official Ethnicities + Custom Ethnicity Support
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Manage Pinned Ethnicities */}
            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/25"
            >
              <Pin className="h-3.5 w-3.5 text-amber-300" />
              <span>အသုံးများလူမျိုး Pin ပြင်မည် ({pinnedEthnicities.length})</span>
            </button>

            {/* Compact vs Full 50-Column Toggle */}
            <div className="inline-flex rounded-lg bg-navy-800/80 p-0.5 text-xs ring-1 ring-white/15">
              <button
                type="button"
                onClick={() => setEthViewMode('compact')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${ethViewMode === 'compact'
                    ? 'bg-white text-navy-900 shadow-sm'
                    : 'text-navy-100 hover:text-white'
                  }`}
              >
                Compact ({visibleEthnicities.length})
              </button>
              <button
                type="button"
                onClick={() => setEthViewMode('full')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${ethViewMode === 'full'
                    ? 'bg-white text-navy-900 shadow-sm'
                    : 'text-navy-100 hover:text-white'
                  }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>လူမျိုး ၅၀ စလုံး</span>
              </button>
            </div>

            {/* Add Ethnicity Picker */}
            {!isLocked && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setEthDropdownOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>လူမျိုး ထပ်ထည့်မည်</span>
                </button>

                {ethDropdownOpen && (
                  <div className="absolute right-0 z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                    <div className="relative mb-2">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={ethSearch}
                        onChange={(e) => setEthSearch(e.target.value)}
                        placeholder="လူမျိုးအမည် ရှာဖွေရန်..."
                        className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                      {filteredMasterEthnicities.length === 0 ? (
                        <p className="py-2 text-center text-xs text-slate-400">
                          စာရင်းထဲတွင် မရှိပါ သို့မဟုတ် ထည့်သွင်းပြီးဖြစ်ပါသည်။
                        </p>
                      ) : (
                        filteredMasterEthnicities.map((eth) => {
                          const isDefault = (DEFAULT_ETHNICITIES as readonly string[]).includes(eth);
                          const isAdditional = (
                            ADDITIONAL_ETHNICITIES as readonly string[]
                          ).includes(eth);
                          return (
                            <button
                              key={eth}
                              type="button"
                              onClick={() => handleAddEthnicityColumn(eth)}
                              className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-navy-50 dark:hover:bg-slate-800"
                            >
                              <span className="font-medium">{eth}</span>
                              <span className="text-[10px] text-slate-400">
                                {isDefault ? 'Default' : isAdditional ? 'Additional' : ''}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {/* Custom free-text ethnicity */}
                    <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                      <p className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        စာရင်းတွင်မပါသော လူမျိုးအမည်အသစ် ထည့်ရန်
                      </p>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={customEthName}
                          onChange={(e) => setCustomEthName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddEthnicityColumn(customEthName);
                            }
                          }}
                          placeholder="ဥပမာ - လူမျိုးအမည်..."
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddEthnicityColumn(customEthName)}
                          className="rounded-lg bg-navy-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-navy-800"
                        >
                          ထည့်
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="table-scroll overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                <th className="sticky left-0 z-20 w-10 min-w-[40px] border border-slate-300 bg-navy-50 px-2 py-2 text-center dark:border-slate-700 dark:bg-slate-800">
                  စဉ်
                </th>
                <th className="sticky left-10 z-20 min-w-[136px] border border-slate-300 border-r-2 border-r-slate-300 bg-amber-50 px-2.5 py-2 text-left dark:border-slate-700 dark:border-r-slate-600 dark:bg-slate-800">
                  မြို့နယ်
                </th>
                <th className="min-w-[160px] border border-slate-300 bg-navy-50 px-2.5 py-2 text-left dark:border-slate-700 dark:bg-slate-800">
                  ရပ်ကွက် / အုပ်စု / ကျေးရွာ
                </th>
                <th className="min-w-[82px] border border-slate-300 bg-slate-100 px-2 py-2 text-center font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100">
                  ရှိရမည့် လူဦးရေ
                </th>
                <th className="min-w-[92px] border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/60 px-2 py-2 text-center font-bold text-blue-950 dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/50 dark:text-blue-100">
                  လူမျိုးပေါင်း
                </th>
                {visibleEthnicities.map((eth) => {
                  const isPinned = pinnedEthnicities.includes(eth);
                  return (
                    <th
                      key={eth}
                      className={`min-w-[112px] border border-slate-300 px-1 py-1.5 text-center font-semibold dark:border-slate-700 ${
                        isPinned ? 'bg-amber-50/70 dark:bg-amber-950/30' : ''
                      }`}
                    >
                      <EthnicityHeaderCombobox
                        value={eth}
                        options={ALL_MASTER_ETHNICITIES}
                        usedOptions={visibleEthnicities}
                        isPinned={isPinned}
                        disabled={isLocked}
                        canRemove={ethViewMode === 'compact' && visibleEthnicities.length > 1}
                        onChange={(nextEth) => handleChangeEthnicityColumn(eth, nextEth)}
                        onRemove={() => handleRemoveEthnicityColumn(eth)}
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {entries.map((row, idx) => (
                <Section2EthnicityRow
                  key={row.clientKey}
                  row={row}
                  idx={idx}
                  isLocked={isLocked}
                  townshipName={townshipName}
                  popTotal={fullRowValidation.rowResults[idx]?.popTotal ?? 0}
                  visibleEthnicities={visibleEthnicities}
                  focusedEth={focusedEthCell?.rowIdx === idx ? focusedEthCell.eth : null}
                  onUpdateEthnicity={updateRowEthnicityNumber}
                  onQuickFillEthnicity={handleQuickFillEthnicity}
                  onFocusEth={handleFocusEth}
                  onKeyDown={handleSection2KeyDown}
                />
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-t-slate-400 bg-slate-200/70 font-bold text-slate-900 tabular-nums dark:border-t-slate-500 dark:bg-slate-800 dark:text-white">
                <td colSpan={3} className="sticky left-0 z-10 border border-slate-300 bg-slate-200 px-3 py-2 text-center dark:border-slate-700 dark:bg-slate-800">
                  စုစုပေါင်း (Total)
                </td>
                <td className="border border-slate-300 bg-slate-200/90 px-1.5 py-2 text-center dark:border-slate-700 dark:bg-slate-700/80">
                  {totals.pop_total > 0 ? (
                    <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-300/80 px-2 py-0.5 text-sm font-bold text-slate-900 dark:bg-slate-600 dark:text-white">
                      {formatNumber(totals.pop_total)}
                    </span>
                  ) : (
                    <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
                  )}
                </td>
                <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/80 px-1.5 py-2 text-center dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/70">
                  {sumEthnicities(totals.ethnicities) > 0 ? (
                    <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-navy-700/15 px-2 py-0.5 text-sm font-bold text-blue-950 dark:bg-blue-800/80 dark:text-blue-50">
                      {formatNumber(sumEthnicities(totals.ethnicities))}
                    </span>
                  ) : (
                    <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
                  )}
                </td>
                {visibleEthnicities.map((eth) => (
                  <td key={eth} className="border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                    {formatNumber(totals.ethnicities[eth] || 0)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* ==================== SECTION 3: SMART CARD & FEE COLLECTION ==================== */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="border-b border-slate-200 bg-navy-700 px-4 py-3 text-white dark:border-slate-800">
          <h2 className="text-sm font-bold">
            အပိုင်း (၃) — Smart Card ထုတ်ပေးမှုနှင့် ကောက်ခံရရှိငွေစာရင်း (MMK)
          </h2>
          <p className="text-[11px] text-navy-100">
            Section 3: Auto-calculated Fees (အထစ {formatNumber(fees.rate_hh)} ကျပ် • Smart Card{' '}
            {formatNumber(fees.rate_sc)} ကျပ် • အထစအိတ် {formatNumber(fees.rate_hh_bag)} ကျပ် •
            SC အိတ် {formatNumber(fees.rate_sc_bag)} ကျပ်)
          </p>
        </div>

        <div className="grid gap-6 p-4 lg:grid-cols-12">
          <div className="lg:col-span-8 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                  <th className="border border-slate-300 px-3 py-2 text-left dark:border-slate-700">
                    အကြောင်းအရာ (Item)
                  </th>
                  <th className="w-24 border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                    ကျား
                  </th>
                  <th className="w-24 border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                    မ
                  </th>
                  <th className="w-28 border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                    စုစုပေါင်း အရေအတွက်
                  </th>
                  <th className="w-28 border border-slate-300 px-2 py-2 text-right dark:border-slate-700">
                    နှုန်းထား (ကျပ်)
                  </th>
                  <th className="w-36 border border-slate-300 px-3 py-2 text-right dark:border-slate-700">
                    ကောက်ခံရရှိငွေ (ကျပ်)
                  </th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                <tr>
                  <td className="border border-slate-300 px-3 py-2 font-medium dark:border-slate-700">
                    ၁။ အိမ်ထောင်စုလူဦးရေစာရင်း (အထစ)
                    <span className="ml-1.5 rounded bg-navy-50 px-1.5 py-0.5 text-[10px] font-semibold text-navy-700 dark:bg-navy-900/60 dark:text-navy-200">
                      Section 1 မှ အလိုအလျောက်
                    </span>
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center text-slate-400 dark:border-slate-700">
                    -
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center text-slate-400 dark:border-slate-700">
                    -
                  </td>
                  <td className="border border-slate-300 bg-slate-50 px-2 py-2 text-right font-bold dark:border-slate-700 dark:bg-slate-800/60">
                    {formatNumber(fees.households_completed)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-right text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    {formatNumber(fees.rate_hh)}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-bold text-slate-900 dark:border-slate-700 dark:text-white">
                    {formatNumber(fees.household_fee)}
                  </td>
                </tr>

                <tr>
                  <td className="border border-slate-300 px-3 py-2 font-medium dark:border-slate-700">
                    ၂။ Smart Card ထုတ်ပေးမှု
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="full"
                      disabled={isLocked}
                      value={scMale}
                      onValueChange={setScMale}
                      ariaLabel="Smart Card ကျား"
                    />
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="full"
                      disabled={isLocked}
                      value={scFemale}
                      onValueChange={setScFemale}
                      ariaLabel="Smart Card မ"
                    />
                  </td>
                  <td className="border border-slate-300 bg-slate-50 px-2 py-2 text-right font-bold dark:border-slate-700 dark:bg-slate-800/60">
                    {formatNumber(fees.sc_total)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-right text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    {formatNumber(fees.rate_sc)}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-bold text-slate-900 dark:border-slate-700 dark:text-white">
                    {formatNumber(fees.sc_fee)}
                  </td>
                </tr>

                <tr>
                  <td className="border border-slate-300 px-3 py-2 font-medium dark:border-slate-700">
                    ၃။ အိမ်ထောင်စုစာရင်း ထည့်အိတ် (HH Bag)
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center text-slate-400 dark:border-slate-700">
                    -
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center text-slate-400 dark:border-slate-700">
                    -
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="full"
                      disabled={isLocked}
                      value={hhBagQty}
                      onValueChange={setHhBagQty}
                      ariaLabel="အထစအိတ် အရေအတွက်"
                    />
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-right text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    {formatNumber(fees.rate_hh_bag)}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-bold text-slate-900 dark:border-slate-700 dark:text-white">
                    {formatNumber(fees.hh_bag_fee)}
                  </td>
                </tr>

                <tr>
                  <td className="border border-slate-300 px-3 py-2 font-medium dark:border-slate-700">
                    ၄။ Smart Card ထည့်အိတ် (SC Bag)
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center text-slate-400 dark:border-slate-700">
                    -
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center text-slate-400 dark:border-slate-700">
                    -
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="full"
                      disabled={isLocked}
                      value={scBagQty}
                      onValueChange={setScBagQty}
                      ariaLabel="SC အိတ် အရေအတွက်"
                    />
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-right text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    {formatNumber(fees.rate_sc_bag)}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-right font-bold text-slate-900 dark:border-slate-700 dark:text-white">
                    {formatNumber(fees.sc_bag_fee)}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="bg-navy-50 text-sm font-bold text-navy-900 tabular-nums dark:bg-navy-900/60 dark:text-white">
                  <td colSpan={5} className="border border-slate-300 px-3 py-2.5 text-right dark:border-slate-700">
                    စုစုပေါင်း ကောက်ခံရရှိငွေ (Grand Total Fee)
                  </td>
                  <td className="border border-slate-300 bg-navy-100/80 px-3 py-2.5 text-right text-navy-900 dark:border-slate-700 dark:bg-navy-800 dark:text-amber-300">
                    {formatNumber(fees.grand_total_fee)} ကျပ်
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Right Summary Card & Report Remarks */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-4">
            <div className="rounded-xl border border-navy-200 bg-navy-50/70 p-4 dark:border-navy-800 dark:bg-navy-950/60">
              <p className="text-xs font-semibold text-navy-700 dark:text-navy-200">
                နေ့စဉ် ကောက်ခံရရှိငွေ စုစုပေါင်း
              </p>
              <p className="mt-1 text-2xl font-extrabold text-navy-900 tabular-nums dark:text-amber-300">
                {formatNumber(fees.grand_total_fee)}{' '}
                <span className="text-sm font-semibold">ကျပ်</span>
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-navy-200 pt-3 text-xs dark:border-navy-800">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">စုစုပေါင်း လူဦးရေ</span>
                  <p className="font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatNumber(totals.pop_total)} ဦး
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">စုစုပေါင်း Smart Card</span>
                  <p className="font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatNumber(fees.sc_total)} ကတ်
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                အစီရင်ခံစာ မှတ်ချက် (General Remarks)
              </label>
              <textarea
                rows={3}
                disabled={isLocked}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="ထူးခြားဖြစ်စဉ် သို့မဟုတ် ရုံးချုပ်သို့ တင်ပြလိုသော မှတ်ချက်..."
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-navy-600 focus:outline-none focus:ring-1 focus:ring-navy-500 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION 4: FOREIGNER TEMPORARY RESIDENT PERMITS ==================== */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0c1322]">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-navy-700 px-4 py-2.5 text-white">
          <div>
            <h2 className="text-sm font-bold">
              အပိုင်း (၄) — နိုင်ငံခြားသား ယာယီနေထိုင်ခွင့် (Foreigner Permits)
            </h2>
            <p className="text-[11px] text-navy-100">
              ၆ လသက်တမ်း နှင့် ၁ နှစ်သက်တမ်း — ကျပ် (MMK) နှင့် ယွမ် (CNY) ငွေကြေးနှစ်မျိုး သီးခြားမှတ်တမ်းတင်ရန်
            </p>
          </div>
          {foreignerTotal > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="rounded-md bg-white/15 px-2.5 py-1 font-bold text-white">
                စုစုပေါင်း: {formatNumber(foreignerTotal)} ဦး
              </span>
              <span className="rounded-md bg-amber-400/20 px-2.5 py-1 font-semibold text-amber-200">
                {formatNumber(foreignerTotalMmk)} ကျပ် • {formatNumber(foreignerTotalCny)} ယွမ်
              </span>
            </div>
          )}
        </div>

        <div className="p-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-navy-50 text-navy-900 dark:bg-slate-800 dark:text-slate-100">
                  <th className="w-44 border border-slate-300 px-3 py-2 text-left dark:border-slate-700">
                    သက်တမ်းအမျိုးအစား
                  </th>
                  <th className="w-24 border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                    ကျား
                  </th>
                  <th className="w-24 border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                    မ
                  </th>
                  <th className="w-24 border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/60 px-2 py-2 text-center font-bold dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/50">
                    ပေါင်း
                  </th>
                  <th className="w-44 border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                    ကောက်ခံရရှိငွေ (ကျပ်)
                  </th>
                  <th className="w-44 border border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                    ကောက်ခံရရှိငွေ (ယွမ်)
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white dark:bg-transparent">
                  <td className="border border-slate-300 px-3 py-2 font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100">
                    ၆ လသက်တမ်း
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="compact"
                      disabled={isLocked}
                      value={foreigner6mMale}
                      onValueChange={setForeigner6mMale}
                      ariaLabel="နိုင်ငံခြားသား ၆ လသက်တမ်း ကျား"
                    />
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="compact"
                      disabled={isLocked}
                      value={foreigner6mFemale}
                      onValueChange={setForeigner6mFemale}
                      ariaLabel="နိုင်ငံခြားသား ၆ လသက်တမ်း မ"
                    />
                  </td>
                  <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/60 px-2 py-2 text-center dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/50">
                    {foreigner6mTotal > 0 ? (
                      <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-navy-700/10 px-2 py-0.5 text-xs font-bold text-blue-900 dark:bg-blue-800/60 dark:text-blue-100">
                        {formatNumber(foreigner6mTotal)}
                      </span>
                    ) : (
                      <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
                    )}
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="none"
                      disabled={isLocked}
                      value={foreigner6mMmk}
                      onValueChange={setForeigner6mMmk}
                      ariaLabel="နိုင်ငံခြားသား ၆ လသက်တမ်း ကျပ်"
                    />
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="none"
                      disabled={isLocked}
                      value={foreigner6mCny}
                      onValueChange={setForeigner6mCny}
                      ariaLabel="နိုင်ငံခြားသား ၆ လသက်တမ်း ယွမ်"
                    />
                  </td>
                </tr>

                <tr className="bg-slate-50/70 dark:bg-slate-900/30">
                  <td className="border border-slate-300 px-3 py-2 font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100">
                    ၁ နှစ်သက်တမ်း
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="compact"
                      disabled={isLocked}
                      value={foreigner1yMale}
                      onValueChange={setForeigner1yMale}
                      ariaLabel="နိုင်ငံခြားသား ၁ နှစ်သက်တမ်း ကျား"
                    />
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="compact"
                      disabled={isLocked}
                      value={foreigner1yFemale}
                      onValueChange={setForeigner1yFemale}
                      ariaLabel="နိုင်ငံခြားသား ၁ နှစ်သက်တမ်း မ"
                    />
                  </td>
                  <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/60 px-2 py-2 text-center dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/50">
                    {foreigner1yTotal > 0 ? (
                      <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full bg-navy-700/10 px-2 py-0.5 text-xs font-bold text-blue-900 dark:bg-blue-800/60 dark:text-blue-100">
                        {formatNumber(foreigner1yTotal)}
                      </span>
                    ) : (
                      <span className="font-normal text-slate-400 dark:text-slate-500">0</span>
                    )}
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="none"
                      disabled={isLocked}
                      value={foreigner1yMmk}
                      onValueChange={setForeigner1yMmk}
                      ariaLabel="နိုင်ငံခြားသား ၁ နှစ်သက်တမ်း ကျပ်"
                    />
                  </td>
                  <td className="border border-slate-300 p-1.5 dark:border-slate-700">
                    <MyanmarNumericInput
                      stepperMode="none"
                      disabled={isLocked}
                      value={foreigner1yCny}
                      onValueChange={setForeigner1yCny}
                      ariaLabel="နိုင်ငံခြားသား ၁ နှစ်သက်တမ်း ယွမ်"
                    />
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-400 bg-slate-200/70 font-bold text-navy-900 dark:border-slate-500 dark:bg-slate-800 dark:text-white">
                  <td className="border border-slate-300 px-3 py-2.5 text-left dark:border-slate-700">
                    စုစုပေါင်း
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">
                    {formatNumber(foreignerMaleTotal)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center dark:border-slate-700">
                    {formatNumber(foreignerFemaleTotal)}
                  </td>
                  <td className="border border-slate-300 border-r-2 border-r-slate-300 bg-blue-100/80 px-2 py-2.5 text-center text-blue-950 dark:border-slate-700 dark:border-r-slate-600 dark:bg-blue-950/70 dark:text-blue-100">
                    {formatNumber(foreignerTotal)} ဦး
                  </td>
                  <td className="border border-slate-300 px-3 py-2.5 text-center text-navy-900 dark:border-slate-700 dark:text-amber-300">
                    {formatNumber(foreignerTotalMmk)} ကျပ်
                  </td>
                  <td className="border border-slate-300 px-3 py-2.5 text-center text-emerald-800 dark:border-slate-700 dark:text-emerald-300">
                    {formatNumber(foreignerTotalCny)} ယွမ်
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
            ငွေလဲနှုန်းအပြောင်းအလဲရှိနိုင်သဖြင့် ကောက်ခံရရှိသည့် ကျပ် နှင့် ယွမ် ပမာဏကို လက်တွေ့အတိုင်း ရိုက်ထည့်ပါ
          </p>
        </div>
      </section>

      {/* Copy Previous Day Locations Conflict Confirmation Dialog */}
      {copyConflictModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ယခင်ရက်စွဲမှ ရပ်ကွက်/ရွာအမည်များ ပြန်ကူးမည်"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ယခင်ရက်စွဲမှ ရပ်ကွက်/ရွာအမည်များ ပြန်ကူးမည်
              </h3>
              <button
                type="button"
                onClick={() => setCopyConflictModal(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              လက်ရှိစာရင်းတွင် ထည့်သွင်းထားပြီးသော အချက်အလက်များ ရှိနေပါသည်။{' '}
              <strong>
                {copyConflictModal.sourceDate
                  ? formatDisplayDateDDMMYYYY(copyConflictModal.sourceDate)
                  : 'ယခင်'}
              </strong>{' '}
              ရက်နေ့မှ ရပ်ကွက်/ကျေးရွာ ({copyConflictModal.locations.length}) ခုကို မည်သို့
              ထည့်သွင်းလိုပါသနည်း? (ဂဏန်းများကို ၀ ထားပေးပါမည်)
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() =>
                  applyCopiedLocations(
                    'append',
                    copyConflictModal.locations,
                    copyConflictModal.sourceDate
                  )
                }
                className="w-full rounded-lg bg-navy-700 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800"
              >
                အောက်တွင် ထပ်ပေါင်းမည် (Append)
              </button>
              <button
                type="button"
                onClick={() =>
                  applyCopiedLocations(
                    'replace',
                    copyConflictModal.locations,
                    copyConflictModal.sourceDate
                  )
                }
                className="w-full rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
              >
                အစားထိုးမည် (Replace)
              </button>
              <button
                type="button"
                onClick={() => setCopyConflictModal(null)}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                မလုပ်တော့ပါ (Cancel)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Device Overwrite Conflict Modal (Optimistic Locking) */}
      {conflictModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="စာရင်းဗားရှင်း ကွဲလွဲမှု သတိပေးချက်"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl border-2 border-red-300 bg-white p-5 shadow-2xl dark:border-red-800 dark:bg-[#0c1322]">
            <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3 dark:border-slate-700">
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {conflictModal === 'CONFLICT_ALREADY_SUBMITTED'
                  ? 'အခြားစက်မှ ပေးပို့ပြီးဖြစ်နေပါသည်'
                  : 'Server တွင် ဗားရှင်းအသစ် ရှိနေပါသည်'}
              </h3>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              {conflictModal === 'CONFLICT_ALREADY_SUBMITTED'
                ? 'ဤရက်စွဲအတွက် စာရင်းကို အခြားစက်တစ်လုံးမှ ရုံးချုပ်သို့ ပေးပို့ပြီးဖြစ်နေပါသည် — ထပ်မံပြင်ဆင်၍ မရပါ။'
                : 'ဤရက်စွဲ၏ မူကြမ်းကို အခြားစက်တစ်လုံးတွင် ပြင်ဆင်သိမ်းဆည်းထားပါသည် (Server ဗားရှင်းအသစ် ရှိနေသည်)။'}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleReloadLatestFromServer}
                className="w-full rounded-lg bg-navy-700 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800"
              >
                {conflictModal === 'CONFLICT_ALREADY_SUBMITTED'
                  ? 'နောက်ဆုံးစာရင်း ပြန်ကြည့်မည် (Reload Latest)'
                  : 'Server မှ နောက်ဆုံးဗားရှင်း ယူမည် (Load Server Version)'}
              </button>
              {conflictModal === 'CONFLICT_STALE_VERSION' && (
                <button
                  type="button"
                  onClick={() => setConflictModal(null)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  မလုပ်တော့ပါ (Cancel)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manage Pinned Ethnicities Modal */}
      {pinModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="အသုံးများလူမျိုး Pin ပြင်မည်"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-700">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Pin className="h-4 w-4 text-amber-500" />
                  <span>အသုံးများလူမျိုး Pin ပြင်မည် (Manage Pinned Ethnicities)</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {townshipName} အတွက် အသုံးများသော လူမျိုးများကို Pin ထိုးထားပါက အပိုင်း (၂) တွင်
                  အမြဲတမ်း ရှေ့ဆုံးမှ ပေါ်နေပါမည် (Offline တွင်လည်း အလုပ်လုပ်သည်)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-700">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={pinSearch}
                  onChange={(e) => setPinSearch(e.target.value)}
                  placeholder="လူမျိုးအမည် ရှာဖွေရန်..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  လက်ရှိ Pin ({pinnedEthnicities.length}):
                </span>
                {pinnedEthnicities.length === 0 ? (
                  <span className="text-[11px] text-slate-400">မရွေးချယ်ရသေးပါ</span>
                ) : (
                  pinnedEthnicities.map((eth) => (
                    <span
                      key={eth}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                    >
                      {eth}
                      <button
                        type="button"
                        onClick={() => togglePinnedEthnicity(eth)}
                        className="hover:text-red-600"
                        title="Unpin"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {allPinnableEthnicities.map((eth) => {
                  const isPinned = pinnedEthnicities.includes(eth);
                  return (
                    <button
                      key={eth}
                      type="button"
                      onClick={() => togglePinnedEthnicity(eth)}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${isPinned
                          ? 'border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                    >
                      <span className="truncate">{eth}</span>
                      {isPinned ? (
                        <Pin className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <PinOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setPinnedEthnicities(DEFAULT_PINNED_ETHNICITIES);
                  if (typeof window !== 'undefined') {
                    window.localStorage.setItem(
                      pinnedStorageKey,
                      JSON.stringify(DEFAULT_PINNED_ETHNICITIES)
                    );
                  }
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                မူလအတိုင်း ပြန်ထားမည် (Reset Default)
              </button>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="rounded-lg bg-navy-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-navy-800"
              >
                ပြီးပါပြီ (Done)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Action Bar for Fast Daily Entry (eliminates scrolling back to top) */}
      {!isLocked && (
        <div className="sticky bottom-3 z-20 mt-4 rounded-xl border border-slate-300/90 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-sm print:hidden dark:border-slate-700 dark:bg-[#0c1322]/95">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
              <ValidationBadge
                isValid={validation.isValid}
                errorCount={validation.errorRowCount}
                compact
              />
              <span className="text-slate-600 dark:text-slate-300">
                စာရင်းကြောင်း: <strong className="text-slate-900 dark:text-white">{formatNumber(activeEntries.length)}</strong>
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                အထစ: <strong className="text-slate-900 dark:text-white">{formatNumber(totals.households)}</strong>
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                လူဦးရေ: <strong className="text-slate-900 dark:text-white">{formatNumber(totals.pop_total)}</strong>
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                ကောက်ခံငွေ:{' '}
                <strong className="text-navy-800 dark:text-amber-300">
                  {formatNumber(fees.grand_total_fee)} ကျပ်
                </strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSave('draft')}
                disabled={savingMode !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Save className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>{savingMode === 'draft' ? 'သိမ်းနေသည်...' : 'မူကြမ်းသိမ်းမည်'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                disabled={savingMode !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-navy-800 disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>အကြိုကြည့်ရှုစစ်ဆေးပြီး ပေးပို့မည်</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zero-Activity Report Confirmation Modal */}
      {zeroModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ယနေ့ လုပ်ငန်းမရှိပါ (Zero Report) အတည်ပြုချက်"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Ban className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  ယနေ့ လုပ်ငန်းမရှိပါ (Zero Report) ပေးပို့မည်
                </h3>
              </div>
              <button
                type="button"
                disabled={savingMode !== null}
                onClick={() => setZeroModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5 text-xs text-slate-700 dark:text-slate-300">
              <p>
                <strong>{townshipName}</strong> ({formatDisplayDateDDMMYYYY(reportDate)})
                အတွက် လုပ်ငန်းဆောင်ရွက်မှု မရှိကြောင်း (Zero Report) ရုံးချုပ်သို့
                ပေးပို့မည်ဖြစ်ပါသည်။
              </p>

              {(hasUserEnteredRows(entries) ||
                scMale > 0 ||
                scFemale > 0 ||
                hhBagQty > 0 ||
                scBagQty > 0 ||
                foreignerTotal > 0 ||
                foreignerTotalMmk > 0 ||
                foreignerTotalCny > 0) && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    သတိပြုရန်: လက်ရှိ ဖောင်ထဲတွင် ဖြည့်ထားသော ရပ်ကွက်/ရွာ စာရင်း သို့မဟုတ်
                    Smart Card ဂဏန်းများကို ဖျက်၍ ၀ (Zero Report) အဖြစ်
                    ပေးပို့မည်ဖြစ်ပါသည်။
                  </span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block font-semibold text-slate-800 dark:text-slate-200">
                  အကြောင်းရင်း / မှတ်ချက် (Optional)
                </label>
                <input
                  type="text"
                  value={zeroReason}
                  onChange={(e) => setZeroReason(e.target.value)}
                  placeholder="ယနေ့ လုပ်ငန်းဆောင်ရွက်မှု မရှိပါ"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-navy-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <button
                type="button"
                disabled={savingMode !== null}
                onClick={() => setZeroModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                မလုပ်တော့ပါ
              </button>
              <button
                type="button"
                disabled={savingMode !== null}
                onClick={handleSubmitZeroReport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {savingMode === 'submitted' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Zero Report ပေးပို့မည်</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Submit Preview & Verification Modal */}
      <TownshipPreviewModal
        open={previewOpen}
        reportDate={reportDate}
        townshipName={townshipName}
        entries={activeEntries}
        scMale={scMale}
        scFemale={scFemale}
        hhBagQty={hhBagQty}
        scBagQty={scBagQty}
        foreigner6mMale={foreigner6mMale}
        foreigner6mFemale={foreigner6mFemale}
        foreigner6mMmk={foreigner6mMmk}
        foreigner6mCny={foreigner6mCny}
        foreigner1yMale={foreigner1yMale}
        foreigner1yFemale={foreigner1yFemale}
        foreigner1yMmk={foreigner1yMmk}
        foreigner1yCny={foreigner1yCny}
        rateHh={fees.rate_hh}
        rateSc={fees.rate_sc}
        rateHhBag={fees.rate_hh_bag}
        rateScBag={fees.rate_sc_bag}
        remarks={remarks}
        anomalies={anomalies}
        submitting={savingMode === 'submitted'}
        onClose={() => setPreviewOpen(false)}
        onConfirmSubmit={() => handleSave('submitted')}
      />
    </div>
  );
}
