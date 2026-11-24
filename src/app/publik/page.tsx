"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  Clock,
  Columns2,
  Compass,
  ExternalLink,
  FilterX,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { DamageOverlayImage } from "@/components/DamageOverlayImage";
import { PriorityExplainCard } from "@/components/PriorityExplainCard";
import { StatusTimeline } from "@/components/StatusTimeline";
import {
  CivicAlert,
  CollapsibleDisclosure,
  SegmentedTabs,
  type SegmentedTabOption,
} from "@/components/ui/CivicPrimitives";
import { partitionPublicReports } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type { DamageCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

type PublicTab = "verified" | "pending";
type CategoryFilter = DamageCategory | "all";

const CATEGORY_TABS: SegmentedTabOption<CategoryFilter>[] = [
  { value: "all", label: "Semua Kategori", mobileLabel: "Semua" },
  { value: "atap", label: "Atap", mobileLabel: "Atap" },
  { value: "sanitasi", label: "Sanitasi", mobileLabel: "Sanitasi" },
  { value: "kelistrikan", label: "Kelistrikan", mobileLabel: "Listrik" },
];

export default function PublikPage() {
  const { reports, schoolMap } = useScopeStore();
  const [activeTab, setActiveTab] = useState<PublicTab>("verified");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [onlyRemote3t, setOnlyRemote3t] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [everExpandedIds, setEverExpandedIds] = useState<
    Record<string, boolean>
  >({});
  const [compareModeIds, setCompareModeIds] = useState<Record<string, boolean>>(
    {}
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

  const hasFilters =
    categoryFilter !== "all" || onlyRemote3t || searchQuery.trim().length > 0;

  const resetFilters = () => {
    setCategoryFilter("all");
    setOnlyRemote3t(false);
    setSearchQuery("");
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const nextOpen = !prev[id];
      if (nextOpen) {
        setEverExpandedIds((ev) => (ev[id] ? ev : { ...ev, [id]: true }));
      }
      return { ...prev, [id]: nextOpen };
    });
  };

  const openBeforeAfterCompare = (id: string) => {
    setEverExpandedIds((ev) => (ev[id] ? ev : { ...ev, [id]: true }));
    setExpandedIds((prev) => ({ ...prev, [id]: true }));
    setCompareModeIds((prev) => ({ ...prev, [id]: true }));
  };

  const activeList =
    activeTab === "verified" ? verifiedFiltered : pendingFiltered;

  return (
    <div className="space-y-6">
      {/* Editorial Public Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e2dfd6] pb-5">
        <div>
          <div className="text-xs font-semibold text-[#134e4a]">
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

      {/* Strict Two-Segment Public Partition via SlidingPillTabs */}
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

        {/* Category SlidingPillTabs + 3T Toggle + Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#e2dfd6] bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedTabs<CategoryFilter>
              ariaLabel="Filter kategori kerusakan publik"
              size="compact"
              options={CATEGORY_TABS}
              value={categoryFilter}
              onChange={setCategoryFilter}
            />

            <button
              type="button"
              aria-pressed={onlyRemote3t}
              onClick={() => setOnlyRemote3t((v) => !v)}
              className={cn(
                "scope-press inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium",
                onlyRemote3t
                  ? "bg-[#3b428a] font-semibold text-white shadow-xs"
                  : "border border-[#cfd3ee] bg-[#f2f3fb] text-[#3b428a] hover:bg-[#e5e7f8]"
              )}
            >
              <Compass className="h-3.5 w-3.5" />
              Wilayah 3T
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-3 left-2.5 h-3.5 w-3.5 text-[#737873]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama SD atau kecamatan..."
              className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-[#faf9f5] py-1.5 pr-3 pl-8 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b] focus:border-[#134e4a] focus:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Transparency Alert Exclusively on Pending Tab */}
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

      {/* Public Report Cards + Smooth CollapsibleDisclosure Timeline & Before/After Proof */}
      <div className="space-y-4">
        {activeList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#cfc9bc] bg-white px-6 py-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#e2dfd6] bg-[#faf9f5] text-[#646964]">
              <FilterX className="h-5 w-5" />
            </span>
            <h3 className="mt-3.5 text-sm font-bold text-[#1a1c19]">
              Belum ada laporan yang cocok pada tab ini
            </h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#646964]">
              Coba ubah kategori, matikan filter wilayah 3T, atau kosongkan
              pencarian untuk melihat seluruh laporan terbuka.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="scope-press mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#134e4a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Atur Ulang Filter
              </button>
            )}
          </div>
        ) : (
          activeList.map((report, idx) => {
            const school = schoolMap.get(report.school_id);
            const isExpanded = Boolean(expandedIds[report.id]);
            const shouldRenderDrawerBody = Boolean(everExpandedIds[report.id]);
            const hasBeforeAfterProof =
              report.status === "completed" &&
              report.completion_photos_json.length > 0 &&
              report.photos_json.length > 0;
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

                      <div className="flex flex-wrap items-center gap-2">
                        {hasBeforeAfterProof && (
                          <button
                            type="button"
                            onClick={() => openBeforeAfterCompare(report.id)}
                            className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1b603b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#144a2d]"
                          >
                            <Columns2 className="h-3.5 w-3.5" />
                            Bandingkan Sebelum &amp; Sesudah
                          </button>
                        )}

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpand(report.id)}
                          className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
                        >
                          <span>
                            {isExpanded
                              ? "Tutup Foto & Linimasa"
                              : "Lihat Foto & 5 Tahap Perbaikan"}
                          </span>
                          <ChevronDown
                            className={cn(
                              "h-3.5 w-3.5 transition-transform duration-200",
                              isExpanded && "rotate-180"
                            )}
                          />
                        </button>
                      </div>
                    </div>
                  }
                />

                {/* Smooth CSS Grid Disclosure (0fr -> 1fr) */}
                <CollapsibleDisclosure open={isExpanded}>
                  {shouldRenderDrawerBody && (
                    <div className="space-y-5 rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
                      <div>
                        <h4 className="mb-3 text-xs font-semibold text-[#535853]">
                          Galeri Bukti Terbuka &amp; Penandaan Titik Kerusakan
                        </h4>
                        <DamageOverlayImage
                          photos={report.photos_json}
                          detections={report.ai_detections_json}
                          completionPhotos={report.completion_photos_json}
                          defaultCompareMode={Boolean(compareModeIds[report.id])}
                        />
                      </div>

                      <div className="border-t border-[#efede6] pt-4">
                        <h4 className="mb-3 text-xs font-semibold text-[#535853]">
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
                </CollapsibleDisclosure>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
