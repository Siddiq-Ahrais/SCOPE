import { NextRequest } from "next/server";
import { jsonError, jsonOk, normalizeReportRow } from "@/lib/api-utils";
import { computeAiOfficerAgreed } from "@/lib/scoring";
import { authorizeRequest, sanitizeServerError } from "@/lib/security";
import { getSupabaseServerClient } from "@/lib/supabase";
import type { DamageCategory, ReportRecord, ReportStatus, School } from "@/lib/types";

function averageOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((acc, v) => acc + v, 0);
  return Number((total / values.length).toFixed(2));
}

function isCompleteReport(report: ReportRecord): boolean {
  const hasDescription = report.description.trim().length >= 15;
  const hasWideShot = report.photos_json.some(
    (p) => p.index === 0 && p.shot_type === "wide_shot"
  );
  const hasDetailShot = report.photos_json.some(
    (p) => p.shot_type === "damage_detail"
  );
  const hasValidMultiPhoto =
    report.photos_json.length >= 2 && hasWideShot && hasDetailShot;
  const hasGps = report.reported_lat !== null && report.reported_lng !== null;
  const hasPrivacyAttestation = Boolean(report.privacy_attested_at);

  return hasDescription && hasValidMultiPhoto && hasGps && hasPrivacyAttestation;
}

export async function GET(request: NextRequest) {
  // PRD v2.0 Section 8.1: GET /api/kpi is restricted to Admin Dinas / Korwil
  const auth = authorizeRequest(request, {
    allowedRoles: ["admin_dinas", "korwil_3t"],
    defaultRole: "admin_dinas",
    rateLimitTier: "read",
  });
  if (!auth.ok) return auth.response;

  try {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("reports")
      .select("*, schools(id, is_remote_3t)");

    if (error) {
      return jsonError(
        `Gagal menghitung KPI: ${error.message}`,
        500,
        undefined,
        auth.rateLimit
      );
    }

    const overallLeadHours: number[] = [];
    const normalLeadHours: number[] = [];
    const remote3tLeadHours: number[] = [];

    let agreedCount = 0;
    let agreementEvaluatedCount = 0;
    let completeCount = 0;

    const byStatus: Record<ReportStatus, number> = {
      submitted: 0,
      verified: 0,
      budgeted: 0,
      in_progress: 0,
      completed: 0,
    };
    const byCategory: Record<DamageCategory, number> = {
      atap: 0,
      sanitasi: 0,
      kelistrikan: 0,
    };

    let fastTrackCount = 0;
    let remote3tCount = 0;
    let manualReviewCount = 0;
    let needsFieldVerificationCount = 0;

    const rows = data ?? [];
    for (const row of rows) {
      const { schools: rawSchool, ...rawReport } = row as Record<string, unknown> & {
        schools:
          | Pick<School, "id" | "is_remote_3t">
          | Array<Pick<School, "id" | "is_remote_3t">>
          | null;
      };
      const school = Array.isArray(rawSchool) ? rawSchool[0] : rawSchool;
      const isRemote3t = Boolean(school?.is_remote_3t);
      const report = normalizeReportRow(rawReport);

      byStatus[report.status] += 1;
      byCategory[report.category] += 1;
      if (report.is_safety_fast_track) fastTrackCount += 1;
      if (isRemote3t) remote3tCount += 1;
      if (report.ai_needs_manual_review) manualReviewCount += 1;
      if (report.needs_field_verification) needsFieldVerificationCount += 1;

      if (isCompleteReport(report)) {
        completeCount += 1;
      }

      if (report.verified_at) {
        const diffMs =
          new Date(report.verified_at).getTime() - new Date(report.created_at).getTime();
        if (Number.isFinite(diffMs) && diffMs >= 0) {
          const hours = diffMs / (1000 * 60 * 60);
          overallLeadHours.push(hours);
          if (isRemote3t) {
            remote3tLeadHours.push(hours);
          } else {
            normalLeadHours.push(hours);
          }
        }
      }

      const agreed =
        report.ai_officer_agreed !== null
          ? report.ai_officer_agreed
          : computeAiOfficerAgreed(report.final_k, report.ai_recommended_k);
      if (agreed !== null) {
        agreementEvaluatedCount += 1;
        if (agreed) agreedCount += 1;
      }
    }

    const totalReports = rows.length;
    const agreementRate =
      agreementEvaluatedCount > 0
        ? Number(((agreedCount / agreementEvaluatedCount) * 100).toFixed(1))
        : null;
    const completenessRate =
      totalReports > 0
        ? Number(((completeCount / totalReports) * 100).toFixed(1))
        : null;

    return jsonOk(
      {
        verification_lead_time: {
          overall_avg_hours: averageOrNull(overallLeadHours),
          normal_avg_hours: averageOrNull(normalLeadHours),
          remote_3t_avg_hours: averageOrNull(remote3tLeadHours),
          verified_count: overallLeadHours.length,
          verified_normal_count: normalLeadHours.length,
          verified_3t_count: remote3tLeadHours.length,
        },
        ai_officer_agreement: {
          rate_percent: agreementRate,
          agreed_count: agreedCount,
          evaluated_count: agreementEvaluatedCount,
          rule: "|final_k - ai_recommended_k| <= 1",
        },
        report_completeness: {
          rate_percent: completenessRate,
          complete_count: completeCount,
          total_count: totalReports,
        },
        breakdown: {
          total_reports: totalReports,
          by_status: byStatus,
          by_category: byCategory,
          fast_track_count: fastTrackCount,
          remote_3t_count: remote3tCount,
          manual_review_count: manualReviewCount,
          needs_field_verification_count: needsFieldVerificationCount,
        },
      },
      200,
      auth.rateLimit
    );
  } catch (err) {
    return jsonError(sanitizeServerError(err), 500, undefined, auth.rateLimit);
  }
}
