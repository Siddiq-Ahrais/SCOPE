"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { AiAnalysisPanel } from "@/components/AiAnalysisPanel";
import { PhotoPrivacyEditor } from "@/components/PhotoPrivacyEditor";
import {
  CivicAlert,
  SpringNumber,
  StatusBadge,
} from "@/components/ui/CivicPrimitives";
import { formatDistance } from "@/lib/geo";
import {
  B_SCALE_LABELS,
  CATEGORY_LABELS,
  K_SCALE_LABELS,
  SCOPE_LABELS,
  STATUS_LABELS,
  calculatePriorityScore,
  calculateTotalWaitingMonths,
  getAllowedNextStatuses,
  isAiOfficerAgreed,
  mapStudentsToScoreD,
  mapWaitMonthsToScoreT,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type {
  CompletionPhoto,
  Report,
  ReportPhoto,
  ReportStatus,
  School,
  VerificationTier,
} from "@/lib/types";
import { cn, formatScoreId } from "@/lib/utils";
import { DamageOverlayImage } from "./DamageOverlayImage";
import { StatusTimeline } from "./StatusTimeline";

interface VerificationDrawerProps {
  report: Report | null;
  school: School | undefined;
  onClose: () => void;
}

/**
 * Blind-First Anti-Anchoring Verification Drawer:
 * - Hides AI's numeric K/B estimates, bounding boxes, and 5-part commentary on unverified
 *   (`submitted`) reports until the officer makes their initial independent K & B selection
 *   and explicitly reveals the AI technical review.
 * - Routes completion photo uploads through PhotoPrivacyEditor (preview + blur canvas + <= 200 KB)
 *   and enforces sequential status transitions + mandatory officer notes for Fast-Track B = 5.
 */
export function VerificationDrawer({
  report,
  school,
  onClose,
}: VerificationDrawerProps) {
  const {
    verifyReport,
    retriageReport,
    transitionReportStatus,
    weights,
    session,
    dataSource,
  } = useScopeStore();

  const isKorwilSession =
    session.authenticated && session.role === "korwil_3t";

  // Anti-anchoring: finalK & finalB initialize to null when report.status === 'submitted'
  const [finalK, setFinalK] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [finalB, setFinalB] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [aiRevealed, setAiRevealed] = useState<boolean>(false);
  const [affectedStudents, setAffectedStudents] = useState<number>(1);
  const [waitMonths, setWaitMonths] = useState<number>(0);
  const [tier, setTier] = useState<VerificationTier>("dinas_kabupaten");
  const [checklistProgress, setChecklistProgress] = useState<boolean[]>([]);
  const [officerNotes, setOfficerNotes] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [savingVerify, setSavingVerify] = useState(false);
  const [retriaging, setRetriaging] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const [statusNote, setStatusNote] = useState("");
  const [completionPhotos, setCompletionPhotos] = useState<CompletionPhoto[]>(
    []
  );
  const [flaggedCompIndices, setFlaggedCompIndices] = useState<number[]>([]);
  const [flaggedCompLabel, setFlaggedCompLabel] =
    useState<string>("Perlu Perbaikan");
  const [transitioning, setTransitioning] = useState(false);

  useEffect(() => {
    if (!report) return;
    setFinalK(report.final_k);
    setFinalB(report.final_b);
    // Blind-First: hide AI estimates on unverified submitted reports until revealed after K & B selection
    setAiRevealed(report.status !== "submitted");
    setAffectedStudents(report.affected_students);
    setWaitMonths(report.existing_wait_months);
    setTier(
      isKorwilSession
        ? "korwil_3t"
        : (report.verification_tier ??
            (school?.is_remote_3t ? "korwil_3t" : "dinas_kabupaten"))
    );
    setChecklistProgress(
      report.checklist_progress_json.length === report.ai_checklist_json.length
        ? report.checklist_progress_json
        : report.ai_checklist_json.map(() => false)
    );
    setOfficerNotes(report.officer_notes ?? "");
    setCompletionPhotos(report.completion_photos_json);
    setFlaggedCompIndices([]);
    setStatusNote("");
    setErrorMsg(null);
    setSuccessMsg(null);
    setConfirmDiscard(false);
  }, [report, school, isKorwilSession]);

  const isDirty = useMemo(() => {
    if (!report) return false;
    const defaultTier: VerificationTier = isKorwilSession
      ? "korwil_3t"
      : (report.verification_tier ??
          (school?.is_remote_3t ? "korwil_3t" : "dinas_kabupaten"));
    const checklistChanged = report.ai_checklist_json.some(
      (_, i) =>
        Boolean(checklistProgress[i]) !==
        Boolean(report.checklist_progress_json[i])
    );

    return (
      finalK !== report.final_k ||
      finalB !== report.final_b ||
      affectedStudents !== report.affected_students ||
      waitMonths !== report.existing_wait_months ||
      tier !== defaultTier ||
      officerNotes !== (report.officer_notes ?? "") ||
      checklistChanged ||
      statusNote.trim().length > 0 ||
      completionPhotos.length !== report.completion_photos_json.length
    );
  }, [
    report,
    school,
    isKorwilSession,
    finalK,
    finalB,
    affectedStudents,
    waitMonths,
    tier,
    officerNotes,
    checklistProgress,
    statusNote,
    completionPhotos.length,
  ]);

  const requestClose = useCallback(() => {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  }, [isDirty, confirmDiscard, onClose]);

  useEffect(() => {
    if (!report) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [report, requestClose]);

  const completionAsEditorPhotos = useMemo<ReportPhoto[]>(
    () =>
      completionPhotos.map((cp, idx) => ({
        index: idx,
        url: cp.url,
        size_kb: cp.size_kb,
        shot_type: idx === 0 ? "wide_shot" : "damage_detail",
      })),
    [completionPhotos]
  );

  if (!report) return null;

  const canRevealAi = finalK !== null && finalB !== null;
  const isAiVisible = aiRevealed || report.status !== "submitted";

  const previewScoreD = mapStudentsToScoreD(affectedStudents);
  const previewTotalWait = calculateTotalWaitingMonths(
    waitMonths,
    report.created_at
  );
  const previewScoreT = mapWaitMonthsToScoreT(previewTotalWait);
  const previewPriorityScore =
    finalK !== null && finalB !== null
      ? calculatePriorityScore({
          k: finalK,
          b: finalB,
          d: previewScoreD,
          t: previewScoreT,
          weights,
        })
      : null;

  const agreedPreview =
    isAiVisible && finalK !== null
      ? isAiOfficerAgreed(finalK, report.ai_recommended_k)
      : null;

  const isFastTrackLowDamageAnomaly =
    finalB === 5 && finalK !== null && finalK <= 2;

  const checkedCount = checklistProgress.filter(Boolean).length;
  const checklistTotal = report.ai_checklist_json.length;
  const allowedNextStatuses = getAllowedNextStatuses(report.status);

  const handleRetriage = async () => {
    setRetriaging(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await retriageReport(report.id);
      if (!res.ok) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          "Triase AI berhasil dijalankan ulang. Tetapkan nilai awal K & B Anda lalu buka telaah AI untuk membandingkan."
        );
      }
    } finally {
      setRetriaging(false);
    }
  };

  const handleSaveVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (finalK === null || finalB === null) {
      setErrorMsg(
        "Tetapkan nilai akhir Kerusakan (K) dan Keselamatan (B) terlebih dahulu sebelum menyimpan verifikasi."
      );
      return;
    }

    if (finalB === 5 && officerNotes.trim().length === 0) {
      setErrorMsg(
        "Penetapan Jalur Darurat Keselamatan (B = 5) wajib disertai Catatan Petugas / Berita Acara Ringkas yang menjelaskan dasar bahaya kritis."
      );
      return;
    }

    setSavingVerify(true);
    try {
      const res = await verifyReport(report.id, {
        final_k: finalK,
        final_b: finalB,
        affected_students: affectedStudents,
        existing_wait_months: waitMonths,
        verification_tier: isKorwilSession ? "korwil_3t" : tier,
        checklist_progress_json: checklistProgress,
        officer_notes: officerNotes,
      });

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }

      setAiRevealed(true);
      setConfirmDiscard(false);
      setSuccessMsg(
        `Verifikasi resmi tersimpan. Skor prioritas: ${formatScoreId(res.report.priority_score)}/5,00.`
      );
    } finally {
      setSavingVerify(false);
    }
  };

  const handleCompletionEditorChange = (nextPhotos: ReportPhoto[]) => {
    setCompletionPhotos(
      nextPhotos.map((p, idx) => ({
        index: idx,
        url: p.url,
        size_kb: p.size_kb,
      }))
    );
  };

  const handleTransitionStatus = async (nextStatus: ReportStatus) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setFlaggedCompIndices([]);
    setTransitioning(true);
    try {
      const res = await transitionReportStatus(report.id, {
        to_status: nextStatus,
        note: statusNote,
        completion_photos: completionPhotos,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        if (res.statusCode === 422) {
          setFlaggedCompIndices(
            res.flaggedPhotoIndices && res.flaggedPhotoIndices.length > 0
              ? res.flaggedPhotoIndices
              : [0]
          );
          setFlaggedCompLabel(
            res.code === "PRIVACY_HUMAN_SUBJECT"
              ? "Subjek Manusia"
              : res.code === "IRRELEVANT_COMPLETION_PHOTO"
                ? "Tidak Relevan"
                : "Wajah Terdeteksi"
          );
        }
        return;
      }
      setStatusNote("");
      setConfirmDiscard(false);
      setSuccessMsg(
        `Tahap perbaikan diperbarui menjadi "${STATUS_LABELS[nextStatus]}".`
      );
    } finally {
      setTransitioning(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Panel verifikasi ${report.report_code}`}
      className="fixed inset-0 z-50 flex items-end justify-end bg-[#181a18]/65 backdrop-blur-[1px] sm:items-stretch"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="scope-sheet-panel flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-[#f6f5f0] shadow-2xl sm:h-full sm:max-h-full sm:rounded-none">
        {/* Sticky Sheet Header */}
        <div className="sticky top-0 z-20 border-b border-[#e2dfd6] bg-white px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-md bg-[#1a1c19] px-2 py-0.5 font-mono font-semibold tabular-nums text-white">
                  {report.report_code}
                </span>
                <StatusBadge status={report.status} />
                <span className="font-medium text-[#535853]">
                  {CATEGORY_LABELS[report.category]}
                </span>
                {school?.is_remote_3t && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#f2f3fb] px-2 py-0.5 text-[11px] font-semibold text-[#3b428a] ring-1 ring-[#cfd3ee]">
                    <Compass className="h-3 w-3" />
                    Wilayah 3T
                  </span>
                )}
              </div>

              <h2 className="mt-1.5 truncate text-base font-bold text-[#1a1c19] sm:text-lg">
                {school?.name ?? "Verifikasi Lapangan"}
              </h2>
              <p className="mt-0.5 text-xs text-[#646964]">
                NPSN{" "}
                <span className="font-mono tabular-nums">{school?.npsn}</span> ·{" "}
                {school?.district} · Total terdaftar:{" "}
                <strong className="font-mono tabular-nums text-[#1a1c19]">
                  {school?.student_count ?? "–"} siswa
                </strong>
              </p>
            </div>

            <button
              type="button"
              onClick={requestClose}
              aria-label="Tutup panel verifikasi"
              className="scope-press rounded-lg border border-[#e2dfd6] bg-[#faf9f5] p-2 text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {confirmDiscard && (
            <CivicAlert
              variant="warning"
              className="mt-3"
              title="Ada perubahan penilaian yang belum disimpan"
              action={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="rounded-md border border-[#cfc9bc] bg-white px-2.5 py-1 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
                  >
                    Lanjut Menilai
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onClose();
                    }}
                    className="rounded-md bg-[#8f510d] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#703f0a]"
                  >
                    Buang &amp; Tutup
                  </button>
                </div>
              }
            >
              Tutup panel sekarang akan membatalkan pilihan skor atau catatan
              yang sedang Anda tulis.
            </CivicAlert>
          )}
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* 1. Evidence First: Raw Multi-Photo (AI overlays hidden until revealed in Blind-First mode) */}
          <section className="rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
                  1. Bukti Foto Lapangan
                  {isAiVisible ? " & Penandaan Spasial AI" : " (Foto Mentah — Blind-First)"}
                </h3>
              </div>
              <span className="text-[11px] text-[#737873]">
                {SCOPE_LABELS[report.damage_scope]}
              </span>
            </div>
            <DamageOverlayImage
              photos={report.photos_json}
              detections={isAiVisible ? report.ai_detections_json : []}
              completionPhotos={completionPhotos}
              defaultShowOverlay={isAiVisible}
            />
          </section>

          {/* Fallback Retriage Recovery */}
          {report.ai_status === "fallback_manual" && (
            <CivicAlert
              variant="warning"
              icon={<Sparkles className="h-4 w-4" />}
              title="Pra-triase VLM tidak tersedia (mode fallback manual)"
              action={
                <button
                  type="button"
                  disabled={retriaging}
                  onClick={handleRetriage}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#8f510d] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#73400a] disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", retriaging && "animate-spin")}
                  />
                  {retriaging
                    ? "Menjalankan Triase..."
                    : "Jalankan Ulang Triase AI"}
                </button>
              }
            >
              Anda tetap dapat menetapkan nilai akhir K dan B secara mandiri
              berdasarkan foto bukti &amp; pengecekan lapangan.
            </CivicAlert>
          )}

          {/* 2. Principal Description & GPS Proximity */}
          <section className="grid gap-3.5 sm:grid-cols-2">
            <div className="rounded-xl border border-[#e2dfd6] bg-white p-4 text-xs">
              <div className="font-semibold text-[#1a1c19]">
                Uraian Kepala Sekolah
              </div>
              <p className="mt-1.5 leading-relaxed text-[#535853]">
                {report.description}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-[#efede6] pt-2.5 text-[11px] text-[#646964]">
                <span>
                  Klaim siswa:{" "}
                  <strong className="font-mono tabular-nums text-[#1a1c19]">
                    {report.affected_students} anak
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Klaim tunggu awal:{" "}
                  <strong className="font-mono tabular-nums text-[#1a1c19]">
                    {report.existing_wait_months} bln
                  </strong>
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[#e2dfd6] bg-white p-4 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#1a1c19]">
                <MapPin className="h-3.5 w-3.5 text-[#134e4a]" />
                Validasi Jarak GPS Pelapor
              </div>
              <p
                className={cn(
                  "mt-1 font-medium leading-relaxed tabular-nums",
                  report.location_verified
                    ? "text-[#1b603b]"
                    : "text-[#8f510d]"
                )}
              >
                {report.location_verified
                  ? `Dalam radius sekolah (${formatDistance(report.distance_from_school_m)})`
                  : `Di luar radius 500 m (${formatDistance(report.distance_from_school_m)}) — cocokkan Foto #1 tampak depan & konfirmasi Korwil.`}
              </p>
              <p className="mt-2 border-t border-[#efede6] pt-2 text-[11px] leading-relaxed text-[#646964]">
                Koordinat &gt; 500 m tidak membatalkan laporan wilayah 3T yang
                dikirim dari titik sinyal desa; verifikator memvalidasi fisik
                melalui papan nama sekolah.
              </p>
            </div>
          </section>

          {/* 3. Field Inspection Checklist */}
          {checklistTotal > 0 && (
            <section className="rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
                  2. Daftar Periksa Inspeksi Lapangan
                </h3>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#134e4a]">
                  {checkedCount}/{checklistTotal} diperiksa
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f1efe8]">
                <div
                  style={{
                    width: `${(checkedCount / Math.max(1, checklistTotal)) * 100}%`,
                  }}
                  className="h-full rounded-full bg-[#134e4a] transition-all duration-150"
                />
              </div>

              <div className="mt-3 space-y-2">
                {report.ai_checklist_json.map((item, idx) => {
                  const checked = Boolean(checklistProgress[idx]);
                  return (
                    <label
                      key={item}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors",
                        checked
                          ? "border-[#b6d8d2] bg-[#eaf4f2]/50 text-[#1a1c19]"
                          : "border-[#efede6] bg-[#faf9f5] text-[#1a1c19] hover:border-[#cfc9bc]"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          setChecklistProgress((prev) =>
                            report.ai_checklist_json.map((_, i) =>
                              i === idx ? nextVal : Boolean(prev[i])
                            )
                          );
                        }}
                        className="mt-0.5 rounded accent-[#134e4a]"
                      />
                      <span className="leading-relaxed">{item}</span>
                    </label>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. Blind-First Officer Decision Surface */}
          <form
            onSubmit={handleSaveVerification}
            className="space-y-4 rounded-xl border border-[#b6d8d2] bg-white p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efede6] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#1a1c19]">
                  3. Penilaian Mandiri (Blind-First) &amp; Koreksi Data
                </h3>
                <p className="text-[11px] text-[#646964]">
                  Keputusan manusia bersifat otoritatif; sistem menghitung skor
                  akhir secara deterministik.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {agreedPreview !== null && (
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ring-1",
                      agreedPreview
                        ? "bg-[#edf7f1] text-[#1b603b] ring-[#b8dfc6]"
                        : "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]"
                    )}
                  >
                    {agreedPreview
                      ? "Selaras AI (|ΔK| ≤ 1)"
                      : "Koreksi petugas (|ΔK| > 1)"}
                  </span>
                )}
                {previewPriorityScore !== null && (
                  <span className="rounded-md bg-[#eaf4f2] px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-[#134e4a] ring-1 ring-[#b6d8d2]">
                    Skor:{" "}
                    <SpringNumber value={previewPriorityScore} decimals={2} />
                    /5,00
                  </span>
                )}
              </div>
            </div>

            {report.status === "submitted" && !isAiVisible && (
              <CivicAlert
                variant="warning"
                icon={<EyeOff className="h-4 w-4" />}
                title="Mode Blind-First Anti-Anchoring Aktif"
              >
                Estimasi angka K/B, penandaan kotak deteksi, dan komentar AI
                sengaja disembunyikan terlebih dahulu. Pilih penilaian awal{" "}
                <strong>K</strong> dan <strong>B</strong> berdasarkan foto
                bukti, lalu buka telaah AI untuk membandingkan sebelum
                menyimpan.
              </CivicAlert>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1a1c19]">
                  Tingkat Kerusakan Fisik — K (1–5) *
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {([1, 2, 3, 4, 5] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={finalK === val}
                      onClick={() => setFinalK(val)}
                      className={cn(
                        "scope-press min-h-11 rounded-lg border py-2 font-mono text-xs font-bold tabular-nums",
                        finalK === val
                          ? "border-[#134e4a] bg-[#134e4a] text-white shadow-xs ring-2 ring-[#134e4a]/25"
                          : "border-[#cfc9bc] bg-[#faf9f5] text-[#1a1c19] hover:border-[#134e4a]/60 hover:bg-[#f1efe8]"
                      )}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 min-h-[1.25rem] text-[11px] text-[#535853] transition-opacity duration-150">
                  {finalK
                    ? K_SCALE_LABELS[finalK]
                    : "Belum dipilih — ketuk angka 1 sampai 5"}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1a1c19]">
                  Risiko Keselamatan — B (1–5) *
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {([1, 2, 3, 4, 5] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={finalB === val}
                      onClick={() => setFinalB(val)}
                      className={cn(
                        "scope-press min-h-11 rounded-lg border py-2 font-mono text-xs font-bold tabular-nums",
                        finalB === val
                          ? val === 5
                            ? "border-[#9f1d22] bg-[#9f1d22] text-white shadow-xs ring-2 ring-[#9f1d22]/25"
                            : "border-[#134e4a] bg-[#134e4a] text-white shadow-xs ring-2 ring-[#134e4a]/25"
                          : "border-[#cfc9bc] bg-[#faf9f5] text-[#1a1c19] hover:border-[#134e4a]/60 hover:bg-[#f1efe8]"
                      )}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 min-h-[1.25rem] text-[11px] text-[#535853] transition-opacity duration-150">
                  {finalB
                    ? B_SCALE_LABELS[finalB]
                    : "Belum dipilih — ketuk angka 1 sampai 5"}
                </p>
                {finalB === 5 && (
                  <p className="mt-1.5 flex items-center gap-1 rounded-md bg-[#fdf2f2] px-2 py-1 text-[11px] font-semibold text-[#9f1d22] ring-1 ring-[#efcaca]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    Mengaktifkan Jalur Darurat Keselamatan (B = 5) · Catatan
                    berita acara wajib diisi
                  </p>
                )}
              </div>
            </div>

            {/* Blind-First Reveal Gate */}
            <div className="rounded-lg border border-[#e7e4dc] bg-[#faf9f5] p-3.5">
              {!isAiVisible ? (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs">
                    <div className="font-semibold text-[#1a1c19]">
                      Telaah Teknis AI Terkunci (Anti-Anchoring)
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#646964]">
                      {canRevealAi
                        ? "Penilaian awal K dan B Anda telah dipilih. Anda kini dapat membuka telaah AI untuk pemeriksaan silang."
                        : "Pilih nilai awal K dan B di atas terlebih dahulu agar tombol pembuka telaah AI aktif."}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canRevealAi}
                    onClick={() => setAiRevealed(true)}
                    className="scope-press inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#134e4a] bg-[#eaf4f2] px-3.5 py-1.5 text-xs font-semibold text-[#134e4a] hover:bg-[#dceee9] disabled:cursor-not-allowed disabled:border-[#e2dfd6] disabled:bg-[#f1efe8] disabled:text-[#8b8f8b]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Buka Telaah AI Setelah Penilaian Awal
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {report.ai_recommended_k !== null && finalK !== null && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#e2dfd6] bg-white px-3 py-2 text-xs">
                      <span className="font-medium text-[#535853]">
                        Perbandingan Penilaian:
                      </span>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                        <span className="font-semibold text-[#134e4a]">
                          Petugas: K={finalK} · B={finalB ?? "–"}
                        </span>
                        <span className="text-[#cfc9bc]">vs</span>
                        <span className="text-[#535853]">
                          AI: K={report.ai_recommended_k} · B=
                          {report.ai_recommended_b ?? "–"}
                        </span>
                      </div>
                    </div>
                  )}
                  <AiAnalysisPanel report={report} />
                </div>
              )}
            </div>

            {isFastTrackLowDamageAnomaly && (
              <CivicAlert
                variant="warning"
                icon={<AlertTriangle className="h-4 w-4" />}
                title={`Catatan Audit Otomatis: Fast-Track B = 5 pada K = ${finalK}`}
              >
                Sistem akan menandai kombinasi kerusakan ringan (K ≤ 2) dengan
                darurat B = 5 pada log audit terbuka. Jelaskan dasar ancaman
                jiwa secara spesifik di catatan petugas.
              </CivicAlert>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="verify-students"
                    className="text-xs font-semibold text-[#3d423d]"
                  >
                    Koreksi Siswa Terdampak (Maks.{" "}
                    {school?.student_count ?? "–"})
                  </label>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#134e4a]">
                    D = {previewScoreD}/5
                  </span>
                </div>
                <input
                  id="verify-students"
                  type="number"
                  min={1}
                  max={school?.student_count ?? 3000}
                  value={affectedStudents}
                  onChange={(e) => setAffectedStudents(Number(e.target.value))}
                  className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1a1c19]"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="verify-wait"
                    className="text-xs font-semibold text-[#3d423d]"
                  >
                    Koreksi Lama Tunggu Awal (Bulan)
                  </label>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#134e4a]">
                    T = {previewScoreT}/5 ({previewTotalWait} bln)
                  </span>
                </div>
                <input
                  id="verify-wait"
                  type="number"
                  min={0}
                  max={240}
                  value={waitMonths}
                  onChange={(e) => setWaitMonths(Number(e.target.value))}
                  className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1a1c19]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="verify-tier"
                  className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                >
                  Jalur Kewenangan Verifikasi
                </label>
                <select
                  id="verify-tier"
                  disabled={isKorwilSession}
                  value={isKorwilSession ? "korwil_3t" : tier}
                  onChange={(e) => setTier(e.target.value as VerificationTier)}
                  className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-sm text-[#1a1c19] disabled:bg-[#f1efe8] disabled:text-[#535853]"
                >
                  <option value="dinas_kabupaten">
                    Dinas Pendidikan Kabupaten (Verifikator Teknis)
                  </option>
                  <option value="korwil_3t">
                    Korwil / Pengawas Kecamatan 3T (Verifikasi Berjenjang Lapis
                    1)
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="verify-notes"
                  className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                >
                  Catatan Petugas / Berita Acara Ringkas
                  {finalB === 5 && (
                    <span className="ml-1.5 text-[#9f1d22]">
                      (Wajib untuk Darurat B = 5)
                    </span>
                  )}
                </label>
                <textarea
                  id="verify-notes"
                  rows={2}
                  required={finalB === 5}
                  value={officerNotes}
                  onChange={(e) => setOfficerNotes(e.target.value)}
                  placeholder={
                    finalB === 5
                      ? "Wajib jelaskan dasar bahaya kritis mengancam jiwa berdasarkan temuan lapangan..."
                      : "Catat hasil pengecekan fisik di lapangan (berita acara verifikasi Dinas/Korwil)..."
                  }
                  className="w-full rounded-lg border border-[#cfc9bc] bg-white p-2.5 text-sm text-[#1a1c19] placeholder:text-[#8b8f8b]"
                />
              </div>
            </div>

            {errorMsg && <CivicAlert variant="error">{errorMsg}</CivicAlert>}

            {successMsg && (
              <CivicAlert variant="success">{successMsg}</CivicAlert>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingVerify}
                className="scope-press inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0e3b38] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {savingVerify
                  ? "Menyimpan Verifikasi..."
                  : "Simpan Verifikasi & Hitung Skor Resmi"}
              </button>
            </div>
          </form>

          {/* 5. 5-Status Sequential Lifecycle & PhotoPrivacyEditor for Completion Proof */}
          <section className="space-y-4 rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1a1c19]">
                4. Linimasa 5 Tahap Perbaikan &amp; Bukti Selesai
              </h3>
              {report.status === "submitted" && (
                <span className="text-[11px] text-[#8f510d]">
                  Selesaikan verifikasi di atas sebelum lanjut ke tahap anggaran
                </span>
              )}
            </div>

            <StatusTimeline
              currentStatus={report.status}
              history={report.status_history}
              completionPhotos={completionPhotos}
            />

            {report.status !== "submitted" && isKorwilSession && (
              <CivicAlert
                variant="info"
                icon={<Lock className="h-4 w-4" />}
                title="Transisi Tahap Anggaran & Selesai Khusus Admin Dinas Kabupaten"
              >
                Akun Korwil 3T berwenang pada verifikasi lapangan Lapis 1.
                Pembaruan status <em>Dianggarkan</em>,{" "}
                <em>Dalam Perbaikan</em>, hingga unggah foto <em>Selesai</em>{" "}
                dilakukan oleh Admin Dinas Pendidikan Kabupaten.
              </CivicAlert>
            )}

            {report.status !== "submitted" && !isKorwilSession && (
              <div className="space-y-3.5 border-t border-[#efede6] pt-4">
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Catatan perubahan tahap (ditampilkan terbuka pada linimasa publik)..."
                  className="min-h-10 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b]"
                />

                {report.status !== "completed" && (
                  <div className="space-y-2.5 rounded-xl border border-[#e7e4dc] bg-[#faf9f5] p-3.5">
                    <div className="text-xs">
                      <div className="font-semibold text-[#1a1c19]">
                        Editor Foto Bukti Pasca-Perbaikan (Wajib untuk Status
                        Selesai)
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#646964]">
                        Foto selesai melewati kompresi ≤ 200 KB, kuas sensor
                        wajah lokal, serta penyaringan Dual-Gate VLM server
                        untuk mencegah foto manusia atau bukti perbaikan fiktif.
                      </p>
                    </div>

                    <PhotoPrivacyEditor
                      photos={completionAsEditorPhotos}
                      onChange={handleCompletionEditorChange}
                      schoolName={school?.name}
                      mode="completion"
                      dataSource={dataSource}
                      flaggedIndices={flaggedCompIndices}
                      flaggedReasonLabel={flaggedCompLabel}
                      onClearFlaggedIndex={(idx) =>
                        setFlaggedCompIndices((prev) =>
                          prev.filter((i) => i !== idx)
                        )
                      }
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {(["budgeted", "in_progress", "completed"] as const).map(
                    (st) => {
                      const isCurrent = report.status === st;
                      const isAllowedNext = allowedNextStatuses.includes(st);
                      const needsPhoto =
                        st === "completed" && completionPhotos.length === 0;
                      const isDisabled =
                        isCurrent || !isAllowedNext || transitioning;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleTransitionStatus(st)}
                          title={
                            isCurrent
                              ? "Tahap aktif saat ini"
                              : !isAllowedNext
                                ? `Transisi harus berurutan. Tahap berikutnya yang sah: ${allowedNextStatuses.map((s) => STATUS_LABELS[s]).join(", ") || "Sudah selesai"}`
                                : needsPhoto
                                  ? "Unggah minimal 1 foto pasca-perbaikan terlebih dahulu"
                                  : undefined
                          }
                          className={cn(
                            "scope-press min-h-10 rounded-lg px-3.5 py-2 text-xs font-semibold",
                            isCurrent || !isAllowedNext
                              ? "cursor-not-allowed border border-[#efede6] bg-[#f1efe8] text-[#8b8f8b]"
                              : st === "completed"
                                ? needsPhoto
                                  ? "border border-[#b8dfc6] bg-[#edf7f1] text-[#1b603b] hover:bg-[#dff1e5]"
                                  : "bg-[#1b603b] text-white hover:bg-[#144a2d]"
                                : "border border-[#134e4a] bg-[#eaf4f2] text-[#134e4a] hover:bg-[#dceee9]"
                          )}
                        >
                          {isAllowedNext ? "Lanjut ke: " : ""}
                          {STATUS_LABELS[st]}
                          {isAllowedNext && needsPhoto && " (Perlu Foto)"}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
