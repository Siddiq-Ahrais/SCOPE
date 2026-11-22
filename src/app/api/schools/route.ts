import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api-utils";
import { authorizeRequest, sanitizeServerError } from "@/lib/security";
import { getSupabaseServerClient } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const auth = authorizeRequest(request, {
    allowedRoles: ["kepala_sekolah", "admin_dinas", "korwil_3t", "publik"],
    defaultRole: "publik",
    rateLimitTier: "read",
  });
  if (!auth.ok) return auth.response;

  try {
    const supabase = getSupabaseServerClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    const isRemote3tParam = searchParams.get("is_remote_3t");

    let query = supabase
      .from("schools")
      .select(
        "id, npsn, name, district, regency, latitude, longitude, student_count, student_count_source, is_remote_3t, updated_at"
      )
      .order("name", { ascending: true });

    if (isRemote3tParam === "true") {
      query = query.eq("is_remote_3t", true);
    } else if (isRemote3tParam === "false") {
      query = query.eq("is_remote_3t", false);
    }

    if (q) {
      const sanitized = q.replace(/[%_,()]/g, "");
      if (sanitized.length > 0) {
        query = query.or(
          `name.ilike.%${sanitized}%,npsn.ilike.%${sanitized}%,district.ilike.%${sanitized}%`
        );
      }
    }

    const { data, error } = await query;
    if (error) {
      return jsonError(
        `Gagal memuat daftar sekolah: ${error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    const schools = data ?? [];
    return jsonOk({ schools, count: schools.length }, 200, auth.rateLimit);
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
