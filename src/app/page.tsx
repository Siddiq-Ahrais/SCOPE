"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, ShieldAlert } from "lucide-react";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  computeKpiSummary,
  sortVerifiedReports,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { cn, formatScoreId } from "@/lib/utils";

export default function HomePage() {
  const { reports, schools, weights, setRole, dataSource } = useScopeStore();

  const kpi = useMemo(
    () => computeKpiSummary(reports, schools),
    [reports, schools]
  );
  const schoolMap = useMemo(
    () => new Map(schools.map((s) => [s.id, s])),
    [schools]
  );
  const topVerified = useMemo(
    () => sortVerifiedReports(reports).slice(0, 3),
    [reports]
  );

  const pendingCount = reports.filter((r) => r.status === "submitted").length;
  const remote3tCount = schools.filter((s) => s.is_remote_3t).length;
  const physicalSafetyPct = Math.round(
    (weights.w_damage + weights.w_safety) * 100
  );

  return (
    <div className="space-y-10">
      {/* Editorial Hero + Live Situation Ledger */}
      <section className="grid gap-6 border-b border-[#e2dfd6] pb-9 lg:grid-cols-12 lg:items-start lg:gap-8">
        <div className="space-y-5 lg:col-span-7">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#134e4a]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#134e4a]" />
            Kabupaten Cianjur · Pelengkap Data Dapodik
          </div>

          <h1 className="text-3xl font-bold leading-[1.16] tracking-[-0.025em] text-[#1a1c19] sm:text-[38px]">
            Perbaikan sekolah dasar dimulai dari laporan yang jujur dan terbuka.
          </h1>

          <p className="max-w-2xl text-[15px] leading-relaxed text-[#535853]">
            SCOPE membantu kepala sekolah melaporkan kerusakan mendadak di luar
            siklus semesteran Dapodik, memudahkan Dinas Pendidikan dan Korwil 3T
            memverifikasi kondisi di lapangan, serta membuka urutan prioritas
            anggaran agar dapat dipantau masyarakat.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/lapor"
              onClick={() => setRole("kepala_sekolah")}
              className="inline-flex items-center gap-2 rounded-lg bg-[#134e4a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0e3b38]"
            >
              Laporkan Kerusakan
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/publik"
              onClick={() => setRole("publik")}
              className="inline-flex items-center gap-2 rounded-lg border border-[#cfc9bc] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
            >
              Lihat Papan Publik
            </Link>
          </div>
        </div>

        {/* Live Situation Ledger */}
        <aside className="rounded-xl border border-[#e2dfd6] bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#efede6] px-5 py-3.5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#535853]">
              Ringkasan Kondisi Saat Ini
            </h2>
            <span className="text-[11px] font-medium text-[#737873]">
              Skala 1,00–5,00
            </span>
          </div>

          <dl className="divide-y divide-[#efede6] text-sm">
            <div className="flex items-baseline justify-between gap-4 px-5 py-3.5">
              <div>
                <dt className="font-medium text-[#535853]">
                  Sekolah Terdaftar
                </dt>
                <dd className="mt-0.5 text-xs text-[#737873]">
                  {remote3tCount} sekolah berada di wilayah 3T
                </dd>
              </div>
              <dd className="tabular-nums text-lg font-bold text-[#1a1c19]">
                {schools.length}{" "}
                <span className="text-xs font-medium text-[#646964]">SDN</span>
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-4 px-5 py-3.5">
              <div>
                <dt className="font-medium text-[#535853]">Laporan Masuk</dt>
                <dd className="mt-0.5 text-xs text-[#737873]">
                  {kpi.verified_count} terverifikasi · {pendingCount} menunggu
                </dd>
              </div>
              <dd className="tabular-nums text-lg font-bold text-[#1a1c19]">
                {kpi.total_reports}
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-4 bg-[#fdf8f8] px-5 py-3.5">
              <div>
                <dt className="flex items-center gap-1.5 font-semibold text-[#9f1d22]">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Darurat Keselamatan
                </dt>
                <dd className="mt-0.5 text-xs text-[#8f3b3e]">
                  Risiko jiwa (B=5) ditempatkan di puncak antrean
                </dd>
              </div>
              <dd className="tabular-nums text-lg font-bold text-[#9f1d22]">
                {kpi.fast_track_count}{" "}
                <span className="text-xs font-medium">kasus</span>
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-4 px-5 py-3.5">
              <div>
                <dt className="font-medium text-[#535853]">
                  Bobot Aktif (K/B/D/T)
                </dt>
                <dd className="mt-0.5 text-xs text-[#737873]">
                  Kerusakan &amp; keselamatan {physicalSafetyPct}% (min. 60%)
                </dd>
              </div>
              <dd className="font-mono tabular-nums text-sm font-bold text-[#1a1c19]">
                {Math.round(weights.w_damage * 100)}/
                {Math.round(weights.w_safety * 100)}/
                {Math.round(weights.w_students * 100)}/
                {Math.round(weights.w_waiting * 100)}
              </dd>
            </div>
          </dl>
        </aside>
      </section>

      {/* Live Top Priority Snapshot */}
      {topVerified.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold tracking-[-0.015em] text-[#1a1c19]">
                Antrean Prioritas Teratas Saat Ini
              </h2>
              <p className="text-xs text-[#646964]">
                Diurutkan secara objektif dari laporan yang telah diverifikasi
                petugas Dinas atau Korwil.
              </p>
            </div>
            <Link
              href="/publik"
              onClick={() => setRole("publik")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#134e4a] hover:underline"
            >
              Buka papan lengkap
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white">
            <div className="divide-y divide-[#efede6]">
              {topVerified.map((report, index) => {
                const school = schoolMap.get(report.school_id);
                return (
                  <div
                    key={report.id}
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5",
                      report.is_safety_fast_track &&
                        "border-l-4 border-l-[#b42318] bg-[#fdfaf9]"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums",
                          report.is_safety_fast_track
                            ? "bg-[#9f1d22] text-white"
                            : "bg-[#f1efe8] text-[#1a1c19]"
                        )}
                      >
                        #{index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-[#1a1c19]">
                            {school?.name ?? "Sekolah"}
                          </span>
                          {report.is_safety_fast_track && (
                            <span className="text-[11px] font-semibold text-[#9f1d22]">
                              · Darurat Keselamatan
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#646964]">
                          <span>{school?.district}</span>
                          <span>·</span>
                          <span>{CATEGORY_LABELS[report.category]}</span>
                          <span>·</span>
                          <span>{STATUS_LABELS[report.status]}</span>
                        </div>
                      </div>
                    </div>

                    <div className="ml-auto text-right">
                      <div className="tabular-nums text-base font-bold text-[#1a1c19]">
                        {formatScoreId(report.priority_score)}
                        <span className="text-xs font-normal text-[#737873]">
                          {" "}
                          / 5,00
                        </span>
                      </div>
                      <div className="text-[11px] text-[#737873]">
                        {report.affected_students} siswa terdampak
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Three Clear Workspaces */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold tracking-[-0.015em] text-[#1a1c19]">
            Masuk Sesuai Peran
          </h2>
          <p className="text-xs text-[#646964]">
            Pilih ruang kerja untuk melaporkan kerusakan, melakukan verifikasi
            lapangan, atau memantau transparansi perbaikan.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Link
            href="/lapor"
            onClick={() => setRole("kepala_sekolah")}
            className="group flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-5 transition-colors hover:border-[#134e4a]"
          >
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737873]">
                01 · Kepala Sekolah
              </div>
              <h3 className="mt-2 text-base font-bold text-[#1a1c19]">
                Portal Pelaporan Sekolah
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#535853]">
                Laporkan kerusakan atap, sanitasi, atau listrik dari ponsel
                dengan 1–5 foto, kuas sensor wajah siswa, kompresi otomatis, dan
                titik lokasi sekolah.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-[#efede6] pt-3 text-xs font-semibold text-[#134e4a]">
              <span>Buka formulir laporan</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>

          <Link
            href="/dinas"
            onClick={() => setRole("admin_dinas")}
            className="group flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-5 transition-colors hover:border-[#134e4a]"
          >
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737873]">
                02 · Dinas Pendidikan &amp; Korwil 3T
              </div>
              <h3 className="mt-2 text-base font-bold text-[#1a1c19]">
                Dasbor Verifikasi &amp; Prioritas
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#535853]">
                Periksa bukti foto dan temuan awal, tetapkan nilai kerusakan dan
                keselamatan secara mandiri, atur bobot dengan batas kewajaran,
                dan perbarui tahap perbaikan.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-[#efede6] pt-3 text-xs font-semibold text-[#134e4a]">
              <span>Buka dasbor verifikasi</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>

          <Link
            href="/publik"
            onClick={() => setRole("publik")}
            className="group flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-5 transition-colors hover:border-[#134e4a]"
          >
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737873]">
                03 · Orang Tua &amp; Masyarakat
              </div>
              <h3 className="mt-2 text-base font-bold text-[#1a1c19]">
                Papan Transparansi Publik
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#535853]">
                Lihat urutan prioritas sekolah yang sudah terverifikasi terpisah
                dari laporan baru masuk, lengkap dengan alasan peringkat, bukti
                foto, dan jejak lima tahap perbaikan.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-[#efede6] pt-3 text-xs font-semibold text-[#134e4a]">
              <span>Pantau antrean publik</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        </div>
      </section>

      {/* Honest Data Source Footnote */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] px-4 py-3 text-xs text-[#535853]">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              dataSource === "api" ? "bg-[#1b603b]" : "bg-[#b0731e]"
            )}
          />
          {dataSource === "api" ? (
            <span>
              <strong>Terhubung ke server data:</strong> laporan, hasil
              verifikasi, dan riwayat bobot disinkronkan melalui layanan API
              SCOPE.
            </span>
          ) : (
            <span>
              <strong>Mode simulasi lokal aktif:</strong> menggunakan data
              contoh SD Negeri Kabupaten Cianjur di peramban. Seluruh rubrik
              skor, cek jarak GPS 500 m, sensor foto, dan validasi bobot
              berjalan penuh.
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
