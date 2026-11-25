import { NextRequest } from "next/server";
import {
  runCompletionPhotoAiCheck,
  type CompletionAiPhotoInput,
  type CompletionPhotoAiCheckOutcome,
} from "@/lib/ai-triage";
import {
  computeBufferSha256,
  getActiveWeights,
  hydrateReportWithSchool,
  jsonError,
  jsonOk,
  normalizeReportRow,
} from "@/lib/api-utils";
import { getAllowedNextStatuses, isAllowedStatusTransition } from "@/lib/scoring";
import {
  authorizeRequest,
  sanitizeServerError,
  validateImageMagicBytes,
} from "@/lib/security";
import {
  COMPLETION_PHOTOS_BUCKET,
  getSupabaseServerClient,
  removeStorageFiles,
  uploadCompletionPhotos,
} from "@/lib/supabase";
import type {
  CompletionPhoto,
  ReportStatusHistoryEntry,
  School,
} from "@/lib/types";
import {
  updateReportStatusSchema,
  uuidSchema,
  validateUploadedPhotos,
} from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  // PRD v2.0 Section 8.1: PATCH /api/reports/[id]/status is restricted to Admin Dinas
  const auth = authorizeRequest(request, {
    allowedRoles: ["admin_dinas"],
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

    const contentType = request.headers.get("content-type") ?? "";
    let statusInput: unknown;
    let uploadedFiles: File[] = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      let parsedUrls: unknown;
      const rawUrls = formData.get("completion_photos_json");
      if (typeof rawUrls === "string" && rawUrls.trim().length > 0) {
        try {
          parsedUrls = JSON.parse(rawUrls);
        } catch {
          return jsonError(
            "Format JSON completion_photos_json tidak valid.",
            400,
            undefined,
            auth.rateLimit
          );
        }
      }

      statusInput = {
        status: formData.get("status"),
        note: formData.get("note") ? String(formData.get("note")) : null,
        changed_by_role: formData.get("changed_by_role")
          ? String(formData.get("changed_by_role"))
          : auth.role,
        completion_photos_json: parsedUrls,
      };

      uploadedFiles = [
        ...formData.getAll("completion_photos"),
        ...formData.getAll("photos"),
        ...formData.getAll("photo"),
      ].filter((entry): entry is File => entry instanceof File);
    } else {
      try {
        statusInput = await request.json();
      } catch {
        return jsonError("Body JSON tidak valid.", 400, undefined, auth.rateLimit);
      }
    }

    const parsed = updateReportStatusSchema.safeParse(statusInput);
    if (!parsed.success) {
      return jsonError(
        "Validasi perubahan status gagal.",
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

    if (report.status === "submitted") {
      return jsonError(
        "Laporan masih berstatus 'submitted'. Lakukan verifikasi (PATCH /api/reports/[id]/verify) terlebih dahulu sebelum memindahkan status ke anggaran/perbaikan/selesai.",
        400,
        { code: "VERIFICATION_REQUIRED" },
        auth.rateLimit
      );
    }

    // Anti-gaming state machine: prevent skipping stages (e.g., verified -> completed) or regressing
    if (!isAllowedStatusTransition(report.status, parsed.data.status)) {
      const allowedNext = getAllowedNextStatuses(report.status);
      const message =
        allowedNext.length === 0
          ? `Laporan sudah berstatus '${report.status}' (Selesai) dan tidak dapat diubah lagi.`
          : `Transisi status dari '${report.status}' ke '${parsed.data.status}' tidak diizinkan. Tahap berikutnya yang sah: ${allowedNext.join(", ")}.`;
      return jsonError(
        message,
        400,
        {
          code: "INVALID_STATUS_TRANSITION",
          current_status: report.status,
          target_status: parsed.data.status,
          allowed_next_statuses: allowedNext,
        },
        auth.rateLimit
      );
    }

    let completionPhotos: CompletionPhoto[] =
      parsed.data.completion_photos_json ?? report.completion_photos_json;
    let uploadedPaths: string[] = [];
    let completionAiCheck: CompletionPhotoAiCheckOutcome | null = null;

    if (uploadedFiles.length > 0) {
      const photoValidation = validateUploadedPhotos(uploadedFiles, {
        minCount: 1,
        maxCount: 5,
      });
      if (!photoValidation.ok) {
        return jsonError(photoValidation.error, 400, undefined, auth.rateLimit);
      }

      const completionAiPhotos: CompletionAiPhotoInput[] = [];
      const seenHashes = new Map<string, number>();

      for (const item of photoValidation.photos) {
        const bytes = new Uint8Array(await item.file.arrayBuffer());
        const magicCheck = validateImageMagicBytes(bytes, item.mime_type);
        if (!magicCheck.ok) {
          return jsonError(
            `Foto pasca-perbaikan #${item.index + 1} ditolak oleh validasi keamanan biner: ${magicCheck.error}`,
            400,
            { code: "INVALID_IMAGE_SIGNATURE", photo_index: item.index },
            auth.rateLimit
          );
        }

        const photoHash = computeBufferSha256(bytes);
        const duplicateOf = seenHashes.get(photoHash);
        if (duplicateOf !== undefined) {
          return jsonError(
            `Foto pasca-perbaikan #${item.index + 1} identik (duplikat) dengan Foto #${duplicateOf + 1}.`,
            400,
            {
              code: "DUPLICATE_PHOTO_HASH",
              duplicate_photo_indices: [duplicateOf, item.index],
              photo_hash: photoHash,
            },
            auth.rateLimit
          );
        }
        seenHashes.set(photoHash, item.index);

        completionAiPhotos.push({
          index: item.index,
          mime_type: magicCheck.detectedFormat,
          base64: Buffer.from(bytes).toString("base64"),
        });
      }

      // Dual-Gate AI check on uploaded completion photos BEFORE writing to Storage
      if (parsed.data.status === "completed" || completionAiPhotos.length > 0) {
        completionAiCheck = await runCompletionPhotoAiCheck({
          category: report.category,
          description: report.description,
          photos: completionAiPhotos,
        });

        if (
          completionAiCheck.outcome === "rejected_privacy" ||
          completionAiCheck.outcome === "rejected_irrelevant"
        ) {
          return jsonError(
            completionAiCheck.rejection_reason,
            422,
            {
              code: completionAiCheck.rejection_code,
              outcome: completionAiCheck.outcome,
              rejection_reason: completionAiCheck.rejection_reason,
              flagged_photo_indices: completionAiCheck.flagged_photo_indices,
              ai_model_used: completionAiCheck.ai_model_used,
            },
            auth.rateLimit
          );
        }
      }

      const uploaded = await uploadCompletionPhotos(
        supabase,
        report.report_code,
        photoValidation.photos
      );
      const existingPhotos = parsed.data.completion_photos_json ?? [];
      completionPhotos = [...existingPhotos, ...uploaded.photos]
        .slice(0, 5)
        .map((photo, idx) => ({
          ...photo,
          index: idx,
        }));
      uploadedPaths = uploaded.storagePaths;
    }

    if (parsed.data.status === "completed" && completionPhotos.length === 0) {
      return jsonError(
        "Transisi ke status 'completed' (Selesai) wajib menyertakan minimal 1 foto bukti pasca-perbaikan.",
        400,
        { code: "COMPLETION_PHOTO_REQUIRED" },
        auth.rateLimit
      );
    }

    const { data: updated, error: updateError } = await supabase
      .from("reports")
      .update({
        status: parsed.data.status,
        completion_photos_json: completionPhotos,
      })
      .eq("id", report.id)
      .select("*")
      .single();

    if (updateError) {
      if (uploadedPaths.length > 0) {
        await removeStorageFiles(supabase, COMPLETION_PHOTOS_BUCKET, uploadedPaths);
      }
      return jsonError(
        `Gagal memperbarui status laporan: ${updateError.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    const baseStatusNote =
      parsed.data.note ??
      `Status laporan diperbarui dari '${report.status}' menjadi '${parsed.data.status}'.`;
    const statusHistoryNote =
      completionAiCheck?.outcome === "unavailable"
        ? `${baseStatusNote} [Catatan: screening AI foto pasca-perbaikan sedang tidak tersedia, diverifikasi manual oleh admin]`
        : baseStatusNote;

    // Derive changed_by_role strictly from verified request auth.role (anti-spoofing)
    await supabase.from("report_status_history").insert({
      report_id: report.id,
      from_status: report.status,
      to_status: parsed.data.status,
      changed_by_role: auth.role,
      note: statusHistoryNote,
    });

    const [historyRes, weights] = await Promise.all([
      supabase
        .from("report_status_history")
        .select("*")
        .eq("report_id", report.id)
        .order("created_at", { ascending: true }),
      getActiveWeights(supabase),
    ]);

    const hydrated = hydrateReportWithSchool(
      normalizeReportRow(updated),
      school,
      weights,
      {
        status_history: (historyRes.data ?? []) as ReportStatusHistoryEntry[],
      }
    );

    return jsonOk(
      {
        report: hydrated,
        ...(completionAiCheck ? { completion_ai_check: completionAiCheck } : {}),
      },
      200,
      auth.rateLimit
    );
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
