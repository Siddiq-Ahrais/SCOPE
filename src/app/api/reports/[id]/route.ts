import { NextRequest } from "next/server";
import {
  getActiveWeights,
  hydrateReportWithSchool,
  jsonError,
  jsonOk,
  normalizeReportRow,
  toPublicReportItem,
} from "@/lib/api-utils";
import { getSupabaseServerClient } from "@/lib/supabase";
import type { ReportStatusHistoryEntry, School } from "@/lib/types";
import { uuidSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError("Format report id tidak valid.", 400);
    }

    const { searchParams } = new URL(request.url);
    const isPublicView = searchParams.get("view") === "public";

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
      return jsonError(`Gagal memuat detail laporan: ${reportRes.error.message}`, 500);
    }
    if (!reportRes.data) {
      return jsonError("Laporan tidak ditemukan.", 404);
    }
    if (historyRes.error) {
      return jsonError(`Gagal memuat riwayat status: ${historyRes.error.message}`, 500);
    }

    const { schools: rawSchool, ...rawReport } = reportRes.data as Record<
      string,
      unknown
    > & { schools: School | School[] | null };
    const school = Array.isArray(rawSchool) ? rawSchool[0] : rawSchool;
    if (!school) {
      return jsonError("Profil sekolah terkait laporan tidak ditemukan.", 500);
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
      return jsonOk({
        report: toPublicReportItem(hydrated, null),
        weights,
      });
    }

    return jsonOk({ report: hydrated, weights });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return jsonError(message, 500);
  }
}
