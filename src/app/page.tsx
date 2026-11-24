"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardCheck,
  Compass,
  FilePlus2,
  Globe,
  Scale,
  ShieldAlert,
} from "lucide-react";
import { KpiCards } from "@/components/KpiCards";
import {
  PartitionBar,
  SegmentedTabs,
  SpringNumber,
  StatusBadge,
  type PartitionSegment,
  type SegmentedTabOption,
} from "@/components/ui/CivicPrimitives";
import {
  CATEGORY_LABELS,
  calculatePriorityScore,
  mapStudentsToScoreD,
  sortVerifiedReports,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { cn } from "@/lib/utils";

type EquityScenario = "terpencil_3t" | "kota_besar";

const SCENARIO_TABS: SegmentedTabOption<EquityScenario>[] = [
  {
    value: "terpencil_3t",
    label: "SD 3T Terpencil · Rusak Berat",
    mobileLabel: "SD 3T (42 siswa)",
  },
  {
    value: "kota_besar",
    label: "SD Kota Besar · Rusak Ringan",
    mobileLabel: "SD Kota (400 siswa)",
  },
];

export default function HomePage() {
  const {
    reports,
    schools,
    schoolMap,
    pendingCount,
    weights,
    kpi,
    setRole,
    dataSource,
  } = useScopeStore();

  const [scenario, setScenario] = useState<EquityScenario>("terpencil_3t");

  const topVerified = useMemo(
    () => sortVerifiedReports(reports).slice(0, 3),
    [reports]
  );

  const remote3tCount = useMemo(
    () => schools.filter((s) => s.is_remote_3t).length,
    [schools]
  );

  const wDamagePct = Math.round(weights.w_damage * 100);
  const wSafetyPct = Math.round(weights.w_safety * 100);
  const wStudentsPct = Math.round(weights.w_students * 100);
  const wWaitingPct = Math.round(weights.w_waiting * 100);
  const physicalSafetyPct = wDamagePct + wSafetyPct;

  const weightSegments = useMemo<PartitionSegment[]>(
    () => [
      {
        id: "k",
        label: "Kerusakan (K)",
        shortLabel: "K",
        valuePct: wDamagePct,
        colorClass: "bg-[#134e4a]",
      },
      {
        id: "b",
        label: "Keselamatan (B)",
        shortLabel: "B",
        valuePct: wSafetyPct,
        colorClass: "bg-[#9f1d22]",
      },
      {
        id: "d",
        label: "Siswa (D)",
        shortLabel: "D",
        valuePct: wStudentsPct,
        colorClass: "bg-[#3b428a]",
      },
      {
        id: "t",
        label: "Tunggu (T)",
        shortLabel: "T",
        valuePct: wWaitingPct,
        colorClass: "bg-[#a16207]",
      },
    ],
    [wDamagePct, wSafetyPct, wStudentsPct, wWaitingPct]
  );

  // Live anti-bias simulation using active district weights
  const simulation = useMemo(() => {
    const dRemote = mapStudentsToScoreD(25); // 1 -> <30 siswa terdampak langsung
    const dUrban = mapStudentsToScoreD(28); // 1 -> ruang UKS 28 siswa (bukan total 400 siswa)
    const remoteScore = calculatePriorityScore(5, 4, dRemote, 1, weights);
    const urbanScore = calculatePriorityScore(1, 1, dUrban, 1, weights);

    const active =
      scenario === "terpencil_3t"
        ? {
            schoolName: "SD NEGERI BUDIASIH",
            meta: "Kec. Naringgul · 42 siswa terdaftar · Wilayah 3T",
            caseDesc:
              "Atap ruang kelas 4 melendut dan rawan roboh — 25 siswa terdampak langsung.",
            k: 5,
            b: 4,
            d: dRemote,
            t: 1,
            score: remoteScore,
            tone: "teal" as const,
          }
        : {
            schoolName: "SD NEGERI KOTA BESAR (CONTOH)",
            meta: "Kec. Cianjur · 400 siswa terdaftar · Sekolah Reguler",
            caseDesc:
              "Kerusakan ringan pada 1 ruang UKS — 28 siswa pengguna langsung (bukan seluruh 400 siswa).",
            k: 1,
            b: 1,
            d: dUrban,
            t: 1,
            score: urbanScore,
            tone: "neutral" as const,
          };

    const kPart = weights.w_damage * active.k;
    const bPart = weights.w_safety * active.b;
    const dPart = weights.w_students * active.d;
    const tPart = weights.w_waiting * active.t;
    const total = Math.max(0.01, kPart + bPart + dPart + tPart);

    const segments: PartitionSegment[] = [
      {
        id: "sim-k",
        label: `Kerusakan (K=${active.k})`,
        shortLabel: `K=${active.k}`,
        valuePct: Math.round((kPart / total) * 100),
        colorClass: "bg-[#134e4a]",
      },
      {
        id: "sim-b",
        label: `Keselamatan (B=${active.b})`,
        shortLabel: `B=${active.b}`,
        valuePct: Math.round((bPart / total) * 100),
        colorClass: "bg-[#9f1d22]",
      },
      {
        id: "sim-d",
        label: `Siswa (D=${active.d})`,
        shortLabel: `D=${active.d}`,
        valuePct: Math.round((dPart / total) * 100),
        colorClass: "bg-[#3b428a]",
      },
      {
        id: "sim-t",
        label: `Tunggu (T=${active.t})`,
        shortLabel: `T=${active.t}`,
        valuePct: Math.round((tPart / total) * 100),
        colorClass: "bg-[#a16207]",
      },
    ];

    return {
      active,
      remoteScore,
      urbanScore,
      delta: Number((remoteScore - urbanScore).toFixed(2)),
      segments,
    };
  }, [scenario, weights]);

  return (
    <div className="space-y-10">
      {/* Band 1: Asymmetric Editorial Hero + Live Situation Ledger */}
      <section className="grid gap-7 border-b border-[#e2dfd6] pb-9 lg:grid-cols-12 lg:items-start lg:gap-8">
        <div className="space-y-5 lg:col-span-7">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
            <span className="h-2 w-2 rounded-full bg-[#134e4a]" />
            <span>Kabupaten Cianjur · Pelengkap Data Dapodik</span>
          </div>

          <h1 className="text-3xl font-bold leading-[1.15] tracking-[-0.025em] text-[#1a1c19] sm:text-[38px]">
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
              className="scope-press inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#134e4a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0e3b38]"
            >
              Laporkan Kerusakan
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/publik"
              onClick={() => setRole("publik")}
              className="scope-press inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#cfc9bc] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
            >
              Lihat Papan Publik
            </Link>
            <Link
              href="/dinas"
              onClick={() => setRole("admin_dinas")}
              className="scope-press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#134e4a] hover:bg-[#eaf4f2]/70"
            >
              Buka Dasbor Dinas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Live Situation Ledger */}
        <aside className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#efede6] bg-[#faf9f5] px-5 py-3.5">
            <h2 className="text-xs font-semibold text-[#535853]">
              Ringkasan Kondisi Saat Ini
            </h2>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-[#646964]">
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
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#3b428a]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#3b428a]" />
                    <span className="font-mono tabular-nums">
                      {remote3tCount} wilayah 3T
                    </span>
                  </span>
                  <span>· jalur Korwil</span>
                </dd>
              </div>
              <dd className="font-mono text-lg font-bold text-[#1a1c19]">
                <SpringNumber value={schools.length} decimals={0} />{" "}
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
              <dd className="font-mono text-lg font-bold text-[#1a1c19]">
                <SpringNumber value={kpi.total_reports} decimals={0} />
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
              <dd className="font-mono text-lg font-bold text-[#9f1d22]">
                <SpringNumber value={kpi.fast_track_count} decimals={0} />{" "}
                <span className="font-sans text-xs font-medium">kasus</span>
              </dd>
            </div>

            <div className="space-y-2.5 px-5 py-3.5">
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
              <PartitionBar
                segments={weightSegments}
                thresholdPct={60}
                size="xs"
                showLegend={false}
                interactiveTooltip={true}
              />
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

      {/* Band 3: Live Top 3 Verified Priority Snapshot (Strict Max 2 Badges) */}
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
                const showFastTrackBadge = report.is_safety_fast_track;
                const show3tBadge =
                  !showFastTrackBadge && Boolean(school?.is_remote_3t);
                const show3tInline =
                  showFastTrackBadge && Boolean(school?.is_remote_3t);

                return (
                  <div
                    key={report.id}
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#faf9f5]/80 sm:px-5",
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
                          {/* Badge 1: Status */}
                          <StatusBadge status={report.status} />
                          {/* Badge 2: At most 1 high-priority signal */}
                          {showFastTrackBadge && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#fdf2f2] px-2 py-0.5 text-[11px] font-semibold text-[#9f1d22] ring-1 ring-[#efcaca]">
                              <ShieldAlert className="h-3 w-3" />
                              Darurat B = 5
                            </span>
                          )}
                          {show3tBadge && (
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
                          {show3tInline && (
                            <>
                              <span>·</span>
                              <span className="font-medium text-[#3b428a]">
                                Wilayah 3T
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="ml-auto text-right">
                      <div className="font-mono text-base font-bold text-[#1a1c19]">
                        <SpringNumber value={report.priority_score} decimals={2} />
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

      {/* Band 4: Asymmetric Interactive Civic Bento Grid (Magic UI pattern) */}
      <section className="space-y-3.5">
        <div>
          <h2 className="text-base font-bold tracking-[-0.015em] text-[#1a1c19]">
            Simulasi Keadilan Prioritas &amp; Ruang Kerja
          </h2>
          <p className="text-xs text-[#646964]">
            Uji bagaimana kunci bobot K + B ≥ 60% melindungi sekolah kecil di
            wilayah 3T, lalu masuk langsung ke ruang kerja sesuai peran.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left Asymmetric Feature Card (7 cols): Live Anti-Bias Priority Simulator */}
          <div className="flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-5 sm:p-6 lg:col-span-7">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
                    <Scale className="h-4 w-4" />
                    <span>Simulasi Anti-Bias Ukuran Sekolah</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#646964]">
                    Bandingkan skor langsung antara SD kota besar rusak ringan
                    melawan SD 3T kecil dengan kerusakan struktural berat.
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-[11px] text-[#737873]">Skor Prioritas</div>
                  <div
                    className={cn(
                      "font-mono text-2xl font-bold leading-tight tracking-[-0.02em]",
                      simulation.active.tone === "teal"
                        ? "text-[#134e4a]"
                        : "text-[#535853]"
                    )}
                  >
                    <SpringNumber value={simulation.active.score} decimals={2} />
                    <span className="font-sans text-xs font-normal text-[#737873]">
                      {" "}
                      / 5,00
                    </span>
                  </div>
                </div>
              </div>

              <SegmentedTabs<EquityScenario>
                ariaLabel="Pilih skenario perbandingan keadilan sekolah"
                size="compact"
                options={SCENARIO_TABS}
                value={scenario}
                onChange={setScenario}
                className="grid w-full grid-cols-2"
              />

              {/* Active Scenario Ledger Detail */}
              <div className="space-y-3 border-t border-[#efede6] pt-3.5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#1a1c19]">
                      {simulation.active.schoolName}
                    </h3>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-[#535853]">
                      K:{simulation.active.k} · B:{simulation.active.b} · D:
                      {simulation.active.d} · T:{simulation.active.t}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#646964]">
                    {simulation.active.meta}
                  </p>
                  <p className="mt-2 border-l-2 border-[#134e4a] pl-3 text-xs leading-relaxed text-[#343834]">
                    {simulation.active.caseDesc}
                  </p>
                </div>

                <PartitionBar
                  segments={simulation.segments}
                  thresholdPct={60}
                  thresholdLabel={`K+B ${physicalSafetyPct}%`}
                  size="sm"
                  showLegend={true}
                  interactiveTooltip={true}
                />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#efede6] pt-3.5 text-xs">
              <span className="text-[#535853]">
                Dengan bobot aktif ({wDamagePct}/{wSafetyPct}/{wStudentsPct}/
                {wWaitingPct}), SD 3T kecil unggul{" "}
                <strong className="font-mono font-bold text-[#134e4a]">
                  +
                  <SpringNumber value={simulation.delta} decimals={2} /> poin
                </strong>
                .
              </span>
              <Link
                href="/dinas"
                onClick={() => setRole("admin_dinas")}
                className="inline-flex items-center gap-1 font-semibold text-[#134e4a] hover:underline"
              >
                Uji bobot di Dasbor
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Right Stacked Role Workspaces (5 cols) */}
          <div className="flex flex-col justify-between gap-3 lg:col-span-5">
            <Link
              href="/lapor"
              onClick={() => setRole("kepala_sekolah")}
              className="scope-press group flex flex-1 flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 transition-colors hover:border-[#134e4a]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-[#646964]">
                    <span className="font-mono text-[#134e4a]">01</span>
                    <span>Portal Kepala Sekolah</span>
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
                    Lapor Kerusakan dari Lapangan
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    1–5 foto terkompresi ≤ 200 KB, kuas sensor wajah lokal, dan
                    toleransi sinyal desa &gt; 500 m.
                  </p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                  <FilePlus2 className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#efede6] pt-2.5 text-xs font-semibold text-[#134e4a]">
                <span>Buka formulir pelaporan</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
              </div>
            </Link>

            <Link
              href="/dinas"
              onClick={() => setRole("admin_dinas")}
              className="scope-press group flex flex-1 flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 transition-colors hover:border-[#134e4a]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#646964]">
                    <span className="font-mono text-[#134e4a]">02</span>
                    <span>Dinas Pendidikan &amp; Korwil 3T</span>
                    {pendingCount > 0 && (
                      <span className="rounded bg-[#fef8ec] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#8f510d] ring-1 ring-[#eed39d]">
                        {pendingCount} menunggu verifikasi
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
                    Dasbor Verifikasi &amp; Bobot Prioritas
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    Nilai K dan B tanpa anchoring bias, kelola 5 tahap
                    perbaikan, dan audit perubahan bobot.
                  </p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                  <ClipboardCheck className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#efede6] pt-2.5 text-xs font-semibold text-[#134e4a]">
                <span>Buka antrean verifikasi</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
              </div>
            </Link>

            <Link
              href="/publik"
              onClick={() => setRole("publik")}
              className="scope-press group flex flex-1 flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 transition-colors hover:border-[#134e4a]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#646964]">
                    <span className="font-mono text-[#134e4a]">03</span>
                    <span>Orang Tua &amp; Masyarakat</span>
                    <span className="font-mono text-[10px] font-semibold tabular-nums text-[#1b603b]">
                      · {kpi.verified_count} terverifikasi
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
                    Papan Transparansi &amp; Audit Sosial
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    Urutan resmi terpisah dari laporan baru, lengkap dengan
                    geser foto sebelum–sesudah perbaikan.
                  </p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                  <Globe className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#efede6] pt-2.5 text-xs font-semibold text-[#134e4a]">
                <span>Pantau antrean publik</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
              </div>
            </Link>
          </div>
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
