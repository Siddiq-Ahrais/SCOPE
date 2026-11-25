export type RoleType = "kepala_sekolah" | "korwil_3t" | "admin_dinas" | "publik";
export type DamageCategory = "atap" | "sanitasi" | "kelistrikan";
export type DamageScope = "ruang_tertentu" | "fasilitas_bersama" | "seluruh_sekolah";
export type ReportStatus = "submitted" | "verified" | "budgeted" | "in_progress" | "completed";
export type VerificationTier = "dinas_kabupaten" | "korwil_3t";
export type StudentCountSource = "referensi_publik" | "input_manual";
export type AiStatus = "completed" | "fallback_manual";
export type SeverityLabel = "Ringan" | "Sedang" | "Berat";
export type PhotoShotType = "wide_shot" | "damage_detail";
export type ShotType = PhotoShotType;

export interface School {
  id: string;
  npsn: string;
  name: string;
  district: string;
  regency: string;
  latitude: number;
  longitude: number;
  student_count: number;
  student_count_source: StudentCountSource;
  is_remote_3t: boolean;
  updated_at: string;
}

export interface PriorityWeights {
  id?: number;
  w_damage: number;
  w_safety: number;
  w_students: number;
  w_waiting: number;
  updated_by?: string;
  updated_at?: string;
}

export interface PriorityWeightHistoryEntry {
  id: string;
  weight_config_id: number;
  w_damage: number;
  w_safety: number;
  w_students: number;
  w_waiting: number;
  changed_by_role: string;
  reason: string | null;
  created_at: string;
}

export type WeightHistoryEntry = PriorityWeightHistoryEntry;

export interface ReportPhoto {
  index: number;
  url: string;
  size_kb: number;
  shot_type: PhotoShotType;
  original_size_kb?: number;
  has_blur_applied?: boolean;
}

export interface CompletionPhoto {
  index: number;
  url: string;
  size_kb: number;
}

export interface DamageDetection {
  photo_index: number;
  label: string;
  /** Normalized [ymin, xmin, ymax, xmax] in 0..1000 grid */
  box_2d: [number, number, number, number];
  /** Normalized [y, x] center point in 0..1000 grid */
  point_2d: [number, number];
  severity_point: 1 | 2 | 3 | 4 | 5;
  hazard_note: string;
}

export interface ChecklistProgressItem {
  item: string;
  checked: boolean;
}

export interface ReportStatusHistoryEntry {
  id: string;
  report_id: string;
  from_status: ReportStatus | null;
  to_status: ReportStatus;
  changed_by_role: string;
  note: string | null;
  created_at: string;
}

export type StatusHistoryEntry = ReportStatusHistoryEntry;

export interface ReportRecord {
  id: string;
  report_code: string;
  school_id: string;
  category: DamageCategory;
  damage_scope: DamageScope;
  description: string;
  affected_students: number;
  existing_wait_months: number;
  photos_json: ReportPhoto[];
  completion_photos_json: CompletionPhoto[];
  privacy_attested_at: string;
  reported_lat: number | null;
  reported_lng: number | null;
  distance_from_school_m: number | null;
  location_verified: boolean;
  needs_field_verification: boolean;
  verification_tier: VerificationTier | null;
  ai_status: AiStatus;
  ai_model_used: string | null;
  ai_severity: SeverityLabel | null;
  ai_recommended_k: 1 | 3 | 5 | null;
  ai_recommended_b: 1 | 2 | 3 | 4 | 5 | null;
  ai_confidence: number | null;
  ai_hazard_summary: string | null;
  ai_detections_json: DamageDetection[];
  ai_checklist_json: string[];
  ai_needs_manual_review: boolean;
  final_k: 1 | 2 | 3 | 4 | 5 | null;
  final_b: 1 | 2 | 3 | 4 | 5 | null;
  score_d: 1 | 2 | 3 | 4 | 5;
  score_t: 1 | 2 | 3 | 4 | 5;
  priority_score: number;
  is_safety_fast_track: boolean;
  ai_officer_agreed: boolean | null;
  checklist_progress_json: ChecklistProgressItem[];
  officer_notes: string | null;
  status: ReportStatus;
  created_at: string;
  verified_at: string | null;
  updated_at: string;
}

