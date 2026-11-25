import { NextRequest } from "next/server";
import { runMultiPhotoAiTriage, type AiPhotoInput } from "@/lib/ai-triage";
import {
  computeBufferSha256,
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
  authorizeRequest,
  sanitizeServerError,
  validateImageMagicBytes,
} from "@/lib/security";
import {
  getSupabaseServerClient,
  isPostgresUniqueViolation,
  removeStorageFiles,
  REPORT_PHOTOS_BUCKET,
  uploadReportPhotos,
} from "@/lib/supabase";
import type {
  ReportStatusHistoryEntry,
  ReportWithSchool,
  School,
} from "@/lib/types";
import {
  createReportFieldsSchema,
  reportsFilterQuerySchema,
  validateUploadedPhotos,
} from "@/lib/validators";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  // PRD v2.0 Section 8.1: GET /api/reports is allowed for Admin / Kepala Sekolah
  // (Publik uses GET /api/public/reports).
  const auth = authorizeRequest(request, {
    allowedRoles: ["admin_dinas", "korwil_3t", "kepala_sekolah"],
    defaultRole: "admin_dinas",
    rateLimitTier: "read",
  });
  if (!auth.ok) return auth.response;

  try {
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
      return jsonError(
        "Parameter filter tidak valid.",
        400,
        { issues: filterCheck.error.flatten() },
        auth.rateLimit
      );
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

    const [reportsRes, historyRes] = await Promise.all([
      query,
      supabase
        .from("report_status_history")
        .select("*")
        .order("created_at", { ascending: true }),
    ]);

    const { data, error } = reportsRes;
    if (error) {
      return jsonError(
        `Gagal memuat daftar laporan: ${error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    const historyByReport = new Map<string, ReportStatusHistoryEntry[]>();
    if (!historyRes.error && Array.isArray(historyRes.data)) {
      for (const entry of historyRes.data as ReportStatusHistoryEntry[]) {
        const list = historyByReport.get(entry.report_id) ?? [];
        list.push(entry);
        historyByReport.set(entry.report_id, list);
      }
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

      const normalized = normalizeReportRow(rawReport);
      const item = hydrateReportWithSchool(normalized, school, weights, {
        status_history: historyByReport.get(normalized.id) ?? [],
        now,
      });

      if (filters.fast_track !== undefined && item.is_safety_fast_track !== filters.fast_track) {
        continue;
      }

      hydrated.push(item);
    }

    const sorted = sortInternalTriageReports(hydrated);
    return jsonOk(
      {
        reports: sorted,
        count: sorted.length,
        weights,
      },
      200,
      auth.rateLimit
    );
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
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
  // PRD v2.0 Section 8.1: POST /api/reports allowed for Kepala Sekolah (and Admin Dinas for pilot ops)
  const auth = authorizeRequest(request, {
    allowedRoles: ["kepala_sekolah", "admin_dinas"],
    defaultRole: "kepala_sekolah",
    rateLimitTier: "ai_triage",
  });
  if (!auth.ok) return auth.response;

  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      return jsonError(
        "POST /api/reports wajib menggunakan multipart/form-data untuk unggahan multi-foto.",
        400,
        undefined,
        auth.rateLimit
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
      return jsonError(
        "Validasi data laporan gagal.",
        400,
        { issues: fieldParse.error.flatten() },
        auth.rateLimit
      );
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
      return jsonError(photoValidation.error, 400, undefined, auth.rateLimit);
    }

    // Binary magic-byte inspection & SHA-256 duplicate-photo guardrail before AI / Storage
    const aiPhotos: AiPhotoInput[] = [];
    const seenPhotoHashes = new Map<string, number>();
    for (const item of photoValidation.photos) {
      const arrayBuf = await item.file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const magicCheck = validateImageMagicBytes(bytes, item.mime_type);
      if (!magicCheck.ok) {
        return jsonError(
          `Foto #${item.index + 1} ditolak oleh validasi keamanan biner: ${magicCheck.error}`,
          400,
          { code: "INVALID_IMAGE_SIGNATURE", photo_index: item.index },
          auth.rateLimit
        );
      }

      const photoHash = computeBufferSha256(bytes);
      const duplicateOf = seenPhotoHashes.get(photoHash);
      if (duplicateOf !== undefined) {
        return jsonError(
          `Foto #${item.index + 1} identik (duplikat) dengan Foto #${duplicateOf + 1}. Unggah foto kerusakan dari sudut atau area berbeda.`,
          400,
          {
            code: "DUPLICATE_PHOTO_HASH",
            duplicate_photo_indices: [duplicateOf, item.index],
            photo_hash: photoHash,
          },
          auth.rateLimit
        );
      }
      seenPhotoHashes.set(photoHash, item.index);

      aiPhotos.push({
        index: item.index,
        shot_type: item.shot_type,
        mime_type: magicCheck.detectedFormat,
        base64: Buffer.from(bytes).toString("base64"),
      });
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
      return jsonError(
        `Gagal memeriksa profil sekolah: ${schoolError.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }
    if (!school) {
      return jsonError(
        "Sekolah tidak ditemukan di direktori.",
        404,
        undefined,
        auth.rateLimit
      );
    }

    // 2. Anti-bias upper bound check: affected_students <= school.student_count
    if (fields.affected_students > school.student_count) {
      return jsonError(
        `Jumlah siswa terdampak (${fields.affected_students}) tidak boleh melebihi total siswa terdaftar di ${school.name} (${school.student_count} siswa).`,
        400,
        {
          code: "AFFECTED_STUDENTS_EXCEEDS_TOTAL",
          school_student_count: school.student_count,
        },
        auth.rateLimit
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
      return jsonError(
        `Gagal memeriksa duplikasi laporan aktif: ${dupCheckError.message}`,
        500,
        undefined,
        auth.rateLimit
      );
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
        },
        auth.rateLimit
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
    const aiResult = await runMultiPhotoAiTriage({
      category: fields.category,
      description: fields.description,
      photos: aiPhotos,
    });

    // Dual-Gate reject-on-detect BEFORE writing to Supabase Storage or PostgreSQL
    if (aiResult.outcome === "rejected_privacy") {
      const reason = aiResult.rejection_reason || aiResult.privacy_rejection_reason;
      const code = aiResult.rejection_code ?? "PRIVACY_FACE_DETECTED";
      return jsonError(
        reason,
        422,
        {
          code,
          outcome: aiResult.outcome,
          rejection_reason: reason,
          flagged_photo_indices: aiResult.flagged_photo_indices,
          ai_model_used: aiResult.ai_model_used,
        },
        auth.rateLimit
      );
    }

    if (aiResult.outcome === "rejected_irrelevant") {
      return jsonError(
        aiResult.rejection_reason,
        422,
        {
          code: aiResult.rejection_code ?? "IRRELEVANT_PHOTO",
          outcome: aiResult.outcome,
          rejection_reason: aiResult.rejection_reason,
          flagged_photo_indices: aiResult.flagged_photo_indices,
          matches_reported_category: aiResult.matches_reported_category,
          ai_model_used: aiResult.ai_model_used,
        },
        auth.rateLimit
      );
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
          { code: "DUPLICATE_ACTIVE_REPORT" },
          auth.rateLimit
        );
      }

      return jsonError(
        `Gagal menyimpan laporan ke basis data: ${insertError.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    const isFallbackManual = aiResult.outcome === "fallback_manual";
    const submitNote = isFallbackManual
      ? `Laporan dikirim dengan ${uploaded.photos.length} foto bukti (${proximity.location_label}). [Triase AI fallback manual — foto disembunyikan dari publik hingga verifikasi petugas]`
      : `Laporan dikirim dengan ${uploaded.photos.length} foto bukti (${proximity.location_label}).`;

    const { data: historyRow } = await supabase
      .from("report_status_history")
      .insert({
        report_id: insertedReport.id,
        from_status: null,
        to_status: "submitted",
        changed_by_role: auth.role,
        note: submitNote,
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

    return jsonCreated(
      {
        report: hydrated,
        location: proximity,
        ai_outcome: aiResult.outcome,
        photos_quarantined_from_public: isFallbackManual,
      },
      auth.rateLimit
    );
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
