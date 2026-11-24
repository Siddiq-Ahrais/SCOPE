"use client";

import React from "react";
import {
  AlertTriangle,
  Compass,
  MapPin,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/CivicPrimitives";
import { formatDistance } from "@/lib/geo";
import {
  CATEGORY_LABELS,
  calculateTotalWaitingMonths,
  generateRankExplainability,
} from "@/lib/scoring";
import type { Report, School } from "@/lib/types";
import { cn, formatScoreId } from "@/lib/utils";

interface PriorityExplainCardProps {
  report: Report;
  school: School | undefined;
  rank: number | null;
  footer?: React.ReactNode;
}

function ScoreMeter({
  value,
  urgent = false,
}: {
  value: number;
  urgent?: boolean;
}) {
  return (
    <div className="mt-1.5 flex items-center gap-1" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((step) => (
        <span
          key={step}
          className={cn(
            "h-1.5 flex-1 rounded-full transition-colors",
            step <= value
              ? urgent
                ? "bg-[#b42318]"
                : "bg-[#134e4a]"
              : "bg-[#e7e4dc]"
          )}
        />
      ))}
    </div>
  );
}

/**
 * Replicates 21st.dev Incident Status Timeline (@cnippet-dev) card header & ledger anatomy
 * with deterministic Indonesian rank explainability (Rp 0 runtime cost, zero hallucination).
 */