/**
 * UI-oriented Report view model used by Frontend components & ScopeProvider.
 * Mirrors ReportRecord with boolean[] checklist flags and embedded status_history.
 */
export interface Report extends Omit<ReportRecord, "checklist_progress_json"> {
  checklist_progress_json: boolean[];
  status_history: StatusHistoryEntry[];
  ai_analysis_detail?: AiAnalysisDetail | null;
  ai_quarantined?: boolean;
  photos_redacted?: boolean;
  photos_redaction_reason?: PublicPhotoRedactionReason | null;
  photos_redaction_message?: string | null;
}

export interface ScopeSession {
  authenticated: boolean;
  role: RoleType;
  displayName: string;
  schoolId: string | null;
  district: string | null;
  adminToken: string | null;
  isDemoSession: boolean;
  loggedInAt: string | null;
}

export type PublicFeedbackRelation =
  | "orang_tua"
  | "komite_sekolah"
  | "kepala_sekolah"
  | "warga";

export type PublicFeedbackIssueType =
  | "konfirmasi_sesuai"
  | "belum_tuntas"
  | "foto_tidak_sesuai"
  | "kualitas_kurang";

export interface PublicAuditFeedback {
  id: string;
  report_id: string;
  report_code: string;
  reporter_name: string;
  reporter_relation: PublicFeedbackRelation;
  issue_type: PublicFeedbackIssueType;
  comment: string;
  created_at: string;
}

export interface KpiSummary {
  avg_lead_time_hours: number | null;
  avg_lead_time_normal_hours: number | null;
  avg_lead_time_3t_hours: number | null;
  ai_officer_agreement_rate: number | null;
  ai_agreed_count: number;
  verified_with_ai_count: number;
  completeness_rate: number;
  total_reports: number;
  verified_count: number;
  fast_track_count: number;
}

export interface ReportWithSchool extends ReportRecord {
  school: School;
  status_history?: ReportStatusHistoryEntry[];
  total_waiting_months: number;
  effective_k: number;
  effective_b: number;
  is_suspected_emergency: boolean;
  rank?: number | null;
  rank_explanation: string;
  /** Parsed 5-part structured AI commentary when stored in ai_hazard_summary. */
  ai_analysis_detail?: AiAnalysisDetail | null;
  /** True when report photos were quarantined by Dual-Gate retriage. */
  ai_quarantined?: boolean;
}

export interface PublicReportItem {
  id: string;
  report_code: string;
  rank: number | null;
  rank_explanation: string;
  category: DamageCategory;
  damage_scope: DamageScope;
  description: string;
  affected_students: number;
  total_waiting_months: number;
  photos_json: ReportPhoto[];
  completion_photos_json: CompletionPhoto[];
  location_verified: boolean;
  needs_field_verification: boolean;
  distance_from_school_m: number | null;
  verification_tier: VerificationTier | null;
  ai_severity: SeverityLabel | null;
  ai_hazard_summary: string | null;
  ai_analysis_detail?: AiAnalysisDetail | null;
  ai_detections_json: DamageDetection[];
  final_k: number | null;
  final_b: number | null;
  score_d: number;
  score_t: number;
  priority_score: number;
  is_safety_fast_track: boolean;
  status: ReportStatus;
  created_at: string;
  verified_at: string | null;
  updated_at: string;
  school: Pick<
    School,
    "id" | "npsn" | "name" | "district" | "regency" | "latitude" | "longitude" | "student_count" | "is_remote_3t"
  >;
  status_history: ReportStatusHistoryEntry[];
  /** True when photos_json was redacted (AI fallback unscreened / quarantine). */
  photos_redacted?: boolean;
  photos_redaction_reason?: PublicPhotoRedactionReason | null;
  photos_redaction_message?: string | null;
}

/** 5-part structured Indonesian AI technical commentary (serialized into ai_hazard_summary). */
export interface AiAnalysisDetail {
  visual_observation: string;
  k_rationale: string;
  safety_risk_b: string;
  interim_mitigation: string;
  visual_limitations: string;
}

export type AiRejectionCode =
  | "PRIVACY_FACE_DETECTED"
  | "PRIVACY_HUMAN_SUBJECT"
  | "IRRELEVANT_PHOTO"
  | "IRRELEVANT_COMPLETION_PHOTO";

export type PublicPhotoRedactionReason = "ai_fallback_unscreened" | "ai_quarantine";
