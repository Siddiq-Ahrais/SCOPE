"use client";

import React from "react";
import { CheckCircle2, Clock, FileCheck2, ShieldAlert } from "lucide-react";
import type { KpiSummary } from "@/lib/types";
import { formatScoreId } from "@/lib/utils";

interface KpiCardsProps {
  kpi: KpiSummary;
}

export function KpiCards({ kpi }: KpiCardsProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Verification Lead Time
          </span>
          <Clock className="h-4 w-4 text-blue-600" />
        </div>
        <div className="mt-2 text-2xl font-extrabold text-slate-900">
          {kpi.avg_lead_time_hours !== null
            ? `${formatScoreId(kpi.avg_lead_time_hours, 1)} jam`
            : "Belum ada data"}
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Normal:{" "}
          <span className="font-semibold">
            {kpi.avg_lead_time_normal_hours !== null
              ? `${formatScoreId(kpi.avg_lead_time_normal_hours, 1)} j`
              : "-"}
          </span>{" "}
          • Jalur 3T (Korwil):{" "}
          <span className="font-semibold text-purple-700">
            {kpi.avg_lead_time_3t_hours !== null
              ? `${formatScoreId(kpi.avg_lead_time_3t_hours, 1)} j`
              : "-"}
          </span>
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            AI–Officer Agreement Rate
          </span>
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        </div>
        <div className="mt-2 text-2xl font-extrabold text-slate-900">
          {kpi.ai_officer_agreement_rate !== null
            ? `${kpi.ai_officer_agreement_rate}%`
            : "Belum ada data"}
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Aturan deterministik{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">
            |final_k - ai_k| ≤ 1
          </code>{" "}
          ({kpi.ai_agreed_count}/{kpi.verified_with_ai_count} terverifikasi)
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Report Completeness &amp; Darurat
          </span>
          <FileCheck2 className="h-4 w-4 text-indigo-600" />
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-2xl font-extrabold text-slate-900">
            {kpi.completeness_rate}%
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
            <ShieldAlert className="h-3.5 w-3.5" />
            {kpi.fast_track_count} Darurat
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          {kpi.verified_count}/{kpi.total_reports} laporan terverifikasi resmi
        </p>
      </div>
    </div>
  );
}
