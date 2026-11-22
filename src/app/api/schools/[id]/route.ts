import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api-utils";
import { getSupabaseServerClient } from "@/lib/supabase";
import { patchSchoolSchema, uuidSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    // TODO(argon): Enforce Admin Dinas role check here (reject Kepala Sekolah / Publik with HTTP 403).
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError("Format school id tidak valid.", 400);
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError("Body JSON tidak valid.", 400);
    }

    const parsed = patchSchoolSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonError("Validasi pembaruan sekolah gagal.", 400, {
        issues: parsed.error.flatten(),
      });
    }

    const payload: Record<string, unknown> = {};
    if (parsed.data.student_count !== undefined) {
      payload.student_count = parsed.data.student_count;
      payload.student_count_source = parsed.data.student_count_source ?? "input_manual";
    } else if (parsed.data.student_count_source !== undefined) {
      payload.student_count_source = parsed.data.student_count_source;
    }
    if (parsed.data.latitude !== undefined) {
      payload.latitude = parsed.data.latitude;
    }
    if (parsed.data.longitude !== undefined) {
      payload.longitude = parsed.data.longitude;
    }
    if (parsed.data.is_remote_3t !== undefined) {
      payload.is_remote_3t = parsed.data.is_remote_3t;
    }

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("schools")
      .update(payload)
      .eq("id", idCheck.data)
      .select(
        "id, npsn, name, district, regency, latitude, longitude, student_count, student_count_source, is_remote_3t, updated_at"
      )
      .maybeSingle();

    if (error) {
      return jsonError(`Gagal memperbarui data sekolah: ${error.message}`, 500);
    }
    if (!data) {
      return jsonError("Sekolah tidak ditemukan.", 404);
    }

    return jsonOk({ school: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return jsonError(message, 500);
  }
}
