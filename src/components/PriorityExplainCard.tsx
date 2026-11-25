"use client";

import React, { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Compass,
  EyeOff,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { AiAnalysisPanel } from "@/components/AiAnalysisPanel";
import {
  CollapsibleDisclosure,
  PartitionBar,
  SpringNumber,
  StatusBadge,
  type PartitionSegment,
} from "@/components/ui/CivicPrimitives";
import { formatDistance } from "@/lib/geo";
import {
  B_SCALE_LABELS,
  CATEGORY_LABELS,
  K_SCALE_LABELS,
  calculateTotalWaitingMonths,
  generateRankExplainability,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type { Report, School } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PriorityExplainCardProps {
  report: Report;
  school: School | undefined;
  rank: number | null;
  footer?: React.ReactNode;
  defaultExpandedRubric?: boolean;
  /**
   * When true (used in /dinas triage for unverified submitted reports), hides AI's
   * numeric K/B estimates and commentary until the officer opens Blind-First verification.
   */
  blindAiPreview?: boolean;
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
            "h-1.5 flex-1 rounded-full transition-colors duration-200",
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
 * Progressive-disclosure Priority Explainability Card.
 * Enforces strict max-2-badges-at-rest discipline, no "Menunggu" fallback pill,
 * collapsible K·B·D·T rubric + structured 5-part AI technical commentary, and optional Blind-First masking.
 */
export function PriorityExplainCard({
  report,
  school,
  rank,
  footer,
  defaultExpandedRubric = false,
  blindAiPreview = false,
}: PriorityExplainCardProps) {
  const { weights } = useScopeStore();
  const [showRubric, setShowRubric] = useState(defaultExpandedRubric);
  const rubricId = useId();

  const isBlindMasked = blindAiPreview && report.status === "submitted";

  const effectiveK = (report.final_k ?? report.ai_recommended_k ?? 1) as
    | 1
    | 2
    | 3
    | 4
    | 5;
  const effectiveB = (report.final_b ?? report.ai_recommended_b ?? 1) as
    | 1
    | 2
    | 3
    | 4
    | 5;
  const isFinal = report.final_k !== null;
  const totalWait = calculateTotalWaitingMonths(
    report.existing_wait_months,
    report.created_at
  );
  const explanation = generateRankExplainability(report, school, rank);

  const isSuspectedEmergency =
    report.status === "submitted" && report.ai_recommended_b === 5;
  const isRemote3t =
    Boolean(school?.is_remote_3t) || report.verification_tier === "korwil_3t";
  const hasOfficialRank =
    typeof rank === "number" && Number.isFinite(rank) && rank > 0;

  // Badge #2 priority hierarchy: Fast-Track > Suspected Emergency > 3T > Manual Review
  const secondaryBadgeKind:
    | "fast_track"
    | "suspected"
    | "remote_3t"
    | "manual_review"
    | null = report.is_safety_fast_track
    ? "fast_track"
    : isSuspectedEmergency
      ? "suspected"
      : isRemote3t
        ? "remote_3t"
        : report.ai_needs_manual_review
          ? "manual_review"
          : null;

  const contributionSegments = useMemo<PartitionSegment[]>(() => {
    const kPart = weights.w_damage * effectiveK;
    const bPart = weights.w_safety * effectiveB;
    const dPart = weights.w_students * report.score_d;
    const tPart = weights.w_waiting * report.score_t;
    const total = Math.max(0.01, kPart + bPart + dPart + tPart);

    return [
      {
        id: "k",
        label: `Kerusakan (K=${effectiveK})`,
        shortLabel: "K",
        valuePct: Math.round((kPart / total) * 100),
        colorClass: "bg-[#134e4a]",
      },
      {
        id: "b",
        label: `Keselamatan (B=${effectiveB})`,
        shortLabel: "B",
        valuePct: Math.round((bPart / total) * 100),
        colorClass: "bg-[#9f1d22]",
      },
      {
        id: "d",
        label: `Siswa (D=${report.score_d})`,
        shortLabel: "D",
        valuePct: Math.round((dPart / total) * 100),
        colorClass: "bg-[#3b428a]",
      },
      {
        id: "t",
        label: `Tunggu (T=${report.score_t})`,
        shortLabel: "T",
        valuePct: Math.round((tPart / total) * 100),
        colorClass: "bg-[#a16207]",
      },
    ];
  }, [weights, effectiveK, effectiveB, report.score_d, report.score_t]);

  const hasAiCommentary = Boolean(report.ai_hazard_summary) && !isBlindMasked;

  return (
    <article
      className={cn(
        "overflow-hidden rounded-xl border bg-white transition-colors",
        report.is_safety_fast_track
          ? "border-[#e6baba] border-l-4 border-l-[#b42318] bg-[#fdfaf9]/35"
          : "border-[#e2dfd6]"
      )}
    >
      <div className="space-y-3.5 p-4 sm:p-5">
        {/* 1. Header Row: Optional Official Rank + School Identity (Max 2 Badges) + Spring Score */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div
            className={cn(
              "flex min-w-0 items-start",
              hasOfficialRank && "gap-3"
            )}
          >
            {hasOfficialRank && (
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
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-base font-bold leading-snug tracking-[-0.015em] text-[#1a1c19]">
                  {school?.name ?? "Sekolah Tidak Diketahui"}
                </h3>

                {/* Badge 1: Primary Status */}
                <StatusBadge status={report.status} />

                {/* Badge 2: Highest-Priority Operational Signal Only */}
                {secondaryBadgeKind === "fast_track" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#fdf2f2] px-2 py-0.5 text-[11px] font-semibold text-[#9f1d22] ring-1 ring-[#efcaca]">
                    <ShieldAlert className="h-3 w-3" />
                    Darurat B = 5
                  </span>
                )}
                {secondaryBadgeKind === "suspected" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#fef8ec] px-2 py-0.5 text-[11px] font-semibold text-[#8f510d] ring-1 ring-[#eed39d]">
                    <AlertTriangle className="h-3 w-3" />
                    {isBlindMasked ? "Prioritas Survei" : "Dugaan Darurat"}
                  </span>
                )}
                {secondaryBadgeKind === "remote_3t" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#f2f3fb] px-2 py-0.5 text-[11px] font-semibold text-[#3b428a] ring-1 ring-[#cfd3ee]">
                    <Compass className="h-3 w-3" />
                    Wilayah 3T
                  </span>
                )}
                {secondaryBadgeKind === "manual_review" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#fef8ec] px-2 py-0.5 text-[11px] font-semibold text-[#8f510d] ring-1 ring-[#eed39d]">
                    <UserCheck className="h-3 w-3" />
                    Telaah Manual
                  </span>
                )}
              </div>

              {/* Hairline Metadata Sub-line */}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#646964]">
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
                <span>·</span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 font-medium tabular-nums",
                    report.location_verified
                      ? "text-[#1b603b]"
                      : "text-[#8f510d]"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      report.location_verified
                        ? "bg-[#1b603b]"
                        : "bg-[#8f510d]"
                    )}
                  />
                  {report.location_verified
                    ? `Lokasi sesuai (${formatDistance(report.distance_from_school_m)})`
                    : `Luar radius 500 m (${formatDistance(report.distance_from_school_m)})`}
                </span>

                {isRemote3t && secondaryBadgeKind !== "remote_3t" && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#3b428a]">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[#3b428a]"
                      />
                      {report.verification_tier === "korwil_3t"
                        ? "Jalur Korwil 3T"
                        : "Wilayah 3T"}
                    </span>
                  </>
                )}

                {report.ai_needs_manual_review &&
                  secondaryBadgeKind !== "manual_review" && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#8f510d]">
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-[#8f510d]"
                        />
                        Telaah Manual
                        {!isBlindMasked && report.ai_confidence !== null && (
                          <span className="font-mono tabular-nums opacity-80">
                            ({Math.round(report.ai_confidence * 100)}%)
                          </span>
                        )}
                      </span>
                    </>
                  )}
              </div>
            </div>
          </div>

          <div className="ml-auto shrink-0 text-right">
            {isBlindMasked ? (
              <>
                <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#737873]">
                  <EyeOff className="h-3 w-3" />
                  Blind-First
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#535853]">
                  Belum Dinilai
                </div>
              </>
            ) : (
              <>
                <div className="text-[11px] font-medium text-[#737873]">
                  {report.status === "submitted"
                    ? "Estimasi Awal"
                    : "Skor Prioritas"}
                </div>
                <div
                  className={cn(
                    "font-mono text-2xl font-bold leading-tight tracking-[-0.02em]",
                    report.is_safety_fast_track
                      ? "text-[#9f1d22]"
                      : "text-[#1a1c19]"
                  )}
                >
                  <SpringNumber value={report.priority_score} decimals={2} />
                  <span className="font-sans text-xs font-normal text-[#737873]">
                    {" "}
                    / 5,00
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 2. Plain-Language Deterministic Explainability Sentence */}
        <p className="border-l-2 border-[#134e4a] pl-3 text-xs leading-relaxed text-[#343834]">
          {isBlindMasked
            ? `Laporan ${CATEGORY_LABELS[report.category].toLowerCase()} pada ${school?.name ?? "sekolah"} berdampak pada ${report.affected_students} siswa (tunggu ${totalWait} bulan). Estimasi K dan B dari AI disembunyikan sementara (mode Blind-First) sampai petugas menilai foto bukti secara mandiri.`
            : explanation}
        </p>

        {/* 3. Compact Contribution Strip + Progressive Disclosure Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#efede6] pt-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            {isBlindMasked ? (
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-[#535853]">
                <span>K:–</span>
                <span className="text-[#cfc9bc]">·</span>
                <span>B:–</span>
                <span className="text-[#cfc9bc]">·</span>
                <span className="text-[#1a1c19]">D:{report.score_d}</span>
                <span className="text-[#cfc9bc]">·</span>
                <span className="text-[#1a1c19]">T:{report.score_t}</span>
                <span className="ml-1 rounded bg-[#f1efe8] px-1.5 py-0.5 text-[10px] font-semibold text-[#535853]">
                  Blind-First
                </span>
              </div>
            ) : (
              <>
                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-[#1a1c19]">
                  <span>K:{effectiveK}</span>
                  <span className="text-[#cfc9bc]">·</span>
                  <span
                    className={effectiveB === 5 ? "text-[#9f1d22]" : undefined}
                  >
                    B:{effectiveB}
                  </span>
                  <span className="text-[#cfc9bc]">·</span>
                  <span>D:{report.score_d}</span>
                  <span className="text-[#cfc9bc]">·</span>
                  <span>T:{report.score_t}</span>
                  <span
                    className={cn(
                      "ml-1 rounded px-1.5 py-0.5 text-[10px] font-semibold",
                      isFinal
                        ? "bg-[#f1efe8] text-[#535853]"
                        : "bg-[#fef8ec] text-[#8f510d]"
                    )}
                  >
                    {isFinal ? "Final" : "Est."}
                  </span>
                </div>

                <div className="w-28 sm:w-36">
                  <PartitionBar
                    segments={contributionSegments}
                    size="xs"
                    showLegend={false}
                    interactiveTooltip={false}
                  />
                </div>
              </>
            )}
          </div>

          {!isBlindMasked && (
            <button
              type="button"
              aria-expanded={showRubric}
              aria-controls={rubricId}
              onClick={() => setShowRubric((v) => !v)}
              className="scope-press inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] px-2.5 py-1 text-xs font-semibold text-[#535853] hover:border-[#cfc9bc] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
            >
              <span>
                {showRubric
                  ? "Tutup Rincian & Telaah"
                  : hasAiCommentary
                    ? "Rincian Rubrik & Telaah AI"
                    : "Rincian Rubrik K·B·D·T"}
              </span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 transition-transform duration-200",
                  showRubric && "rotate-180"
                )}
              />
            </button>
          )}
        </div>

        {/* 4. Collapsible 4-Parameter Rubric Grid + 5-Part Structured AI Commentary */}
        {!isBlindMasked && (
          <CollapsibleDisclosure open={showRubric} id={rubricId}>
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 divide-y divide-[#efede6] rounded-lg border border-[#efede6] bg-[#faf9f5]/75 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
                <div className="p-3">
                  <div className="flex items-center justify-between text-[11px] text-[#646964]">
                    <span className="font-medium">Kerusakan (K)</span>
                    <span className="font-mono text-[10px] font-semibold text-[#535853]">
                      {isFinal ? "Final" : "Est."}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#1a1c19]">
                    {effectiveK}
                    <span className="text-xs font-normal text-[#737873]">
                      /5
                    </span>
                  </div>
                  <ScoreMeter value={effectiveK} />
                  <p className="mt-1.5 text-[11px] leading-snug text-[#646964]">
                    {K_SCALE_LABELS[effectiveK]}
                  </p>
                </div>

                <div className="p-3">
                  <div className="flex items-center justify-between text-[11px] text-[#646964]">
                    <span className="font-medium">Keselamatan (B)</span>
                    <span className="font-mono text-[10px] font-semibold text-[#535853]">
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
                    <span className="text-xs font-normal text-[#737873]">
                      /5
                    </span>
                  </div>
                  <ScoreMeter value={effectiveB} urgent={effectiveB === 5} />
                  <p className="mt-1.5 text-[11px] leading-snug text-[#646964]">
                    {B_SCALE_LABELS[effectiveB]}
                  </p>
                </div>

                <div className="p-3">
                  <div className="flex items-center justify-between text-[11px] text-[#646964]">
                    <span className="font-medium">Siswa Terdampak (D)</span>
                    <span className="font-mono text-[10px] tabular-nums text-[#535853]">
                      {report.affected_students} anak
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#1a1c19]">
                    {report.score_d}
                    <span className="text-xs font-normal text-[#737873]">
                      /5
                    </span>
                  </div>
                  <ScoreMeter value={report.score_d} />
                  <p className="mt-1.5 text-[11px] leading-snug text-[#646964]">
                    Pengguna ruang/fasilitas terdampak langsung (anti-bias
                    rombel).
                  </p>
                </div>

                <div className="p-3">
                  <div className="flex items-center justify-between text-[11px] text-[#646964]">
                    <span className="font-medium">Lama Tunggu (T)</span>
                    <span className="font-mono text-[10px] tabular-nums text-[#535853]">
                      {totalWait} bln
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#1a1c19]">
                    {report.score_t}
                    <span className="text-xs font-normal text-[#737873]">
                      /5
                    </span>
                  </div>
                  <ScoreMeter value={report.score_t} />
                  <p className="mt-1.5 text-[11px] leading-snug text-[#646964]">
                    Akumulasi tunggu awal ({report.existing_wait_months} bln) +
                    masa antrean sistem.
                  </p>
                </div>
              </div>

              {/* Structured 5-Part Indonesian AI Technical Commentary */}
              {hasAiCommentary && (
                <AiAnalysisPanel report={report} hideScoreChips={true} />
              )}
            </div>
          </CollapsibleDisclosure>
        )}
      </div>

      {footer && (
        <div className="border-t border-[#efede6] bg-[#faf9f5] px-4 py-2.5 sm:px-5">
          {footer}
        </div>
      )}
    </article>
  );
}
