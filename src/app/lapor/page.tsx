"use client";

import React from "react";
import { Building2, Clock } from "lucide-react";
import { ReportForm } from "@/components/ReportForm";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { formatDateTimeId, formatScoreId } from "@/lib/utils";

export default function LaporPage() {
  const { reports, schools } = useScopeStore();
  const schoolMap = new Map(schools.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
          <Building2 className="h-3.5 w-3.5" />
          Peran: Kepala Sekolah
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
          Portal Pelaporan Kerusakan Sarpras SD Negeri
        </h1>
        <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
          Unggah Foto #1 Wide Shot bangunan/papan nama dan Foto #2–#5 detail
          kerusakan. Pastikan wajah siswa telah disensor sebelum mengirim.
        </p>
      </div>

      <ReportForm />

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Clock className="h-4 w-4 text-slate-500" />
          Daftar Laporan Terbaru ({reports.length})
        </h2>
        <div className="divide-y divide-slate-100">
          {reports.slice(0, 6).map((r) => {
            const sch = schoolMap.get(r.school_id);
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-slate-900">
                      {r.report_code}
                    </span>
                    <span className="font-semibold text-slate-800">
                      {sch?.name ?? "-"}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                      {CATEGORY_LABELS[r.category]}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Dikirim {formatDateTimeId(r.created_at)} •{" "}
                    {r.photos_json.length} foto • {r.affected_students} siswa
                    terdampak
                  </div>
                </div>
                <div className="text-right">
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-800">
                    {STATUS_LABELS[r.status]}
                  </span>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Skor: {formatScoreId(r.priority_score)}/5,00
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
