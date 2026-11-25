"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  Compass,
  EyeOff,
  FilterX,
  LayoutGrid,
  LayoutList,
  Lock,
  LogIn,
  RotateCcw,
  Save,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { KpiCards } from "@/components/KpiCards";
import { PriorityExplainCard } from "@/components/PriorityExplainCard";
import { VerificationDrawer } from "@/components/VerificationDrawer";
import { WeightConfigPanel } from "@/components/WeightConfigPanel";
import {
  BookmarkTabs,
  CivicAlert,
  SegmentedTabs,
  SpringNumber,
  StatusBadge,
  type SegmentedTabOption,
} from "@/components/ui/CivicPrimitives";
import { formatDistance } from "@/lib/geo";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  sortInternalTriageReports,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type { DamageCategory, ReportStatus, School } from "@/lib/types";
import { cn } from "@/lib/utils";

type DinasTab = "antrean" | "bobot" | "sekolah";
type TriageViewMode = "table" | "cards";
type SpecialFilter =
  | "all"
  | "fast_track"
  | "manual_review"
  | "outside_500m"
  | "remote_3t";

const VIEW_MODE_OPTIONS: SegmentedTabOption<TriageViewMode>[] = [
  {
    value: "table",
    label: "Tabel",
    icon: <LayoutList className="h-3.5 w-3.5" />,
  },
  {
    value: "cards",
    label: "Kartu",
    icon: <LayoutGrid className="h-3.5 w-3.5" />,
  },
];

