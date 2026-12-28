export type UserRole = 'hq_admin' | 'viewer' | 'township_user';

export type ReportStatus = 'draft' | 'submitted' | 'approved' | 'returned';

export type HqPeriodType =
  | 'daily'
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'annual'
  | 'custom';

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  township_name: string | null;
  township_slug: string;
  created_at?: string;
  updated_at?: string;
}

export interface FeeSettings {
  id?: number;
  rate_hh: number;
  rate_sc: number;
  rate_hh_bag: number;
  rate_sc_bag: number;
  updated_at?: string;
  updated_by?: string | null;
}

export interface EthnicityCounts {
  [ethnicityName: string]: number;
}

export interface PopulationEntry {
  id?: string;
  clientKey: string;
  daily_report_id?: string;
  row_order: number;
  entry_township?: string;
  ward: string;
  village_tract: string;
  village: string;
  households: number;
  pop_male: number;
  pop_female: number;
  pop_total?: number;
  u16_male: number;
  u16_female: number;
  a16_60_male: number;
  a16_60_female: number;
  o60_male: number;
  o60_female: number;
  rel_buddhist: number;
  rel_christian: number;
  rel_islam: number;
  rel_hindu: number;
  rel_animist: number;
  ethnicities: EthnicityCounts;
  remarks: string;
}

export interface DailyReport {
  id: string;
  report_date: string;
  township_name: string;
  township_slug: string;
  status: ReportStatus;
  is_late: boolean;
  is_zero_report?: boolean;
  rate_hh: number;
  rate_sc: number;
  rate_hh_bag: number;
  rate_sc_bag: number;
  households_completed: number;
  household_fee: number;
  sc_male: number;
  sc_female: number;
  sc_total: number;
  sc_fee: number;
  hh_bag_qty: number;
  hh_bag_fee: number;
  sc_bag_qty: number;
  sc_bag_fee: number;
  grand_total_fee: number;
  foreigner_6m_male?: number;
  foreigner_6m_female?: number;
  foreigner_6m_mmk?: number;
  foreigner_6m_cny?: number;
  foreigner_1y_male?: number;
  foreigner_1y_female?: number;
  foreigner_1y_mmk?: number;
  foreigner_1y_cny?: number;
  remarks: string;
  hq_note: string;
  submitted_by: string | null;
  submitted_at?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyReportWithEntries extends DailyReport {
  population_entries: PopulationEntry[];
  submitter?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface LocationSuggestions {
  wards: string[];
  villageTracts: string[];
  villages: string[];
}

export interface RowValidationIssue {
  code: 'age_male' | 'age_female' | 'age_total' | 'religion_total' | 'ethnicity_total';
  message: string;
  expected: number;
  actual: number;
  diff: number;
}

export interface RowValidationResult {
  isValid: boolean;
  popTotal: number;
  ageMaleSum: number;
  ageFemaleSum: number;
  ageTotalSum: number;
  religionSum: number;
  ethnicitySum: number;
  issues: RowValidationIssue[];
}

export interface ReportValidationSummary {
  isValid: boolean;
  rowResults: RowValidationResult[];
  errorRowCount: number;
  totalIssues: number;
}

export interface TownshipConsolidatedRow {
  township_name: string;
  township_slug: string;
  report_ids: string[];
  report_count: number;
  latest_status: ReportStatus | 'pending';
  statuses: ReportStatus[];
  has_late: boolean;
  late_count: number;
  has_zero_report?: boolean;
  zero_report_count?: number;
  hq_note: string;
  entry_count: number;
  households: number;
  pop_male: number;
  pop_female: number;
  pop_total: number;
  u16_male: number;
  u16_female: number;
  a16_60_male: number;
  a16_60_female: number;
  o60_male: number;
  o60_female: number;
  rel_buddhist: number;
  rel_christian: number;
  rel_islam: number;
  rel_hindu: number;
  rel_animist: number;
  ethnicities: EthnicityCounts;
  households_completed: number;
  household_fee: number;
  sc_male: number;
  sc_female: number;
  sc_total: number;
  sc_fee: number;
  hh_bag_qty: number;
  hh_bag_fee: number;
  sc_bag_qty: number;
  sc_bag_fee: number;
  grand_total_fee: number;
  foreigner_6m_male: number;
  foreigner_6m_female: number;
  foreigner_6m_total: number;
  foreigner_6m_mmk: number;
  foreigner_6m_cny: number;
  foreigner_1y_male: number;
  foreigner_1y_female: number;
  foreigner_1y_total: number;
  foreigner_1y_mmk: number;
  foreigner_1y_cny: number;
  foreigner_total: number;
  foreigner_total_mmk: number;
  foreigner_total_cny: number;
  isValid: boolean;
  errorCount: number;
  remarks: string;
}

export interface MasterTownship {
  id: string;
  name: string;
  is_reporting_office: boolean;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
}

export interface HqOriginTownshipRow {
  entry_township: string;
  households: number;
  pop_male: number;
  pop_female: number;
  pop_total: number;
  u16_male: number;
  u16_female: number;
  a16_60_male: number;
  a16_60_female: number;
  o60_male: number;
  o60_female: number;
  rel_buddhist: number;
  rel_christian: number;
  rel_islam: number;
  rel_hindu: number;
  rel_animist: number;
  entry_count: number;
  reporting_offices: string[];
}
