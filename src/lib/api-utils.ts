import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applySecurityHeaders,
  type RateLimitCheckResult,
} from "@/lib/security";
import {
  getPublicPhotoRedaction,
  isAiQuarantined,
  parseAiAnalysisDetail,
  PUBLIC_PHOTO_REDACTION_MESSAGES,
} from "@/lib/ai-analysis";
import {
  buildRankExplainability,
  DEFAULT_WEIGHTS,
  evaluateReportScoring,
} from "@/lib/scoring";
import type {
  PriorityWeights,
  PublicReportItem,
  ReportRecord,
  ReportStatusHistoryEntry,
  ReportWithSchool,
  School,
} from "@/lib/types";

export function jsonOk<T>(
  data: T,
  status = 200,
  rateLimit?: RateLimitCheckResult
): NextResponse {
  return applySecurityHeaders(NextResponse.json(data, { status }), rateLimit);
}

export function jsonCreated<T>(
  data: T,
  rateLimit?: RateLimitCheckResult
): NextResponse {
  return applySecurityHeaders(NextResponse.json(data, { status: 201 }), rateLimit);
}

export function jsonError(
  error: string,
  status: number,
  extra?: Record<string, unknown>,
  rateLimit?: RateLimitCheckResult
): NextResponse {
  return applySecurityHeaders(
    NextResponse.json({ error, ...(extra ?? {}) }, { status }),
    rateLimit
  );
}

export function computeBufferSha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function generateReportCode(now: Date = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const suffix = randomBytes(2).toString("hex").toUpperCase();
  return `SCP-${yyyy}${mm}${dd}-${suffix}`;
}

export async function getActiveWeights(
  supabase: SupabaseClient
): Promise<PriorityWeights> {
  const { data, error } = await supabase
    .from("priority_weights")
    .select("id, w_damage, w_safety, w_students, w_waiting, updated_by, updated_at")
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) {
    return {
      id: 1,
      ...DEFAULT_WEIGHTS,
      updated_by: "system_default",
    };
  }

  return {
    id: Number(data.id),
    w_damage: Number(data.w_damage),
    w_safety: Number(data.w_safety),
    w_students: Number(data.w_students),
    w_waiting: Number(data.w_waiting),
    updated_by: data.updated_by,
    updated_at: data.updated_at,
  };
}

export function normalizeReportRow(raw: Record<string, unknown>): ReportRecord {
  return {
    ...(raw as unknown as ReportRecord),
    affected_students: Number(raw.affected_students),
    existing_wait_months: Number(raw.existing_wait_months ?? 0),
    reported_lat: raw.reported_lat !== null && raw.reported_lat !== undefined ? Number(raw.reported_lat) : null,
    reported_lng: raw.reported_lng !== null && raw.reported_lng !== undefined ? Number(raw.reported_lng) : null,
    distance_from_school_m:
      raw.distance_from_school_m !== null && raw.distance_from_school_m !== undefined
        ? Number(raw.distance_from_school_m)
        : null,
    ai_recommended_k:
      raw.ai_recommended_k !== null && raw.ai_recommended_k !== undefined
        ? (Number(raw.ai_recommended_k) as 1 | 3 | 5)
        : null,
    ai_recommended_b:
      raw.ai_recommended_b !== null && raw.ai_recommended_b !== undefined
        ? (Number(raw.ai_recommended_b) as 1 | 2 | 3 | 4 | 5)
        : null,
    ai_confidence:
      raw.ai_confidence !== null && raw.ai_confidence !== undefined
        ? Number(raw.ai_confidence)
        : null,
    final_k:
      raw.final_k !== null && raw.final_k !== undefined
        ? (Number(raw.final_k) as 1 | 2 | 3 | 4 | 5)
        : null,
    final_b:
      raw.final_b !== null && raw.final_b !== undefined
        ? (Number(raw.final_b) as 1 | 2 | 3 | 4 | 5)
        : null,
    score_d: Number(raw.score_d) as 1 | 2 | 3 | 4 | 5,
    score_t: Number(raw.score_t) as 1 | 2 | 3 | 4 | 5,
    priority_score: Number(raw.priority_score),
    photos_json: Array.isArray(raw.photos_json) ? raw.photos_json : [],
    completion_photos_json: Array.isArray(raw.completion_photos_json)
      ? raw.completion_photos_json
      : [],
    ai_detections_json: Array.isArray(raw.ai_detections_json)
      ? raw.ai_detections_json
      : [],
    ai_checklist_json: Array.isArray(raw.ai_checklist_json)
      ? raw.ai_checklist_json
      : [],
    checklist_progress_json: Array.isArray(raw.checklist_progress_json)
      ? raw.checklist_progress_json
      : [],
  };
}

