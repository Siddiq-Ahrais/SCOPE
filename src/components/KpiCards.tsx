"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldAlert,
} from "lucide-react";
import {
  PairedComparisonBar,
  SpringNumber,
} from "@/components/ui/CivicPrimitives";
import type { KpiSummary } from "@/lib/types";
import { clampNumber, cn } from "@/lib/utils";

interface KpiCardsProps {
  kpi: KpiSummary;
  className?: string;
}

/**
 * Deterministic PRD v2.0 pilot KPIs with SpringNumber counters and PairedComparisonBar
 * visualizing Regular vs 3T Korwil verification speed.
 */
export function KpiCards({ kpi, className }: KpiCardsProps) {
  const agreementPct = clampNumber(kpi.ai_officer_agreement_rate ?? 0, 0, 100);
  const completenessPct = clampNumber(kpi.completeness_rate, 0, 100);

  return (
    <section
      aria-label="Ringkasan Indikator Kinerja Verifikasi"
      className={cn("grid gap-3.5 sm:grid-cols-3", className)}
    >
      {/* KPI 1: Verification Lead Time (Reguler vs 3T via PairedComparisonBar) */}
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

          <div className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-[28px]">
            <SpringNumber
              value={kpi.avg_lead_time_hours}
              decimals={1}
              suffix=" jam"
              fallback="Belum tersedia"
            />
          </div>
        </div>

        <PairedComparisonBar
          primaryLabel="Sekolah Reguler"
          primaryValue={kpi.avg_lead_time_normal_hours}
          primaryColorClass="bg-[#535853]"
          secondaryLabel="Wilayah 3T (Korwil)"
          secondaryValue={kpi.avg_lead_time_3t_hours}
          secondaryColorClass="bg-[#3b428a]"
          unit=" jam"
          decimals={1}
          className="mt-4 border-t border-[#efede6] pt-3"
        />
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

          <div className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-[28px]">
            <SpringNumber
              value={kpi.ai_officer_agreement_rate}
              decimals={0}
              suffix="%"
              fallback="Belum tersedia"
            />
          </div>
        </div>

        <div className="mt-4 space-y-2 border-t border-[#efede6] pt-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f1efe8]">
            <div
              style={{
                width: `${agreementPct}%`,
                transition: "width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              className="h-full rounded-full bg-[#134e4a]"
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
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1b603b]">
                <span className="h-2 w-2 rounded-full bg-[#1b603b]" />
                Terpantau
              </span>
            )}
          </div>

          <div className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-[28px]">
            <SpringNumber value={kpi.completeness_rate} decimals={0} suffix="%" />
          </div>
        </div>

        <div className="mt-4 space-y-2 border-t border-[#efede6] pt-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f1efe8]">
            <div
              style={{
                width: `${completenessPct}%`,
                transition: "width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              className="h-full rounded-full bg-[#1b603b]"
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
