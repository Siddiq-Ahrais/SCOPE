import { NextRequest } from "next/server";
import {
  getActiveWeights,
  hydrateReportWithSchool,
  jsonError,
  jsonOk,
  normalizeReportRow,
} from "@/lib/api-utils";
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
  try {
    // TODO(argon): Enforce Admin Dinas role check here.
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError("Format report id tidak valid.", 400);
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
          return jsonError("Format JSON completion_photos_json tidak valid.", 400);
        }
      }

      statusInput = {
        status: formData.get("status"),
        note: formData.get("note") ? String(formData.get("note")) : null,
        changed_by_role: formData.get("changed_by_role")
          ? String(formData.get("changed_by_role"))
          : "admin_dinas",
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
        return jsonError("Body JSON tidak valid.", 400);
      }
    }

    const parsed = updateReportStatusSchema.safeParse(statusInput);
    if (!parsed.success) {
      return jsonError("Validasi perubahan status gagal.", 400, {
        issues: parsed.error.flatten(),
      });
    }

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("reports")
      .select("*, schools(*)")
      .eq("id", idCheck.data)
      .maybeSingle();

    if (error) {
      return jsonError(`Gagal memuat laporan: ${error.message}`, 500);
    }
    if (!data) {
      return jsonError("Laporan tidak ditemukan.", 404);
    }

    const { schools: rawSchool, ...rawReport } = data as Record<string, unknown> & {
      schools: School | School[] | null;
    };
    const school = Array.isArray(rawSchool) ? rawSchool[0] : rawSchool;
    if (!school) {
      return jsonError("Profil sekolah terkait laporan tidak ditemukan.", 500);
    }

    const report = normalizeReportRow(rawReport);

    if (report.status === "submitted") {
      return jsonError(
        "Laporan masih berstatus 'submitted'. Lakukan verifikasi (PATCH /api/reports/[id]/verify) terlebih dahulu sebelum memindahkan status ke anggaran/perbaikan/selesai.",
        400,
        { code: "VERIFICATION_REQUIRED" }
      );
    }

    let completionPhotos: CompletionPhoto[] =
      parsed.data.completion_photos_json ?? report.completion_photos_json;
    let uploadedPaths: string[] = [];

    if (uploadedFiles.length > 0) {
      const photoValidation = validateUploadedPhotos(uploadedFiles, {
        minCount: 1,
        maxCount: 5,
      });
      if (!photoValidation.ok) {
        return jsonError(photoValidation.error, 400);
      }

      const uploaded = await uploadCompletionPhotos(
        supabase,
        report.report_code,
        photoValidation.photos
      );
      completionPhotos = uploaded.photos;
      uploadedPaths = uploaded.storagePaths;
    }

    if (parsed.data.status === "completed" && completionPhotos.length === 0) {
      return jsonError(
        "Transisi ke status 'completed' (Selesai) wajib menyertakan minimal 1 foto bukti pasca-perbaikan.",
        400,
        { code: "COMPLETION_PHOTO_REQUIRED" }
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
      return jsonError(`Gagal memperbarui status laporan: ${updateError.message}`, 500);
    }

    await supabase.from("report_status_history").insert({
      report_id: report.id,
      from_status: report.status,
      to_status: parsed.data.status,
      changed_by_role: parsed.data.changed_by_role,
      note:
        parsed.data.note ??
        `Status laporan diperbarui dari '${report.status}' menjadi '${parsed.data.status}'.`,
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

    return jsonOk({ report: hydrated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return jsonError(message, 500);
  }
}
