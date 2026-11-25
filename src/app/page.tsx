"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardCheck,
  Compass,
  FilePlus2,
  Globe,
  LogIn,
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

const COMPARISON_ROWS = [
  {
    dimension: "Fokus & Unit Analisis",
    manual: "Ad-hoc tak terstruktur di chat atau berkas kertas",
    dapodik: "Basis data pokok nasional & usulan DAK tahunan",
    aduan: "Tiket keluhan layanan umum warga (jalan, lampu, izin)",
    scope:
      "Triase mendadak & buku besar prioritas perbaikan sarpras SD Negeri (pelengkap Dapodik)",
  },
  {
    dimension: "Validasi Bukti Visual & Privasi",
    manual: "Foto bebas tanpa standar ukuran atau sensor wajah",
    dapodik: "Input persentase manual oleh operator; jeda semesteran",
    aduan: "Klasifikasi teks / foto tiket umum tanpa rubrik bangunan",
    scope:
      "Dual-Gate VLM (tolak manusia/non-sarpras + pra-triase Permen PUPR 22/2018), kuas sensor wajah 3 lapis & cek foto selesai",
  },
  {
    dimension: "Transparansi Urutan Prioritas",
    manual: "Nihil — tertahan tertutup di meja birokrasi",
    dapodik: "Kotak hitam bagi orang tua & sekolah pembanding",
    aduan: "Status tiket individu, bukan antrean prioritas anggaran lintas SD",
    scope:
      "Papan peringkat terbuka lengkap rincian K·B·D·T, bobot aktif, & log audit perubahan bobot",
  },
  {
    dimension: "Perlindungan Sekolah Kecil / 3T",
    manual: "Sangat lemah (kalah akses lobi dan jarak geografis)",
    dapodik: "Rentan pola 'sekolah langganan' vs sekolah pinggiran",
    aduan: "Bias volume laporan wilayah padat penduduk & internet cepat",
    scope:
      "Kunci matematis K + B ≥ 60%, jalur verifikasi Korwil 3T, & toleransi GPS > 500 m ramah sinyal lemah",
  },
  {
    dimension: "Mitigasi Bias & Manipulasi",
    manual: "Tidak ada jejak audit",
    dapodik: "Verifikasi berjenjang tertutup",
    aduan: "Human-in-the-loop tiket standar",
    scope:
      "Blind-First anti-anchoring, tab Terverifikasi vs Menunggu, slider Sebelum–Sesudah, & sanggahan warga",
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
    session,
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

  const simulation = useMemo(() => {
    const dRemote = mapStudentsToScoreD(25);
    const dUrban = mapStudentsToScoreD(28);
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
      {/* Band 1: Asymmetric Editorial Hero (Public Budget Queue Transparency) + Live Situation Ledger */}
      <section className="grid gap-7 border-b border-[#e2dfd6] pb-9 lg:grid-cols-12 lg:items-start lg:gap-8">
        <div className="space-y-5 lg:col-span-7">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
            <span className="h-2 w-2 rounded-full bg-[#134e4a]" />
            <span>
              Buku Besar Transparansi Sarpras SD Negeri · Pelengkap Dapodik
            </span>
          </div>

          <h1 className="text-3xl font-bold leading-[1.15] tracking-[-0.025em] text-[#1a1c19] sm:text-[38px]">
            Bukan sekadar lapor kerusakan — buka antrean anggaran SD Negeri agar
            adil sampai pelosok 3T.
          </h1>

          <p className="max-w-2xl text-[15px] leading-relaxed text-[#535853]">
            Ketika ratusan SD melapor via surat atau pesan singkat ke satu meja
            anggaran yang terbatas, sekolah kecil di wilayah 3T paling sering
            kalah dalam kotak hitam prioritas. SCOPE mengubah bukti lapangan
            Kepala Sekolah dan verifikasi Dinas/Korwil 3T menjadi urutan
            prioritas objektif <strong className="text-[#1a1c19]">K·B·D·T</strong>{" "}
            yang terbuka diawasi orang tua dan masyarakat.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/lapor"
              onClick={() => {
                if (!session.authenticated) setRole("kepala_sekolah");
              }}
              className="scope-press inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#134e4a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0e3b38]"
            >
              Lapor Kerusakan (Kepala Sekolah)
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/publik"
              className="scope-press inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#cfc9bc] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
            >
              Pantau Papan Publik (Tanpa Login)
            </Link>
            <Link
              href="/login"
              className="scope-press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#134e4a] hover:bg-[#eaf4f2]/70"
            >
              <LogIn className="h-3.5 w-3.5" />
              Portal Masuk Berperan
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
                          <StatusBadge status={report.status} />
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
                        <SpringNumber
                          value={report.priority_score}
                          decimals={2}
                        />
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

      {/* Band 4: Asymmetric Anti-Bias Simulator + 3 Explicit User Categories (Kepala Sekolah as Main User) */}
      <section className="space-y-3.5">
        <div>
          <h2 className="text-base font-bold tracking-[-0.015em] text-[#1a1c19]">
            Simulasi Keadilan 3T &amp; 3 Kategori Pengguna SCOPE
          </h2>
          <p className="text-xs text-[#646964]">
            Uji bagaimana kunci bobot K + B ≥ 60% melindungi sekolah kecil di
            wilayah 3T, dan kenali pembagian tegas peran pengguna SCOPE.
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
                  <div className="text-[11px] text-[#737873]">
                    Skor Prioritas
                  </div>
                  <div
                    className={cn(
                      "font-mono text-2xl font-bold leading-tight tracking-[-0.02em]",
                      simulation.active.tone === "teal"
                        ? "text-[#134e4a]"
                        : "text-[#535853]"
                    )}
                  >
                    <SpringNumber
                      value={simulation.active.score}
                      decimals={2}
                    />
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
                className="inline-flex items-center gap-1 font-semibold text-[#134e4a] hover:underline"
              >
                Uji bobot di Dasbor
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Right Stacked 3 Explicit User Categories (5 cols) — Primary Emphasis on Kepala Sekolah */}
          <div className="flex flex-col justify-between gap-3 lg:col-span-5">
            {/* Category 1: MAIN USER — Kepala Sekolah */}
            <Link
              href="/lapor"
              onClick={() => {
                if (!session.authenticated) setRole("kepala_sekolah");
              }}
              className="scope-press group flex flex-1 flex-col justify-between rounded-xl border border-[#b6d8d2] border-l-4 border-l-[#134e4a] bg-[#eaf4f2]/35 p-4 transition-colors hover:border-[#134e4a] hover:bg-[#eaf4f2]/60"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="rounded bg-[#134e4a] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      PENGGUNA UTAMA
                    </span>
                    <span className="text-[#134e4a]">
                      Terikat NPSN Sekolah
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-[#1a1c19]">
                    Kepala Sekolah / Operator SD Negeri
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#454a45]">
                    Pengusul resmi bukti kerusakan dari lapangan: 1–5 foto ≤ 200
                    KB, kuas sensor wajah lokal, dan toleransi sinyal desa &gt;
                    500 m.
                  </p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#134e4a] text-white">
                  <FilePlus2 className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#b6d8d2]/70 pt-2.5 text-xs font-semibold text-[#134e4a]">
                <span>Masuk &amp; lapor kerusakan (/lapor)</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
              </div>
            </Link>

            {/* Category 2: Governance — Korwil 3T & Admin Dinas */}
            <Link
              href="/dinas"
              className="scope-press group flex flex-1 flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 transition-colors hover:border-[#134e4a]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#646964]">
                    <span className="font-mono text-[#3b428a]">02</span>
                    <span>Tata Kelola &amp; Verifikasi</span>
                    {pendingCount > 0 && (
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-[#8f510d]">
                        · {pendingCount} menunggu
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
                    Korwil 3T &amp; Admin Dinas Pendidikan
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    Korwil 3T verifikasi lapangan Lapis 1; Admin Dinas kelola
                    penilaian Blind-First, 5 tahap perbaikan, dan bobot rumus.
                  </p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f2f3fb] text-[#3b428a]">
                  <ClipboardCheck className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#efede6] pt-2.5 text-xs font-semibold text-[#134e4a]">
                <span>Buka dasbor verifikasi (/dinas)</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
              </div>
            </Link>

            {/* Category 3: Open Public Access — No Login */}
            <Link
              href="/publik"
              className="scope-press group flex flex-1 flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 transition-colors hover:border-[#134e4a]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#646964]">
                    <span className="font-mono text-[#1b603b]">03</span>
                    <span>Akses Terbuka · Tanpa Login</span>
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
                    Orang Tua, Komite Sekolah &amp; Masyarakat
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    Audit urutan resmi, log perubahan bobot, perbandingan foto
                    sebelum–sesudah, ekspor data Musrenbang, dan sanggahan
                    warga.
                  </p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#edf7f1] text-[#1b603b]">
                  <Globe className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#efede6] pt-2.5 text-xs font-semibold text-[#134e4a]">
                <span>Buka papan transparansi (/publik)</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Band 5: Answering "Why WA / Letters Alone Are Not Enough" + Government Comparison Matrix (Task 9) */}
      <section className="space-y-4">
        <div>
          <div className="text-xs font-semibold text-[#134e4a]">
            Posisi Strategis &amp; Nilai Tambah Tata Kelola
          </div>
          <h2 className="mt-1 text-base font-bold tracking-[-0.015em] text-[#1a1c19] sm:text-lg">
            Mengapa Lapor Langsung via WA atau Surat ke Dinas Saja Tidak Cukup?
          </h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#535853]">
            Masalah sarpras SD di daerah bukan karena sekolah tidak tahu cara
            mengirim pesan ke Dinas, melainkan karena keputusan alokasi setelah
            ratusan laporan masuk berlangsung di ruang tertutup.
          </p>
        </div>

        <div className="grid divide-y divide-[#efede6] overflow-hidden rounded-xl border border-[#e2dfd6] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-4 sm:p-5">
            <div className="font-mono text-[11px] font-bold text-[#134e4a]">
              01 · KOTAK HITAM ANGGARAN
            </div>
            <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
              Dari Antrean Tertutup ke Papan Skor Terbuka
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#535853]">
              Saat 200 SD melapor sementara pagu hanya cukup untuk 20 SD,
              laporan via surat/WA rawan mengendap. Papan skor terbuka{" "}
              <span className="font-mono">K·B·D·T</span> memastikan sekolah
              pelosok 3T dinilai setara tanpa mengandalkan akses lobi.
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <div className="font-mono text-[11px] font-bold text-[#134e4a]">
              02 · PERISAI OBJEKTIF
            </div>
            <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
              Melindungi Dinas &amp; Sekolah dari Tekanan Titipan
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#535853]">
              Rumus deterministik dengan kunci{" "}
              <span className="font-mono">K + B ≥ 60%</span> dan log audit bobot
              terbuka menjawab pertanyaan DPRD, Komite, dan warga secara lugas:
              mengapa SD A diprioritaskan lebih dulu dibanding SD B.
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <div className="font-mono text-[11px] font-bold text-[#134e4a]">
              03 · AUDIT SOSIAL AKTIF
            </div>
            <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
              Warga Menguji Bukti Sebelum vs Sesudah
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#535853]">
              Orang tua dan Komite Sekolah tidak lagi menjadi penonton buta:
              mereka dapat mengunduh ringkasan antrean untuk Musrenbang dan
              mengajukan sanggahan jika foto penyelesaian tidak sesuai fakta.
            </p>
          </div>
        </div>

        {/* Comparison Table: WA/Surat vs Dapodik-KRISNA vs SP4N-LAPOR!/JAKI vs SCOPE */}
        <div className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efede6] bg-[#faf9f5] px-4 py-3 sm:px-5">
            <h3 className="text-xs font-bold text-[#1a1c19]">
              Perbandingan SCOPE vs Kanal Pelaporan &amp; Sistem Pemerintah yang
              Sudah Ada
            </h3>
            <span className="text-[11px] text-[#646964]">
              SCOPE melengkapi Dapodik, bukan menggantikannya
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#e2dfd6] bg-[#faf9f5] text-[11px] font-semibold text-[#535853]">
                  <th className="w-[18%] px-4 py-3">Dimensi</th>
                  <th className="w-[19%] px-4 py-3">WA / Surat Fisik</th>
                  <th className="w-[20%] px-4 py-3">
                    Dapodik → KRISNA DAK Fisik
                  </th>
                  <th className="w-[19%] px-4 py-3">SP4N-LAPOR! &amp; JAKI</th>
                  <th className="w-[24%] bg-[#eaf4f2]/75 px-4 py-3 text-[#134e4a]">
                    SCOPE (Pelengkap Akuntabilitas)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efede6] align-top">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.dimension}>
                    <td className="px-4 py-3 font-semibold text-[#1a1c19]">
                      {row.dimension}
                    </td>
                    <td className="px-4 py-3 leading-relaxed text-[#646964]">
                      {row.manual}
                    </td>
                    <td className="px-4 py-3 leading-relaxed text-[#646964]">
                      {row.dapodik}
                    </td>
                    <td className="px-4 py-3 leading-relaxed text-[#646964]">
                      {row.aduan}
                    </td>
                    <td className="bg-[#eaf4f2]/35 px-4 py-3 font-medium leading-relaxed text-[#1a1c19]">
                      {row.scope}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Band 6: Honest Data Source Footnote + About Team Link */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2dfd6] bg-[#faf9f5] px-4 py-3 text-xs text-[#535853]">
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
              seluruh laporan, verifikasi petugas, penyaringan Dual-Gate VLM,
              dan log audit bobot tersinkronisasi melalui layanan API.
            </span>
          ) : (
            <span>
              <strong className="text-[#1a1c19]">
                Mode simulasi lokal aktif:
              </strong>{" "}
              menjalankan data contoh SD Negeri Kabupaten Cianjur di peramban
              (rumus prioritas, Haversine 500 m, Blind-First, kuas sensor wajah,
              dan batas bobot berjalan penuh).
            </span>
          )}
        </div>
        <Link
          href="/tentang"
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#134e4a] hover:underline"
        >
          Tentang SCOPE &amp; Tim H50C7NOV
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    </div>
  );
}
