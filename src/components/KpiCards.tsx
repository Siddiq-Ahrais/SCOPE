"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import type { KpiSummary } from "@/lib/types";
import { formatScoreId } from "@/lib/utils";

interface KpiCardsProps {
  kpi: KpiSummary;
}

export function KpiCards({ kpi }: KpiCardsProps) {
  return (
    <section
      aria-label="Ringkasan Indikator Kinerja Verifikasi"
      className="grid divide-y divide-[#efede6] overflow-hidden rounded-xl border border-[#e2dfd6] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
    >
      <div className="p-4 sm:p-5">
        <div className="text-xs font-semibold text-[#646964]">
          Waktu Verifikasi Rata-Rata
        </div>
        <div className="mt-1.5 tabular-nums text-2xl font-bold tracking-[-0.02em] text-[#1a1c19]">
          {kpi.avg_lead_time_hours !== null
            ? `${formatScoreId(kpi.avg_lead_time_hours, 1)} jam`
            : "Belum tersedia"}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#646964]">
          <span>
            Reguler:{" "}
            <strong className="tabular-nums font-semibold text-[#1a1c19]">
              {kpi.avg_lead_time_normal_hours !== null
                ? `${formatScoreId(kpi.avg_lead_time_normal_hours, 1)} jam`
                : "–"}
            </strong>
          </span>
          <span>
            Jalur 3T:{" "}
            <strong className="tabular-nums font-semibold text-[#3b428a]">
              {kpi.avg_lead_time_3t_hours !== null
                ? `${formatScoreId(kpi.avg_lead_time_3t_hours, 1)} jam`
                : "–"}
            </strong>
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div className="text-xs font-semibold text-[#646964]">
          Keselarasan Estimasi Awal
        </div>
        <div className="mt-1.5 tabular-nums text-2xl font-bold tracking-[-0.02em] text-[#1a1c19]">
          {kpi.ai_officer_agreement_rate !== null
            ? `${kpi.ai_officer_agreement_rate}%`
            : "Belum tersedia"}
        </div>
        <p className="mt-2 text-xs text-[#646964]">
          Selisih nilai petugas maksimal 1 tingkat dari telaah awal (
          <span className="tabular-nums font-semibold text-[#1a1c19]">
            {kpi.ai_agreed_count}/{kpi.verified_with_ai_count}
          </span>{" "}
          laporan).
        </p>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#646964]">
            Kelengkapan Laporan
          </span>
          {kpi.fast_track_count > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#fdf2f2] px-2 py-0.5 text-[11px] font-semibold text-[#9f1d22] ring-1 ring-[#efcaca]">
              <ShieldAlert className="h-3 w-3" />
              {kpi.fast_track_count} Darurat
            </span>
          )}
        </div>
        <div className="mt-1.5 tabular-nums text-2xl font-bold tracking-[-0.02em] text-[#1a1c19]">
          {kpi.completeness_rate}%
        </div>
        <p className="mt-2 text-xs text-[#646964]">
          <span className="tabular-nums font-semibold text-[#1a1c19]">
            {kpi.verified_count} dari {kpi.total_reports}
          </span>{" "}
          laporan sudah diverifikasi resmi.
        </p>
      </div>
    </section>
  );
}
