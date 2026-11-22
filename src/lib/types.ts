export type RoleType = "kepala_sekolah" | "admin_dinas" | "publik";

export type DamageCategory = "atap" | "sanitasi" | "kelistrikan";

export type DamageScope =
  | "ruang_tertentu"
  | "fasilitas_bersama"
  | "seluruh_sekolah";

export type ReportStatus =
  | "submitted"
  | "verified"
  | "budgeted"
  | "in_progress"
  | "completed";

export type VerificationTier = "dinas_kabupaten" | "korwil_3t";

export type ShotType = "wide_shot" | "damage_detail";

export type AiStatus = "completed" | "fallback_manual";

export type SeverityLabel = "Ringan" | "Sedang" | "Berat";

export interface ReportPhoto {
  index: number;
  url: string;
  size_kb: number;
  shot_type: ShotType;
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
  severity_point: number;
  hazard_note: string;
}

export interface School {
  id: string;
  npsn: string;
  name: string;
  district: string;
  regency: string;
  latitude: number;
  longitude: number;
  student_count: number;
  student_count_source: "referensi_publik" | "input_manual";
  is_remote_3t: boolean;
  updated_at: string;
}

export interface PriorityWeights {
  id: number;
  w_damage: number;
  w_safety: number;
  w_students: number;
  w_waiting: number;
  updated_by: string;
  updated_at: string;
}

export interface WeightHistoryEntry {
  id: string;
  weight_config_id: number;
  w_damage: number;
  w_safety: number;
  w_students: number;
  w_waiting: number;
  changed_by_role: string;
  reason: string;
  created_at: string;
}

export interface StatusHistoryEntry {
  id: string;
  report_id: string;
  from_status: ReportStatus | null;
  to_status: ReportStatus;
  changed_by_role: string;
  note: string;
  created_at: string;
}

export interface Report {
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
  checklist_progress_json: boolean[];
  officer_notes: string | null;
  status: ReportStatus;
  created_at: string;
  verified_at: string | null;
  updated_at: string;
  status_history: StatusHistoryEntry[];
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
