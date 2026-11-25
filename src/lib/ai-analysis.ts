/**
 * Pure, client-safe helpers for SCOPE AI commentary & public photo-safety rules.
 * No provider SDK imports here so both API routes and frontend components can use it.
 */
import type {
  AiAnalysisDetail,
  PublicPhotoRedactionReason,
  ReportRecord,
} from "@/lib/types";

export const AI_ANALYSIS_LABELS: Readonly<Record<keyof AiAnalysisDetail, string>> =
  Object.freeze({
    visual_observation: "Observasi Visual",
    k_rationale: "Rasionalisasi K (Permen PUPR 22/2018)",
    safety_risk_b: "Risiko Keselamatan (B)",
    interim_mitigation: "Mitigasi Darurat Sementara",
    visual_limitations: "Keterbatasan Visual",
  });

const ANALYSIS_KEYS = Object.keys(AI_ANALYSIS_LABELS) as Array<keyof AiAnalysisDetail>;

/**
 * Serializes the 5-part structured AI commentary into the existing
 * `ai_hazard_summary` TEXT column ("[Label] isi" per baris) so no DB migration is needed.
 * Falls back to the plain narrative summary when no structured part is filled.
 */
export function composeAiHazardSummary(
  detail: Partial<AiAnalysisDetail> | null | undefined,
  fallbackSummary: string
): string {
  if (!detail) return fallbackSummary.trim();
  const lines = ANALYSIS_KEYS.map((key) => {
    const text = (detail[key] ?? "").trim();
    return text ? `[${AI_ANALYSIS_LABELS[key]}] ${text}` : null;
  }).filter((line): line is string => line !== null);
  return lines.length > 0 ? lines.join("\n") : fallbackSummary.trim();
}

/**
 * Parses a stored `ai_hazard_summary` back into the 5-part structure.
 * Returns null for legacy plain-text summaries (render them as-is).
 */
export function parseAiAnalysisDetail(
  summary: string | null | undefined
): AiAnalysisDetail | null {
  if (!summary || !summary.includes("[")) return null;
  const labelToKey = new Map<string, keyof AiAnalysisDetail>(
    ANALYSIS_KEYS.map((key) => [AI_ANALYSIS_LABELS[key], key])
  );
  const tokens = summary.split(/\[([^\]]+)\]\s*/);
  const detail: AiAnalysisDetail = {
    visual_observation: "",
    k_rationale: "",
    safety_risk_b: "",
    interim_mitigation: "",
    visual_limitations: "",
  };
  let matched = 0;
  for (let i = 1; i < tokens.length; i += 2) {
    const key = labelToKey.get(tokens[i].trim());
    if (!key) continue;
    detail[key] = (tokens[i + 1] ?? "").trim();
    matched += 1;
  }
  return matched > 0 ? detail : null;
}

// ---------------------------------------------------------------------------
// Photo quarantine & public redaction (Dual-Gate fail-closed for public views)
// ---------------------------------------------------------------------------

export const AI_QUARANTINE_MARKER = "[KARANTINA AI]";

export const PUBLIC_PHOTO_REDACTION_MESSAGES: Readonly<
  Record<PublicPhotoRedactionReason, string>
> = Object.freeze({
  ai_fallback_unscreened:
    "Foto disembunyikan sementara: belum lolos penyaringan AI dan menunggu pemeriksaan petugas.",
  ai_quarantine:
    "Foto dikarantina: penyaringan ulang AI menandai foto tidak layak tampil publik (privasi/relevansi).",
});

export function buildQuarantineHazardSummary(
  reason: string,
  flaggedPhotoIndices: number[]
): string {
  const photoLabel =
    flaggedPhotoIndices.length > 0
      ? ` (Foto #${flaggedPhotoIndices.map((i) => i + 1).join(", #")})`
      : "";
  return `${AI_QUARANTINE_MARKER} ${reason.trim()}${photoLabel} Laporan wajib ditinjau manual oleh petugas.`;
}

export function isAiQuarantined(
  report: Pick<ReportRecord, "ai_hazard_summary">
): boolean {
  return (report.ai_hazard_summary ?? "").trimStart().startsWith(AI_QUARANTINE_MARKER);
}

/**
 * Determines whether report photos must be hidden from public views.
 * - Quarantined (retriage rejected privacy/relevance) => always hidden.
 * - AI fallback_manual (photos never screened by Gate A/B) => hidden until an officer verifies.
 */
export function getPublicPhotoRedaction(
  report: Pick<ReportRecord, "ai_hazard_summary" | "ai_status" | "status" | "verified_at">
): PublicPhotoRedactionReason | null {
  if (isAiQuarantined(report)) return "ai_quarantine";
  if (
    report.ai_status === "fallback_manual" &&
    report.status === "submitted" &&
    !report.verified_at
  ) {
    return "ai_fallback_unscreened";
  }
  return null;
}
