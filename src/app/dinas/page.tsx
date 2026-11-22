"use client";

import React, { useMemo, useState } from "react";
import {
  Building,
  ClipboardCheck,
  Compass,
  Filter,
  Save,
  Sliders,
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

export default function DinasPage() {
  const { reports, schools, updateSchool } = useScopeStore();
  const [activeTab, setActiveTab] = useState<DinasTab>("antrean");

  const [categoryFilter, setCategoryFilter] = useState<DamageCategory | "all">(
    "all"
  );
  const [statusFilter, setStatusFilter] = useState<ReportStatus | "all">("all");
  const [specialFilter, setSpecialFilter] = useState<
    "all" | "fast_track" | "manual_review" | "outside_500m" | "remote_3t"
  >("all");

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
        `Profil ${editingSchool.name} diperbarui (${editStudentCount} siswa).`
      );
      setEditingSchool(null);
    } else {
      setSchoolFeedback(res.error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            <ClipboardCheck className="h-3.5 w-3.5" />
            Peran: Admin Dinas Pendidikan &amp; Korwil 3T
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            Dasbor Verifikasi, Bobot Prioritas &amp; KPI Pilot
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            Tinjau laporan masuk &amp; terverifikasi, terapkan jalur 3T Korwil,
            koreksi klaim siswa/tunggu, dan atur bobot dengan guardrail.
          </p>
        </div>
      </div>

      <KpiCards kpi={kpi} />

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          {
            id: "antrean" as const,
            label: `Antrean Triage (${reports.length})`,
            icon: ClipboardCheck,
          },
          {
            id: "bobot" as const,
            label: "Panel Bobot & Audit",
            icon: Sliders,
          },
          {
            id: "sekolah" as const,
            label: `Direktori Sekolah (${schools.length})`,
            icon: Building,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition",
                activeTab === tab.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "antrean" && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
              <Filter className="h-3.5 w-3.5" />
              Filter:
            </span>
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as DamageCategory | "all")
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium"
            >
              <option value="all">Semua Kategori</option>
              {(Object.keys(CATEGORY_LABELS) as DamageCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ReportStatus | "all")
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium"
            >
              <option value="all">Semua Status</option>
              {(Object.keys(STATUS_LABELS) as ReportStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <select
              value={specialFilter}
              onChange={(e) =>
                setSpecialFilter(e.target.value as typeof specialFilter)
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium"
            >
              <option value="all">Semua Flag Khusus</option>
              <option value="fast_track">Darurat / Dugaan Darurat</option>
              <option value="remote_3t">Jalur Verifikasi 3T</option>
              <option value="manual_review">Perlu Peninjauan Manual</option>
              <option value="outside_500m">Di Luar Radius 500 m</option>
            </select>

            <span className="ml-auto text-slate-500">
              Menampilkan {sortedQueue.length} laporan
            </span>
          </div>

          {/* Queue Cards */}
          <div className="space-y-3">
            {sortedQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Tidak ada laporan yang cocok dengan filter saat ini.
              </div>
            ) : (
              sortedQueue.map((report) => {
                const school = schoolMap.get(report.school_id);
                return (
                  <div key={report.id} className="space-y-2">
                    <PriorityExplainCard
                      report={report}
                      school={school}
                      rank={null}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <span className="text-xs text-slate-500">
                        {report.photos_json.length} foto •{" "}
                        {report.status === "submitted"
                          ? "Menunggu penetapan nilai final K & B oleh petugas"
                          : `Terverifikasi (${report.verification_tier ?? "dinas"})`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedReportId(report.id)}
                        className="rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        {report.status === "submitted"
                          ? "Tinjau & Verifikasi Laporan"
                          : "Kelola / Ubah Status"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTab === "bobot" && <WeightConfigPanel />}

      {activeTab === "sekolah" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Direktori &amp; Pemutakhiran Profil Sekolah (Hak Khusus Admin
              Dinas)
            </h2>
            <p className="text-xs text-slate-600">
              Kepala sekolah tidak dapat mengubah total siswa (`student_count`)
              atau koordinat sekolah untuk mencegah penggelembungan batas atas
              siswa terdampak.
            </p>
          </div>

          {schoolFeedback && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800">
              {schoolFeedback}
            </div>
          )}

          {editingSchool && (
            <form
              onSubmit={handleSaveSchool}
              className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs"
            >
              <div className="font-bold text-slate-900">
                Ubah Profil: {editingSchool.name} (NPSN {editingSchool.npsn})
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold">
                    Total Siswa Terdaftar
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3000}
                    value={editStudentCount}
                    onChange={(e) =>
                      setEditStudentCount(Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Latitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={editLat}
                    onChange={(e) => setEditLat(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Longitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={editLng}
                    onChange={(e) => setEditLng(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={edit3t}
                  onChange={(e) => setEdit3t(e.target.checked)}
                  className="rounded accent-purple-700"
                />
                Tandai sebagai sekolah Wilayah 3T (`is_remote_3t = true`)
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSchool(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3.5 py-1.5 font-semibold text-white hover:bg-blue-800"
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan Profil Sekolah
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="p-2.5 font-semibold">Sekolah</th>
                  <th className="p-2.5 font-semibold">NPSN</th>
                  <th className="p-2.5 font-semibold">Kecamatan</th>
                  <th className="p-2.5 font-semibold">Siswa</th>
                  <th className="p-2.5 font-semibold">Wilayah</th>
                  <th className="p-2.5 font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schools.map((sch) => (
                  <tr key={sch.id} className="hover:bg-slate-50/70">
                    <td className="p-2.5 font-semibold text-slate-900">
                      {sch.name}
                    </td>
                    <td className="p-2.5 font-mono text-slate-700">
                      {sch.npsn}
                    </td>
                    <td className="p-2.5 text-slate-600">{sch.district}</td>
                    <td className="p-2.5">
                      <span className="font-bold text-slate-900">
                        {sch.student_count}
                      </span>{" "}
                      <span className="text-[11px] text-slate-500">
                        ({sch.student_count_source})
                      </span>
                    </td>
                    <td className="p-2.5">
                      {sch.is_remote_3t ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
                          <Compass className="h-3 w-3" />
                          3T
                        </span>
                      ) : (
                        <span className="text-slate-500">Reguler</span>
                      )}
                    </td>
                    <td className="p-2.5">
                      <button
                        type="button"
                        onClick={() => openSchoolEditor(sch)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Sesuaikan Data
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
