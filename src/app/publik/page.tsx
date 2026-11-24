"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { DamageOverlayImage } from "@/components/DamageOverlayImage";
import { PriorityExplainCard } from "@/components/PriorityExplainCard";
import { StatusTimeline } from "@/components/StatusTimeline";
import {
  CivicAlert,
  SegmentedTabs,
} from "@/components/ui/CivicPrimitives";
import { CATEGORY_LABELS, partitionPublicReports } from "@/lib/scoring";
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
  const [onlyRemote3t, setOnlyRemote3t] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const schoolMap = useMemo(
    () => new Map(schools.map((s) => [s.id, s])),
    [schools]
  );

  const partitioned = useMemo(
    () => partitionPublicReports(reports),
    [reports]
  );

  // Preserve true official district rank (#1..N) even when filtering by category/search
  const officialRankById = useMemo(
    () =>
      new Map(
        partitioned.verified_ranked.map((report, index) => [
          report.id,
          index + 1,
        ])
      ),
    [partitioned.verified_ranked]
  );

  const filterList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (list: typeof reports) =>
      list.filter((r) => {
        const sch = schoolMap.get(r.school_id);
        if (categoryFilter !== "all" && r.category !== categoryFilter) {
          return false;
        }
        if (onlyRemote3t && !sch?.is_remote_3t) {
          return false;
        }
        if (q) {
          const matched =
            r.report_code.toLowerCase().includes(q) ||
            (sch?.name.toLowerCase().includes(q) ?? false) ||
            (sch?.district.toLowerCase().includes(q) ?? false) ||
            (sch?.npsn.includes(q) ?? false);
          if (!matched) return false;
        }
        return true;
      });
  }, [categoryFilter, onlyRemote3t, searchQuery, schoolMap]);

  const verifiedFiltered = useMemo(
    () => filterList(partitioned.verified_ranked),
    [filterList, partitioned.verified_ranked]
  );
  const pendingFiltered = useMemo(
    () => filterList(partitioned.pending_verification),
    [filterList, partitioned.pending_verification]
  );

  const fastTrackCount = useMemo(
    () =>
      partitioned.verified_ranked.filter((r) => r.is_safety_fast_track).length,
    [partitioned.verified_ranked]
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeList =
    activeTab === "verified" ? verifiedFiltered : pendingFiltered;

  return (
    <div className="space-y-6">
      {/* Editorial Public Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e2dfd6] pb-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#134e4a]">
            Papan Transparansi &amp; Audit Sosial
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
            Urutan Prioritas &amp; Progres Perbaikan Sekolah
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
            Peringkat resmi hanya memuat laporan yang telah diverifikasi petugas
            Dinas Pendidikan atau Korwil 3T. Seluruh foto kerusakan dan bukti
            selesai ditampilkan terbuka tanpa wajah siswa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {fastTrackCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#fdf2f2] px-3 py-1.5 font-mono font-semibold tabular-nums text-[#9f1d22] ring-1 ring-[#efcaca]">
              <ShieldAlert className="h-3.5 w-3.5" />
              {fastTrackCount} Darurat B=5
            </span>
          )}
          <span className="rounded-lg border border-[#e2dfd6] bg-white px-3 py-1.5 font-mono font-medium tabular-nums text-[#535853]">
            {partitioned.verified_ranked.length} Terverifikasi ·{" "}
            {partitioned.pending_verification.length} Menunggu
          </span>
        </div>
      </header>

      {/* Strict Two-Segment Public Partition (@micka_design Segmented Tabs) */}
      <div className="space-y-3.5">
        <SegmentedTabs<PublicTab>
          ariaLabel="Pemisahan laporan terverifikasi dan laporan menunggu verifikasi"
          size="large"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: "verified",
              label: "Antrean Prioritas Terverifikasi",
              subtitle:
                "Sudah dinilai petugas dan memiliki nomor urut anggaran resmi",
              icon: <ShieldCheck className="h-4 w-4 text-[#134e4a]" />,
              count: verifiedFiltered.length,
              activeTone: "teal",
            },
            {
              value: "pending",
              label: "Laporan Masuk — Menunggu Verifikasi",
              subtitle:
                "Baru dikirim sekolah, ditampilkan terbuka tanpa peringkat resmi",
              icon: <Clock className="h-4 w-4 text-[#8f510d]" />,
              count: pendingFiltered.length,
              activeTone: "amber",
            },
          ]}
        />

        {/* Category + 3T + Search Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#e2dfd6] bg-white p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={cn(
                "min-h-8 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                categoryFilter === "all"
                  ? "bg-[#1a1c19] font-semibold text-white"
                  : "border border-[#e2dfd6] bg-[#faf9f5] text-[#535853] hover:bg-[#f1efe8]"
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
                  "min-h-8 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  categoryFilter === cat
                    ? "bg-[#1a1c19] font-semibold text-white"
                    : "border border-[#e2dfd6] bg-[#faf9f5] text-[#535853] hover:bg-[#f1efe8]"
                )}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setOnlyRemote3t((v) => !v)}
              className={cn(
                "inline-flex min-h-8 items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                onlyRemote3t
                  ? "bg-[#3b428a] font-semibold text-white"
                  : "border border-[#cfd3ee] bg-[#f2f3fb] text-[#3b428a] hover:bg-[#e5e7f8]"
              )}
            >
              <Compass className="h-3.5 w-3.5" />
              Wilayah 3T
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#737873]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama SD atau kecamatan..."
              className="min-h-8 w-full rounded-lg border border-[#cfc9bc] bg-[#faf9f5] py-1.5 pr-3 pl-8 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b] focus:border-[#134e4a] focus:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Transparency Alert Exclusively on Pending Tab (@coss.com Alert) */}
      {activeTab === "pending" && (
        <CivicAlert
          variant="warning"
          title="Catatan Keterbukaan: Mengapa laporan di tab ini belum memiliki nomor urut?"
        >
          Laporan di daftar ini baru berstatus <em>Terkirim</em> dan belum
          diperiksa langsung oleh petugas Dinas atau Korwil 3T. Untuk mencegah
          klaim sepihak menggeser sekolah lain, laporan baru dipisahkan secara
          tegas hingga verifikasi lapangan selesai.
        </CivicAlert>
      )}

      {/* Public Report Cards + Collapsible Incident Timeline & Photo Proof (@cnippet-dev) */}
      <div className="space-y-4">
        {activeList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cfc9bc] bg-white p-10 text-center text-sm text-[#646964]">
            Belum ada laporan yang cocok dengan filter pada tab ini.
          </div>
        ) : (
          activeList.map((report, idx) => {
            const school = schoolMap.get(report.school_id);
            const isExpanded = Boolean(expandedIds[report.id]);
            const officialRank =
              activeTab === "verified"
                ? (officialRankById.get(report.id) ?? idx + 1)
                : null;
            const osmUrl = school
              ? `https://www.openstreetmap.org/?mlat=${school.latitude}&mlon=${school.longitude}#map=16/${school.latitude}/${school.longitude}`
              : null;

            return (
              <div key={report.id} className="space-y-2">
                <PriorityExplainCard
                  report={report}
                  school={school}
                  rank={officialRank}
                  footer={
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#646964]">
                        <span>
                          <strong className="font-mono tabular-nums text-[#1a1c19]">
                            {report.photos_json.length} foto
                          </strong>{" "}
                          kerusakan terbuka
                        </span>
                        {report.completion_photos_json.length > 0 && (
                          <span className="font-medium text-[#1b603b]">
                            ·{" "}
                            <strong className="font-mono tabular-nums">
                              {report.completion_photos_json.length} bukti
                              selesai
                            </strong>
                          </span>
                        )}
                        {osmUrl && (
                          <a
                            href={osmUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#134e4a] hover:underline"
                          >
                            Peta lokasi sekolah
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleExpand(report.id)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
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
                  <div className="scope-dialog-panel space-y-5 rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
                    <div>
                      <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
                        Galeri Bukti Terbuka &amp; Penandaan Titik Kerusakan
                      </h4>
                      <DamageOverlayImage
                        photos={report.photos_json}
                        detections={report.ai_detections_json}
                        completionPhotos={report.completion_photos_json}
                      />
                    </div>

                    <div className="border-t border-[#efede6] pt-4">
                      <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
                        Jejak Audit 5 Tahap Perbaikan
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
