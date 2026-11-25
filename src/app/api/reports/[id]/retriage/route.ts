import { NextRequest } from "next/server";
import { buildQuarantineHazardSummary } from "@/lib/ai-analysis";
import { runMultiPhotoAiTriage, type AiPhotoInput } from "@/lib/ai-triage";
import {
  getActiveWeights,
  hydrateReportWithSchool,
  jsonError,
  jsonOk,
  normalizeReportRow,
} from "@/lib/api-utils";
import { computeAiOfficerAgreed, evaluateReportScoring } from "@/lib/scoring";
import { authorizeRequest, sanitizeServerError } from "@/lib/security";
import { fetchImageAsBase64, getSupabaseServerClient } from "@/lib/supabase";
import type { ReportStatusHistoryEntry, School } from "@/lib/types";
import { uuidSchema } from "@/lib/validators";

export const maxDuration = 30;

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  // PRD v2.0 Section 8.1: POST /api/reports/[id]/retriage is restricted to Admin Dinas / Korwil
  const auth = authorizeRequest(request, {
    allowedRoles: ["admin_dinas", "korwil_3t"],
    defaultRole: "admin_dinas",
    rateLimitTier: "ai_triage",
    requireAdminTokenIfConfigured: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError("Format report id tidak valid.", 400, undefined, auth.rateLimit);
    }

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("reports")
      .select("*, schools(*)")
      .eq("id", idCheck.data)
      .maybeSingle();

    if (error) {
      return jsonError(
        `Gagal memuat laporan: ${error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }
    if (!data) {
      return jsonError("Laporan tidak ditemukan.", 404, undefined, auth.rateLimit);
    }

    const { schools: rawSchool, ...rawReport } = data as Record<string, unknown> & {
      schools: School | School[] | null;
    };
    const school = Array.isArray(rawSchool) ? rawSchool[0] : rawSchool;
    if (!school) {
      return jsonError(
        "Profil sekolah terkait laporan tidak ditemukan.",
        500,
        undefined,
        auth.rateLimit
      );
    }

    const report = normalizeReportRow(rawReport);
    if (report.photos_json.length === 0) {
      return jsonError(
        "Laporan tidak memiliki foto untuk dilakukan retriage AI.",
        400,
        undefined,
        auth.rateLimit
      );
    }

    const aiPhotos: AiPhotoInput[] = await Promise.all(
      report.photos_json.map(async (photo) => {
        const downloaded = await fetchImageAsBase64(photo.url);
        return {
          index: photo.index,
          shot_type: photo.shot_type,
          mime_type: downloaded.mimeType,
          base64: downloaded.base64,
        };
      })
    );

    const aiResult = await runMultiPhotoAiTriage({
      category: report.category,
      description: report.description,
      photos: aiPhotos,
    });

    if (
      aiResult.outcome === "rejected_privacy" ||
      aiResult.outcome === "rejected_irrelevant"
    ) {
      const isPrivacy = aiResult.outcome === "rejected_privacy";
      const reason = isPrivacy
        ? aiResult.rejection_reason || aiResult.privacy_rejection_reason
        : aiResult.rejection_reason;
      const code = isPrivacy
        ? (aiResult.rejection_code ?? "PRIVACY_FACE_DETECTED")
        : (aiResult.rejection_code ?? "IRRELEVANT_PHOTO");
      const quarantineSummary = buildQuarantineHazardSummary(
        reason,
        aiResult.flagged_photo_indices
      );

      // Fail-closed quarantine: mark report so public endpoints hide unscreened/rejected photos
      const { error: quarantineError } = await supabase
        .from("reports")
        .update({
          ai_status: "fallback_manual",
          ai_model_used: aiResult.ai_model_used,
          ai_severity: null,
          ai_recommended_k: null,
          ai_recommended_b: null,
          ai_confidence: null,
          ai_hazard_summary: quarantineSummary,
          ai_detections_json: [],
          ai_needs_manual_review: true,
        })
        .eq("id", report.id);

      if (quarantineError) {
        return jsonError(
          `Gagal mengkarantina laporan pasca-retriage AI: ${quarantineError.message}`,
          500,
          undefined,
          auth.rateLimit
        );
      }

      await supabase.from("report_status_history").insert({
        report_id: report.id,
        from_status: report.status,
        to_status: report.status,
        changed_by_role: auth.role,
        note: `Karantina AI otomatis saat retriage (${code}): ${reason}`,
      });

      return jsonError(
        reason,
        422,
        {
          code,
          outcome: aiResult.outcome,
          rejection_reason: reason,
          flagged_photo_indices: aiResult.flagged_photo_indices,
          ai_model_used: aiResult.ai_model_used,
          quarantined: true,
          quarantine_summary: quarantineSummary,
          ...(isPrivacy
            ? {}
            : { matches_reported_category: aiResult.matches_reported_category }),
        },
        auth.rateLimit
      );
    }

    const weights = await getActiveWeights(supabase);
    const scored = evaluateReportScoring({
      status: report.status,
      affected_students: report.affected_students,
      existing_wait_months: report.existing_wait_months,
      created_at: report.created_at,
      final_k: report.final_k,
      final_b: report.final_b,
      ai_recommended_k: aiResult.ai_recommended_k,
      ai_recommended_b: aiResult.ai_recommended_b,
      weights,
    });

    const aiOfficerAgreed = computeAiOfficerAgreed(
      report.final_k,
      aiResult.ai_recommended_k
    );

    const { data: updated, error: updateError } = await supabase
      .from("reports")
      .update({
        ai_status: aiResult.ai_status,
        ai_model_used: aiResult.ai_model_used,
        ai_severity: aiResult.ai_severity,
        ai_recommended_k: aiResult.ai_recommended_k,
        ai_recommended_b: aiResult.ai_recommended_b,
        ai_confidence: aiResult.ai_confidence,
        ai_hazard_summary: aiResult.ai_hazard_summary,
        ai_detections_json: aiResult.ai_detections_json,
        ai_checklist_json: aiResult.ai_checklist_json,
        ai_needs_manual_review: aiResult.ai_needs_manual_review,
        score_d: scored.score_d,
        score_t: scored.score_t,
        priority_score: scored.priority_score,
        ai_officer_agreed: aiOfficerAgreed,
      })
      .eq("id", report.id)
      .select("*")
      .single();

    if (updateError) {
      return jsonError(
        `Gagal memperbarui hasil retriage AI: ${updateError.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    const { data: historyRows } = await supabase
      .from("report_status_history")
      .select("*")
      .eq("report_id", report.id)
      .order("created_at", { ascending: true });

    const hydrated = hydrateReportWithSchool(
      normalizeReportRow(updated),
      school,
      weights,
      {
        status_history: Array.isArray(historyRows)
          ? (historyRows as ReportStatusHistoryEntry[])
          : undefined,
      }
    );

    return jsonOk(
      {
        report: hydrated,
        ai_outcome: aiResult.outcome,
      },
      200,
      auth.rateLimit
    );
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
