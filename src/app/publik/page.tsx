"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Info,
  ShieldCheck,
} from "lucide-react";
import { DamageOverlayImage } from "@/components/DamageOverlayImage";
import { PriorityExplainCard } from "@/components/PriorityExplainCard";
import { StatusTimeline } from "@/components/StatusTimeline";
import { CATEGORY_LABELS, sortVerifiedReports } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type { DamageCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

type PublicTab = "verified" | "pending";

export default function PublikPage() {
  const { reports, schools } = useScopeStore();
  const [activeTab, setActiveTab] = useState<PublicTab>("verified");
  const [categoryFilter, setCategoryFilter] = useState<DamageCategory | "all">(
    "all"
  );
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const schoolMap = useMemo(
    () => new Map(schools.map((s) => [s.id, s])),
    [schools]
  );

  const verifiedRanked = useMemo(() => {
    const ordered = sortVerifiedReports(reports);
    return ordered.filter(
      (r) => categoryFilter === "all" || r.category === categoryFilter
    );
  }, [reports, categoryFilter]);

  const pendingReports = useMemo(
    () =>
      reports.filter(
        (r) =>
          r.status === "submitted" &&
          (categoryFilter === "all" || r.category === categoryFilter)
      ),
    [reports, categoryFilter]
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeList = activeTab === "verified" ? verifiedRanked : pendingReports;

  return (
    <div className="space-y-6">
      {/* Editorial Public Header */}
      <header className="border-b border-[#e2dfd6] pb-5">
        <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#134e4a]">
          Papan Transparansi Publik
        </div>
        <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
          Urutan Prioritas &amp; Progres Perbaikan Sekolah
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
          Peringkat resmi hanya memuat laporan yang sudah diverifikasi petugas
          Dinas Pendidikan atau Korwil. Seluruh foto bukti ditampilkan terbuka
          tanpa data pribadi siswa.
        </p>
      </header>

      {/* Strict Tab Separation (Verified vs Pending) + Category Pills */}
      <div className="space-y-3.5">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setActiveTab("verified")}
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
              activeTab === "verified"
                ? "border-[#134e4a] bg-[#134e4a] text-white"
                : "border-[#e2dfd6] bg-white text-[#1a1c19] hover:border-[#cfc9bc]"
            )}
          >
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Antrean Prioritas Terverifikasi
              </div>
              <div
                className={cn(
                  "mt-0.5 text-xs",
                  activeTab === "verified" ? "text-[#cde7e2]" : "text-[#646964]"
                )}
              >
                Sudah dinilai petugas dan memiliki nomor urut resmi
              </div>
            </div>
            <span
              className={cn(
                "rounded-md px-2.5 py-1 font-mono text-sm font-bold tabular-nums",
                activeTab === "verified"
                  ? "bg-white/15 text-white"
                  : "bg-[#f1efe8] text-[#1a1c19]"
              )}
            >
              {verifiedRanked.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
              activeTab === "pending"
                ? "border-[#8f510d] bg-[#8f510d] text-white"
                : "border-[#e2dfd6] bg-white text-[#1a1c19] hover:border-[#cfc9bc]"
            )}
          >
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <Clock className="h-4 w-4 shrink-0" />
                Laporan Masuk — Menunggu Verifikasi
              </div>
              <div
                className={cn(
                  "mt-0.5 text-xs",
                  activeTab === "pending" ? "text-[#fae5c8]" : "text-[#646964]"
                )}
              >
                Baru dilaporkan sekolah, belum masuk peringkat resmi
              </div>
            </div>
            <span
              className={cn(
                "rounded-md px-2.5 py-1 font-mono text-sm font-bold tabular-nums",
                activeTab === "pending"
                  ? "bg-white/15 text-white"
                  : "bg-[#f1efe8] text-[#1a1c19]"
              )}
            >
              {pendingReports.length}
            </span>
          </button>
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              categoryFilter === "all"
                ? "bg-[#1a1c19] font-semibold text-white"
                : "border border-[#e2dfd6] bg-white text-[#535853] hover:bg-[#f1efe8]"
            )}
          >
            Semua Kategori
          </button>
          {(Object.keys(CATEGORY_LABELS) as DamageCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                categoryFilter === cat
                  ? "bg-[#1a1c19] font-semibold text-white"
                  : "border border-[#e2dfd6] bg-white text-[#535853] hover:bg-[#f1efe8]"
              )}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "pending" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#eed39d] bg-[#fef8ec] px-4 py-3 text-xs leading-relaxed text-[#8f510d]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Catatan keterbukaan:</strong> Laporan di daftar ini baru
            berstatus <em>Terkirim</em> dan belum diperiksa petugas. Untuk
            menjaga keadilan antrean, laporan belum diberi nomor peringkat resmi
            dan tetap dipisahkan dari Antrean Prioritas Terverifikasi.
          </span>
        </div>
      )}

      {/* Report List */}
      <div className="space-y-4">
        {activeList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cfc9bc] bg-white p-10 text-center text-sm text-[#646964]">
            Belum ada laporan pada kategori dan tab ini.
          </div>
        ) : (
          activeList.map((report, idx) => {
            const school = schoolMap.get(report.school_id);
            const isExpanded = Boolean(expandedIds[report.id]);
            const osmUrl = school
              ? `https://www.openstreetmap.org/?mlat=${school.latitude}&mlon=${school.longitude}#map=16/${school.latitude}/${school.longitude}`
              : null;

            return (
              <div key={report.id} className="space-y-2">
                <PriorityExplainCard
                  report={report}
                  school={school}
                  rank={activeTab === "verified" ? idx + 1 : null}
                  footer={
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#646964]">
                        <span>
                          <strong className="tabular-nums text-[#1a1c19]">
                            {report.photos_json.length} foto
                          </strong>{" "}
                          terbuka
                        </span>
                        {osmUrl && (
                          <a
                            href={osmUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#134e4a] hover:underline"
                          >
                            Lihat peta sekolah
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleExpand(report.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
                      >
                        {isExpanded ? (
                          <>
                            Tutup Foto &amp; Linimasa
                            <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Lihat Foto &amp; 5 Tahap Perbaikan
                            <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  }
                />

                {isExpanded && (
                  <div className="space-y-5 rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
                    <div>
                      <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
                        Galeri Bukti &amp; Penandaan Titik Kerusakan
                      </h4>
                      <DamageOverlayImage
                        photos={report.photos_json}
                        detections={report.ai_detections_json}
                        completionPhotos={report.completion_photos_json}
                      />
                    </div>

                    <div className="border-t border-[#efede6] pt-4">
                      <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
                        Linimasa 5 Tahap Perbaikan
                      </h4>
                      <StatusTimeline
                        currentStatus={report.status}
                        history={report.status_history}
                        completionPhotos={report.completion_photos_json}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