export function hydrateReportWithSchool(
  report: ReportRecord,
  school: School,
  weights: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">,
  options?: {
    status_history?: ReportStatusHistoryEntry[];
    rank?: number | null;
    now?: Date;
  }
): ReportWithSchool {
  const scored = evaluateReportScoring({
    status: report.status,
    affected_students: report.affected_students,
    existing_wait_months: report.existing_wait_months,
    created_at: report.created_at,
    final_k: report.final_k,
    final_b: report.final_b,
    ai_recommended_k: report.ai_recommended_k,
    ai_recommended_b: report.ai_recommended_b,
    weights,
    now: options?.now,
  });

  const rank = options?.rank ?? null;

  const rank_explanation = buildRankExplainability({
    rank,
    status: report.status,
    priority_score: scored.priority_score,
    is_safety_fast_track: scored.is_safety_fast_track,
    is_suspected_emergency: scored.is_suspected_emergency,
    category: report.category,
    effective_k: scored.effective_k,
    effective_b: scored.effective_b,
    affected_students: report.affected_students,
    total_waiting_months: scored.total_waiting_months,
    school_name: school.name,
  });

  const quarantined = isAiQuarantined(report);

  return {
    ...report,
    score_d: scored.score_d,
    score_t: scored.score_t,
    priority_score: scored.priority_score,
    is_safety_fast_track: scored.is_safety_fast_track,
    school,
    status_history: options?.status_history,
    total_waiting_months: scored.total_waiting_months,
    effective_k: scored.effective_k,
    effective_b: scored.effective_b,
    is_suspected_emergency: scored.is_suspected_emergency,
    rank,
    rank_explanation,
    ai_analysis_detail: quarantined ? null : parseAiAnalysisDetail(report.ai_hazard_summary),
    ai_quarantined: quarantined,
  };
}

export function toPublicReportItem(
  report: ReportWithSchool,
  rank: number | null
): PublicReportItem {
  const explanation = buildRankExplainability({
    rank,
    status: report.status,
    priority_score: report.priority_score,
    is_safety_fast_track: report.is_safety_fast_track,
    is_suspected_emergency: report.is_suspected_emergency,
    category: report.category,
    effective_k: report.effective_k,
    effective_b: report.effective_b,
    affected_students: report.affected_students,
    total_waiting_months: report.total_waiting_months,
    school_name: report.school.name,
  });

  // Dual-Gate fail-closed: never leak unscreened (AI fallback) or quarantined photos publicly
  const photoRedaction = getPublicPhotoRedaction(report);
  const isQuarantined = photoRedaction === "ai_quarantine";

  return {
    id: report.id,
    report_code: report.report_code,
    rank,
    rank_explanation: explanation,
    category: report.category,
    damage_scope: report.damage_scope,
    description: report.description,
    affected_students: report.affected_students,
    total_waiting_months: report.total_waiting_months,
    photos_json: photoRedaction ? [] : report.photos_json,
    completion_photos_json: report.completion_photos_json,
    location_verified: report.location_verified,
    needs_field_verification: report.needs_field_verification,
    distance_from_school_m: report.distance_from_school_m,
    verification_tier: report.verification_tier,
    ai_severity: report.ai_severity,
    ai_hazard_summary: isQuarantined
      ? PUBLIC_PHOTO_REDACTION_MESSAGES.ai_quarantine
      : report.ai_hazard_summary,
    ai_analysis_detail: isQuarantined
      ? null
      : (report.ai_analysis_detail ?? parseAiAnalysisDetail(report.ai_hazard_summary)),
    ai_detections_json: photoRedaction ? [] : report.ai_detections_json,
    final_k: report.final_k,
    final_b: report.final_b,
    score_d: report.score_d,
    score_t: report.score_t,
    priority_score: report.priority_score,
    is_safety_fast_track: report.is_safety_fast_track,
    status: report.status,
    created_at: report.created_at,
    verified_at: report.verified_at,
    updated_at: report.updated_at,
    school: {
      id: report.school.id,
      npsn: report.school.npsn,
      name: report.school.name,
      district: report.school.district,
      regency: report.school.regency,
      latitude: report.school.latitude,
      longitude: report.school.longitude,
      student_count: report.school.student_count,
      is_remote_3t: report.school.is_remote_3t,
    },
    status_history: report.status_history ?? [],
    photos_redacted: photoRedaction !== null,
    photos_redaction_reason: photoRedaction,
    photos_redaction_message: photoRedaction
      ? PUBLIC_PHOTO_REDACTION_MESSAGES[photoRedaction]
      : null,
  };
}
