"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  Clock,
  Lock,
  LogIn,
  School as SchoolIcon,
  ShieldCheck,
  Zap,
} from "lucide-react";
import {
  ReportForm,
  type ReportFormProgress,
} from "@/components/ReportForm";
import {
  CivicAlert,
  SpringNumber,
  StatusBadge,
} from "@/components/ui/CivicPrimitives";
import { CATEGORY_LABELS } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { cn, formatDateTimeId } from "@/lib/utils";

type StepState = "complete" | "current" | "upcoming" | "error";

interface StepItem {
  num: string;
  anchor: string;
  shortLabel: string;
  state: StepState;
}

export default function LaporPage() {
  const { reports, schools, schoolMap, session, loginSession } =
    useScopeStore();

  const [progress, setProgress] = useState<ReportFormProgress>({
    step1SchoolReady: true,
    step2DetailsReady: false,
    step3PhotosReady: false,
    step3HasPrivacyError: false,
    step4GpsCaptured: false,
    isSubmitted: false,
  });

  const demoPrincipalSchool = useMemo(
    () => schools.find((s) => s.is_remote_3t) ?? schools[0],
    [schools]
  );

  const boundSchool =
    session.authenticated &&
    session.role === "kepala_sekolah" &&
    session.schoolId
      ? schoolMap.get(session.schoolId)
      : undefined;

  const handleQuickDemoLogin = () => {
    if (!demoPrincipalSchool) return;
    loginSession({
      role: "kepala_sekolah",
      schoolId: demoPrincipalSchool.id,
      displayName: `Kepala Sekolah ${demoPrincipalSchool.name}`,
      isDemoSession: true,
    });
  };

  const steps = useMemo<StepItem[]>(() => {
    const s1Done = progress.isSubmitted || progress.step1SchoolReady;
    const s2Done = progress.isSubmitted || progress.step2DetailsReady;
    const s3Error = progress.step3HasPrivacyError;
    const s3Done = progress.isSubmitted || progress.step3PhotosReady;
    const s4Done =
      progress.isSubmitted ||
      (s1Done && s2Done && s3Done && progress.step4GpsCaptured);

    const resolveState = (
      done: boolean,
      prevDone: boolean,
      hasError = false
    ): StepState => {
      if (hasError) return "error";
      if (done) return "complete";
      if (prevDone) return "current";
      return "upcoming";
    };

    return [
      {
        num: "01",
        anchor: "#step-sekolah",
        shortLabel: "01 Identitas SD",
        state: resolveState(s1Done, true),
      },
      {
        num: "02",
        anchor: "#step-detail",
        shortLabel: "02 Detail & Dampak",
        state: resolveState(s2Done, s1Done),
      },
      {
        num: "03",
        anchor: "#step-foto",
        shortLabel: "03 Foto & Privasi",
        state: resolveState(s3Done, s1Done && s2Done, s3Error),
      },
      {
        num: "04",
        anchor: "#step-lokasi",
        shortLabel: "04 Lokasi & Kirim",
        state: resolveState(s4Done, s1Done && s2Done && s3Done),
      },
    ];
  }, [progress]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="border-b border-[#e2dfd6] pb-5">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
          <span className="rounded bg-[#eaf4f2] px-2 py-0.5 ring-1 ring-[#b6d8d2]">
            Pengguna Utama
          </span>
          <span>Portal Kepala Sekolah / Operator SD Negeri · 3T &amp; Reguler</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
          Kirim Laporan Kerusakan Sekolah
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
          Siapkan foto tampak depan sekolah dan foto titik kerusakan. Seluruh
          foto dikompresi otomatis ke target ≤ 200 KB dan dapat disensor
          langsung dari ponsel sebelum dikirim.
        </p>
      </header>

      {/* Session Awareness Bar */}
      {session.authenticated && session.role === "kepala_sekolah" && boundSchool ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b6d8d2] bg-[#eaf4f2]/65 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#134e4a] ring-1 ring-[#b6d8d2]">
              <SchoolIcon className="h-4 w-4" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2 font-semibold text-[#1a1c19]">
                <span>{session.displayName}</span>
                <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#134e4a] ring-1 ring-[#b6d8d2]">
                  <Lock className="h-2.5 w-2.5" />
                  Terkunci NPSN {boundSchool.npsn}
                </span>
              </div>
              <p className="mt-0.5 text-[#535853]">
                Identitas sekolah otomatis terikat ke{" "}
                <strong className="text-[#1a1c19]">{boundSchool.name}</strong> (
                {boundSchool.district}).
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="scope-press rounded-lg border border-[#b6d8d2] bg-white px-3 py-1.5 font-semibold text-[#134e4a] hover:bg-[#faf9f5]"
          >
            Ganti Sekolah / Akun
          </Link>
        </div>
      ) : !session.authenticated || session.role === "korwil_3t" ? (
        <CivicAlert
          variant="info"
          icon={<LogIn className="h-4 w-4" />}
          title="Masuk dengan akun Kepala Sekolah agar formulir terkunci ke NPSN sekolah Anda"
          action={
            <div className="flex flex-wrap items-center gap-2">
              {demoPrincipalSchool && (
                <button
                  type="button"
                  onClick={handleQuickDemoLogin}
                  className="scope-press inline-flex items-center gap-1.5 rounded-lg bg-[#134e4a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Demo Kepsek ({demoPrincipalSchool.name.replace(/^SD NEGERI\s+/i, "SDN ")})
                </button>
              )}
              <Link
                href="/login"
                className="scope-press rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
              >
                Pilih Sekolah di /login
              </Link>
            </div>
          }
        >
          Untuk simulasi juri, Anda tetap dapat mencoba formulir di bawah atau
          menggunakan tombol <strong>Demo Kepsek</strong> untuk menguji penguncian
          NPSN sekolah.
        </CivicAlert>
      ) : null}

      {/* Single Unified Top Horizontal 4-Segment Progress Bar Stepper */}
      <nav
        aria-label="Tahapan Pengisian Laporan"
        className="rounded-xl border border-[#e2dfd6] bg-white p-3.5 sm:p-4"
      >
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {steps.map((step) => (
            <li key={step.num}>
              <a
                href={step.anchor}
                className="group block space-y-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-[#134e4a]"
              >
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2dfd6]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-240 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      step.state === "complete"
                        ? "w-full bg-[#134e4a]"
                        : step.state === "current"
                          ? "w-1/2 bg-[#134e4a]/70"
                          : step.state === "error"
                            ? "w-full bg-[#9f1d22]"
                            : "w-0"
                    )}
                  />
                </div>
                <div className="flex items-center justify-between gap-1 text-xs">
                  <span
                    className={cn(
                      "truncate font-semibold transition-colors group-hover:text-[#134e4a]",
                      step.state === "complete"
                        ? "text-[#134e4a]"
                        : step.state === "error"
                          ? "text-[#9f1d22]"
                          : step.state === "current"
                            ? "text-[#1a1c19]"
                            : "text-[#737873]"
                    )}
                  >
                    {step.shortLabel}
                  </span>
                  {step.state === "complete" && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#1b603b]" />
                  )}
                  {step.state === "error" && (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#9f1d22]" />
                  )}
                </div>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {/* Main 2-Column Layout: Sectioned Form + Compact 3T Safeguards & Recent Feed */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <ReportForm onProgressChange={setProgress} />

        <aside className="space-y-4 lg:sticky lg:top-20">
          {/* Compact 3T Protection & Equity Checklist */}
          <section className="rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Aturan Perlindungan &amp; Keadilan 3T
            </h2>

            <ul className="mt-3.5 divide-y divide-[#efede6] text-xs">
              <li className="pb-3">
                <div className="font-semibold text-[#1a1c19]">
                  Anti-Bias Rombel
                </div>
                <p className="mt-0.5 leading-relaxed text-[#646964]">
                  Isi jumlah siswa yang memakai ruang rusak saja. Total siswa
                  dikunci Dinas dan bobot fisik + keselamatan ≥ 60%.
                </p>
              </li>
              <li className="py-3">
                <div className="font-semibold text-[#1a1c19]">
                  Gerbang Ganda Privasi &amp; Relevansi
                </div>
                <p className="mt-0.5 leading-relaxed text-[#646964]">
                  Kuas sensor lokal di perangkat, penyaringan AI server
                  penolak wajah/subjek manusia &amp; foto non-sarpras (HTTP 422),
                  serta pernyataan keabsahan Lapis 3.
                </p>
              </li>
              <li className="pt-3">
                <div className="font-semibold text-[#1a1c19]">
                  Toleransi Sinyal &gt; 500 m
                </div>
                <p className="mt-0.5 leading-relaxed text-[#646964]">
                  Laporan yang dikirim dari balai desa atau jalan raya saat
                  mencari sinyal tetap diterima dengan penanda konfirmasi
                  Korwil.
                </p>
              </li>
            </ul>
          </section>

          {/* Recent Reports Feed */}
          <section className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white">
            <div className="flex items-center justify-between border-b border-[#efede6] bg-[#faf9f5] px-4 py-3">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold text-[#535853]">
                <Clock className="h-3.5 w-3.5 text-[#737873]" />
                Laporan Terbaru
              </h2>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#737873]">
                {reports.length} total
              </span>
            </div>

            <div className="divide-y divide-[#efede6]">
              {reports.slice(0, 6).map((r) => {
                const sch = schoolMap.get(r.school_id);
                return (
                  <div key={r.id} className="space-y-1.5 px-4 py-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[#1a1c19]">
                        {sch?.name ?? "–"}
                      </span>
                      <StatusBadge
                        status={r.status}
                        variant="dot"
                        className="shrink-0 text-[11px]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#646964]">
                      <span className="font-mono tabular-nums text-[#535853]">
                        {r.report_code}
                      </span>
                      <span>·</span>
                      <span>{CATEGORY_LABELS[r.category]}</span>
                    </div>
                    <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#737873]">
                      <span className="font-mono tabular-nums">
                        {formatDateTimeId(r.created_at)}
                      </span>
                      <span className="font-mono font-semibold text-[#1a1c19]">
                        Skor <SpringNumber value={r.priority_score} decimals={2} />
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