export default function DinasPage() {
  const { reports, schools, schoolMap, kpi, session, loginSession, updateSchool } =
    useScopeStore();
  const [activeTab, setActiveTab] = useState<DinasTab>("antrean");
  const [viewMode, setViewMode] = useState<TriageViewMode>("table");

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<DamageCategory | "all">(
    "all"
  );
  const [statusFilter, setStatusFilter] = useState<ReportStatus | "all">("all");
  const [specialFilter, setSpecialFilter] = useState<SpecialFilter>("all");

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  // Admin Dinas school directory state
  const [schoolSearch, setSchoolSearch] = useState("");
  const [editingSchool, setEditingSchool] = useState<School | null>(null);
  const [editStudentCount, setEditStudentCount] = useState<number>(100);
  const [editLat, setEditLat] = useState<number>(0);
  const [editLng, setEditLng] = useState<number>(0);
  const [edit3t, setEdit3t] = useState<boolean>(false);
  const [schoolFeedback, setSchoolFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const isKorwilSession =
    session.authenticated && session.role === "korwil_3t";
  const isAdminSession =
    session.authenticated && session.role === "admin_dinas";
  const isGovernanceSession = isAdminSession || isKorwilSession;

  // Live faceted filter counts
  const chipCounts = useMemo(() => {
    let fastTrack = 0;
    let remote3t = 0;
    let manualReview = 0;
    let outside500m = 0;

    for (const r of reports) {
      const sch = schoolMap.get(r.school_id);
      if (
        r.is_safety_fast_track ||
        (r.status === "submitted" && r.ai_recommended_b === 5)
      ) {
        fastTrack += 1;
      }
      if (sch?.is_remote_3t) remote3t += 1;
      if (r.ai_needs_manual_review) manualReview += 1;
      if (r.needs_field_verification) outside500m += 1;
    }

    return {
      all: reports.length,
      fast_track: fastTrack,
      remote_3t: remote3t,
      manual_review: manualReview,
      outside_500m: outside500m,
    };
  }, [reports, schoolMap]);

  const specialChips: { id: SpecialFilter; label: string; count: number }[] = [
    { id: "all", label: "Semua Laporan", count: chipCounts.all },
    {
      id: "fast_track",
      label: "Darurat / Prioritas Survei",
      count: chipCounts.fast_track,
    },
    { id: "remote_3t", label: "Wilayah 3T", count: chipCounts.remote_3t },
    {
      id: "manual_review",
      label: "Perlu Telaah Manual",
      count: chipCounts.manual_review,
    },
    {
      id: "outside_500m",
      label: "Luar Radius 500 m",
      count: chipCounts.outside_500m,
    },
  ];

  const sortedQueue = useMemo(() => {
    const ordered = sortInternalTriageReports(reports);
    const q = searchQuery.trim().toLowerCase();

    return ordered.filter((r) => {
      const sch = schoolMap.get(r.school_id);
      if (q) {
        const matchesQuery =
          r.report_code.toLowerCase().includes(q) ||
          (sch?.name.toLowerCase().includes(q) ?? false) ||
          (sch?.npsn.includes(q) ?? false) ||
          (sch?.district.toLowerCase().includes(q) ?? false);
        if (!matchesQuery) return false;
      }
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
  }, [
    reports,
    schoolMap,
    searchQuery,
    categoryFilter,
    statusFilter,
    specialFilter,
  ]);

  const filteredDirectorySchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.npsn.includes(q) ||
        s.district.toLowerCase().includes(q)
    );
  }, [schools, schoolSearch]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    categoryFilter !== "all" ||
    statusFilter !== "all" ||
    specialFilter !== "all";

  const resetAllFilters = () => {
    setSearchQuery("");
    setCategoryFilter("all");
    setStatusFilter("all");
    setSpecialFilter("all");
  };

  const selectedReport =
    reports.find((r) => r.id === selectedReportId) ?? null;

  const openSchoolEditor = (school: School) => {
    if (isKorwilSession) return;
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
      setSchoolFeedback({
        ok: true,
        message: `Profil ${editingSchool.name} berhasil diperbarui (${editStudentCount} siswa terdaftar).`,
      });
      setEditingSchool(null);
    } else {
      setSchoolFeedback({ ok: false, message: res.error });
    }
  };

  const renderCardList = (className?: string) => (
    <div className={cn("space-y-3.5", className)}>
      {sortedQueue.map((report) => {
        const school = schoolMap.get(report.school_id);
        return (
          <PriorityExplainCard
            key={report.id}
            report={report}
            school={school}
            rank={null}
            blindAiPreview={report.status === "submitted"}
            footer={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#646964]">
                  <strong className="font-mono tabular-nums text-[#1a1c19]">
                    {report.photos_json.length} foto
                  </strong>{" "}
                  ·{" "}
                  {report.status === "submitted"
                    ? "Blind-First aktif: pilih nilai K & B mandiri sebelum membuka telaah AI"
                    : report.verification_tier === "korwil_3t"
                      ? "Diverifikasi melalui jalur Korwil 3T"
                      : "Diverifikasi petugas Dinas Kabupaten"}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedReportId(report.id)}
                  className={cn(
                    "scope-press min-h-9 rounded-lg px-3.5 py-1.5 text-xs font-semibold",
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
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Editorial Header */}
      <header className="border-b border-[#e2dfd6] pb-5">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
          <span className="rounded bg-[#f2f3fb] px-2 py-0.5 text-[#3b428a] ring-1 ring-[#cfd3ee]">
            Tata Kelola &amp; Verifikasi
          </span>
          <span>Dinas Pendidikan Kabupaten &amp; Korwil 3T</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
          Dasbor Verifikasi &amp; Pengaturan Prioritas
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
          Periksa bukti foto sekolah dengan mekanisme Blind-First anti-anchoring,
          tetapkan nilai akhir kerusakan dan keselamatan, atur bobot prioritas
          dalam batas kewajaran, serta kelola referensi jumlah siswa sekolah.
        </p>
      </header>

      {/* Role Session Banner */}
      {isGovernanceSession ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs",
            isKorwilSession
              ? "border-[#cfd3ee] bg-[#f2f3fb]/80"
              : "border-[#b6d8d2] bg-[#eaf4f2]/65"
          )}
        >
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white ring-1",
                isKorwilSession
                  ? "text-[#3b428a] ring-[#cfd3ee]"
                  : "text-[#134e4a] ring-[#b6d8d2]"
              )}
            >
              {isKorwilSession ? (
                <Compass className="h-4 w-4" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2 font-semibold text-[#1a1c19]">
                <span>{session.displayName}</span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ring-1",
                    isKorwilSession
                      ? "bg-white text-[#3b428a] ring-[#cfd3ee]"
                      : "bg-white text-[#134e4a] ring-[#b6d8d2]"
                  )}
                >
                  {isKorwilSession
                    ? `Korwil 3T · Lapis 1${session.district ? ` (${session.district})` : ""}`
                    : "Admin Dinas · Akses Penuh"}
                </span>
              </div>
              <p className="mt-0.5 text-[#535853]">
                {isKorwilSession
                  ? "Fokus verifikasi lapangan Lapis 1 sekolah wilayah 3T. Perubahan bobot, direktori SD, dan tahap anggaran dikunci khusus Admin Dinas."
                  : "Berwenang penuh memverifikasi laporan, memajukan 5 tahap perbaikan, memperbarui direktori SD, dan mengatur bobot prioritas."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isKorwilSession && specialFilter !== "remote_3t" && (
              <button
                type="button"
                onClick={() => setSpecialFilter("remote_3t")}
                className="scope-press rounded-lg bg-[#3b428a] px-3 py-1.5 font-semibold text-white hover:bg-[#2d336d]"
              >
                Saring Sekolah 3T ({chipCounts.remote_3t})
              </button>
            )}
            <Link
              href="/login"
              className="scope-press rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
            >
              Ganti Peran
            </Link>
          </div>
        </div>
      ) : (
        <CivicAlert
          variant="info"
          icon={<LogIn className="h-4 w-4" />}
          title="Masuk sebagai Admin Dinas atau Korwil 3T untuk menyimpan verifikasi & mutasi resmi"
          action={
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  loginSession({
                    role: "admin_dinas",
                    displayName: "Admin Dinas Pendidikan (Demo)",
                    isDemoSession: true,
                  })
                }
                className="scope-press inline-flex items-center gap-1 rounded-lg bg-[#134e4a] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
              >
                <Zap className="h-3.5 w-3.5" />
                Demo Admin Dinas
              </button>
              <button
                type="button"
                onClick={() =>
                  loginSession({
                    role: "korwil_3t",
                    district: "Semua Wilayah 3T",
                    displayName: "Korwil 3T (Demo)",
                    isDemoSession: true,
                  })
                }
                className="scope-press inline-flex items-center gap-1 rounded-lg border border-[#cfd3ee] bg-[#f2f3fb] px-2.5 py-1.5 text-xs font-semibold text-[#3b428a] hover:bg-[#e5e7f8]"
              >
                <Compass className="h-3.5 w-3.5" />
                Demo Korwil 3T
              </button>
              <Link
                href="/login"
                className="scope-press rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
              >
                /login
              </Link>
            </div>
          }
        >
          Header peran <code className="font-mono">X-Scope-Role</code> mengikuti
          sesi aktif Anda. Pilih akun demo 1-klik di samping atau masuk lewat{" "}
          <code className="font-mono">/login</code> untuk menyertakan token
          admin bila server mengaktifkannya.
        </CivicAlert>
      )}

      <KpiCards kpi={kpi} />

      {/* Bookmark-Style Dossier Tabs */}
      <BookmarkTabs
        ariaLabel="Sub-ruang kerja Dinas Pendidikan"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          {
            value: "antrean",
            label: "Antrean Verifikasi",
            count: reports.length,
            icon: <ClipboardList className="h-3.5 w-3.5" />,
          },
          {
            value: "bobot",
            label: "Bobot Prioritas & Riwayat",
            icon: <Scale className="h-3.5 w-3.5" />,
          },
          {
            value: "sekolah",
            label: "Direktori Sekolah",
            count: schools.length,
            icon: <Building2 className="h-3.5 w-3.5" />,
          },
        ]}
      />

      {/* Tab 1: Triage Queue */}
      {activeTab === "antrean" && (
        <div className="space-y-4">
          {/* Faceted Filter Toolbar */}
          <div className="space-y-3 rounded-xl border border-[#e2dfd6] bg-white p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {specialChips.map((chip) => {
                const isSelected = specialFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSpecialFilter(chip.id)}
                    className={cn(
                      "scope-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium",
                      isSelected
                        ? "bg-[#134e4a] font-semibold text-white shadow-xs"
                        : "bg-[#f1efe8] text-[#535853] hover:bg-[#e7e4dc] hover:text-[#1a1c19]"
                    )}
                  >
                    <span>{chip.label}</span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.2 font-mono text-[10px] font-bold tabular-nums",
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-white/80 text-[#535853]"
                      )}
                    >
                      {chip.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#efede6] pt-3 text-xs">
              <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#737873]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari sekolah, kode laporan, NPSN..."
                  className="min-h-9 w-full rounded-lg border border-[#cfc9bc] bg-[#faf9f5] py-1.5 pr-3 pl-8 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b] focus:border-[#134e4a] focus:bg-white"
                />
              </div>

              <select
                aria-label="Filter kategori kerusakan"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as DamageCategory | "all")
                }
                className="min-h-9 rounded-lg border border-[#cfc9bc] bg-[#faf9f5] px-3 py-1.5 font-medium text-[#1a1c19]"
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
                className="min-h-9 rounded-lg border border-[#cfc9bc] bg-[#faf9f5] px-3 py-1.5 font-medium text-[#1a1c19]"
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
                  onClick={resetAllFilters}
                  className="scope-press inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-[#134e4a] hover:bg-[#eaf4f2]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Atur Ulang Filter
                </button>
              )}

              <div className="ml-auto flex items-center gap-3">
                <span className="font-mono tabular-nums text-[#646964]">
                  Menampilkan{" "}
                  <strong className="text-[#1a1c19]">
                    {sortedQueue.length}
                  </strong>{" "}
                  laporan
                </span>

                <div className="hidden md:block">
                  <SegmentedTabs<TriageViewMode>
                    ariaLabel="Mode tampilan antrean"
                    size="compact"
                    options={VIEW_MODE_OPTIONS}
                    value={viewMode}
                    onChange={setViewMode}
                  />
                </div>
              </div>
            </div>
          </div>

          {sortedQueue.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#cfc9bc] bg-white px-6 py-12 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#e2dfd6] bg-[#faf9f5] text-[#646964]">
                <FilterX className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#1a1c19]">
                Tidak ada laporan yang cocok
              </h3>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#646964]">
                Ubah kata kunci pencarian atau atur ulang filter kategori dan
                status.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="scope-press mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#134e4a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Atur Ulang Filter
              </button>
            </div>
          ) : viewMode === "cards" ? (
            renderCardList()
          ) : (
            <>
              {renderCardList("md:hidden")}

              {/* High-Density Hairline Triage Table with Blind-First Masking on Submitted Reports */}
              <div className="hidden overflow-hidden rounded-xl border border-[#e2dfd6] bg-white md:block">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#e2dfd6] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#646964]">
                        <th className="px-4 py-3">Prioritas &amp; Skor</th>
                        <th className="px-4 py-3">Sekolah &amp; Kode</th>
                        <th className="px-4 py-3">Kategori &amp; Bukti</th>
                        <th className="px-4 py-3">Rubrik (K · B · D · T)</th>
                        <th className="px-4 py-3">Sinyal Lapangan</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efede6]">
                      {sortedQueue.map((report) => {
                        const school = schoolMap.get(report.school_id);
                        const isSubmitted = report.status === "submitted";
                        const effectiveK =
                          report.final_k ?? report.ai_recommended_k ?? 1;
                        const effectiveB =
                          report.final_b ?? report.ai_recommended_b ?? 1;
                        const isSuspected =
                          isSubmitted && report.ai_recommended_b === 5;
                        const isFinal = report.final_k !== null;

                        return (
                          <tr
                            key={report.id}
                            onClick={() => setSelectedReportId(report.id)}
                            className={cn(
                              "cursor-pointer align-top transition-colors hover:bg-[#faf9f5]",
                              report.is_safety_fast_track &&
                                "border-l-4 border-l-[#b42318] bg-[#fdfaf9]"
                            )}
                          >
                            {/* Col 1: Official Score OR Blind-First Unassessed Indicator */}
                            <td className="px-4 py-3.5">
                              {isSubmitted ? (
                                <div>
                                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#535853]">
                                    <EyeOff className="h-3.5 w-3.5 text-[#737873]" />
                                    Belum Dinilai
                                  </div>
                                  {isSuspected ? (
                                    <span className="mt-1 inline-flex items-center gap-1 rounded bg-[#fef8ec] px-1.5 py-0.5 text-[10px] font-semibold text-[#8f510d] ring-1 ring-[#eed39d]">
                                      <AlertTriangle className="h-3 w-3" />
                                      Prioritas Survei
                                    </span>
                                  ) : (
                                    <span className="mt-0.5 block text-[11px] text-[#737873]">
                                      Blind-First aktif
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <div
                                    className={cn(
                                      "font-mono text-base font-bold",
                                      report.is_safety_fast_track
                                        ? "text-[#9f1d22]"
                                        : "text-[#1a1c19]"
                                    )}
                                  >
                                    <SpringNumber
                                      value={report.priority_score}
                                      decimals={2}
                                    />
                                    <span className="font-sans text-[11px] font-normal text-[#737873]">
                                      /5,00
                                    </span>
                                  </div>
                                  {report.is_safety_fast_track ? (
                                    <span className="mt-1 inline-flex items-center gap-1 rounded bg-[#fdf2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9f1d22] ring-1 ring-[#efcaca]">
                                      <ShieldAlert className="h-3 w-3" />
                                      Darurat B=5
                                    </span>
                                  ) : (
                                    <span className="mt-0.5 block text-[11px] text-[#737873]">
                                      Skor resmi
                                    </span>
                                  )}
                                </>
                              )}
                            </td>

                            {/* Col 2: School + Code + Subtle Indigo Dot for 3T */}
                            <td className="px-4 py-3.5">
                              <div className="font-semibold text-[#1a1c19]">
                                {school?.name ?? "Sekolah"}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#646964]">
                                <span className="font-mono tabular-nums text-[#535853]">
                                  {report.report_code}
                                </span>
                                <span>·</span>
                                <span>{school?.district}</span>
                              </div>
                              {school?.is_remote_3t && (
                                <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#3b428a]">
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-1.5 rounded-full bg-[#3b428a]"
                                  />
                                  Wilayah 3T
                                </div>
                              )}
                            </td>

                            {/* Col 3: Category & Photo Proof (AI label hidden until verified) */}
                            <td className="px-4 py-3.5">
                              <div className="font-medium text-[#1a1c19]">
                                {CATEGORY_LABELS[report.category]}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#646964]">
                                <span className="font-mono font-semibold tabular-nums text-[#535853]">
                                  {report.photos_json.length} foto
                                </span>
                                <span>·</span>
                                <span>
                                  {report.ai_status === "fallback_manual"
                                    ? "Fallback manual"
                                    : isSubmitted
                                      ? "Telaah AI terkunci"
                                      : `AI: ${report.ai_severity ?? "–"}`}
                                </span>
                              </div>
                              {report.completion_photos_json.length > 0 && (
                                <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1b603b]">
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-1.5 rounded-full bg-[#1b603b]"
                                  />
                                  {report.completion_photos_json.length} bukti
                                  selesai
                                </div>
                              )}
                            </td>

                            {/* Col 4: Unified Monospace K·B·D·T Strip (K & B masked for submitted) */}
                            <td className="px-4 py-3.5">
                              <div className="inline-flex items-center gap-1.5 rounded-md border border-[#efede6] bg-[#faf9f5] px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-[#1a1c19]">
                                <span>K:{isSubmitted ? "–" : effectiveK}</span>
                                <span className="text-[#cfc9bc]">·</span>
                                <span
                                  className={
                                    !isSubmitted && effectiveB === 5
                                      ? "text-[#9f1d22]"
                                      : undefined
                                  }
                                >
                                  B:{isSubmitted ? "–" : effectiveB}
                                </span>
                                <span className="text-[#cfc9bc]">·</span>
                                <span>D:{report.score_d}</span>
                                <span className="text-[#cfc9bc]">·</span>
                                <span>T:{report.score_t}</span>
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#737873]">
                                <span className="font-mono font-semibold text-[#535853]">
                                  {isFinal ? "Final" : "Menunggu"}
                                </span>
                                <span>·</span>
                                <span className="font-mono tabular-nums">
                                  {report.affected_students} siswa
                                </span>
                              </div>
                            </td>

                            {/* Col 5: Field Signals */}
                            <td className="px-4 py-3.5">
                              <div className="flex flex-col items-start gap-1 text-[11px]">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1.5 font-medium tabular-nums",
                                    report.location_verified
                                      ? "text-[#1b603b]"
                                      : "text-[#8f510d]"
                                  )}
                                >
                                  <span
                                    aria-hidden="true"
                                    className={cn(
                                      "h-1.5 w-1.5 shrink-0 rounded-full",
                                      report.location_verified
                                        ? "bg-[#1b603b]"
                                        : "bg-[#8f510d]"
                                    )}
                                  />
                                  {report.location_verified
                                    ? `≤ 500 m (${formatDistance(report.distance_from_school_m)})`
                                    : `> 500 m (${formatDistance(report.distance_from_school_m)})`}
                                </span>

                                {report.ai_needs_manual_review && (
                                  <span className="inline-flex items-center gap-1.5 font-medium text-[#8f510d]">
                                    <span
                                      aria-hidden="true"
                                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#8f510d]"
                                    />
                                    Telaah Manual
                                  </span>
                                )}

                                {report.verification_tier && (
                                  <span className="text-[10px] text-[#646964]">
                                    Jalur:{" "}
                                    {report.verification_tier === "korwil_3t"
                                      ? "Korwil 3T"
                                      : "Dinas Kab."}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Col 6: Status */}
                            <td className="px-4 py-3.5">
                              <StatusBadge status={report.status} />
                            </td>

                            {/* Col 7: Action */}
                            <td className="px-4 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedReportId(report.id);
                                }}
                                className={cn(
                                  "scope-press min-h-8 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold",
                                  isSubmitted
                                    ? "bg-[#134e4a] text-white hover:bg-[#0e3b38]"
                                    : "border border-[#cfc9bc] bg-white text-[#1a1c19] hover:bg-[#f1efe8]"
                                )}
                              >
                                {isSubmitted
                                  ? "Tinjau & Verifikasi"
                                  : "Kelola Progres"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab 2: Priority Weights & Audit Trail */}
      {activeTab === "bobot" && <WeightConfigPanel />}

      {/* Tab 3: School Directory Governance */}
      {activeTab === "sekolah" && (
        <section className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efede6] bg-[#faf9f5] p-5">
            <div>
              <h2 className="text-base font-bold text-[#1a1c19]">
                Direktori &amp; Tata Kelola Profil SD Negeri
              </h2>
              <p className="mt-0.5 text-xs text-[#646964]">
                Jumlah siswa terdaftar, titik koordinat NPSN, dan status wilayah
                3T dikelola khusus oleh Admin Dinas agar batas pelaporan kepala
                sekolah tetap akurat.
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#737873]" />
              <input
                type="text"
                value={schoolSearch}
                onChange={(e) => setSchoolSearch(e.target.value)}
                placeholder="Cari sekolah atau NPSN..."
                className="min-h-9 w-full rounded-lg border border-[#cfc9bc] bg-white py-1.5 pr-3 pl-8 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b]"
              />
            </div>
          </div>

          <div className="space-y-4 p-5">
            {isKorwilSession && (
              <CivicAlert
                variant="info"
                icon={<Lock className="h-4 w-4" />}
                title="Mode Baca Saja untuk Akun Korwil 3T"
              >
                Pemutakhiran jumlah siswa terdaftar, koordinat NPSN, dan status
                wilayah 3T dibatasi khusus bagi Admin Dinas Pendidikan Kabupaten.
              </CivicAlert>
            )}

            {schoolFeedback && (
              <CivicAlert
                variant={schoolFeedback.ok ? "success" : "error"}
                title={
                  schoolFeedback.ok
                    ? "Profil sekolah diperbarui"
                    : "Gagal memperbarui profil sekolah"
                }
              >
                {schoolFeedback.message}
              </CivicAlert>
            )}

            {editingSchool && !isKorwilSession && (
              <form
                onSubmit={handleSaveSchool}
                className="space-y-3.5 rounded-xl border border-[#b6d8d2] bg-[#eaf4f2]/45 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[#1a1c19]">
                    Pemutakhiran Data: {editingSchool.name}{" "}
                    <span className="font-mono font-normal tabular-nums text-[#535853]">
                      (NPSN {editingSchool.npsn})
                    </span>
                  </div>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#134e4a] ring-1 ring-[#b6d8d2]">
                    Wewenang Admin Dinas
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
                      max={5000}
                      value={editStudentCount}
                      onChange={(e) =>
                        setEditStudentCount(Number(e.target.value))
                      }
                      className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 font-mono tabular-nums text-[#1a1c19]"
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
                      className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 font-mono tabular-nums text-[#1a1c19]"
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
                      className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 font-mono tabular-nums text-[#1a1c19]"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 font-medium text-[#1a1c19]">
                  <input
                    type="checkbox"
                    checked={edit3t}
                    onChange={(e) => setEdit3t(e.target.checked)}
                    className="rounded accent-[#3b428a]"
                  />
                  Tetapkan sebagai sekolah Wilayah 3T (mengaktifkan jalur
                  verifikasi berjenjang Korwil)
                </label>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSchool(null)}
                    className="scope-press min-h-9 rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-1.5 font-semibold text-[#535853] hover:bg-[#f1efe8]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#134e4a] px-3.5 py-1.5 font-semibold text-white hover:bg-[#0e3b38]"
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
                  <tr className="border-b border-[#e7e4dc] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#646964]">
                    <th className="px-3.5 py-2.5">Sekolah</th>
                    <th className="px-3.5 py-2.5">NPSN</th>
                    <th className="px-3.5 py-2.5">Kecamatan</th>
                    <th className="px-3.5 py-2.5">Siswa &amp; Sumber</th>
                    <th className="px-3.5 py-2.5">Koordinat</th>
                    <th className="px-3.5 py-2.5">Wilayah</th>
                    <th className="px-3.5 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efede6]">
                  {filteredDirectorySchools.map((sch) => {
                    const isEditingRow = editingSchool?.id === sch.id;
                    return (
                      <tr
                        key={sch.id}
                        className={cn(
                          "transition-colors",
                          isEditingRow
                            ? "bg-[#eaf4f2]/55"
                            : "hover:bg-[#faf9f5]"
                        )}
                      >
                        <td className="px-3.5 py-3 font-semibold text-[#1a1c19]">
                          {sch.name}
                        </td>
                        <td className="px-3.5 py-3 font-mono tabular-nums text-[#535853]">
                          {sch.npsn}
                        </td>
                        <td className="px-3.5 py-3 text-[#535853]">
                          {sch.district}
                        </td>
                        <td className="px-3.5 py-3">
                          <span className="font-mono font-semibold tabular-nums text-[#1a1c19]">
                            {sch.student_count}
                          </span>{" "}
                          <span className="ml-1 text-[11px] text-[#646964]">
                            (
                            {sch.student_count_source === "referensi_publik"
                              ? "Referensi"
                              : "Diperbarui Dinas"}
                            )
                          </span>
                        </td>
                        <td className="px-3.5 py-3 font-mono text-[11px] tabular-nums text-[#646964]">
                          {sch.latitude.toFixed(4)}, {sch.longitude.toFixed(4)}
                        </td>
                        <td className="px-3.5 py-3">
                          {sch.is_remote_3t ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3b428a]">
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 rounded-full bg-[#3b428a]"
                              />
                              Wilayah 3T
                            </span>
                          ) : (
                            <span className="text-[#646964]">Reguler</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-right">
                          <button
                            type="button"
                            disabled={isKorwilSession}
                            onClick={() => openSchoolEditor(sch)}
                            className="scope-press rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1a1c19] hover:bg-[#f1efe8] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Ubah Data
                          </button>
                        </td>
                      </tr>
                    );
                  })}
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
