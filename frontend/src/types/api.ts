export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "superadmin" | "hr";
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: AdminUser;
}

// -------------------------------------------------------------
// Factory Management Types
// -------------------------------------------------------------
export interface Factory {
  id: string;
  name: string;
  factory_code: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
  email: string;
  description?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  departments_count?: number;
  hr_accounts_count?: number;
}

export interface FactoryCreateInput {
  name: string;
  factory_code: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
  email: string;
  description?: string;
  is_active?: boolean;
}

export interface FactoryUpdateInput {
  name?: string;
  factory_code?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  phone?: string;
  email?: string;
  description?: string;
  is_active?: boolean;
}

// -------------------------------------------------------------
// Department Management Types
// -------------------------------------------------------------
export interface Department {
  id: string;
  factory_id: string;
  factory_name?: string | null;
  factory_code?: string | null;
  name: string;
  department_code: string;
  description?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  hr_accounts_count?: number;
}

export interface DepartmentCreateInput {
  factory_id: string;
  name: string;
  department_code: string;
  description?: string;
  is_active?: boolean;
}

export interface DepartmentUpdateInput {
  factory_id?: string;
  name?: string;
  department_code?: string;
  description?: string;
  is_active?: boolean;
}

// -------------------------------------------------------------
// HR Management Types
// -------------------------------------------------------------
export interface HRAccount {
  id: string;
  factory_id: string;
  factory_name?: string | null;
  factory_code?: string | null;
  department_id: string;
  department_name?: string | null;
  department_code?: string | null;
  full_name: string;
  username: string;
  email: string;
  phone: string;
  role: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  last_login_at?: string | null;
}

export interface HRCreateInput {
  factory_id: string;
  department_id: string;
  full_name: string;
  username: string;
  email: string;
  password: string;
  phone: string;
  is_active?: boolean;
}

export interface HRUpdateInput {
  factory_id?: string;
  department_id?: string;
  full_name?: string;
  username?: string;
  email?: string;
  phone?: string;
  is_active?: boolean;
}

export interface HRResetPasswordInput {
  new_password: string;
}

