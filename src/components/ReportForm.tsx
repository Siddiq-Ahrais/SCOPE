"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Lock,
  MapPin,
  Navigation,
  Paintbrush,
  Send,
  ShieldCheck,
} from "lucide-react";
import { AiAnalysisPanel } from "@/components/AiAnalysisPanel";
import {
  CivicAlert,
  CivicDialog,
  CommandCombobox,
  SpringNumber,
  type CommandComboboxOption,
} from "@/components/ui/CivicPrimitives";
import { evaluateSchoolProximity, formatDistance } from "@/lib/geo";
import {
  CATEGORY_LABELS,
  SCOPE_LABELS,
  STATUS_LABELS,
  mapStudentsToScoreD,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type {
  DamageCategory,
  DamageScope,
  Report,
  ReportPhoto,
  ReportStatus,
} from "@/lib/types";
import { createReportSchema } from "@/lib/validators";
import { cn, formatScoreId } from "@/lib/utils";
import { DamageOverlayImage } from "./DamageOverlayImage";
import { PhotoPrivacyEditor } from "./PhotoPrivacyEditor";

export interface ReportFormProgress {
  step1SchoolReady: boolean;
  step2DetailsReady: boolean;
  step3PhotosReady: boolean;
  step3HasPrivacyError: boolean;
  step4GpsCaptured: boolean;
  isSubmitted: boolean;
}

interface ReportFormProps {
  onProgressChange?: (progress: ReportFormProgress) => void;
}

type PhotoRejectionKind =
  | "privacy_face"
  | "privacy_human"
  | "irrelevant"
  | "duplicate"
  | null;

/**
 * Sectioned field report form with NPSN session lock for Kepala Sekolah,
 * keyboard-navigable CommandCombobox, Dual-Gate HTTP 422 handling,
 * 5-part AI technical feedback, and demo-only GPS simulation controls.
 */
export function ReportForm({ onProgressChange }: ReportFormProps = {}) {
  const {
    schools,
    schoolMap,
    session,
    dataSource,
    submitReport,
    setRole,
  } = useScopeStore();

  const isSchoolLockedBySession =
    session.authenticated &&
    session.role === "kepala_sekolah" &&
    Boolean(session.schoolId && schoolMap.has(session.schoolId));

  const [schoolId, setSchoolId] = useState(
    (isSchoolLockedBySession && session.schoolId) || schools[0]?.id || ""
  );
  const [category, setCategory] = useState<DamageCategory>("atap");
  const [damageScope, setDamageScope] = useState<DamageScope>("ruang_tertentu");
  const [affectedStudents, setAffectedStudents] = useState<number>(28);
  const [existingWaitMonths, setExistingWaitMonths] = useState<number>(0);
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<ReportPhoto[]>([]);
  const [allowSinglePhotoEmergency, setAllowSinglePhotoEmergency] =
    useState(false);

  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string>(
    "Belum diambil — tekan Ambil Lokasi Saat Ini (opsional bila sinyal sulit)."
  );
  const [gpsLoading, setGpsLoading] = useState(false);

  // Lapis-3 Final Attestation Modal
  const [showAttestationModal, setShowAttestationModal] = useState(false);
  const [attestDataTruth, setAttestDataTruth] = useState(false);
  const [attestPrivacySafe, setAttestPrivacySafe] = useState(false);

  // Error states (Validation, HTTP 409 duplicate, HTTP 422 Dual-Gate)
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [conflictInfo, setConflictInfo] = useState<{
    code: string;
    status: string;
    message: string;
  } | null>(null);
  const [flaggedPhotoIndices, setFlaggedPhotoIndices] = useState<number[]>([]);
  const [photoRejectionKind, setPhotoRejectionKind] =
    useState<PhotoRejectionKind>(null);
  const [photoRejectionMessage, setPhotoRejectionMessage] = useState<
    string | null
  >(null);
  const [openBlurRequest, setOpenBlurRequest] = useState<{
    index: number;
    nonce: number;
  } | null>(null);

  const [submittedResult, setSubmittedResult] = useState<Report | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Auto-bind schoolId whenever Kepala Sekolah session binds to a school
  useEffect(() => {
    if (
      session.authenticated &&
      session.role === "kepala_sekolah" &&
      session.schoolId
    ) {
      const bound = schoolMap.get(session.schoolId);
      if (bound) {
        setSchoolId(bound.id);
        setAffectedStudents((prev) =>
          prev > bound.student_count ? bound.student_count : prev
        );
      }
    }
  }, [session.authenticated, session.role, session.schoolId, schoolMap]);

  const schoolOptions = useMemo<CommandComboboxOption[]>(
    () =>
      schools.map((s) => ({
        id: s.id,
        title: s.name,
        code: `NPSN ${s.npsn}`,
        subtitle: `${s.district} · ${s.student_count} siswa terdaftar`,
        badgeText: s.is_remote_3t ? "Wilayah 3T" : undefined,
        badgeTone: "indigo",
        keywords: `${s.name} ${s.npsn} ${s.district}`,
      })),
    [schools]
  );

  const effectiveSchoolId =
    isSchoolLockedBySession && session.schoolId ? session.schoolId : schoolId;

  const selectedSchool = useMemo(
    () => schoolMap.get(effectiveSchoolId) ?? schools[0],
    [schoolMap, effectiveSchoolId, schools]
  );

  const handleSelectSchool = (nextId: string) => {
    if (isSchoolLockedBySession) return;
    setSchoolId(nextId);
    setConflictInfo(null);
    const found = schoolMap.get(nextId);
    if (found && affectedStudents > found.student_count) {
      setAffectedStudents(found.student_count);
    }
  };

  const proximityPreview = useMemo(() => {
    if (!selectedSchool) return null;
    if (lat === null || lng === null) return null;
    return evaluateSchoolProximity(
      lat,
      lng,
      selectedSchool.latitude,
      selectedSchool.longitude
    );
  }, [lat, lng, selectedSchool]);

  const descLen = description.trim().length;
  const step1SchoolReady = Boolean(selectedSchool);
  const step2DetailsReady =
    descLen >= 15 &&
    affectedStudents >= 1 &&
    affectedStudents <= (selectedSchool?.student_count ?? 5000);
  const step3PhotosReady =
    (allowSinglePhotoEmergency ? photos.length >= 1 : photos.length >= 2) &&
    flaggedPhotoIndices.length === 0;
  const step4GpsCaptured = lat !== null && lng !== null;

  useEffect(() => {
    onProgressChange?.({
      step1SchoolReady,
      step2DetailsReady,
      step3PhotosReady,
      step3HasPrivacyError: flaggedPhotoIndices.length > 0,
      step4GpsCaptured,
      isSubmitted: submittedResult !== null,
    });
  }, [
    onProgressChange,
    step1SchoolReady,
    step2DetailsReady,
    step3PhotosReady,
    flaggedPhotoIndices.length,
    step4GpsCaptured,
    submittedResult,
  ]);

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsStatusMsg(
        "Peramban tidak mendukung GPS. Laporan tetap dapat dikirim dan ditandai untuk konfirmasi Korwil/lapangan."
      );
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatusMsg("Koordinat lokasi perangkat berhasil direkam.");
        setGpsLoading(false);
      },
      (err) => {
        setGpsStatusMsg(
          `Lokasi belum dapat diakses (${err.message}). Laporan tetap bisa dikirim dengan penanda konfirmasi lapangan.`
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSimulateGps = (mode: "near" | "far") => {
    if (!selectedSchool || dataSource !== "demo") return;
    if (mode === "near") {
      setLat(Number((selectedSchool.latitude + 0.0004).toFixed(6)));
      setLng(Number((selectedSchool.longitude + 0.0003).toFixed(6)));
      setGpsStatusMsg("Simulasi titik lokasi di halaman sekolah (≤ 500 m).");
    } else {
      setLat(Number((selectedSchool.latitude + 0.012).toFixed(6)));
      setLng(Number((selectedSchool.longitude + 0.009).toFixed(6)));
      setGpsStatusMsg(
        "Simulasi pengiriman dari titik sinyal balai desa (> 500 m dari sekolah)."
      );
    }
  };

  const handleValidateBeforeAttest = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: string[] = [];
    setConflictInfo(null);

    if (!selectedSchool) {
      errs.push("Pilih SD Negeri dari daftar terlebih dahulu.");
    } else if (
      affectedStudents < 1 ||
      affectedStudents > selectedSchool.student_count
    ) {
      errs.push(
        `Jumlah siswa terdampak langsung harus antara 1 sampai ${selectedSchool.student_count} (total siswa ${selectedSchool.name}).`
      );
    }

    if (!allowSinglePhotoEmergency && photos.length < 2) {
      errs.push(
        "Unggah minimal 2 foto (Foto #1 Tampak Depan sekolah + Foto #2 Detail kerusakan), atau centang opsi koneksi terbatas."
      );
    }

    if (flaggedPhotoIndices.length > 0) {
      errs.push(
        `Masih ada foto yang perlu diperbaiki/diganti sebelum dikirim (Foto #${flaggedPhotoIndices.map((i) => i + 1).join(", #")}).`
      );
    }

    const parsed = createReportSchema.safeParse({
      school_id: selectedSchool?.id ?? "",
      category,
      damage_scope: damageScope,
      description,
      affected_students: affectedStudents,
      existing_wait_months: existingWaitMonths,
      photos,
      privacy_attested: true,
      reported_lat: lat,
      reported_lng: lng,
    });

    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        if (!errs.includes(issue.message)) errs.push(issue.message);
      });
    }

    if (errs.length > 0) {
      setFormErrors(errs);
      return;
    }

    setFormErrors([]);
    setAttestDataTruth(false);
    setAttestPrivacySafe(false);
    setShowAttestationModal(true);
  };

  const handleConfirmFinalSubmit = async () => {
    if (!selectedSchool || !attestDataTruth || !attestPrivacySafe || submitting) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitReport({
        school_id: selectedSchool.id,
        category,
        damage_scope: damageScope,
        description,
        affected_students: affectedStudents,
        existing_wait_months: existingWaitMonths,
        photos,
        reported_lat: lat,
        reported_lng: lng,
      });

      setShowAttestationModal(false);

      if (!result.ok) {
        if (result.statusCode === 409) {
          setConflictInfo({
            code: result.existingReportCode ?? "Aktif",
            status: result.existingStatus ?? "submitted",
            message: result.error,
          });
          setPhotoRejectionKind(null);
          setPhotoRejectionMessage(null);
          setFlaggedPhotoIndices([]);
          setFormErrors([]);
        } else if (
          result.statusCode === 422 ||
          result.code === "PRIVACY_FACE_DETECTED" ||
          result.code === "PRIVACY_HUMAN_SUBJECT" ||
          result.code === "IRRELEVANT_PHOTO" ||
          result.code === "DUPLICATE_PHOTO_HASH"
        ) {
          const indices =
            result.flaggedPhotoIndices && result.flaggedPhotoIndices.length > 0
              ? result.flaggedPhotoIndices
              : [0];
          const kind: PhotoRejectionKind =
            result.code === "PRIVACY_HUMAN_SUBJECT"
              ? "privacy_human"
              : result.code === "IRRELEVANT_PHOTO" ||
                  result.outcome === "rejected_irrelevant"
                ? "irrelevant"
                : result.code === "DUPLICATE_PHOTO_HASH"
                  ? "duplicate"
                  : "privacy_face";

          setFlaggedPhotoIndices(indices);
          setPhotoRejectionKind(kind);
          setPhotoRejectionMessage(result.error);
          setFormErrors([]);
        } else {
          setPhotoRejectionKind(null);
          setPhotoRejectionMessage(null);
          setFormErrors([result.error]);
        }
        return;
      }

      setConflictInfo(null);
      setFlaggedPhotoIndices([]);
      setPhotoRejectionKind(null);
      setPhotoRejectionMessage(null);
      setFormErrors([]);
      setSubmittedResult(result.report);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForNewReport = () => {
    setSubmittedResult(null);
    setDescription("");
    setPhotos([]);
    setExistingWaitMonths(0);
    setFormErrors([]);
    setConflictInfo(null);
    setFlaggedPhotoIndices([]);
    setPhotoRejectionKind(null);
    setPhotoRejectionMessage(null);
  };

  const flaggedBadgeLabel =
    photoRejectionKind === "privacy_human"
      ? "Subjek Manusia"
      : photoRejectionKind === "irrelevant"
        ? "Foto Tidak Relevan"
        : photoRejectionKind === "duplicate"
          ? "Foto Duplikat"
          : "Wajah Terdeteksi";

  if (submittedResult) {
    const school = schoolMap.get(submittedResult.school_id);
    return (
      <div className="overflow-hidden rounded-xl border border-[#b8dfc6] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efede6] bg-[#edf7f1]/65 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#1b603b]" />
            <div>
              <div className="font-mono text-xs font-bold tabular-nums text-[#1b603b]">
                {submittedResult.report_code}
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-[#1a1c19]">
                Laporan Berhasil Diterima Sistem
              </h2>
              <p className="mt-0.5 text-xs text-[#535853]">
                {school?.name} · Status saat ini:{" "}
                <strong className="text-[#1a1c19]">
                  Terkirim (Menunggu Verifikasi Petugas)
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetForNewReport}
            className="scope-press min-h-10 rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-2 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
          >
            Buat Laporan Lain
          </button>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid divide-y divide-[#efede6] overflow-hidden rounded-lg border border-[#e7e4dc] bg-[#faf9f5] text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <div className="text-[#646964]">Status Lokasi GPS</div>
              <div className="mt-1 font-semibold tabular-nums text-[#1a1c19]">
                {submittedResult.location_verified
                  ? `Dalam radius sekolah (${formatDistance(submittedResult.distance_from_school_m)})`
                  : `Luar 500 m / tanpa GPS (${formatDistance(submittedResult.distance_from_school_m)}) · konfirmasi Korwil`}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[#646964]">Status Telaah Visual</div>
              <div className="mt-1 font-mono font-semibold tabular-nums text-[#1a1c19]">
                {submittedResult.ai_status === "fallback_manual"
                  ? "Telaah Manual Petugas"
                  : `${submittedResult.ai_severity ?? "Selesai"} (Est. K=${submittedResult.ai_recommended_k ?? "–"}, B=${submittedResult.ai_recommended_b ?? "–"})`}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[#646964]">Pemetaan Dampak &amp; Skor Awal</div>
              <div className="mt-1 font-mono font-semibold tabular-nums text-[#1a1c19]">
                D={submittedResult.score_d}/5 (
                {submittedResult.affected_students} siswa) · T=
                {submittedResult.score_t}/5 · Skor{" "}
                {formatScoreId(submittedResult.priority_score)}/5,00
              </div>
            </div>
          </div>

          <AiAnalysisPanel report={submittedResult} />

          <DamageOverlayImage
            photos={submittedResult.photos_json}
            detections={submittedResult.ai_detections_json}
          />

          <div className="flex flex-wrap items-center gap-2.5 border-t border-[#efede6] pt-4">
            <Link
              href="/dinas"
              onClick={() => {
                if (!session.authenticated) setRole("admin_dinas");
              }}
              className="scope-press inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0e3b38]"
            >
              Buka di Dasbor Verifikasi Dinas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/publik"
              className="scope-press inline-flex min-h-10 items-center rounded-lg border border-[#cfc9bc] bg-white px-4 py-2 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
            >
              Pantau di Papan Publik
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleValidateBeforeAttest}
      className="divide-y divide-[#efede6] overflow-hidden rounded-xl border border-[#e2dfd6] bg-white"
    >
      {/* Section 01: School Identity (Auto-Locked for Logged-In Kepala Sekolah) */}
      <fieldset id="step-sekolah" className="space-y-3.5 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <legend className="text-sm font-bold text-[#1a1c19]">
            <span className="mr-2 rounded bg-[#eaf4f2] px-1.5 py-0.5 font-mono text-xs text-[#134e4a]">
              01
            </span>
            {isSchoolLockedBySession
              ? "Identitas SD Negeri (Terkunci Sesi NPSN)"
              : "Pilih SD Negeri"}
          </legend>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#646964]">
            <Lock className="h-3 w-3 text-[#134e4a]" />
            Jumlah siswa dikelola Dinas Pendidikan
          </span>
        </div>

        {isSchoolLockedBySession && selectedSchool ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#b6d8d2] bg-[#eaf4f2]/50 px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#1a1c19]">
                  {selectedSchool.name}
                </span>
                <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#535853] ring-1 ring-[#e2dfd6]">
                  NPSN {selectedSchool.npsn}
                </span>
                {selectedSchool.is_remote_3t && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#f2f3fb] px-2 py-0.5 text-[10px] font-semibold text-[#3b428a] ring-1 ring-[#cfd3ee]">
                    <Compass className="h-3 w-3" />
                    Wilayah 3T
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#535853]">
                {selectedSchool.district} · Total siswa terdaftar:{" "}
                <strong className="font-mono tabular-nums text-[#1a1c19]">
                  {selectedSchool.student_count} siswa
                </strong>
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-[#134e4a] ring-1 ring-[#b6d8d2]">
              <Lock className="h-3 w-3" />
              Terikat Akun Kepsek
            </span>
          </div>
        ) : (
          <>
            <CommandCombobox
              options={schoolOptions}
              value={selectedSchool?.id ?? ""}
              onChange={handleSelectSchool}
              placeholder="Cari nama SD Negeri, kecamatan, atau ketik NPSN (tekan /)..."
              enableSlashShortcut={true}
            />

            {selectedSchool && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#535853]">
                <span>
                  NPSN{" "}
                  <strong className="font-mono tabular-nums text-[#1a1c19]">
                    {selectedSchool.npsn}
                  </strong>
                </span>
                <span>·</span>
                <span>{selectedSchool.district}</span>
                <span>·</span>
                <span>
                  Total terdaftar:{" "}
                  <strong className="font-mono tabular-nums text-[#1a1c19]">
                    {selectedSchool.student_count} siswa
                  </strong>
                </span>
                {selectedSchool.is_remote_3t && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#f2f3fb] px-2 py-0.5 text-[11px] font-semibold text-[#3b428a] ring-1 ring-[#cfd3ee]">
                    <Compass className="h-3 w-3" />
                    Wilayah 3T · Jalur Korwil
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </fieldset>

      {/* Section 02: Damage Scope & Direct Student Impact */}
      <fieldset id="step-detail" className="space-y-4 p-5 sm:p-6">
        <legend className="text-sm font-bold text-[#1a1c19]">
          <span className="mr-2 rounded bg-[#eaf4f2] px-1.5 py-0.5 font-mono text-xs text-[#134e4a]">
            02
          </span>
          Detail Kerusakan &amp; Dampak Belajar
        </legend>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="scope-category"
              className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
            >
              Kategori Kerusakan
            </label>
            <select
              id="scope-category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as DamageCategory);
                setConflictInfo(null);
              }}
              className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2.5 text-sm text-[#1a1c19] focus:border-[#134e4a]"
            >
              {(Object.keys(CATEGORY_LABELS) as DamageCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="scope-damage-scope"
              className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
            >
              Cakupan Area Terdampak
            </label>
            <select
              id="scope-damage-scope"
              value={damageScope}
              onChange={(e) => setDamageScope(e.target.value as DamageScope)}
              className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2.5 text-sm text-[#1a1c19] focus:border-[#134e4a]"
            >
              {(Object.keys(SCOPE_LABELS) as DamageScope[]).map((sc) => (
                <option key={sc} value={sc}>
                  {SCOPE_LABELS[sc]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="scope-affected-students"
                className="text-xs font-semibold text-[#3d423d]"
              >
                Siswa Terdampak Langsung
              </label>
              <span className="rounded-md bg-[#eaf4f2] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#134e4a] ring-1 ring-[#b6d8d2]">
                <SpringNumber
                  value={mapStudentsToScoreD(affectedStudents || 1)}
                  decimals={0}
                  prefix="Skor D = "
                  suffix="/5"
                />
              </span>
            </div>
            <input
              id="scope-affected-students"
              type="number"
              min={1}
              max={selectedSchool?.student_count ?? 3000}
              value={affectedStudents}
              onChange={(e) =>
                setAffectedStudents(
                  Math.max(0, Math.floor(Number(e.target.value) || 0))
                )
              }
              className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1a1c19] focus:border-[#134e4a]"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#646964]">
              Hitung siswa yang memakai ruang/fasilitas rusak saja (maks.{" "}
              <strong className="tabular-nums text-[#1a1c19]">
                {selectedSchool?.student_count ?? "–"}
              </strong>
              ), agar sekolah kecil di 3T tidak kalah oleh ukuran rombel.
            </p>
          </div>

          <div>
            <label
              htmlFor="scope-wait-months"
              className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
            >
              Lama Kerusakan Berlangsung (Bulan)
            </label>
            <input
              id="scope-wait-months"
              type="number"
              min={0}
              max={240}
              value={existingWaitMonths}
              onChange={(e) =>
                setExistingWaitMonths(
                  Math.max(0, Math.floor(Number(e.target.value) || 0))
                )
              }
              className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1a1c19] focus:border-[#134e4a]"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#646964]">
              Isi 0 bila kerusakan baru terjadi. Klaim waktu tunggu akan
              diverifikasi ulang oleh pengawas Korwil atau Dinas.
            </p>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="scope-description"
              className="text-xs font-semibold text-[#3d423d]"
            >
              Uraian Kondisi di Lapangan
            </label>
            <span
              className={cn(
                "font-mono text-[11px] font-semibold tabular-nums",
                descLen >= 15 ? "text-[#1b603b]" : "text-[#737873]"
              )}
            >
              {descLen} / 15 karakter min.
            </span>
          </div>
          <textarea
            id="scope-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ceritakan bagian mana yang rusak dan dampaknya bagi kegiatan belajar. Contoh: Kuda-kuda kayu ruang kelas 4 melendut dan plafon jebol ±3 meter di atas bangku siswa, air hujan masuk."
            className="w-full rounded-lg border border-[#cfc9bc] bg-white p-3 text-sm leading-relaxed text-[#1a1c19] placeholder:text-[#8b8f8b] focus:border-[#134e4a]"
          />
        </div>
      </fieldset>

      {/* Section 03: Multi-Photo Evidence & Dual-Gate Privacy */}
      <fieldset id="step-foto" className="space-y-3.5 p-5 sm:p-6">
        <legend className="text-sm font-bold text-[#1a1c19]">
          <span className="mr-2 rounded bg-[#eaf4f2] px-1.5 py-0.5 font-mono text-xs text-[#134e4a]">
            03
          </span>
          Foto Bukti &amp; Sensor Wajah (1–5 Foto)
        </legend>

        <PhotoPrivacyEditor
          photos={photos}
          onChange={setPhotos}
          schoolName={selectedSchool?.name}
          mode="damage"
          dataSource={dataSource}
          flaggedIndices={flaggedPhotoIndices}
          flaggedReasonLabel={flaggedBadgeLabel}
          onClearFlaggedIndex={(idx) => {
            setFlaggedPhotoIndices((prev) => {
              const next = prev.filter((i) => i !== idx);
              if (next.length === 0) {
                setPhotoRejectionKind(null);
                setPhotoRejectionMessage(null);
              }
              return next;
            });
          }}
          openBlurRequest={openBlurRequest}
        />

        <label className="flex min-h-10 cursor-pointer items-start gap-2.5 rounded-lg border border-[#efede6] bg-[#faf9f5] px-3 py-2.5 text-xs text-[#535853]">
          <input
            type="checkbox"
            checked={allowSinglePhotoEmergency}
            onChange={(e) => setAllowSinglePhotoEmergency(e.target.checked)}
            className="mt-0.5 rounded border-[#cfc9bc] accent-[#134e4a]"
          />
          <span>
            <strong className="text-[#1a1c19]">Mode sinyal darurat:</strong>{" "}
            izinkan kirim 1 foto tampak depan saja apabila foto detail gagal
            terunggah di jaringan lemah.
          </span>
        </label>
      </fieldset>

      {/* Section 04: Non-Blocking 500m GPS Soft Guardrail */}
      <fieldset id="step-lokasi" className="space-y-3.5 p-5 sm:p-6">
        <div>
          <legend className="text-sm font-bold text-[#1a1c19]">
            <span className="mr-2 rounded bg-[#eaf4f2] px-1.5 py-0.5 font-mono text-xs text-[#134e4a]">
              04
            </span>
            Titik Lokasi Pengambilan Laporan
          </legend>
          <p className="mt-1 text-xs leading-relaxed text-[#646964]">
            Kepala sekolah di wilayah 3T tetap dapat mengirim laporan dari balai
            desa atau jalan raya saat mencari sinyal seluler.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleCaptureGps}
            className="scope-press inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#1a1c19] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2d312d] disabled:opacity-60"
          >
            <Navigation className="h-3.5 w-3.5" />
            {gpsLoading ? "Mengambil lokasi..." : "Ambil Lokasi Saat Ini"}
          </button>

          {/* GPS Simulation strictly hidden in API production mode (Task 7 anti-spoofing) */}
          {dataSource === "demo" && (
            <div className="flex flex-wrap items-center gap-1.5 sm:border-l sm:border-[#e2dfd6] sm:pl-2.5">
              <span className="text-[11px] font-medium text-[#737873]">
                Simulasi mode demo:
              </span>
              <button
                type="button"
                onClick={() => handleSimulateGps("near")}
                className="scope-press min-h-9 rounded-lg border border-[#b8dfc6] bg-[#edf7f1] px-2.5 py-1.5 text-xs font-semibold text-[#1b603b] hover:bg-[#dff1e5]"
              >
                Area Sekolah (≤ 500 m)
              </button>
              <button
                type="button"
                onClick={() => handleSimulateGps("far")}
                className="scope-press min-h-9 rounded-lg border border-[#eed39d] bg-[#fef8ec] px-2.5 py-1.5 text-xs font-semibold text-[#8f510d] hover:bg-[#fcefda]"
              >
                Titik Sinyal Desa (&gt; 500 m)
              </button>
            </div>
          )}
        </div>

        {/* Semantic GPS Alert */}
        {proximityPreview === null ? (
          <CivicAlert
            variant="info"
            icon={<MapPin className="h-4 w-4" />}
            title="Titik koordinat belum direkam"
          >
            {gpsStatusMsg}
          </CivicAlert>
        ) : proximityPreview.location_verified ? (
          <CivicAlert
            variant="success"
            icon={<MapPin className="h-4 w-4" />}
            title={proximityPreview.status_label}
          >
            <span>{gpsStatusMsg} </span>
            <span className="font-mono text-[11px] tabular-nums">
              ({lat}, {lng})
            </span>
          </CivicAlert>
        ) : (
          <CivicAlert
            variant="warning"
            icon={<MapPin className="h-4 w-4" />}
            title={proximityPreview.status_label}
          >
            <p>
              {gpsStatusMsg}{" "}
              <span className="font-mono text-[11px] tabular-nums">
                ({lat}, {lng})
              </span>
            </p>
            <p className="mt-0.5 font-medium">
              Laporan tetap dapat dikirim dan tidak ditolak sistem; hanya diberi
              penanda konfirmasi lapangan/Korwil.
            </p>
          </CivicAlert>
        )}
      </fieldset>

      {/* Validation & Submit Footer */}
      <div className="space-y-4 bg-[#faf9f5] p-5 sm:p-6">
        {conflictInfo && (
          <CivicAlert
            variant="error"
            title={`Laporan aktif kategori ini sudah tercatat (${conflictInfo.code})`}
          >
            <p>{conflictInfo.message}</p>
            <p className="mt-1">
              Status laporan saat ini:{" "}
              <strong>
                {STATUS_LABELS[conflictInfo.status as ReportStatus] ??
                  conflictInfo.status}
              </strong>
              . Untuk mencegah duplikasi antrean, satu sekolah hanya memiliki
              satu laporan aktif per kategori sebelum masuk tahap anggaran.
            </p>
          </CivicAlert>
        )}

        {flaggedPhotoIndices.length > 0 && photoRejectionKind && (
          <CivicAlert
            variant="error"
            title={
              photoRejectionKind === "privacy_face"
                ? "Gerbang A — Privasi Siswa: Wajah belum disensor terdeteksi (HTTP 422)"
                : photoRejectionKind === "privacy_human"
                  ? "Gerbang A — Anti-Subjek Manusia: Foto berfokus pada orang/potret (HTTP 422)"
                  : photoRejectionKind === "irrelevant"
                    ? "Gerbang B — Relevansi Sarpras: Foto bukan kerusakan fasilitas sekolah (HTTP 422)"
                    : "Foto Duplikat Terdeteksi"
            }
            action={
              photoRejectionKind === "privacy_face" ? (
                <div className="flex flex-wrap gap-1.5">
                  {flaggedPhotoIndices.map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setOpenBlurRequest({ index: idx, nonce: Date.now() })
                      }
                      className="scope-press inline-flex items-center gap-1 rounded-lg bg-[#9f1d22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7d171b]"
                    >
                      <Paintbrush className="h-3.5 w-3.5" />
                      Buka Sensor Foto #{idx + 1}
                    </button>
                  ))}
                </div>
              ) : undefined
            }
          >
            <p>{photoRejectionMessage}</p>
            <p className="mt-1 font-medium">
              {photoRejectionKind === "privacy_face"
                ? `Gunakan kuas sensor pada Foto #${flaggedPhotoIndices.map((i) => i + 1).join(", #")} lalu kirim kembali.`
                : photoRejectionKind === "privacy_human"
                  ? `Hapus Foto #${flaggedPhotoIndices.map((i) => i + 1).join(", #")} (sensor wajah tidak cukup untuk foto selfie/potret) dan unggah foto kerusakan bangunan sekolah.`
                  : photoRejectionKind === "irrelevant"
                    ? `Hapus Foto #${flaggedPhotoIndices.map((i) => i + 1).join(", #")} dan ganti dengan foto kondisi nyata kerusakan ${CATEGORY_LABELS[category]}.`
                    : `Hapus foto yang duplikat pada Foto #${flaggedPhotoIndices.map((i) => i + 1).join(", #")} dan unggah sudut pengambilan yang berbeda.`}
            </p>
          </CivicAlert>
        )}

        {formErrors.length > 0 && (
          <CivicAlert
            variant="error"
            title="Mohon periksa kelengkapan berikut sebelum melanjutkan:"
          >
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {formErrors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </CivicAlert>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-[#646964]">
            Tahap berikutnya menampilkan lembar konfirmasi kebenaran data dan
            privasi foto siswa (Lapis 3).
          </p>
          <button
            type="submit"
            className="scope-press inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#134e4a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0e3b38]"
          >
            <Send className="h-4 w-4" />
            Lanjut ke Konfirmasi
          </button>
        </div>
      </div>

      {/* Layer-3 Final Attestation Modal */}
      <CivicDialog
        open={showAttestationModal}
        onClose={() => setShowAttestationModal(false)}
        preventClose={submitting}
        maxWidthClass="max-w-lg"
        icon={<ShieldCheck className="h-5 w-5" />}
        title="Pernyataan Keabsahan & Privasi Foto (Lapis 3)"
        subtitle="Seluruh foto bukti yang lolos penyaringan akan dibuka di Papan Transparansi Publik agar masyarakat dapat mengawal perbaikan sekolah."
        footer={
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowAttestationModal(false)}
              className="scope-press min-h-10 rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-2 text-xs font-semibold text-[#535853] hover:bg-[#f1efe8]"
            >
              Periksa Kembali
            </button>
            <button
              type="button"
              disabled={!attestDataTruth || !attestPrivacySafe || submitting}
              onClick={handleConfirmFinalSubmit}
              className="scope-press inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0e3b38] disabled:cursor-not-allowed disabled:bg-[#cfc9bc]"
            >
              <Check className="h-4 w-4" />
              {submitting ? "Memproses & Mengirim..." : "Kirim Laporan Sekarang"}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-[#1a1c19]">
          <label
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
              attestDataTruth
                ? "border-[#134e4a] bg-[#eaf4f2]/60"
                : "border-[#e2dfd6] bg-[#faf9f5] hover:border-[#cfc9bc]"
            )}
          >
            <input
              type="checkbox"
              checked={attestDataTruth}
              onChange={(e) => setAttestDataTruth(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#134e4a]"
            />
            <div className="space-y-0.5 leading-relaxed">
              <div className="font-semibold text-[#1a1c19]">
                1. Kebenaran Kondisi &amp; Dampak Siswa
              </div>
              <p className="text-[#535853]">
                Saya menyatakan bahwa foto bangunan, uraian kerusakan, dan
                jumlah{" "}
                <strong className="tabular-nums text-[#1a1c19]">
                  {affectedStudents} siswa
                </strong>{" "}
                terdampak sesuai keadaan nyata di{" "}
                <strong className="text-[#1a1c19]">
                  {selectedSchool?.name}
                </strong>
                .
              </p>
            </div>
          </label>

          <label
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
              attestPrivacySafe
                ? "border-[#134e4a] bg-[#eaf4f2]/60"
                : "border-[#e2dfd6] bg-[#faf9f5] hover:border-[#cfc9bc]"
            )}
          >
            <input
              type="checkbox"
              checked={attestPrivacySafe}
              onChange={(e) => setAttestPrivacySafe(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#134e4a]"
            />
            <div className="space-y-0.5 leading-relaxed">
              <div className="font-semibold text-[#1a1c19]">
                2. Perlindungan Privasi Wajah Anak &amp; Relevansi Foto
              </div>
              <p className="text-[#535853]">
                Seluruh{" "}
                <strong className="tabular-nums text-[#1a1c19]">
                  {photos.length} foto
                </strong>{" "}
                menampilkan kerusakan fisik fasilitas sekolah tanpa subjek
                manusia/potret atau wajah siswa yang dapat dikenali.
              </p>
            </div>
          </label>
        </div>
      </CivicDialog>
    </form>
  );
}
