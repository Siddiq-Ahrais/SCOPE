import { NextRequest } from "next/server";
import {
  getActiveWeights,
  hydrateReportWithSchool,
  jsonError,
  jsonOk,
  normalizeReportRow,
} from "@/lib/api-utils";
import { computeAiOfficerAgreed, evaluateReportScoring } from "@/lib/scoring";
import { authorizeRequest, sanitizeServerError } from "@/lib/security";
import { getSupabaseServerClient } from "@/lib/supabase";
import type {
  ReportStatus,
  ReportStatusHistoryEntry,
  School,
  VerificationTier,
} from "@/lib/types";
import { uuidSchema, verifyReportSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  // PRD v2.0 Section 8.1: PATCH /api/reports/[id]/verify is restricted to Admin Dinas / Verifikator / Korwil 3T
  const auth = authorizeRequest(request, {
    allowedRoles: ["admin_dinas", "korwil_3t"],
    defaultRole: "admin_dinas",
    rateLimitTier: "mutation",
    requireAdminTokenIfConfigured: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError("Format report id tidak valid.", 400, undefined, auth.rateLimit);
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError("Body JSON tidak valid.", 400, undefined, auth.rateLimit);
    }

    const parsed = verifyReportSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonError(
        "Validasi payload verifikasi gagal.",
        400,
        { issues: parsed.error.flatten() },
        auth.rateLimit
      );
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
    const body = parsed.data;

    // Anti-gaming Fast-Track guardrail (Poin 6): B=5 requires explicit officer justification
    const resolvedOfficerNotes =
      body.officer_notes !== undefined ? body.officer_notes : report.officer_notes;
    if (
      body.final_b === 5 &&
      (!resolvedOfficerNotes || resolvedOfficerNotes.trim().length === 0)
    ) {
      return jsonError(
        "Penetapan Jalur Darurat Keselamatan (B = 5 / Safety Fast-Track) wajib disertai catatan verifikasi petugas (officer_notes) yang menjelaskan dasar bahaya kritis.",
        400,
        { code: "FAST_TRACK_NOTES_REQUIRED" },
        auth.rateLimit
      );
    }

    const affectedStudents = body.affected_students ?? report.affected_students;
    if (affectedStudents > school.student_count) {
      return jsonError(
        `Jumlah siswa terdampak (${affectedStudents}) melebihi total siswa ${school.name} (${school.student_count} siswa).`,
        400,
        {
          code: "AFFECTED_STUDENTS_EXCEEDS_TOTAL",
          school_student_count: school.student_count,
        },
        auth.rateLimit
      );
    }

    const existingWaitMonths = body.existing_wait_months ?? report.existing_wait_months;
    const verificationTier: VerificationTier =
      body.verification_tier ??
      (school.is_remote_3t ? "korwil_3t" : "dinas_kabupaten");

    const nextStatus: ReportStatus =
      report.status === "submitted" ? "verified" : report.status;
    const now = new Date();
    const verifiedAt = report.verified_at ?? now.toISOString();

    const weights = await getActiveWeights(supabase);
    const scored = evaluateReportScoring({
      status: nextStatus,
      affected_students: affectedStudents,
      existing_wait_months: existingWaitMonths,
      created_at: report.created_at,
      final_k: body.final_k,
      final_b: body.final_b,
      ai_recommended_k: report.ai_recommended_k,
      ai_recommended_b: report.ai_recommended_b,
      weights,
      now,
    });

    const aiOfficerAgreed = computeAiOfficerAgreed(
      body.final_k,
      report.ai_recommended_k
    );

    const { data: updated, error: updateError } = await supabase
      .from("reports")
      .update({
        final_k: body.final_k,
        final_b: body.final_b,
        affected_students: affectedStudents,
        existing_wait_months: existingWaitMonths,
        verification_tier: verificationTier,
        score_d: scored.score_d,
        score_t: scored.score_t,
        priority_score: scored.priority_score,
        is_safety_fast_track: scored.is_safety_fast_track,
        ai_officer_agreed: aiOfficerAgreed,
        checklist_progress_json: body.checklist_progress_json,
        officer_notes: resolvedOfficerNotes,
        status: nextStatus,
        verified_at: verifiedAt,
      })
      .eq("id", report.id)
      .select("*")
      .single();

    if (updateError) {
      return jsonError(
        `Gagal menyimpan verifikasi laporan: ${updateError.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    // Derive changed_by_role strictly from verified request auth.role (anti-spoofing)
    const changedByRole = auth.role;
    const isFastTrackLowDamageAnomaly = body.final_b === 5 && body.final_k <= 2;

    const baseVerificationNote =
      resolvedOfficerNotes?.trim() ||
      `Terverifikasi (${verificationTier}) dengan K=${body.final_k}, B=${body.final_b}, siswa terdampak=${affectedStudents}, tunggu=${existingWaitMonths} bln.`;
    const verificationSummaryNote = isFastTrackLowDamageAnomaly
      ? `${baseVerificationNote} [Catatan Audit: Fast-Track B=5 ditetapkan pada K=${body.final_k}]`
      : baseVerificationNote;

    await supabase.from("report_status_history").insert({
      report_id: report.id,
      from_status: report.status,
      to_status: nextStatus,
      changed_by_role: changedByRole,
      note: verificationSummaryNote,
    });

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
        status_history: (historyRows ?? []) as ReportStatusHistoryEntry[],
        now,
      }
    );

    return jsonOk(
      {
        report: hydrated,
        weights,
        ...(isFastTrackLowDamageAnomaly ? { fast_track_anomaly_flag: true } : {}),
      },
      200,
      auth.rateLimit
    );
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