// -------------------------------------------------------------
// Employee Management Types (Numeric String ID up to 16 digits)
// -------------------------------------------------------------
export interface Employee {
  id: string;
  employee_id: string; // up to 16 digits string preserving leading zeros
  full_name: string;
  factory_id?: string | null;
  factory_name?: string | null;
  factory_code?: string | null;
  department_id?: string | null;
  department_name?: string | null;
  department?: string | null;
  designation?: string | null;
  department_code?: string | null;
  assigned_hr_id?: string | null;
  assigned_hr_name?: string | null;
  assigned_hr_username?: string | null;
  phone?: string | null;
  email?: string | null;
  face_id?: string | null;
  fingerprint_id?: string | null;
  has_face_enrolled: boolean;
  has_fingerprint_enrolled: boolean;
  is_active: boolean;
  is_enrolled: boolean;
  enrolled_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmployeeCreateInput {
  employee_id: string;
  full_name: string;
  factory_id?: string;
  department_id?: string;
  assigned_hr_id?: string;
  department?: string;
  designation?: string;
  phone?: string;
  email?: string;
  face_id?: string;
  fingerprint_id?: string;
  is_active?: boolean;
}

export interface EmployeeUpdateInput {
  full_name?: string;
  factory_id?: string;
  department_id?: string;
  assigned_hr_id?: string;
  department?: string;
  designation?: string;
  phone?: string;
  email?: string;
  face_id?: string;
  fingerprint_id?: string;
  is_active?: boolean;
}

export interface DepartmentTransferInput {
  target_department_id: string;
  new_assigned_hr_id: string;
  reason?: string;
}

export interface FactoryTransferInput {
  target_factory_id: string;
  target_department_id: string;
  new_assigned_hr_id: string;
  reason?: string;
}

export interface TransferHistory {
  id: string;
  employee_id: string;
  transfer_type: "department" | "factory";
  previous_factory_id?: string | null;
  previous_factory_name?: string | null;
  previous_department_id?: string | null;
  previous_department_name?: string | null;
  previous_hr_id?: string | null;
  previous_hr_name?: string | null;
  new_factory_id: string;
  new_factory_name?: string | null;
  new_department_id: string;
  new_department_name?: string | null;
  new_hr_id: string;
  new_hr_name?: string | null;
  transferred_by_admin_id?: string | null;
  transfer_date: string;
  reason?: string | null;
}

export interface EmployeeSummary {
  total_employees: number;
  active_employees: number;
  inactive_employees: number;
  total_factories: number;
  total_departments: number;
}

export interface EmployeePaginated {
  items: Employee[];
  total: number;
  page: number;
  size: number;
  total_pages: number;
}

export interface FaceEnrollmentResponse {
  success: boolean;
  message: string;
  samples_processed: number;
  enrolled_at: string;
}

export interface RecognitionLog {
  id: string;
  employee_uuid?: string | null;
  employee_id: string;
  employee_name: string;
  factory_id?: string | null;
  factory_name?: string | null;
  department_id?: string | null;
  department_name?: string | null;
  smile_score: number;
  confidence: number;
  dominant_emotion?: string;
  emotion_breakdown?: string | null;
  verification_method?: string;
  device_id?: string | null;
  notes?: string | null;
  timestamp: string;
  status: "verified" | "flagged" | "rejected";
}

export interface EmotionSummary {
  total_scans: number;
  average_smile_score: number;
  positive_count: number;
  positive_rate: number;
  flagged_count: number;
  emotion_distribution: Record<string, number>;
}

export interface EmotionPaginated {
  items: RecognitionLog[];
  total: number;
  page: number;
  size: number;
  total_pages: number;
}

export interface EmotionCaptureInput {
  employee_id: string;
  smile_score?: number;
  confidence?: number;
  dominant_emotion?: string;
  verification_method?: string;
  device_id?: string;
  status?: string;
  notes?: string;
}

export interface CameraAnalyzeResult {
  identified: boolean;
  employee_id?: string | null;
  employee_name?: string | null;
  face_confidence: number;
  smile_score: number;
  confidence: number;
  dominant_emotion: string;
  emotion_breakdown: Record<string, number>;
  log?: RecognitionLog | null;
  message: string;
}

// -------------------------------------------------------------
// Smile Score Dashboard & Analytics Types
// -------------------------------------------------------------
export interface SmileTrendPoint {
  label: string;
  date_key: string;
  average_score: number;
  scan_count: number;
  positive_rate: number;
}

export interface FactoryComparisonItem {
  factory_id: string;
  factory_name: string;
  factory_code: string;
  employee_count: number;
  scan_count: number;
  average_smile_score: number;
  positive_rate: number;
  flagged_count: number;
}

export interface DepartmentTrendItem {
  department_id: string;
  department_name: string;
  factory_name: string;
  scan_count: number;
  average_smile_score: number;
  previous_score?: number | null;
  trend_delta: number;
  positive_rate: number;
}

export interface LowScoreAlertItem {
  log_id: string;
  employee_id: string;
  employee_name: string;
  factory_name?: string | null;
  department_name?: string | null;
  smile_score: number;
  dominant_emotion: string;
  status: string;
  timestamp: string;
  alert_reason: string;
}

export interface TopPerformerItem {
  employee_id: string;
  employee_name: string;
  factory_name?: string | null;
  department_name?: string | null;
  average_smile_score: number;
  scan_count: number;
}

export interface DashboardAnalytics {
  period: "daily" | "weekly" | "monthly";
  total_employees: number;
  enrolled_employees: number;
  active_employees: number;
  total_factories: number;
  total_departments: number;
  total_scans: number;
  period_average_score: number;
  previous_period_average_score: number;
  trend_delta: number;
  daily_average_score: number;
  weekly_average_score: number;
  monthly_average_score: number;
  positive_rate: number;
  flagged_alerts_count: number;
  trend_series: SmileTrendPoint[];
  factory_comparison: FactoryComparisonItem[];
  department_trends: DepartmentTrendItem[];
  emotion_breakdown: Record<string, number>;
  low_score_alerts: LowScoreAlertItem[];
  top_performers: TopPerformerItem[];
}

// -------------------------------------------------------------
// Reports & Exports Types
// -------------------------------------------------------------
export type ReportType = "smile_scores" | "attendance" | "audit_logs";
export type ExportFormat = "pdf" | "excel" | "csv";

export interface ReportPreview {
  report_type: ReportType;
  title: string;
  subtitle: string;
  columns: string[];
  rows: (string | number | null)[][];
  total_rows: number;
  summary: Record<string, number | string>;
}

// -------------------------------------------------------------
// Audit Logs & Security Center Types
// -------------------------------------------------------------
export interface AuditLogItem {
  id: string;
  admin_id?: string | null;
  admin_username?: string | null;
  admin_name?: string | null;
  action: string;
  ip_address?: string | null;
  details?: string | null;
  created_at: string;
}

export interface AuditLogPaginated {
  items: AuditLogItem[];
  total: number;
  page: number;
  size: number;
  total_pages: number;
  available_actions: string[];
}

export interface SecuritySummary {
  total_audit_events: number;
  events_today: number;
  login_events_today: number;
  total_admins: number;
  active_admins: number;
  superadmin_count: number;
}

export interface AdminAccount {
  id: string;
  username: string;
  email: string;
  name: string;
  role: "admin" | "superadmin";
  is_active: boolean;
  last_login_at?: string | null;
  created_at: string;
}

export interface AdminCreateInput {
  username: string;
  email: string;
  full_name: string;
  password: string;
  role: "admin" | "superadmin";
}

export interface AdminUpdateInput {
  full_name?: string;
  email?: string;
  role?: "admin" | "superadmin";
  is_active?: boolean;
}

export interface ApiResponseSuccess {
  success: boolean;
  message: string;
}

// -------------------------------------------------------------
// Face Management & Biometrics Types
// -------------------------------------------------------------
export interface FaceSampleInput {
  sample_index: number;
  angle: "center" | "left" | "right" | "top" | "bottom";
  image_base64: string;
}

export interface FaceSummary {
  total_employees: number;
  enrolled_employees: number;
  pending_employees: number;
  total_face_templates: number;
}

export interface FaceEmployeeItem {
  id: string;
  employee_id: string;
  full_name: string;
  factory_name?: string | null;
  department_name?: string | null;
  assigned_hr_name?: string | null;
  is_active: boolean;
  has_face_enrolled: boolean;
  samples_count: number;
  primary_thumbnail_url?: string | null;
  enrolled_at?: string | null;
}

export interface FaceTemplate {
  id: string;
  employee_id: string;
  sample_index: number;
  angle: string;
  thumbnail_url: string;
  quality_score: number;
  created_at: string;
}

export interface FaceVerifyResult {
  is_match: boolean;
  confidence_score: number;
  confidence_percentage: number;
  matched_angle?: string | null;
  message: string;
}

export interface FaceIdentifyResult {
  is_identified: boolean;
  matched_employee?: FaceEmployeeItem | null;
  confidence_score: number;
  confidence_percentage: number;
  matched_angle?: string | null;
  message: string;
}

// -------------------------------------------------------------
// Fingerprint Management & Scanner SDK Types
// -------------------------------------------------------------
export interface FingerprintSampleInput {
  scan_index: number;
  finger_index: number;
  finger_name: string;
  template_format: string;
  image_base64?: string;
  raw_template_data?: string;
  device_name?: string;
  quality_score?: number;
}

export interface FingerprintSummary {
  total_employees: number;
  enrolled_employees: number;
  pending_employees: number;
  total_fingerprint_records: number;
}

export interface FingerprintEmployeeItem {
  id: string;
  employee_id: string;
  full_name: string;
  factory_name?: string | null;
  department_name?: string | null;
  assigned_hr_name?: string | null;
  is_active: boolean;
  has_fingerprint_enrolled: boolean;
  samples_count: number;
  enrolled_fingers: string[];
  primary_preview_url?: string | null;
  enrolled_at?: string | null;
}

export interface FingerprintRecord {
  id: string;
  employee_id: string;
  finger_index: number;
  finger_name: string;
  scan_index: number;
  template_format: string;
  preview_url?: string | null;
  quality_score: number;
  device_name?: string | null;
  created_at: string;
}

export interface FingerprintVerifyResult {
  is_match: boolean;
  confidence_score: number;
  confidence_percentage: number;
  matched_finger?: string | null;
  message: string;
}

export interface FingerprintIdentifyResult {
  is_identified: boolean;
  matched_employee?: FingerprintEmployeeItem | null;
  confidence_score: number;
  confidence_percentage: number;
  matched_finger?: string | null;
  message: string;
}

export interface ScannerCapturePayload {
  image_base64: string;
  raw_template_data: string;
  template_format: string;
  quality_score: number;
  device_name: string;
  finger_index: number;
  finger_name: string;
}


