import { NextRequest } from "next/server";
import {
  getActiveWeights,
  hydrateReportWithSchool,
  jsonError,
  jsonOk,
  normalizeReportRow,
  toPublicReportItem,
} from "@/lib/api-utils";
import { partitionPublicReports } from "@/lib/scoring";
import { authorizeRequest, sanitizeServerError } from "@/lib/security";
import { getSupabaseServerClient } from "@/lib/supabase";
import type {
  ReportStatusHistoryEntry,
  ReportWithSchool,
  School,
} from "@/lib/types";
import { damageCategorySchema } from "@/lib/validators";

export async function GET(request: NextRequest) {
  const auth = authorizeRequest(request, {
    allowedRoles: ["publik", "kepala_sekolah", "admin_dinas", "korwil_3t"],
    defaultRole: "publik",
    rateLimitTier: "read",
  });
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const categoryParam = searchParams.get("category");
    const isRemote3tParam = searchParams.get("is_remote_3t");

    let categoryFilter: string | undefined;
    if (categoryParam) {
      const catCheck = damageCategorySchema.safeParse(categoryParam);
      if (!catCheck.success) {
        return jsonError(
          "Parameter category tidak valid (gunakan atap, sanitasi, atau kelistrikan).",
          400,
          undefined,
          auth.rateLimit
        );
      }
      categoryFilter = catCheck.data;
    }

    const supabase = getSupabaseServerClient();

    let reportQuery = supabase.from("reports").select("*, schools(*)");
    if (categoryFilter) {
      reportQuery = reportQuery.eq("category", categoryFilter);
    }

    const [reportsRes, historyRes, weights] = await Promise.all([
      reportQuery,
      supabase
        .from("report_status_history")
        .select("*")
        .order("created_at", { ascending: true }),
      getActiveWeights(supabase),
    ]);

    if (reportsRes.error) {
      return jsonError(
        `Gagal memuat laporan publik: ${reportsRes.error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }
    if (historyRes.error) {
      return jsonError(
        `Gagal memuat linimasa status: ${historyRes.error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    const historyByReport = new Map<string, ReportStatusHistoryEntry[]>();
    for (const entry of (historyRes.data ?? []) as ReportStatusHistoryEntry[]) {
      const list = historyByReport.get(entry.report_id) ?? [];
      list.push(entry);
      historyByReport.set(entry.report_id, list);
    }

    const now = new Date();
    const hydrated: ReportWithSchool[] = [];

    for (const row of reportsRes.data ?? []) {
      const { schools: rawSchool, ...rawReport } = row as Record<string, unknown> & {
        schools: School | School[] | null;
      };
      const school = Array.isArray(rawSchool) ? rawSchool[0] : rawSchool;
      if (!school) continue;

      if (isRemote3tParam === "true" && !school.is_remote_3t) continue;
      if (isRemote3tParam === "false" && school.is_remote_3t) continue;

      const normalized = normalizeReportRow(rawReport);
      hydrated.push(
        hydrateReportWithSchool(normalized, school, weights, {
          status_history: historyByReport.get(normalized.id) ?? [],
          now,
        })
      );
    }

    const { verified_ranked, pending_verification } = partitionPublicReports(hydrated);

    const publicVerified = verified_ranked.map((item, idx) =>
      toPublicReportItem(item, idx + 1)
    );
    const publicPending = pending_verification.map((item) =>
      toPublicReportItem(item, null)
    );

    return jsonOk(
      {
        verified_ranked: publicVerified,
        pending_verification: publicPending,
        weights,
        counts: {
          verified_ranked: publicVerified.length,
          pending_verification: publicPending.length,
          fast_track: publicVerified.filter((item) => item.is_safety_fast_track).length,
        },
      },
      200,
      auth.rateLimit
    );
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
