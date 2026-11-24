"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardCheck,
  Compass,
  FilePlus2,
  Globe,
  ShieldAlert,
} from "lucide-react";
import { KpiCards } from "@/components/KpiCards";
import { StatusBadge } from "@/components/ui/CivicPrimitives";
import { CATEGORY_LABELS, sortVerifiedReports } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { cn, formatScoreId } from "@/lib/utils";

export default function HomePage() {
  const { reports, schools, weights, kpi, setRole, dataSource } =
    useScopeStore();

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
  const wDamagePct = Math.round(weights.w_damage * 100);
  const wSafetyPct = Math.round(weights.w_safety * 100);
  const wStudentsPct = Math.round(weights.w_students * 100);
  const wWaitingPct = Math.round(weights.w_waiting * 100);
  const physicalSafetyPct = wDamagePct + wSafetyPct;

  return (
    <div className="space-y-10">
      {/* Band 1: Asymmetric Editorial Hero + Live Situation Ledger (@isaiahbjork + @sean0205) */}
      <section className="grid gap-7 border-b border-[#e2dfd6] pb-9 lg:grid-cols-12 lg:items-start lg:gap-8">
        <div className="space-y-5 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-md border border-[#b6d8d2] bg-[#eaf4f2] px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.07em] text-[#134e4a]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#134e4a]" />
            Kabupaten Cianjur · Pelengkap Data Dapodik
          </div>

          <h1 className="text-3xl font-bold leading-[1.16] tracking-[-0.025em] text-[#1a1c19] sm:text-[38px]">
            Perbaikan sekolah dasar dimulai dari laporan yang jujur dan terbuka.
          </h1>

          <p className="max-w-2xl text-[15px] leading-relaxed text-[#535853]">
            SCOPE membantu kepala sekolah melaporkan kerusakan mendadak di luar
            siklus semesteran Dapodik, memudahkan Dinas Pendidikan dan Korwil 3T
            memverifikasi kondisi di lapangan tanpa bias ukuran sekolah, serta
            membuka urutan prioritas anggaran agar dapat diawasi warga.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/lapor"
              onClick={() => setRole("kepala_sekolah")}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#134e4a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0e3b38]"
            >
              Laporkan Kerusakan
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/publik"
              onClick={() => setRole("publik")}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#cfc9bc] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
            >
              Lihat Papan Publik
            </Link>
            <Link
              href="/dinas"
              onClick={() => setRole("admin_dinas")}
              className="inline-flex min-h-11 items-center gap-1.5 px-2 text-xs font-semibold text-[#134e4a] hover:underline"
            >
              Buka Dasbor Dinas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Live Situation Ledger (Statistics Card 10 Anatomy) */}
        <aside className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#efede6] bg-[#faf9f5] px-5 py-3.5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#535853]">
              Ringkasan Kondisi Saat Ini
            </h2>
            <span className="rounded bg-[#f1efe8] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#535853]">
              Skala 1,00–5,00
            </span>
          </div>

          <dl className="divide-y divide-[#efede6] text-sm">
            <div className="flex items-baseline justify-between gap-4 px-5 py-3.5">
              <div>
                <dt className="font-medium text-[#535853]">
                  Sekolah Terdaftar
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-xs text-[#737873]">
                  <span className="inline-flex items-center gap-1 rounded bg-[#f2f3fb] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#3b428a] ring-1 ring-[#cfd3ee]">
                    <Compass className="h-2.5 w-2.5" />
                    {remote3tCount} wilayah 3T
                  </span>
                  <span>jalur Korwil</span>
                </dd>
              </div>
              <dd className="font-mono text-lg font-bold tabular-nums text-[#1a1c19]">
                {schools.length}{" "}
                <span className="font-sans text-xs font-medium text-[#646964]">
                  SDN
                </span>
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-4 px-5 py-3.5">
              <div>
                <dt className="font-medium text-[#535853]">Laporan Masuk</dt>
                <dd className="mt-0.5 text-xs tabular-nums text-[#737873]">
                  {kpi.verified_count} terverifikasi · {pendingCount} menunggu
                </dd>
              </div>
              <dd className="font-mono text-lg font-bold tabular-nums text-[#1a1c19]">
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
                  Risiko jiwa (B = 5) ditempatkan di puncak antrean
                </dd>
              </div>
              <dd className="font-mono text-lg font-bold tabular-nums text-[#9f1d22]">
                {kpi.fast_track_count}{" "}
                <span className="font-sans text-xs font-medium">kasus</span>
              </dd>
            </div>

            <div className="space-y-2 px-5 py-3.5">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <dt className="font-medium text-[#535853]">
                    Bobot Aktif (K/B/D/T)
                  </dt>
                  <dd className="mt-0.5 text-xs tabular-nums text-[#737873]">
                    Fisik &amp; keselamatan K+B = {physicalSafetyPct}% (min.
                    60%)
                  </dd>
                </div>
                <dd className="font-mono text-sm font-bold tabular-nums text-[#1a1c19]">
                  {wDamagePct}/{wSafetyPct}/{wStudentsPct}/{wWaitingPct}
                </dd>
              </div>
              <div
                aria-hidden="true"
                className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#f1efe8]"
              >
                <span
                  style={{ width: `${wDamagePct}%` }}
                  className="bg-[#134e4a]"
                />
                <span
                  style={{ width: `${wSafetyPct}%` }}
                  className="bg-[#9f1d22]"
                />
                <span
                  style={{ width: `${wStudentsPct}%` }}
                  className="bg-[#3b428a]"
                />
                <span
                  style={{ width: `${wWaitingPct}%` }}
                  className="bg-[#a16207]"
                />
              </div>
            </div>
          </dl>
        </aside>
      </section>

      {/* Band 2: Pilot Evaluation Accountability Strip */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold tracking-[-0.015em] text-[#1a1c19]">
            Indikator Kinerja &amp; Keadilan Verifikasi
          </h2>
          <p className="text-xs text-[#646964]">
            Memantau kecepatan tindak lanjut sekolah reguler maupun 3T,
            keselarasan telaah awal terhadap keputusan petugas, dan kelengkapan
            bukti.
          </p>
        </div>
        <KpiCards kpi={kpi} />
      </section>

      {/* Band 3: Live Top 3 Verified Priority Snapshot */}
      {topVerified.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold tracking-[-0.015em] text-[#1a1c19]">
                Antrean Prioritas Teratas Saat Ini
              </h2>
              <p className="text-xs text-[#646964]">
                Diurutkan secara deterministik dari laporan yang telah
                diverifikasi petugas Dinas atau Korwil 3T.
              </p>
            </div>
            <Link
              href="/publik"
              onClick={() => setRole("publik")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#134e4a] hover:underline"
            >
              Buka papan transparansi lengkap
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
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums",
                          report.is_safety_fast_track
                            ? "bg-[#9f1d22] text-white"
                            : "bg-[#f1efe8] text-[#1a1c19]"
                        )}
                      >
                        #{index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#1a1c19]">
                            {school?.name ?? "Sekolah"}
                          </span>
                          <StatusBadge status={report.status} />
                          {report.is_safety_fast_track && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#fdf2f2] px-2 py-0.5 text-[11px] font-semibold text-[#9f1d22] ring-1 ring-[#efcaca]">
                              <ShieldAlert className="h-3 w-3" />
                              Darurat B = 5
                            </span>
                          )}
                          {school?.is_remote_3t && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#f2f3fb] px-2 py-0.5 text-[11px] font-semibold text-[#3b428a] ring-1 ring-[#cfd3ee]">
                              <Compass className="h-3 w-3" />
                              3T
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#646964]">
                          <span className="font-mono text-[#535853]">
                            {report.report_code}
                          </span>
                          <span>·</span>
                          <span>{school?.district}</span>
                          <span>·</span>
                          <span>{CATEGORY_LABELS[report.category]}</span>
                        </div>
                      </div>
                    </div>

                    <div className="ml-auto text-right">
                      <div className="font-mono text-base font-bold tabular-nums text-[#1a1c19]">
                        {formatScoreId(report.priority_score)}
                        <span className="font-sans text-xs font-normal text-[#737873]">
                          {" "}
                          / 5,00
                        </span>
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[#737873]">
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

      {/* Band 4: Three Role Workspaces */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold tracking-[-0.015em] text-[#1a1c19]">
            Masuk Sesuai Peran
          </h2>
          <p className="text-xs text-[#646964]">
            Pilih ruang kerja untuk melaporkan kerusakan sekolah, memverifikasi
            temuan lapangan, atau mengaudit urutan perbaikan secara terbuka.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Link
            href="/lapor"
            onClick={() => setRole("kepala_sekolah")}
            className="group flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-5 transition-colors hover:border-[#134e4a]"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737873]">
                  01 · Kepala Sekolah
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                  <FilePlus2 className="h-4 w-4" />
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#1a1c19]">
                Portal Pelaporan Sekolah
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#535853]">
                Kirim laporan kerusakan atap, sanitasi, atau kelistrikan dari
                ponsel dengan 1–5 foto terkompresi ≤ 200 KB, kuas sensor wajah
                siswa, dan toleransi sinyal 3T di luar 500 m.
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
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737873]">
                  02 · Dinas Pendidikan &amp; Korwil 3T
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                  <ClipboardCheck className="h-4 w-4" />
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#1a1c19]">
                Dasbor Verifikasi &amp; Prioritas
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#535853]">
                Tinjau bukti foto dan daftar periksa tanpa bias estimasi awal,
                tetapkan nilai K dan B secara mandiri, atur bobot dengan batas
                kewajaran, dan kelola 5 tahap perbaikan.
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
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737873]">
                  03 · Orang Tua &amp; Masyarakat
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                  <Globe className="h-4 w-4" />
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#1a1c19]">
                Papan Transparansi Publik
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#535853]">
                Pantau urutan resmi sekolah yang telah terverifikasi terpisah
                dari laporan baru masuk, lengkap dengan penjelasan peringkat,
                foto terbuka bebas wajah siswa, dan bukti selesai.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-[#efede6] pt-3 text-xs font-semibold text-[#134e4a]">
              <span>Pantau antrean publik</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        </div>
      </section>

      {/* Band 5: Honest Data Source Footnote */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e2dfd6] bg-[#faf9f5] px-4 py-3 text-xs text-[#535853]">
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              dataSource === "api" ? "bg-[#1b603b]" : "bg-[#8f510d]"
            )}
          />
          {dataSource === "api" ? (
            <span>
              <strong className="text-[#1a1c19]">
                Terhubung ke server data SCOPE:
              </strong>{" "}
              seluruh laporan, verifikasi petugas, foto bukti, dan log audit
              bobot tersinkronisasi melalui layanan API.
            </span>
          ) : (
            <span>
              <strong className="text-[#1a1c19]">
                Mode simulasi lokal aktif:
              </strong>{" "}
              menjalankan data contoh SD Negeri Kabupaten Cianjur di peramban.
              Seluruh rumus prioritas, cek Haversine 500 m, kuas sensor wajah,
              dan batas bobot berjalan penuh.
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
