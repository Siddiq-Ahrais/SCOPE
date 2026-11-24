"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldAlert,
} from "lucide-react";
import type { KpiSummary } from "@/lib/types";
import { cn, formatScoreId } from "@/lib/utils";

interface KpiCardsProps {
  kpi: KpiSummary;
  className?: string;
}

/**
 * Replicates 21st.dev Statistics Card 7 & Statistics Card 10 (@sean0205)
 * for SCOPE's 3 deterministic PRD v2.0 pilot KPIs.
 */
export function KpiCards({ kpi, className }: KpiCardsProps) {
  const agreementPct = Math.max(
    0,
    Math.min(100, kpi.ai_officer_agreement_rate ?? 0)
  );
  const completenessPct = Math.max(0, Math.min(100, kpi.completeness_rate));

  return (
    <section
      aria-label="Ringkasan Indikator Kinerja Verifikasi"
      className={cn("grid gap-3.5 sm:grid-cols-3", className)}
    >
      {/* KPI 1: Verification Lead Time (Reguler vs 3T) */}
      <article className="flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                <Clock className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-[#535853]">
                Waktu Verifikasi Rata-Rata
              </span>
            </div>
            <span className="rounded-md bg-[#f1efe8] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#646964]">
              Lead Time
            </span>
          </div>

          <div className="mt-3 tabular-nums text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-[28px]">
            {kpi.avg_lead_time_hours !== null
              ? `${formatScoreId(kpi.avg_lead_time_hours, 1)} jam`
              : "Belum tersedia"}
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-2 divide-x divide-[#efede6] rounded-lg border border-[#efede6] bg-[#faf9f5] py-2 text-xs">
          <div className="px-2.5">
            <div className="text-[11px] text-[#737873]">Jalur Reguler</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#1a1c19]">
              {kpi.avg_lead_time_normal_hours !== null
                ? `${formatScoreId(kpi.avg_lead_time_normal_hours, 1)} jam`
                : "–"}
            </div>
          </div>
          <div className="px-2.5">
            <div className="text-[11px] text-[#3b428a]">Jalur 3T (Korwil)</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#3b428a]">
              {kpi.avg_lead_time_3t_hours !== null
                ? `${formatScoreId(kpi.avg_lead_time_3t_hours, 1)} jam`
                : "–"}
            </div>
          </div>
        </div>
      </article>

      {/* KPI 2: AI-Officer Agreement Rate (|ΔK| <= 1) */}
      <article className="flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-[#535853]">
                Keselarasan AI–Petugas
              </span>
            </div>
            <span
              title="Aturan deterministik: |final_k - ai_recommended_k| <= 1"
              className="rounded-md bg-[#f1efe8] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#1a1c19] ring-1 ring-[#e2dfd6]"
            >
              |ΔK| ≤ 1
            </span>
          </div>

          <div className="mt-3 tabular-nums text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-[28px]">
            {kpi.ai_officer_agreement_rate !== null
              ? `${kpi.ai_officer_agreement_rate}%`
              : "Belum tersedia"}
          </div>
        </div>

        <div className="mt-3.5 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f1efe8]">
            <div
              style={{ width: `${agreementPct}%` }}
              className="h-full rounded-full bg-[#134e4a] transition-all duration-200"
            />
          </div>
          <p className="text-xs text-[#646964]">
            <strong className="font-mono font-semibold tabular-nums text-[#1a1c19]">
              {kpi.ai_agreed_count}/{kpi.verified_with_ai_count}
            </strong>{" "}
            laporan terverifikasi selaras dengan telaah awal.
          </p>
        </div>
      </article>

      {/* KPI 3: Report Completeness & Active Fast-Track */}
      <article className="flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#edf7f1] text-[#1b603b]">
                <FileCheck2 className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-[#535853]">
                Kelengkapan Laporan
              </span>
            </div>
            {kpi.fast_track_count > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#fdf2f2] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#9f1d22] ring-1 ring-[#efcaca]">
                <ShieldAlert className="h-3 w-3" />
                {kpi.fast_track_count} Darurat
              </span>
            ) : (
              <span className="rounded-md bg-[#edf7f1] px-2 py-0.5 text-[10px] font-semibold text-[#1b603b] ring-1 ring-[#b8dfc6]">
                Terpantau
              </span>
            )}
          </div>

          <div className="mt-3 tabular-nums text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-[28px]">
            {kpi.completeness_rate}%
          </div>
        </div>

        <div className="mt-3.5 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f1efe8]">
            <div
              style={{ width: `${completenessPct}%` }}
              className="h-full rounded-full bg-[#1b603b] transition-all duration-200"
            />
          </div>
          <p className="text-xs text-[#646964]">
            <strong className="font-mono font-semibold tabular-nums text-[#1a1c19]">
              {kpi.verified_count} dari {kpi.total_reports}
            </strong>{" "}
            laporan telah diverifikasi resmi.
          </p>
        </div>
      </article>
    </section>
  );
}
