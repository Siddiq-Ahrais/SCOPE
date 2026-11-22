"use client";

import React from "react";
import {
  AlertTriangle,
  Compass,
  MapPin,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { formatDistance } from "@/lib/geo";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  calculateTotalWaitingMonths,
  generateRankExplainability,
} from "@/lib/scoring";
import type { Report, School } from "@/lib/types";
import { cn, formatScoreId } from "@/lib/utils";

interface PriorityExplainCardProps {
  report: Report;
  school: School | undefined;
  rank: number | null;
}

export function PriorityExplainCard({
  report,
  school,
  rank,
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

  return (
    <div
      className={cn(
        "rounded-xl border bg-white p-4 shadow-xs transition",
        report.is_safety_fast_track
          ? "border-red-300 ring-1 ring-red-100"
          : "border-slate-200"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {rank !== null ? (
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-xs font-bold",
                  report.is_safety_fast_track
                    ? "bg-red-600 text-white"
                    : "bg-slate-900 text-white"
                )}
              >
                Peringkat #{rank}
              </span>
            ) : (
              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                Belum Diverifikasi
              </span>
            )}

            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
              {report.report_code}
            </span>

            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">
              {CATEGORY_LABELS[report.category]}
            </span>

            <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700">
              Status: {STATUS_LABELS[report.status]}
            </span>
          </div>

          <h3 className="text-base font-bold text-slate-900">
            {school?.name ?? "Sekolah Tidak Diketahui"}{" "}
            <span className="text-xs font-normal text-slate-500">
              (NPSN {school?.npsn ?? "-"} • {school?.district})
            </span>
          </h3>
        </div>

        <div className="text-right">
          <div className="text-xs font-medium text-slate-500">
            Skor Prioritas
          </div>
          <div
            className={cn(
              "text-2xl font-extrabold tracking-tight",
              report.is_safety_fast_track ? "text-red-700" : "text-slate-900"
            )}
          >
            {formatScoreId(report.priority_score)}
            <span className="text-sm font-medium text-slate-400"> / 5,00</span>
          </div>
        </div>
      </div>

      {/* Lencana Status Khusus */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {report.is_safety_fast_track && (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white">
            <ShieldAlert className="h-3.5 w-3.5" />
            Darurat Keselamatan (B = 5)
          </span>
        )}
        {isSuspectedEmergency && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
            <AlertTriangle className="h-3.5 w-3.5" />
            Dugaan Darurat — Prioritas Survei
          </span>
        )}
        {school?.is_remote_3t && (
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
            <Compass className="h-3.5 w-3.5" />
            Jalur Verifikasi Berjenjang (3T)
          </span>
        )}
        {report.verification_tier === "korwil_3t" && (
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
            Verifikasi Lapis 1: Korwil 3T
          </span>
        )}
        {report.ai_needs_manual_review && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
            <Sparkles className="h-3.5 w-3.5" />
            Perlu Peninjauan Manual (Conf.{" "}
            {report.ai_confidence !== null
              ? formatScoreId(report.ai_confidence)
              : "-"}
            )
          </span>
        )}
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
            report.location_verified
              ? "bg-emerald-50 text-emerald-800"
              : "bg-orange-50 text-orange-800"
          )}
        >
          <MapPin className="h-3.5 w-3.5" />
          {report.location_verified
            ? `GPS Terverifikasi (${formatDistance(report.distance_from_school_m)})`
            : `Di Luar Radius 500 m (${formatDistance(report.distance_from_school_m)})`}
        </span>
      </div>

      {/* Breakdown 4 Parameter */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg bg-slate-50 p-2 text-xs">
          <div className="text-slate-500">K (Kerusakan)</div>
          <div className="font-bold text-slate-900">
            {effectiveK}/5{" "}
            <span className="font-normal text-slate-500">
              {report.final_k !== null ? "(Final)" : "(Est. AI)"}
            </span>
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 p-2 text-xs">
          <div className="text-slate-500">B (Keselamatan)</div>
          <div className="font-bold text-slate-900">
            {effectiveB}/5{" "}
            <span className="font-normal text-slate-500">
              {report.final_b !== null ? "(Final)" : "(Est. AI)"}
            </span>
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 p-2 text-xs">
          <div className="text-slate-500">D (Siswa Terdampak)</div>
          <div className="font-bold text-slate-900">
            {report.score_d}/5{" "}
            <span className="font-normal text-slate-500">
              ({report.affected_students} siswa)
            </span>
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 p-2 text-xs">
          <div className="text-slate-500">T (Lama Tunggu)</div>
          <div className="font-bold text-slate-900">
            {report.score_t}/5{" "}
            <span className="font-normal text-slate-500">({totalWait} bln)</span>
          </div>
        </div>
      </div>

      {/* Kalimat Penjelasan Deterministik */}
      <p className="mt-3 rounded-lg border border-blue-100 bg-blue-50/70 p-2.5 text-xs leading-relaxed text-slate-800">
        {explanation}
      </p>
    </div>
  );
}
