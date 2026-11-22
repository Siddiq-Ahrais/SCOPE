import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api-utils";
import { authorizeRequest, sanitizeServerError } from "@/lib/security";
import { getSupabaseServerClient } from "@/lib/supabase";
import { patchSchoolSchema, uuidSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  // PRD v2.0 FR-01 & Section 8.1: PATCH /api/schools/[id] is restricted strictly to Admin Dinas
  // (revoked from Kepala Sekolah to prevent inflating student_count upper bound).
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
      return jsonError("Format school id tidak valid.", 400, undefined, auth.rateLimit);
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError("Body JSON tidak valid.", 400, undefined, auth.rateLimit);
    }

    const parsed = patchSchoolSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonError(
        "Validasi pembaruan sekolah gagal.",
        400,
        { issues: parsed.error.flatten() },
        auth.rateLimit
      );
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
      return jsonError(
        `Gagal memperbarui data sekolah: ${error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }
    if (!data) {
      return jsonError("Sekolah tidak ditemukan.", 404, undefined, auth.rateLimit);
    }

    return jsonOk({ school: data }, 200, auth.rateLimit);
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
