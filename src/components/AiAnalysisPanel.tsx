"use client";

import React from "react";
import {
  AlertTriangle,
  Eye,
  FileSearch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { CivicAlert } from "@/components/ui/CivicPrimitives";
import {
  AI_ANALYSIS_LABELS,
  isAiQuarantined,
  parseAiAnalysisDetail,
} from "@/lib/ai-analysis";
import type { AiAnalysisDetail, Report } from "@/lib/types";
import { cn } from "@/lib/utils";

interface AiAnalysisPanelProps {
  report: Pick<
    Report,
    | "ai_status"
    | "ai_model_used"
    | "ai_severity"
    | "ai_recommended_k"
    | "ai_recommended_b"
    | "ai_confidence"
    | "ai_hazard_summary"
    | "ai_analysis_detail"
    | "ai_needs_manual_review"
  >;
  /** When true, hides numeric Est. K/B header badges (for calm public disclosure). */
  hideScoreChips?: boolean;
  className?: string;
}

const DETAIL_SECTIONS: Array<{
  key: keyof AiAnalysisDetail;
  icon: React.ReactNode;
  accentClass?: string;
}> = [
  {
    key: "visual_observation",
    icon: <Eye className="h-3.5 w-3.5 text-[#134e4a]" />,
  },
  {
    key: "k_rationale",
    icon: <FileSearch className="h-3.5 w-3.5 text-[#134e4a]" />,
  },
  {
    key: "safety_risk_b",
    icon: <ShieldAlert className="h-3.5 w-3.5 text-[#9f1d22]" />,
  },
  {
    key: "interim_mitigation",
    icon: <ShieldCheck className="h-3.5 w-3.5 text-[#1b603b]" />,
    accentClass: "border-l-2 border-l-[#1b603b] bg-[#edf7f1]/45 pl-3",
  },
  {
    key: "visual_limitations",
    icon: <AlertTriangle className="h-3.5 w-3.5 text-[#8f510d]" />,
  },
];

/**
 * Renders SCOPE's structured 5-part Indonesian AI technical assessment cleanly
 * (Observasi Visual, Rasionalisasi K Permen PUPR 22/2018, Risiko Keselamatan B,
 * Mitigasi Darurat Sementara, dan Keterbatasan Visual), with graceful fallback
 * for plain-text summaries and Dual-Gate quarantine markers.
 */
export function AiAnalysisPanel({
  report,
  hideScoreChips = false,
  className,
}: AiAnalysisPanelProps) {
  const quarantined = isAiQuarantined(report);
  const parsedDetail =
    report.ai_analysis_detail ?? parseAiAnalysisDetail(report.ai_hazard_summary);

  if (quarantined) {
    return (
      <CivicAlert
        variant="error"
        className={className}
        title="Foto Dikarantina oleh Penyaringan Dual-Gate AI"
      >
        {report.ai_hazard_summary}
      </CivicAlert>
    );
  }

  if (report.ai_status === "fallback_manual" && !parsedDetail) {
    return (
      <CivicAlert
        variant="warning"
        className={className}
        icon={<Sparkles className="h-4 w-4" />}
        title="Menunggu Penilaian Manual Petugas (Tanpa Pra-Triase VLM)"
      >
        {report.ai_hazard_summary ||
          "Pra-triase visual AI belum tersedia untuk laporan ini. Petugas Dinas/Korwil memeriksa foto bukti secara manual."}
      </CivicAlert>
    );
  }

  if (!report.ai_hazard_summary && !parsedDetail) {
    return null;
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-[#e2dfd6] bg-[#faf9f5]",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efede6] bg-white px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-[#1a1c19]">
          <Sparkles className="h-3.5 w-3.5 text-[#134e4a]" />
          <span>Telaah Teknis Visual AI (Pendukung Keputusan)</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#535853]">
          {!hideScoreChips && report.ai_severity && (
            <span>
              Indikasi: <strong className="text-[#1a1c19]">{report.ai_severity}</strong>
            </span>
          )}
          {!hideScoreChips && report.ai_recommended_k !== null && (
            <span>Est. K={report.ai_recommended_k}</span>
          )}
          {!hideScoreChips && report.ai_recommended_b !== null && (
            <span
              className={
                report.ai_recommended_b === 5
                  ? "font-semibold text-[#9f1d22]"
                  : undefined
              }
            >
              Est. B={report.ai_recommended_b}
            </span>
          )}
          {report.ai_confidence !== null && (
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                report.ai_confidence < 0.7
                  ? "bg-[#fef8ec] text-[#8f510d] ring-1 ring-[#eed39d]"
                  : "bg-[#f1efe8] text-[#535853]"
              )}
            >
              Keyakinan {Math.round(report.ai_confidence * 100)}%
            </span>
          )}
          {report.ai_model_used && (
            <span className="text-[10px] text-[#737873]">
              {report.ai_model_used}
            </span>
          )}
        </div>
      </div>

      {parsedDetail ? (
        <dl className="divide-y divide-[#efede6] text-xs">
          {DETAIL_SECTIONS.map(({ key, icon, accentClass }) => {
            const text = parsedDetail[key]?.trim();
            if (!text) return null;
            return (
              <div
                key={key}
                className={cn("px-3.5 py-2.5", accentClass)}
              >
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1a1c19]">
                  <span className="shrink-0">{icon}</span>
                  <span>{AI_ANALYSIS_LABELS[key]}</span>
                </dt>
                <dd className="mt-1 leading-relaxed text-[#454a45]">{text}</dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p className="px-3.5 py-3 text-xs leading-relaxed text-[#454a45]">
          {report.ai_hazard_summary}
        </p>
      )}
    </div>
  );
}
