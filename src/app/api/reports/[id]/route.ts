import { NextRequest } from "next/server";
import {
  getActiveWeights,
  hydrateReportWithSchool,
  jsonError,
  jsonOk,
  normalizeReportRow,
  toPublicReportItem,
} from "@/lib/api-utils";
import { authorizeRequest, sanitizeServerError } from "@/lib/security";
import { getSupabaseServerClient } from "@/lib/supabase";
import type { ReportStatusHistoryEntry, School } from "@/lib/types";
import { uuidSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, {
    allowedRoles: ["kepala_sekolah", "admin_dinas", "korwil_3t", "publik"],
    defaultRole: "admin_dinas",
    rateLimitTier: "read",
  });
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError("Format report id tidak valid.", 400, undefined, auth.rateLimit);
    }

    const { searchParams } = new URL(request.url);
    // Automatically redact internal fields if caller role is 'publik' or view=public
    const isPublicView =
      searchParams.get("view") === "public" || auth.role === "publik";

    const supabase = getSupabaseServerClient();
    const [reportRes, historyRes, weights] = await Promise.all([
      supabase
        .from("reports")
        .select("*, schools(*)")
        .eq("id", idCheck.data)
        .maybeSingle(),
      supabase
        .from("report_status_history")
        .select("*")
        .eq("report_id", idCheck.data)
        .order("created_at", { ascending: true }),
      getActiveWeights(supabase),
    ]);

    if (reportRes.error) {
      return jsonError(
        `Gagal memuat detail laporan: ${reportRes.error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }
    if (!reportRes.data) {
      return jsonError("Laporan tidak ditemukan.", 404, undefined, auth.rateLimit);
    }
    if (historyRes.error) {
      return jsonError(
        `Gagal memuat riwayat status: ${historyRes.error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    const { schools: rawSchool, ...rawReport } = reportRes.data as Record<
      string,
      unknown
    > & { schools: School | School[] | null };
    const school = Array.isArray(rawSchool) ? rawSchool[0] : rawSchool;
    if (!school) {
      return jsonError(
        "Profil sekolah terkait laporan tidak ditemukan.",
        500,
        undefined,
        auth.rateLimit
      );
    }

    const hydrated = hydrateReportWithSchool(
      normalizeReportRow(rawReport),
      school,
      weights,
      {
        status_history: (historyRes.data ?? []) as ReportStatusHistoryEntry[],
      }
    );

    if (isPublicView) {
      return jsonOk(
        {
          report: toPublicReportItem(hydrated, null),
          weights,
        },
        200,
        auth.rateLimit
      );
    }

    return jsonOk({ report: hydrated, weights }, 200, auth.rateLimit);
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
