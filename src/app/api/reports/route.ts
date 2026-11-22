import { NextRequest } from "next/server";
import { runMultiPhotoAiTriage, type AiPhotoInput } from "@/lib/ai-triage";
import {
  generateReportCode,
  getActiveWeights,
  hydrateReportWithSchool,
  jsonCreated,
  jsonError,
  jsonOk,
  normalizeReportRow,
} from "@/lib/api-utils";
import { evaluateLocationProximity } from "@/lib/geo";
import { evaluateReportScoring, sortInternalTriageReports } from "@/lib/scoring";
import {
  getSupabaseServerClient,
  isPostgresUniqueViolation,
  removeStorageFiles,
  REPORT_PHOTOS_BUCKET,
  uploadReportPhotos,
} from "@/lib/supabase";
import type { ReportWithSchool, School } from "@/lib/types";
import {
  createReportFieldsSchema,
  reportsFilterQuerySchema,
  validateUploadedPhotos,
} from "@/lib/validators";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  try {
    // TODO(argon): Add role scoping / authorization checks if required.
    const { searchParams } = new URL(request.url);
    const rawFilters = {
      category: searchParams.get("category") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      school_id: searchParams.get("school_id") ?? undefined,
      fast_track: searchParams.get("fast_track") ?? undefined,
      manual_review: searchParams.get("manual_review") ?? undefined,
      needs_field_verification: searchParams.get("needs_field_verification") ?? undefined,
      is_remote_3t: searchParams.get("is_remote_3t") ?? undefined,
    };

    const filterCheck = reportsFilterQuerySchema.safeParse(rawFilters);
    if (!filterCheck.success) {
      return jsonError("Parameter filter tidak valid.", 400, {
        issues: filterCheck.error.flatten(),
      });
    }

    const filters = filterCheck.data;
    const supabase = getSupabaseServerClient();
    const weights = await getActiveWeights(supabase);

    let query = supabase.from("reports").select("*, schools(*)");

    if (filters.category) {
      query = query.eq("category", filters.category);
    }
    if (filters.status) {
      query = query.eq("status", filters.status);
    }
    if (filters.school_id) {
      query = query.eq("school_id", filters.school_id);
    }
    if (filters.manual_review !== undefined) {
      query = query.eq("ai_needs_manual_review", filters.manual_review);
    }
    if (filters.needs_field_verification !== undefined) {
      query = query.eq("needs_field_verification", filters.needs_field_verification);
    }

    const { data, error } = await query;
    if (error) {
      return jsonError(`Gagal memuat daftar laporan: ${error.message}`, 500);
    }

    const now = new Date();
    const hydrated: ReportWithSchool[] = [];

    for (const row of data ?? []) {
      const { schools: rawSchool, ...rawReport } = row as Record<string, unknown> & {
        schools: School | School[] | null;
      };
      const school = Array.isArray(rawSchool) ? rawSchool[0] : rawSchool;
      if (!school) continue;

      if (filters.is_remote_3t !== undefined && school.is_remote_3t !== filters.is_remote_3t) {
        continue;
      }

      const item = hydrateReportWithSchool(normalizeReportRow(rawReport), school, weights, {
        now,
      });

      if (filters.fast_track !== undefined && item.is_safety_fast_track !== filters.fast_track) {
        continue;
      }

      hydrated.push(item);
    }

    const sorted = sortInternalTriageReports(hydrated);
    return jsonOk({
      reports: sorted,
      count: sorted.length,
      weights,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return jsonError(message, 500);
  }
}

function parseShotTypesFromFormData(formData: FormData): unknown[] {
  const jsonShotTypes = formData.get("shot_types");
  if (typeof jsonShotTypes === "string" && jsonShotTypes.trim().length > 0) {
    try {
      const parsed = JSON.parse(jsonShotTypes);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return jsonShotTypes.split(",").map((s) => s.trim());
    }
  }
  return formData.getAll("shot_type").map((v) => String(v));
}

export async function POST(request: NextRequest) {
  try {
    // TODO(argon): Enforce Kepala Sekolah / reporter authentication & rate limiting here.
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      return jsonError(
        "POST /api/reports wajib menggunakan multipart/form-data untuk unggahan multi-foto.",
        400
      );
    }

    const formData = await request.formData();

    const fieldParse = createReportFieldsSchema.safeParse({
      school_id: formData.get("school_id"),
      category: formData.get("category"),
      damage_scope: formData.get("damage_scope"),
      description: formData.get("description"),
      affected_students: formData.get("affected_students"),
      existing_wait_months: formData.get("existing_wait_months") ?? 0,
      reported_lat: formData.get("reported_lat"),
      reported_lng: formData.get("reported_lng"),
      privacy_attested: formData.get("privacy_attested"),
    });

    if (!fieldParse.success) {
      return jsonError("Validasi data laporan gagal.", 400, {
        issues: fieldParse.error.flatten(),
      });
    }

    const rawPhotoEntries = [
      ...formData.getAll("photos"),
      ...formData.getAll("photo"),
    ];
    const photoFiles = rawPhotoEntries.filter(
      (entry): entry is File => entry instanceof File
    );
    const shotTypes = parseShotTypesFromFormData(formData);
    const photoValidation = validateUploadedPhotos(photoFiles, { shotTypes });

    if (!photoValidation.ok) {
      return jsonError(photoValidation.error, 400);
    }

    const fields = fieldParse.data;
    const supabase = getSupabaseServerClient();

    // 1. Fetch school directory profile
    const { data: school, error: schoolError } = await supabase
      .from("schools")
      .select(
        "id, npsn, name, district, regency, latitude, longitude, student_count, student_count_source, is_remote_3t, updated_at"
      )
      .eq("id", fields.school_id)
      .maybeSingle();

    if (schoolError) {
      return jsonError(`Gagal memeriksa profil sekolah: ${schoolError.message}`, 500);
    }
    if (!school) {
      return jsonError("Sekolah tidak ditemukan di direktori.", 404);
    }

    // 2. Anti-bias upper bound check: affected_students <= school.student_count
    if (fields.affected_students > school.student_count) {
      return jsonError(
        `Jumlah siswa terdampak (${fields.affected_students}) tidak boleh melebihi total siswa terdaftar di ${school.name} (${school.student_count} siswa).`,
        400,
        {
          code: "AFFECTED_STUDENTS_EXCEEDS_TOTAL",
          school_student_count: school.student_count,
        }
      );
    }

    // 3. Anti-spam duplicate active report check (HTTP 409 Conflict)
    const { data: existingActive, error: dupCheckError } = await supabase
      .from("reports")
      .select("id, report_code, status")
      .eq("school_id", fields.school_id)
      .eq("category", fields.category)
      .in("status", ["submitted", "verified"])
      .maybeSingle();

    if (dupCheckError) {
      return jsonError(`Gagal memeriksa duplikasi laporan aktif: ${dupCheckError.message}`, 500);
    }
    if (existingActive) {
      return jsonError(
        `Sekolah ini masih memiliki laporan aktif (${existingActive.report_code}) pada kategori '${fields.category}' dengan status '${existingActive.status}'.`,
        409,
        {
          code: "DUPLICATE_ACTIVE_REPORT",
          existing_report_id: existingActive.id,
          existing_report_code: existingActive.report_code,
          existing_status: existingActive.status,
        }
      );
    }

    // 4. Deterministic Haversine soft guardrail (<= 500m)
    const proximity = evaluateLocationProximity(
      fields.reported_lat,
      fields.reported_lng,
      Number(school.latitude),
      Number(school.longitude)
    );

    // 5. Privacy Layer 2 & Multi-Photo AI Triage (1 call BEFORE Storage upload)
    const aiPhotos: AiPhotoInput[] = await Promise.all(
      photoValidation.photos.map(async (item) => ({
        index: item.index,
        shot_type: item.shot_type,
        mime_type: item.mime_type,
        base64: Buffer.from(await item.file.arrayBuffer()).toString("base64"),
      }))
    );

    const aiResult = await runMultiPhotoAiTriage({
      category: fields.category,
      description: fields.description,
      photos: aiPhotos,
    });

    // Reject-on-detect BEFORE writing to Supabase Storage or PostgreSQL
    if (aiResult.outcome === "rejected_privacy") {
      return jsonError(aiResult.privacy_rejection_reason, 422, {
        code: "PRIVACY_FACE_DETECTED",
        flagged_photo_indices: aiResult.flagged_photo_indices,
        ai_model_used: aiResult.ai_model_used,
      });
    }

    // 6. Upload approved photos to Supabase Storage
    const now = new Date();
    const reportCode = generateReportCode(now);
    const uploaded = await uploadReportPhotos(
      supabase,
      reportCode,
      photoValidation.photos
    );

    // 7. Deterministic initial scoring
    const weights = await getActiveWeights(supabase);
    const scored = evaluateReportScoring({
      status: "submitted",
      affected_students: fields.affected_students,
      existing_wait_months: fields.existing_wait_months,
      created_at: now,
      final_k: null,
      final_b: null,
      ai_recommended_k: aiResult.ai_recommended_k,
      ai_recommended_b: aiResult.ai_recommended_b,
      weights,
      now,
    });

    const insertPayload = {
      report_code: reportCode,
      school_id: fields.school_id,
      category: fields.category,
      damage_scope: fields.damage_scope,
      description: fields.description,
      affected_students: fields.affected_students,
      existing_wait_months: fields.existing_wait_months,
      photos_json: uploaded.photos,
      completion_photos_json: [],
      privacy_attested_at: now.toISOString(),
      reported_lat: fields.reported_lat,
      reported_lng: fields.reported_lng,
      distance_from_school_m: proximity.distance_from_school_m,
      location_verified: proximity.location_verified,
      needs_field_verification: proximity.needs_field_verification,
      verification_tier: null,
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
      final_k: null,
      final_b: null,
      score_d: scored.score_d,
      score_t: scored.score_t,
      priority_score: scored.priority_score,
      is_safety_fast_track: false,
      ai_officer_agreed: null,
      checklist_progress_json: [],
      officer_notes: null,
      status: "submitted",
      created_at: now.toISOString(),
    };

    const { data: insertedReport, error: insertError } = await supabase
      .from("reports")
      .insert(insertPayload)
      .select("*")
      .single();

    if (insertError) {
      await removeStorageFiles(supabase, REPORT_PHOTOS_BUCKET, uploaded.storagePaths);

      if (isPostgresUniqueViolation(insertError, "uq_active_report_per_school_category")) {
        return jsonError(
          `Sekolah ini sudah memiliki laporan aktif pada kategori '${fields.category}'.`,
          409,
          { code: "DUPLICATE_ACTIVE_REPORT" }
        );
      }

      return jsonError(`Gagal menyimpan laporan ke basis data: ${insertError.message}`, 500);
    }

    const { data: historyRow } = await supabase
      .from("report_status_history")
      .insert({
        report_id: insertedReport.id,
        from_status: null,
        to_status: "submitted",
        changed_by_role: "kepala_sekolah",
        note: `Laporan dikirim dengan ${uploaded.photos.length} foto bukti (${proximity.location_label}).`,
      })
      .select("*")
      .single();

    const hydrated = hydrateReportWithSchool(
      normalizeReportRow(insertedReport),
      school as School,
      weights,
      {
        status_history: historyRow ? [historyRow] : [],
        now,
      }
    );

    return jsonCreated({
      report: hydrated,
      location: proximity,
      ai_outcome: aiResult.outcome,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return jsonError(message, 500);
  }
}