export function PriorityExplainCard({
  report,
  school,
  rank,
  footer,
}: PriorityExplainCardProps) {
  const effectiveK = report.final_k ?? report.ai_recommended_k ?? 1;
  const effectiveB = report.final_b ?? report.ai_recommended_b ?? 1;
  const totalWait = calculateTotalWaitingMonths(
    report.existing_wait_months,
    report.created_at
  );
  const explanation = generateRankExplainability(report, school, rank);

  const isSuspectedEmergency =
    report.status === "submitted" && report.ai_recommended_b === 5;

  const hasSpecialFlags =
    report.is_safety_fast_track ||
    isSuspectedEmergency ||
    school?.is_remote_3t ||
    report.verification_tier === "korwil_3t" ||
    report.ai_needs_manual_review;

  return (
    <article
      className={cn(
        "overflow-hidden rounded-xl border bg-white transition-colors",
        report.is_safety_fast_track
          ? "border-[#e6baba] border-l-4 border-l-[#b42318] bg-[#fdfaf9]/30"
          : "border-[#e2dfd6]"
      )}
    >
      <div className="p-4 sm:p-5">
        {/* Header Row: Official Rank / Pending Pill + School Identity + Priority Score */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            {rank !== null ? (
              <div
                className={cn(
                  "flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg font-mono tabular-nums",
                  report.is_safety_fast_track
                    ? "bg-[#9f1d22] text-white"
                    : "bg-[#1a1c19] text-white"
                )}
              >
                <span className="text-[9px] uppercase tracking-wider opacity-75">
                  Urut
                </span>
                <span className="text-sm font-bold leading-none">#{rank}</span>
              </div>
            ) : (
              <div className="mt-0.5 shrink-0 rounded-md bg-[#fef8ec] px-2.5 py-1 text-[11px] font-semibold text-[#8f510d] ring-1 ring-[#eed39d]">
                Menunggu
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-base font-bold leading-snug tracking-[-0.015em] text-[#1a1c19]">
                  {school?.name ?? "Sekolah Tidak Diketahui"}
                </h3>
                <StatusBadge status={report.status} />
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#646964]">
                <span className="font-mono font-medium tabular-nums text-[#535853]">
                  {report.report_code}
                </span>
                <span>·</span>
                <span>{CATEGORY_LABELS[report.category]}</span>
                {school && (
                  <>
                    <span>·</span>
                    <span>
                      NPSN{" "}
                      <span className="font-mono tabular-nums">
                        {school.npsn}
                      </span>{" "}
                      ({school.district})
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="ml-auto text-right">
            <div className="text-[11px] font-medium text-[#737873]">
              {report.status === "submitted"
                ? "Estimasi Awal"
                : "Skor Prioritas"}
            </div>
            <div
              className={cn(
                "font-mono text-2xl font-bold leading-tight tracking-[-0.02em] tabular-nums",
                report.is_safety_fast_track
                  ? "text-[#9f1d22]"
                  : "text-[#1a1c19]"
              )}
            >
              {formatScoreId(report.priority_score)}
              <span className="font-sans text-xs font-normal text-[#737873]">
                {" "}
                / 5,00
              </span>
            </div>
          </div>
        </div>

        {/* Focused Operational Signal Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t border-[#f1efe8] pt-3 text-xs">
          {report.is_safety_fast_track && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#fdf2f2] px-2 py-0.5 font-semibold text-[#9f1d22] ring-1 ring-[#efcaca]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Darurat Keselamatan (B = 5)
            </span>
          )}

          {isSuspectedEmergency && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#fef8ec] px-2 py-0.5 font-semibold text-[#8f510d] ring-1 ring-[#eed39d]">
              <AlertTriangle className="h-3.5 w-3.5" />
              Dugaan Darurat · Prioritas Survei
            </span>
          )}

          {(school?.is_remote_3t || report.verification_tier === "korwil_3t") && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#f2f3fb] px-2 py-0.5 font-medium text-[#3b428a] ring-1 ring-[#cfd3ee]">
              <Compass className="h-3.5 w-3.5" />
              {report.verification_tier === "korwil_3t"
                ? "Wilayah 3T · Verifikasi Korwil"
                : "Jalur Wilayah 3T"}
            </span>
          )}

          {report.ai_needs_manual_review && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#fef8ec] px-2 py-0.5 font-medium text-[#8f510d] ring-1 ring-[#eed39d]">
              <UserCheck className="h-3.5 w-3.5" />
              Perlu Telaah Manual
              {report.ai_confidence !== null && (
                <span className="font-mono tabular-nums opacity-80">
                  ({Math.round(report.ai_confidence * 100)}%)
                </span>
              )}
            </span>
          )}

          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium tabular-nums",
              hasSpecialFlags && "sm:ml-auto",
              report.location_verified ? "text-[#1b603b]" : "text-[#8f510d]"
            )}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {report.location_verified
              ? `Lokasi sesuai (${formatDistance(report.distance_from_school_m)})`
              : `Di luar radius 500 m (${formatDistance(report.distance_from_school_m)})`}
          </span>
        </div>

        {/* 4-Parameter Deterministic Ledger Grid */}
        <div className="mt-3.5 grid grid-cols-2 divide-y divide-[#efede6] overflow-hidden rounded-lg border border-[#e7e4dc] bg-[#faf9f5] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-2.5 sm:p-3">
            <div className="flex items-center justify-between text-[11px] text-[#646964]">
              <span>Kerusakan (K)</span>
              <span
                className={cn(
                  "rounded px-1 py-0.2 font-mono text-[10px] font-semibold",
                  report.final_k !== null
                    ? "bg-[#e7e4dc] text-[#1a1c19]"
                    : "bg-[#fef8ec] text-[#8f510d]"
                )}
              >
                {report.final_k !== null ? "Final" : "Est."}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#1a1c19]">
              {effectiveK}
              <span className="text-xs font-normal text-[#737873]">/5</span>
            </div>
            <ScoreMeter value={effectiveK} />
          </div>

          <div className="border-l border-[#efede6] p-2.5 sm:border-l-0 sm:p-3">
            <div className="flex items-center justify-between text-[11px] text-[#646964]">
              <span>Keselamatan (B)</span>
              <span
                className={cn(
                  "rounded px-1 py-0.2 font-mono text-[10px] font-semibold",
                  report.final_b !== null
                    ? "bg-[#e7e4dc] text-[#1a1c19]"
                    : "bg-[#fef8ec] text-[#8f510d]"
                )}
              >
                {report.final_b !== null ? "Final" : "Est."}
              </span>
            </div>
            <div
              className={cn(
                "mt-0.5 font-mono text-sm font-bold tabular-nums",
                effectiveB === 5 ? "text-[#9f1d22]" : "text-[#1a1c19]"
              )}
            >
              {effectiveB}
              <span className="text-xs font-normal text-[#737873]">/5</span>
            </div>
            <ScoreMeter value={effectiveB} urgent={effectiveB === 5} />
          </div>

          <div className="p-2.5 sm:p-3">
            <div className="flex items-center justify-between text-[11px] text-[#646964]">
              <span>Siswa (D)</span>
              <span className="font-mono text-[10px] tabular-nums text-[#737873]">
                {report.affected_students} anak
              </span>
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#1a1c19]">
              {report.score_d}
              <span className="text-xs font-normal text-[#737873]">/5</span>
            </div>
            <ScoreMeter value={report.score_d} />
          </div>

          <div className="border-l border-[#efede6] p-2.5 sm:border-l-0 sm:p-3">
            <div className="flex items-center justify-between text-[11px] text-[#646964]">
              <span>Tunggu (T)</span>
              <span className="font-mono text-[10px] tabular-nums text-[#737873]">
                {totalWait} bln
              </span>
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#1a1c19]">
              {report.score_t}
              <span className="text-xs font-normal text-[#737873]">/5</span>
            </div>
            <ScoreMeter value={report.score_t} />
          </div>
        </div>

        {/* Plain-Language Deterministic Explainability Callout */}
        <p className="mt-3.5 rounded-r-md border-l-2 border-[#134e4a] bg-[#f7f6f2] px-3.5 py-2.5 text-xs leading-relaxed text-[#343834]">
          {explanation}
        </p>
      </div>

      {footer && (
        <div className="border-t border-[#efede6] bg-[#faf9f5] px-4 py-2.5 sm:px-5">
          {footer}
        </div>
      )}
    </article>
  );
}
