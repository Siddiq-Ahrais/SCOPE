"use client";

import React from "react";
import {
  AlertTriangle,
  Compass,
  MapPin,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { formatDistance } from "@/lib/geo";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  calculateTotalWaitingMonths,
  generateRankExplainability,
} from "@/lib/scoring";
import type { Report, ReportStatus, School } from "@/lib/types";
import { cn, formatScoreId } from "@/lib/utils";

interface PriorityExplainCardProps {
  report: Report;
  school: School | undefined;
  rank: number | null;
  footer?: React.ReactNode;
}

const STATUS_STYLE: Record<ReportStatus, string> = {
  submitted: "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]",
  verified: "bg-[#eaf4f2] text-[#134e4a] ring-[#b6d8d2]",
  budgeted: "bg-[#f2f3fb] text-[#3b428a] ring-[#cfd3ee]",
  in_progress: "bg-[#eef4fa] text-[#1d4d7c] ring-[#bfd5ea]",
  completed: "bg-[#edf7f1] text-[#1b603b] ring-[#b8dfc6]",
};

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
            "h-1.5 flex-1 rounded-full",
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
          ? "border-[#e6baba] border-l-4 border-l-[#b42318]"
          : "border-[#e2dfd6]"
      )}
    >
      <div className="p-4 sm:p-5">
        {/* Header Row: Rank + School Identity + Priority Score */}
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
                <h3 className="text-base font-bold leading-snug text-[#1a1c19]">
                  {school?.name ?? "Sekolah Tidak Diketahui"}
                </h3>
                <span
                  className={cn(
                    "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1",
                    STATUS_STYLE[report.status]
                  )}
                >
                  {STATUS_LABELS[report.status]}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#646964]">
                <span className="font-mono text-[#535853]">
                  {report.report_code}
                </span>
                <span>·</span>
                <span>{CATEGORY_LABELS[report.category]}</span>
                {school && (
                  <>
                    <span>·</span>
                    <span>
                      NPSN <span className="font-mono">{school.npsn}</span> (
                      {school.district})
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
                "tabular-nums text-2xl font-bold leading-tight tracking-[-0.02em]",
                report.is_safety_fast_track
                  ? "text-[#9f1d22]"
                  : "text-[#1a1c19]"
              )}
            >
              {formatScoreId(report.priority_score)}
              <span className="text-xs font-normal text-[#737873]"> / 5,00</span>
            </div>
          </div>
        </div>

        {/* Focused Operational Signal Row (Only meaningful flags + quiet GPS status) */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#f1efe8] pt-3 text-xs">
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
                <span className="tabular-nums opacity-80">
                  ({Math.round(report.ai_confidence * 100)}%)
                </span>
              )}
            </span>
          )}

          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium",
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

        {/* 4-Parameter Ledger Grid */}
        <div className="mt-3.5 grid grid-cols-2 divide-y divide-[#efede6] overflow-hidden rounded-lg border border-[#e7e4dc] bg-[#faf9f5] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-2.5 sm:p-3">
            <div className="flex items-center justify-between text-[11px] text-[#646964]">
              <span>Kerusakan (K)</span>
              <span className="text-[10px] text-[#737873]">
                {report.final_k !== null ? "Final" : "Est."}
              </span>
            </div>
            <div className="mt-0.5 tabular-nums text-sm font-bold text-[#1a1c19]">
              {effectiveK}
              <span className="text-xs font-normal text-[#737873]">/5</span>
            </div>
            <ScoreMeter value={effectiveK} />
          </div>

          <div className="border-l border-[#efede6] p-2.5 sm:border-l-0 sm:p-3">
            <div className="flex items-center justify-between text-[11px] text-[#646964]">
              <span>Keselamatan (B)</span>
              <span className="text-[10px] text-[#737873]">
                {report.final_b !== null ? "Final" : "Est."}
              </span>
            </div>
            <div
              className={cn(
                "mt-0.5 tabular-nums text-sm font-bold",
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
              <span className="tabular-nums text-[10px] text-[#737873]">
                {report.affected_students} anak
              </span>
            </div>
            <div className="mt-0.5 tabular-nums text-sm font-bold text-[#1a1c19]">
              {report.score_d}
              <span className="text-xs font-normal text-[#737873]">/5</span>
            </div>
            <ScoreMeter value={report.score_d} />
          </div>

          <div className="border-l border-[#efede6] p-2.5 sm:border-l-0 sm:p-3">
            <div className="flex items-center justify-between text-[11px] text-[#646964]">
              <span>Tunggu (T)</span>
              <span className="tabular-nums text-[10px] text-[#737873]">
                {totalWait} bln
              </span>
            </div>
            <div className="mt-0.5 tabular-nums text-sm font-bold text-[#1a1c19]">
              {report.score_t}
              <span className="text-xs font-normal text-[#737873]">/5</span>
            </div>
            <ScoreMeter value={report.score_t} />
          </div>
        </div>

        {/* Deterministic Explainability Statement */}
        <p className="mt-3.5 border-l-2 border-[#134e4a] bg-[#f7f6f2] px-3 py-2 text-xs leading-relaxed text-[#343834]">
          {explanation}
        </p>
      </div>

      {/* Integrated Action Footer Band */}
      {footer && (
        <div className="border-t border-[#efede6] bg-[#faf9f5] px-4 py-2.5 sm:px-5">
          {footer}
        </div>
      )}
    </article>
  );
}
