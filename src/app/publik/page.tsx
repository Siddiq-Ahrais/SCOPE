"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  ShieldCheck,
} from "lucide-react";
import { DamageOverlayImage } from "@/components/DamageOverlayImage";
import { PriorityExplainCard } from "@/components/PriorityExplainCard";
import { StatusTimeline } from "@/components/StatusTimeline";
import {
  CATEGORY_LABELS,
  sortVerifiedReports,
} from "@/lib/scoring";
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
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
          <Eye className="h-3.5 w-3.5" />
          Peran: Masyarakat &amp; Orang Tua (Social Auditing)
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
          Transparansi Peringkat &amp; Status Perbaikan Sekolah
        </h1>
        <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
          Peringkat resmi hanya memuat laporan yang telah diverifikasi petugas
          Dinas/Korwil. Foto bukti ditampilkan terbuka tanpa data pribadi siswa.
        </p>
      </div>

      {/* Tab Separation Verified vs Pending (FR-06) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("verified")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition",
              activeTab === "verified"
                ? "bg-slate-900 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Antrean Prioritas Terverifikasi ({verifiedRanked.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition",
              activeTab === "pending"
                ? "bg-amber-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            <Clock className="h-4 w-4" />
            Laporan Masuk — Menunggu Verifikasi ({pendingReports.length})
          </button>
        </div>

        <select
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as DamageCategory | "all")
          }
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">Semua Kategori Kerusakan</option>
          {(Object.keys(CATEGORY_LABELS) as DamageCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>
      </div>

      {activeTab === "pending" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <strong>Catatan Transparansi:</strong> Laporan di tab ini baru
          berstatus <em>Terkirim</em> dan belum diverifikasi petugas. Oleh
          karena itu, laporan belum diberi nomor peringkat resmi dan belum
          dicampur ke Antrean Prioritas Terverifikasi.
        </div>
      )}

      <div className="space-y-4">
        {activeList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada laporan pada kategori/tab ini.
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
                />

                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span>{report.photos_json.length} foto terbuka</span>
                    {osmUrl && (
                      <a
                        href={osmUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                      >
                        Lihat Peta Sekolah (OSM)
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpand(report.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {isExpanded ? (
                      <>
                        Tutup Foto &amp; Linimasa
                        <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        Lihat Foto Bukti &amp; Linimasa 5 Status
                        <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div>
                      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                        Galeri Bukti Terbuka &amp; Penandaan Titik Kerusakan
                      </h4>
                      <DamageOverlayImage
                        photos={report.photos_json}
                        detections={report.ai_detections_json}
                        completionPhotos={report.completion_photos_json}
                      />
                    </div>

                    <div>
                      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                        Linimasa Siklus Perbaikan (5 Status)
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
