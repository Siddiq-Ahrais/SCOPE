"use client";

import React, { useId, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Columns2,
  Compass,
  Download,
  ExternalLink,
  FileJson,
  FilterX,
  History,
  MessageSquareWarning,
  Printer,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { DamageOverlayImage } from "@/components/DamageOverlayImage";
import { PriorityExplainCard } from "@/components/PriorityExplainCard";
import { StatusTimeline } from "@/components/StatusTimeline";
import {
  CivicAlert,
  CivicDialog,
  CollapsibleDisclosure,
  PairedComparisonBar,
  PartitionBar,
  SegmentedTabs,
  SpringNumber,
  type PartitionSegment,
  type SegmentedTabOption,
} from "@/components/ui/CivicPrimitives";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  calculateTotalWaitingMonths,
  partitionPublicReports,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type {
  DamageCategory,
  PublicFeedbackIssueType,
  PublicFeedbackRelation,
  Report,
} from "@/lib/types";
import {
  cn,
  escapeCsvCell,
  formatActorRoleLabel,
  formatDateTimeId,
  formatScoreId,
} from "@/lib/utils";

type PublicTab = "verified" | "pending";
type CategoryFilter = DamageCategory | "all";

const CATEGORY_TABS: SegmentedTabOption<CategoryFilter>[] = [
  { value: "all", label: "Semua Kategori", mobileLabel: "Semua" },
  { value: "atap", label: "Atap", mobileLabel: "Atap" },
  { value: "sanitasi", label: "Sanitasi", mobileLabel: "Sanitasi" },
  { value: "kelistrikan", label: "Kelistrikan", mobileLabel: "Listrik" },
];

const RELATION_LABELS: Record<PublicFeedbackRelation, string> = {
  orang_tua: "Orang Tua Siswa",
  komite_sekolah: "Komite Sekolah",
  kepala_sekolah: "Kepala Sekolah / Guru",
  warga: "Masyarakat Umum",
};

const ISSUE_TYPE_LABELS: Record<PublicFeedbackIssueType, string> = {
  konfirmasi_sesuai: "Konfirmasi — Perbaikan sesuai fakta lapangan",
  belum_tuntas: "Sanggahan — Perbaikan fisik belum tuntas",
  foto_tidak_sesuai: "Sanggahan — Foto bukti tidak sesuai kondisi nyata",
  kualitas_kurang: "Sanggahan — Kualitas pengerjaan kurang layak",
};

function triggerBlobDownload(
  content: string,
  filename: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export default function PublikPage() {
  const {
    reports,
    schoolMap,
    weights,
    weightHistory,
    kpi,
    publicFeedbacks,
    submitPublicAuditFeedback,
  } = useScopeStore();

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
  const [showWeightAuditLog, setShowWeightAuditLog] = useState(false);
  const weightLogId = useId();

  // Citizen Audit / Dispute Modal state (Task 8)
  const [feedbackTargetReport, setFeedbackTargetReport] =
    useState<Report | null>(null);
  const [fbName, setFbName] = useState("");
  const [fbRelation, setFbRelation] =
    useState<PublicFeedbackRelation>("orang_tua");
  const [fbIssueType, setFbIssueType] =
    useState<PublicFeedbackIssueType>("belum_tuntas");
  const [fbComment, setFbComment] = useState("");
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbConfirmation, setFbConfirmation] = useState<string | null>(null);

  const partitioned = useMemo(
    () => partitionPublicReports(reports),
    [reports]
  );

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

  const feedbackByReportId = useMemo(() => {
    const map = new Map<string, typeof publicFeedbacks>();
    for (const fb of publicFeedbacks) {
      const list = map.get(fb.report_id) ?? [];
      list.push(fb);
      map.set(fb.report_id, list);
    }
    return map;
  }, [publicFeedbacks]);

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

  const wDamagePct = Math.round(weights.w_damage * 100);
  const wSafetyPct = Math.round(weights.w_safety * 100);
  const wStudentsPct = Math.round(weights.w_students * 100);
  const wWaitingPct = Math.round(weights.w_waiting * 100);

  const activeWeightSegments = useMemo<PartitionSegment[]>(
    () => [
      {
        id: "pub-k",
        label: "Kerusakan (K)",
        shortLabel: "K",
        valuePct: wDamagePct,
        colorClass: "bg-[#134e4a]",
      },
      {
        id: "pub-b",
        label: "Keselamatan (B)",
        shortLabel: "B",
        valuePct: wSafetyPct,
        colorClass: "bg-[#9f1d22]",
      },
      {
        id: "pub-d",
        label: "Siswa (D)",
        shortLabel: "D",
        valuePct: wStudentsPct,
        colorClass: "bg-[#3b428a]",
      },
      {
        id: "pub-t",
        label: "Tunggu (T)",
        shortLabel: "T",
        valuePct: wWaitingPct,
        colorClass: "bg-[#a16207]",
      },
    ],
    [wDamagePct, wSafetyPct, wStudentsPct, wWaitingPct]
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

  const handleExportCsv = () => {
    const headers = [
      "Peringkat_Resmi",
      "Kode_Laporan",
      "Nama_Sekolah",
      "NPSN",
      "Kecamatan",
      "Wilayah_3T",
      "Kategori",
      "Status",
      "Darurat_FastTrack",
      "Skor_Prioritas",
      "K",
      "B",
      "D",
      "T",
      "Siswa_Terdampak",
      "Total_Tunggu_Bulan",
      "Bobot_Aktif_KBDT",
    ];
    const weightStr = `${wDamagePct}/${wSafetyPct}/${wStudentsPct}/${wWaitingPct}`;
    const rows = partitioned.verified_ranked.map((r, idx) => {
      const sch = schoolMap.get(r.school_id);
      const totalWait = calculateTotalWaitingMonths(
        r.existing_wait_months,
        r.created_at
      );
      return [
        idx + 1,
        r.report_code,
        sch?.name ?? "-",
        sch?.npsn ?? "-",
        sch?.district ?? "-",
        sch?.is_remote_3t ? "Ya (3T)" : "Reguler",
        CATEGORY_LABELS[r.category],
        STATUS_LABELS[r.status],
        r.is_safety_fast_track ? "Ya (B=5)" : "Tidak",
        formatScoreId(r.priority_score),
        r.final_k ?? r.ai_recommended_k ?? "",
        r.final_b ?? r.ai_recommended_b ?? "",
        r.score_d,
        r.score_t,
        r.affected_students,
        totalWait,
        weightStr,
      ]
        .map(escapeCsvCell)
        .join(",");
    });

    const csvBody = `\uFEFF${[headers.join(","), ...rows].join("\r\n")}`;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(
      csvBody,
      `SCOPE-Antrean-Prioritas-${stamp}.csv`,
      "text/csv;charset=utf-8;"
    );
  };

  const handleExportJson = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      source: "SCOPE — Papan Transparansi Publik",
      active_weights: {
        w_damage: weights.w_damage,
        w_safety: weights.w_safety,
        w_students: weights.w_students,
        w_waiting: weights.w_waiting,
      },
      weight_audit_history: weightHistory,
      kpi_summary: kpi,
      verified_ranked: partitioned.verified_ranked.map((r, idx) => {
        const sch = schoolMap.get(r.school_id);
        return {
          rank: idx + 1,
          report_code: r.report_code,
          school_name: sch?.name ?? null,
          npsn: sch?.npsn ?? null,
          district: sch?.district ?? null,
          is_remote_3t: sch?.is_remote_3t ?? false,
          category: r.category,
          status: r.status,
          priority_score: r.priority_score,
          is_safety_fast_track: r.is_safety_fast_track,
          final_k: r.final_k,
          final_b: r.final_b,
          score_d: r.score_d,
          score_t: r.score_t,
          affected_students: r.affected_students,
        };
      }),
      pending_verification_count: partitioned.pending_verification.length,
    };

    const stamp = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(
      JSON.stringify(payload, null, 2),
      `SCOPE-Ringkasan-Publik-${stamp}.json`,
      "application/json;charset=utf-8;"
    );
  };

  const handleOpenFeedbackModal = (report: Report) => {
    setFeedbackTargetReport(report);
    setFbName("");
    setFbRelation("orang_tua");
    setFbIssueType("belum_tuntas");
    setFbComment("");
    setFbError(null);
  };

  const handleSubmitFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackTargetReport) return;
    if (fbComment.trim().length < 10) {
      setFbError(
        "Tuliskan rincian observasi lapangan minimal 10 karakter agar masukan dapat ditindaklanjuti."
      );
      return;
    }

    submitPublicAuditFeedback({
      report_id: feedbackTargetReport.id,
      report_code: feedbackTargetReport.report_code,
      reporter_name: fbName,
      reporter_relation: fbRelation,
      issue_type: fbIssueType,
      comment: fbComment,
    });

    const code = feedbackTargetReport.report_code;
    setEverExpandedIds((ev) => ({ ...ev, [feedbackTargetReport.id]: true }));
    setExpandedIds((prev) => ({ ...prev, [feedbackTargetReport.id]: true }));
    setFeedbackTargetReport(null);
    setFbConfirmation(
      `Catatan audit sosial untuk laporan ${code} berhasil direkam dan ditampilkan pada rincian laporan.`
    );
    setTimeout(() => setFbConfirmation(null), 6000);
  };

  const activeList =
    activeTab === "verified" ? verifiedFiltered : pendingFiltered;

  return (
    <div className="space-y-6">
      {/* Editorial Public Header + Export & Print Social Auditing Bar */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e2dfd6] pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
            <span className="rounded bg-[#edf7f1] px-2 py-0.5 text-[#1b603b] ring-1 ring-[#b8dfc6]">
              Akses Terbuka · Tanpa Login
            </span>
            <span>Papan Transparansi &amp; Audit Sosial</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
            Urutan Prioritas &amp; Progres Perbaikan Sekolah
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
            Peringkat resmi hanya memuat laporan terverifikasi Dinas Pendidikan
            atau Korwil 3T. Bobot rumus aktif, riwayat audit perubahan bobot,
            dan bukti foto sebelum–sesudah dibuka agar Komite Sekolah serta
            orang tua dapat mengawal anggaran secara nyata.
          </p>
        </div>

        <div className="scope-no-print flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => window.print()}
            className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
          >
            <Printer className="h-3.5 w-3.5 text-[#134e4a]" />
            Cetak Ringkasan
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
          >
            <Download className="h-3.5 w-3.5 text-[#134e4a]" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
          >
            <FileJson className="h-3.5 w-3.5 text-[#134e4a]" />
            JSON
          </button>
        </div>
      </header>

      {/* Open Governance Band (Task 9): 3T Equity Lead-Time KPI + Active Weights & Audit History */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Left (5 cols): 3T Equity Verification Lead-Time KPI */}
        <article className="flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
                <Clock className="h-4 w-4" />
                <span>KPI Keadilan Verifikasi 3T</span>
              </div>
              {fastTrackCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded bg-[#fdf2f2] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#9f1d22] ring-1 ring-[#efcaca]">
                  <ShieldAlert className="h-3 w-3" />
                  {fastTrackCount} Darurat B=5
                </span>
              )}
            </div>

            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <div className="text-2xl font-bold tracking-[-0.02em] text-[#1a1c19]">
                <SpringNumber
                  value={kpi.avg_lead_time_hours}
                  decimals={1}
                  suffix=" jam"
                  fallback="Belum tersedia"
                />
              </div>
              <span className="font-mono text-[11px] tabular-nums text-[#646964]">
                {kpi.verified_count}/{kpi.total_reports} terverifikasi
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#646964]">
              Perbandingan rata-rata waktu verifikasi sekolah reguler melawan
              jalur Korwil wilayah 3T.
            </p>
          </div>

          <PairedComparisonBar
            primaryLabel="Sekolah Reguler (Dinas Kab.)"
            primaryValue={kpi.avg_lead_time_normal_hours}
            primaryColorClass="bg-[#535853]"
            secondaryLabel="Wilayah 3T (Jalur Korwil)"
            secondaryValue={kpi.avg_lead_time_3t_hours}
            secondaryColorClass="bg-[#3b428a]"
            unit=" jam"
            decimals={1}
            className="mt-4 border-t border-[#efede6] pt-3"
          />
        </article>

        {/* Right (7 cols): Active Priority Weights + Public Audit Log */}
        <article className="flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5 lg:col-span-7">
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
                  <Scale className="h-4 w-4" />
                  <span>Bobot Prioritas Aktif &amp; Audit Perubahan Rumus</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#646964]">
                  Kunci anti-manipulasi: Kerusakan (K) + Keselamatan (B) wajib ≥
                  60% (saat ini{" "}
                  <strong className="font-mono text-[#1a1c19]">
                    {wDamagePct + wSafetyPct}%
                  </strong>
                  ). Setiap perubahan bobot oleh Dinas tercatat terbuka di bawah.
                </p>
              </div>
              <span className="rounded bg-[#f1efe8] px-2 py-1 font-mono text-xs font-bold tabular-nums text-[#1a1c19]">
                {wDamagePct}/{wSafetyPct}/{wStudentsPct}/{wWaitingPct}
              </span>
            </div>

            <PartitionBar
              segments={activeWeightSegments}
              thresholdPct={60}
              thresholdLabel="Min. K+B 60%"
              size="sm"
              showLegend={true}
              interactiveTooltip={true}
            />
          </div>

          <div className="mt-4 border-t border-[#efede6] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[11px] text-[#646964]">
                Entri terakhir:{" "}
                <strong className="text-[#1a1c19]">
                  {weightHistory[0]?.reason ?? "Konfigurasi standar awal"}
                </strong>
              </span>
              <button
                type="button"
                aria-expanded={showWeightAuditLog}
                aria-controls={weightLogId}
                onClick={() => setShowWeightAuditLog((v) => !v)}
                className="scope-press scope-no-print inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] px-2.5 py-1 text-xs font-semibold text-[#134e4a] hover:bg-[#eaf4f2]"
              >
                <History className="h-3.5 w-3.5" />
                <span>
                  {showWeightAuditLog
                    ? "Tutup Riwayat Bobot"
                    : `Riwayat Audit Bobot (${weightHistory.length})`}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-200",
                    showWeightAuditLog && "rotate-180"
                  )}
                />
              </button>
            </div>

            <CollapsibleDisclosure open={showWeightAuditLog} id={weightLogId}>
              <ol className="mt-3 divide-y divide-[#efede6] rounded-lg border border-[#efede6] bg-[#faf9f5] text-xs">
                {weightHistory.map((h, idx) => (
                  <li key={h.id} className="space-y-1 px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold tabular-nums text-[#1a1c19]">
                          K {Math.round(h.w_damage * 100)}% · B{" "}
                          {Math.round(h.w_safety * 100)}% · D{" "}
                          {Math.round(h.w_students * 100)}% · T{" "}
                          {Math.round(h.w_waiting * 100)}%
                        </span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#535853] ring-1 ring-[#e2dfd6]">
                          {formatActorRoleLabel(h.changed_by_role)}
                        </span>
                        {idx === 0 && (
                          <span className="rounded bg-[#eaf4f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#134e4a]">
                            Aktif
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[10px] tabular-nums text-[#737873]">
                        {formatDateTimeId(h.created_at)}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#535853]">
                      {h.reason ?? "Penyesuaian bobot prioritas."}
                    </p>
                  </li>
                ))}
              </ol>
            </CollapsibleDisclosure>
          </div>
        </article>
      </section>

      {fbConfirmation && (
        <CivicAlert variant="success" icon={<CheckCircle2 className="h-4 w-4" />}>
          {fbConfirmation}
        </CivicAlert>
      )}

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

        {/* Category Tabs + 3T Toggle + Search Bar */}
        <div className="scope-no-print flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#e2dfd6] bg-white p-3">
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

      {/* Public Report Cards + Collapsible Gallery, Timeline & Citizen Audit Notes */}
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
            const isPhotosRedacted =
              Boolean(report.photos_redacted) ||
              (report.ai_status === "fallback_manual" &&
                report.status === "submitted" &&
                !report.verified_at);
            const hasBeforeAfterProof =
              report.status === "completed" &&
              report.completion_photos_json.length > 0 &&
              report.photos_json.length > 0 &&
              !isPhotosRedacted;
            const officialRank =
              activeTab === "verified"
                ? (officialRankById.get(report.id) ?? idx + 1)
                : null;
            const osmUrl = school
              ? `https://www.openstreetmap.org/?mlat=${school.latitude}&mlon=${school.longitude}#map=16/${school.latitude}/${school.longitude}`
              : null;
            const reportFeedbacks = feedbackByReportId.get(report.id) ?? [];

            return (
              <div key={report.id} className="space-y-2">
                <PriorityExplainCard
                  report={report}
                  school={school}
                  rank={officialRank}
                  footer={
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#646964]">
                        {isPhotosRedacted ? (
                          <span className="font-medium text-[#8f510d]">
                            Foto ditahan sementara (menunggu saringan/verifikasi)
                          </span>
                        ) : (
                          <span>
                            <strong className="font-mono tabular-nums text-[#1a1c19]">
                              {report.photos_json.length} foto
                            </strong>{" "}
                            kerusakan terbuka
                          </span>
                        )}
                        {report.completion_photos_json.length > 0 && (
                          <span className="font-medium text-[#1b603b]">
                            ·{" "}
                            <strong className="font-mono tabular-nums">
                              {report.completion_photos_json.length} bukti
                              selesai
                            </strong>
                          </span>
                        )}
                        {reportFeedbacks.length > 0 && (
                          <span className="font-medium text-[#8f510d]">
                            · {reportFeedbacks.length} catatan warga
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

                      <div className="scope-no-print flex flex-wrap items-center gap-2">
                        {report.status === "completed" && (
                          <button
                            type="button"
                            onClick={() => handleOpenFeedbackModal(report)}
                            className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#eed39d] bg-[#fef8ec] px-3 py-1.5 text-xs font-semibold text-[#8f510d] hover:bg-[#fcefda]"
                          >
                            <MessageSquareWarning className="h-3.5 w-3.5" />
                            Sanggahan / Konfirmasi Warga
                          </button>
                        )}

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

                {/* Smooth CSS Grid Disclosure */}
                <CollapsibleDisclosure open={isExpanded}>
                  {shouldRenderDrawerBody && (
                    <div className="space-y-5 rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
                      <div>
                        <h4 className="mb-3 text-xs font-semibold text-[#535853]">
                          Galeri Bukti Terbuka &amp; Penandaan Titik Kerusakan
                        </h4>
                        {isPhotosRedacted ? (
                          <CivicAlert
                            variant="warning"
                            title="Foto Disembunyikan Sementara Demi Perlindungan Privasi"
                          >
                            {report.photos_redaction_message ||
                              "Foto belum melewati penyaringan VLM otomatis (mode fallback/karantina) dan ditahan dari tampilan publik hingga petugas Dinas/Korwil selesai memverifikasi secara manual."}
                          </CivicAlert>
                        ) : (
                          <DamageOverlayImage
                            photos={report.photos_json}
                            detections={report.ai_detections_json}
                            completionPhotos={report.completion_photos_json}
                            defaultCompareMode={Boolean(
                              compareModeIds[report.id]
                            )}
                          />
                        )}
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

                      {/* Recorded Community Social Audit Feedbacks */}
                      {reportFeedbacks.length > 0 && (
                        <div className="border-t border-[#efede6] pt-4">
                          <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#1a1c19]">
                            <MessageSquareWarning className="h-3.5 w-3.5 text-[#8f510d]" />
                            Catatan Audit Sosial Warga &amp; Komite Sekolah (
                            {reportFeedbacks.length})
                          </h4>
                          <div className="divide-y divide-[#efede6] rounded-lg border border-[#e2dfd6] bg-[#faf9f5] text-xs">
                            {reportFeedbacks.map((fb) => (
                              <div key={fb.id} className="space-y-1 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-[#1a1c19]">
                                      {fb.reporter_name}
                                    </span>
                                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#535853] ring-1 ring-[#e2dfd6]">
                                      {RELATION_LABELS[fb.reporter_relation]}
                                    </span>
                                    <span
                                      className={cn(
                                        "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                        fb.issue_type === "konfirmasi_sesuai"
                                          ? "bg-[#edf7f1] text-[#1b603b]"
                                          : "bg-[#fef8ec] text-[#8f510d]"
                                      )}
                                    >
                                      {ISSUE_TYPE_LABELS[fb.issue_type]}
                                    </span>
                                  </div>
                                  <span className="font-mono text-[10px] tabular-nums text-[#737873]">
                                    {formatDateTimeId(fb.created_at)}
                                  </span>
                                </div>
                                <p className="leading-relaxed text-[#454a45]">
                                  {fb.comment}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </CollapsibleDisclosure>
              </div>
            );
          })
        )}
      </div>

      {/* Citizen Audit / Dispute Modal on Completed Reports (Task 8) */}
      <CivicDialog
        open={feedbackTargetReport !== null}
        onClose={() => setFeedbackTargetReport(null)}
        maxWidthClass="max-w-lg"
        icon={<MessageSquareWarning className="h-5 w-5" />}
        title={`Sanggahan / Konfirmasi Warga — ${feedbackTargetReport?.report_code ?? ""}`}
        subtitle={
          feedbackTargetReport
            ? `${schoolMap.get(feedbackTargetReport.school_id)?.name ?? "Sekolah"} · Bantu pastikan status "Selesai" sesuai fakta fisik di lapangan.`
            : undefined
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setFeedbackTargetReport(null)}
              className="scope-press min-h-9 rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#535853] hover:bg-[#f1efe8]"
            >
              Batal
            </button>
            <button
              type="submit"
              form="public-audit-feedback-form"
              className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#134e4a] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Kirim Catatan Audit
            </button>
          </>
        }
      >
        <form
          id="public-audit-feedback-form"
          onSubmit={handleSubmitFeedback}
          className="space-y-3.5 text-xs"
        >
          {fbError && <CivicAlert variant="error">{fbError}</CivicAlert>}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="fb-relation"
                className="mb-1 block font-semibold text-[#3d423d]"
              >
                Peran Pelapor
              </label>
              <select
                id="fb-relation"
                value={fbRelation}
                onChange={(e) =>
                  setFbRelation(e.target.value as PublicFeedbackRelation)
                }
                className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 text-xs text-[#1a1c19]"
              >
                {(
                  Object.keys(RELATION_LABELS) as PublicFeedbackRelation[]
                ).map((rel) => (
                  <option key={rel} value={rel}>
                    {RELATION_LABELS[rel]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fb-name"
                className="mb-1 block font-semibold text-[#3d423d]"
              >
                Nama / Inisial (Opsional)
              </label>
              <input
                id="fb-name"
                type="text"
                value={fbName}
                onChange={(e) => setFbName(e.target.value)}
                placeholder="Contoh: Ibu Rina (Komite)"
                className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="fb-issue"
              className="mb-1 block font-semibold text-[#3d423d]"
            >
              Jenis Masukan Lapangan
            </label>
            <select
              id="fb-issue"
              value={fbIssueType}
              onChange={(e) =>
                setFbIssueType(e.target.value as PublicFeedbackIssueType)
              }
              className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-2.5 py-2 text-xs text-[#1a1c19]"
            >
              {(
                Object.keys(ISSUE_TYPE_LABELS) as PublicFeedbackIssueType[]
              ).map((kind) => (
                <option key={kind} value={kind}>
                  {ISSUE_TYPE_LABELS[kind]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="fb-comment"
              className="mb-1 block font-semibold text-[#3d423d]"
            >
              Observasi / Catatan Lapangan (Min. 10 karakter) *
            </label>
            <textarea
              id="fb-comment"
              rows={3}
              value={fbComment}
              onChange={(e) => {
                setFbComment(e.target.value);
                if (fbError) setFbError(null);
              }}
              placeholder="Contoh: Pipa toilet siswa sudah diganti rapi dan lantai tidak lagi menggenang, atau jelaskan bagian yang belum diperbaiki..."
              className="w-full rounded-lg border border-[#cfc9bc] bg-white p-2.5 text-xs leading-relaxed text-[#1a1c19] placeholder:text-[#8b8f8b]"
            />
          </div>

          <p className="text-[11px] leading-relaxed text-[#646964]">
            Catatan tersimpan lokal pada sesi audit peramban ini untuk
            demonstrasi mekanisme <em>Social Auditing</em> masyarakat tanpa
            perlu login.
          </p>
        </form>
      </CivicDialog>
    </div>
  );
}
