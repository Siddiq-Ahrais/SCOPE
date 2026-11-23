"use client";

import React from "react";
import { Clock, ShieldCheck } from "lucide-react";
import { ReportForm } from "@/components/ReportForm";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { formatDateTimeId, formatScoreId } from "@/lib/utils";

export default function LaporPage() {
  const { reports, schools } = useScopeStore();
  const schoolMap = new Map(schools.map((s) => [s.id, s]));

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <header className="border-b border-[#e2dfd6] pb-5">
        <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#134e4a]">
          Portal Kepala Sekolah
        </div>
        <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
          Kirim Laporan Kerusakan Sekolah
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
          Siapkan foto tampak depan sekolah dan foto titik kerusakan. Anda dapat
          menyamarkan wajah siswa langsung sebelum mengirim laporan.
        </p>
      </header>

      {/* Main 2-Column Layout: Form + Sticky Context Rail */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <ReportForm />

        <aside className="space-y-4 lg:sticky lg:top-20">
          {/* Short Human Checklist */}
          <div className="rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#134e4a]">
              <ShieldCheck className="h-4 w-4" />
              Panduan Singkat
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#535853]">
              <li className="flex gap-2">
                <span className="font-mono font-bold text-[#134e4a]">1.</span>
                <span>
                  Ambil <strong>Foto #1 tampak depan</strong> agar lokasi
                  sekolah mudah dikenali petugas.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono font-bold text-[#134e4a]">2.</span>
                <span>
                  Gunakan tombol <strong>Sensor Wajah</strong> bila ada siswa
                  atau guru tertangkap kamera.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono font-bold text-[#134e4a]">3.</span>
                <span>
                  Jika sinyal di sekolah sulit, laporan tetap bisa dikirim dari
                  desa terdekat.
                </span>
              </li>
            </ul>
          </div>

          {/* Recent Submissions Feed */}
          <section className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white">
            <div className="flex items-center justify-between border-b border-[#efede6] px-4 py-3">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#535853]">
                <Clock className="h-3.5 w-3.5 text-[#737873]" />
                Laporan Terbaru
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-[#737873]">
                {reports.length} total
              </span>
            </div>

            <div className="divide-y divide-[#efede6]">
              {reports.slice(0, 6).map((r) => {
                const sch = schoolMap.get(r.school_id);
                return (
                  <div key={r.id} className="space-y-1 px-4 py-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[#1a1c19]">
                        {sch?.name ?? "–"}
                      </span>
                      <span className="shrink-0 rounded bg-[#eaf4f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#134e4a]">
                        {STATUS_LABELS[r.status]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#646964]">
                      <span className="font-mono text-[#535853]">
                        {r.report_code}
                      </span>
                      <span>·</span>
                      <span>{CATEGORY_LABELS[r.category]}</span>
                    </div>
                    <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#737873]">
                      <span className="tabular-nums">
                        {formatDateTimeId(r.created_at)}
                      </span>
                      <span className="tabular-nums font-medium text-[#535853]">
                        Skor {formatScoreId(r.priority_score)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
