"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Clock,
  ShieldCheck,
} from "lucide-react";
import {
  ReportForm,
  type ReportFormProgress,
} from "@/components/ReportForm";
import {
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
  const { reports, schoolMap } = useScopeStore();

  const [progress, setProgress] = useState<ReportFormProgress>({
    step1SchoolReady: true,
    step2DetailsReady: false,
    step3PhotosReady: false,
    step3HasPrivacyError: false,
    step4GpsCaptured: false,
    isSubmitted: false,
  });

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
        <div className="text-xs font-semibold text-[#134e4a]">
          Portal Kepala Sekolah · 3T &amp; Reguler
        </div>
        <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
          Kirim Laporan Kerusakan Sekolah
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
          Siapkan foto tampak depan sekolah dan foto titik kerusakan. Seluruh
          foto dikompresi otomatis ke target ≤ 200 KB dan dapat disensor
          langsung dari ponsel sebelum dikirim.
        </p>
      </header>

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
          {/* Compact 3T Protection & Equity Checklist (No redundant 4-step duplication) */}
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
                  3 Lapis Privasi Wajah
                </div>
                <p className="mt-0.5 leading-relaxed text-[#646964]">
                  Kuas sensor lokal di perangkat, verifikasi deteksi wajah di
                  server (HTTP 422), serta lembar konfirmasi akhir Lapis 3.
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

          {/* Recent Reports Feed with StatusBadge variant="dot" and SpringNumber */}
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
