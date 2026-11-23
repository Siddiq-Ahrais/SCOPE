"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Compass,
  RotateCcw,
  Save,
} from "lucide-react";
import { KpiCards } from "@/components/KpiCards";
import { PriorityExplainCard } from "@/components/PriorityExplainCard";
import { VerificationDrawer } from "@/components/VerificationDrawer";
import { WeightConfigPanel } from "@/components/WeightConfigPanel";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  computeKpiSummary,
  sortInternalTriageReports,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type { DamageCategory, ReportStatus, School } from "@/lib/types";
import { cn } from "@/lib/utils";

type DinasTab = "antrean" | "bobot" | "sekolah";
type SpecialFilter =
  | "all"
  | "fast_track"
  | "manual_review"
  | "outside_500m"
  | "remote_3t";

const SPECIAL_CHIPS: { id: SpecialFilter; label: string }[] = [
  { id: "all", label: "Semua Laporan" },
  { id: "fast_track", label: "Darurat / Dugaan" },
  { id: "remote_3t", label: "Wilayah 3T" },
  { id: "manual_review", label: "Perlu Telaah Manual" },
  { id: "outside_500m", label: "Luar Radius 500 m" },
];

export default function DinasPage() {
  const { reports, schools, updateSchool } = useScopeStore();
  const [activeTab, setActiveTab] = useState<DinasTab>("antrean");

  const [categoryFilter, setCategoryFilter] = useState<DamageCategory | "all">(
    "all"
  );
  const [statusFilter, setStatusFilter] = useState<ReportStatus | "all">("all");
  const [specialFilter, setSpecialFilter] = useState<SpecialFilter>("all");

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  // State edit sekolah khusus Admin Dinas (FR-01)
  const [editingSchool, setEditingSchool] = useState<School | null>(null);
  const [editStudentCount, setEditStudentCount] = useState<number>(100);
  const [editLat, setEditLat] = useState<number>(0);
  const [editLng, setEditLng] = useState<number>(0);
  const [edit3t, setEdit3t] = useState<boolean>(false);
  const [schoolFeedback, setSchoolFeedback] = useState<string | null>(null);

  const schoolMap = useMemo(
    () => new Map(schools.map((s) => [s.id, s])),
    [schools]
  );

  const kpi = useMemo(
    () => computeKpiSummary(reports, schools),
    [reports, schools]
  );

  const sortedQueue = useMemo(() => {
    const ordered = sortInternalTriageReports(reports);
    return ordered.filter((r) => {
      const sch = schoolMap.get(r.school_id);
      if (categoryFilter !== "all" && r.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== "all" && r.status !== statusFilter) {
        return false;
      }
      if (specialFilter === "fast_track") {
        return (
          r.is_safety_fast_track ||
          (r.status === "submitted" && r.ai_recommended_b === 5)
        );
      }
      if (specialFilter === "manual_review") {
        return r.ai_needs_manual_review;
      }
      if (specialFilter === "outside_500m") {
        return r.needs_field_verification;
      }
      if (specialFilter === "remote_3t") {
        return sch?.is_remote_3t === true;
      }
      return true;
    });
  }, [reports, schoolMap, categoryFilter, statusFilter, specialFilter]);

  const hasActiveFilters =
    categoryFilter !== "all" ||
    statusFilter !== "all" ||
    specialFilter !== "all";

  const selectedReport =
    reports.find((r) => r.id === selectedReportId) ?? null;

  const openSchoolEditor = (school: School) => {
    setEditingSchool(school);
    setEditStudentCount(school.student_count);
    setEditLat(school.latitude);
    setEditLng(school.longitude);
    setEdit3t(school.is_remote_3t);
    setSchoolFeedback(null);
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchool) return;
    const res = await updateSchool(editingSchool.id, {
      student_count: editStudentCount,
      latitude: editLat,
      longitude: editLng,
      is_remote_3t: edit3t,
    });
    if (res.ok) {
      setSchoolFeedback(
        `Profil ${editingSchool.name} berhasil diperbarui (${editStudentCount} siswa).`
      );
      setEditingSchool(null);
    } else {
      setSchoolFeedback(res.error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="border-b border-[#e2dfd6] pb-5">
        <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#134e4a]">
          Dinas Pendidikan &amp; Korwil 3T
        </div>
        <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
          Dasbor Verifikasi &amp; Pengaturan Prioritas
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
          Periksa bukti foto sekolah, tetapkan nilai akhir kerusakan dan
          keselamatan, atur bobot prioritas, serta perbarui data referensi
          sekolah.
        </p>
      </header>

      <KpiCards kpi={kpi} />

      {/* Underline Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-6 border-b border-[#e2dfd6]">
        {[
          {
            id: "antrean" as const,
            label: `Antrean Verifikasi (${reports.length})`,
          },
          {
            id: "bobot" as const,
            label: "Bobot Prioritas & Riwayat",
          },
          {
            id: "sekolah" as const,
            label: `Direktori Sekolah (${schools.length})`,
          },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "-mb-px border-b-2 pb-3 text-sm font-medium transition-colors",
                isActive
                  ? "border-[#134e4a] font-semibold text-[#134e4a]"
                  : "border-transparent text-[#646964] hover:text-[#1a1c19]"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "antrean" && (
        <div className="space-y-4">
          {/* Clean Filter Toolbar */}
          <div className="space-y-3 rounded-xl border border-[#e2dfd6] bg-white p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {SPECIAL_CHIPS.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setSpecialFilter(chip.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                    specialFilter === chip.id
                      ? "bg-[#134e4a] font-semibold text-white"
                      : "bg-[#f1efe8] text-[#535853] hover:bg-[#e7e4dc] hover:text-[#1a1c19]"
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#efede6] pt-3 text-xs">
              <select
                aria-label="Filter kategori kerusakan"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as DamageCategory | "all")
                }
                className="rounded-lg border border-[#cfc9bc] bg-[#faf9f5] px-3 py-1.5 font-medium text-[#1a1c19]"
              >
                <option value="all">Semua Kategori</option>
                {(Object.keys(CATEGORY_LABELS) as DamageCategory[]).map(
                  (cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  )
                )}
              </select>

              <select
                aria-label="Filter status laporan"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as ReportStatus | "all")
                }
                className="rounded-lg border border-[#cfc9bc] bg-[#faf9f5] px-3 py-1.5 font-medium text-[#1a1c19]"
              >
                <option value="all">Semua Status</option>
                {(Object.keys(STATUS_LABELS) as ReportStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter("all");
                    setStatusFilter("all");
                    setSpecialFilter("all");
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 font-medium text-[#134e4a] hover:bg-[#eaf4f2]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Hapus Filter
                </button>
              )}

              <span className="ml-auto tabular-nums text-[#646964]">
                Menampilkan{" "}
                <strong className="text-[#1a1c19]">{sortedQueue.length}</strong>{" "}
                laporan
              </span>
            </div>
          </div>

          {/* Queue Cards with Integrated Footers */}
          <div className="space-y-3.5">
            {sortedQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#cfc9bc] bg-white p-10 text-center text-sm text-[#646964]">
                Tidak ada laporan yang sesuai dengan filter saat ini.
              </div>
            ) : (
              sortedQueue.map((report) => {
                const school = schoolMap.get(report.school_id);
                return (
                  <PriorityExplainCard
                    key={report.id}
                    report={report}
                    school={school}
                    rank={null}
                    footer={
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#646964]">
                          <strong className="tabular-nums text-[#1a1c19]">
                            {report.photos_json.length} foto
                          </strong>{" "}
                          ·{" "}
                          {report.status === "submitted"
                            ? "Menunggu penetapan nilai akhir K & B oleh petugas"
                            : report.verification_tier === "korwil_3t"
                              ? "Diverifikasi melalui jalur Korwil 3T"
                              : "Diverifikasi petugas Dinas Kabupaten"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedReportId(report.id)}
                          className={cn(
                            "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
                            report.status === "submitted"
                              ? "bg-[#134e4a] text-white hover:bg-[#0e3b38]"
                              : "border border-[#cfc9bc] bg-white text-[#1a1c19] hover:bg-[#f1efe8]"
                          )}
                        >
                          {report.status === "submitted"
                            ? "Tinjau & Verifikasi"
                            : "Kelola Progres"}
                        </button>
                      </div>
                    }
                  />
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTab === "bobot" && <WeightConfigPanel />}

      {activeTab === "sekolah" && (
        <section className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white">
          <div className="border-b border-[#efede6] p-5">
            <h2 className="text-base font-bold text-[#1a1c19]">
              Direktori &amp; Pemutakhiran Profil Sekolah
            </h2>
            <p className="mt-0.5 text-xs text-[#646964]">
              Jumlah siswa terdaftar dan koordinat sekolah hanya dapat diubah
              oleh Admin Dinas agar batas perhitungan siswa terdampak tetap
              akurat.
            </p>
          </div>

          <div className="space-y-4 p-5">
            {schoolFeedback && (
              <div className="flex items-center gap-2 rounded-lg border border-[#b8dfc6] bg-[#edf7f1] px-3.5 py-2.5 text-xs font-medium text-[#1b603b]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {schoolFeedback}
              </div>
            )}

            {editingSchool && (
              <form
                onSubmit={handleSaveSchool}
                className="space-y-3.5 rounded-xl border border-[#b6d8d2] bg-[#eaf4f2]/40 p-4 text-xs"
              >
                <div className="font-bold text-[#1a1c19]">
                  Perbarui Data: {editingSchool.name}{" "}
                  <span className="font-mono font-normal text-[#535853]">
                    (NPSN {editingSchool.npsn})
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="edit-student-count"
                      className="mb-1 block font-semibold text-[#3d423d]"
                    >
                      Total Siswa Terdaftar
                    </label>
                    <input
                      id="edit-student-count"
                      type="number"
                      min={1}
                      max={3000}
                      value={editStudentCount}
                      onChange={(e) =>
                        setEditStudentCount(Number(e.target.value))
                      }
                      className="w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 tabular-nums text-[#1a1c19]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-lat"
                      className="mb-1 block font-semibold text-[#3d423d]"
                    >
                      Garis Lintang (Latitude)
                    </label>
                    <input
                      id="edit-lat"
                      type="number"
                      step="0.000001"
                      value={editLat}
                      onChange={(e) => setEditLat(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 font-mono tabular-nums text-[#1a1c19]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-lng"
                      className="mb-1 block font-semibold text-[#3d423d]"
                    >
                      Garis Bujur (Longitude)
                    </label>
                    <input
                      id="edit-lng"
                      type="number"
                      step="0.000001"
                      value={editLng}
                      onChange={(e) => setEditLng(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 font-mono tabular-nums text-[#1a1c19]"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 font-medium text-[#1a1c19]">
                  <input
                    type="checkbox"
                    checked={edit3t}
                    onChange={(e) => setEdit3t(e.target.checked)}
                    className="rounded accent-[#3b428a]"
                  />
                  Tetapkan sebagai sekolah Wilayah 3T (jalur verifikasi
                  berjenjang Korwil)
                </label>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSchool(null)}
                    className="rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-1.5 font-semibold text-[#535853] hover:bg-[#f1efe8]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#134e4a] px-3.5 py-1.5 font-semibold text-white hover:bg-[#0e3b38]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Simpan Perubahan
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto rounded-lg border border-[#efede6]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e7e4dc] bg-[#faf9f5] text-[#646964]">
                    <th className="px-3.5 py-2.5 font-semibold">Sekolah</th>
                    <th className="px-3.5 py-2.5 font-semibold">NPSN</th>
                    <th className="px-3.5 py-2.5 font-semibold">Kecamatan</th>
                    <th className="px-3.5 py-2.5 font-semibold">Siswa</th>
                    <th className="px-3.5 py-2.5 font-semibold">Kategori Wilayah</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efede6]">
                  {schools.map((sch) => (
                    <tr
                      key={sch.id}
                      className="transition-colors hover:bg-[#faf9f5]"
                    >
                      <td className="px-3.5 py-3 font-semibold text-[#1a1c19]">
                        {sch.name}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[#535853]">
                        {sch.npsn}
                      </td>
                      <td className="px-3.5 py-3 text-[#535853]">
                        {sch.district}
                      </td>
                      <td className="px-3.5 py-3">
                        <span className="tabular-nums font-semibold text-[#1a1c19]">
                          {sch.student_count}
                        </span>{" "}
                        <span className="text-[11px] text-[#737873]">
                          (
                          {sch.student_count_source === "referensi_publik"
                            ? "Referensi"
                            : "Diperbarui Dinas"}
                          )
                        </span>
                      </td>
                      <td className="px-3.5 py-3">
                        {sch.is_remote_3t ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#f2f3fb] px-2 py-0.5 text-[11px] font-semibold text-[#3b428a] ring-1 ring-[#cfd3ee]">
                            <Compass className="h-3 w-3" />
                            Wilayah 3T
                          </span>
                        ) : (
                          <span className="text-[#646964]">Reguler</span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openSchoolEditor(sch)}
                          className="rounded-md border border-[#cfc9bc] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
                        >
                          Ubah Data
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <VerificationDrawer
        report={selectedReport}
        school={
          selectedReport ? schoolMap.get(selectedReport.school_id) : undefined
        }
        onClose={() => setSelectedReportId(null)}
      />
    </div>
  );
}
