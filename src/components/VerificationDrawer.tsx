"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Compass,
  MapPin,
  ShieldAlert,
  X,
} from "lucide-react";
import { formatDistance } from "@/lib/geo";
import {
  compressSourceToTargetKb,
  loadFileToImage,
} from "@/lib/image-utils";
import {
  B_SCALE_LABELS,
  CATEGORY_LABELS,
  K_SCALE_LABELS,
  STATUS_LABELS,
  isAiOfficerAgreed,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type {
  CompletionPhoto,
  Report,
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

export function VerificationDrawer({
  report,
  school,
  onClose,
}: VerificationDrawerProps) {
  const { verifyReport, transitionReportStatus } = useScopeStore();
  const completionFileRef = useRef<HTMLInputElement | null>(null);

  // Mitigasi Anchoring Bias: finalK & finalB null jika laporan masih submitted
  const [finalK, setFinalK] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [finalB, setFinalB] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [affectedStudents, setAffectedStudents] = useState<number>(1);
  const [waitMonths, setWaitMonths] = useState<number>(0);
  const [tier, setTier] = useState<VerificationTier>("dinas_kabupaten");
  const [checklistProgress, setChecklistProgress] = useState<boolean[]>([]);
  const [officerNotes, setOfficerNotes] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [statusNote, setStatusNote] = useState("");
  const [completionPhotos, setCompletionPhotos] = useState<CompletionPhoto[]>(
    []
  );
  const [uploadingComp, setUploadingComp] = useState(false);

  useEffect(() => {
    if (!report) return;
    setFinalK(report.final_k);
    setFinalB(report.final_b);
    setAffectedStudents(report.affected_students);
    setWaitMonths(report.existing_wait_months);
    setTier(
      report.verification_tier ??
        (school?.is_remote_3t ? "korwil_3t" : "dinas_kabupaten")
    );
    setChecklistProgress(
      report.checklist_progress_json.length === report.ai_checklist_json.length
        ? report.checklist_progress_json
        : report.ai_checklist_json.map(() => false)
    );
    setOfficerNotes(report.officer_notes ?? "");
    setCompletionPhotos(report.completion_photos_json);
    setStatusNote("");
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [report, school]);

  if (!report) return null;

  const handleSaveVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (finalK === null || finalB === null) {
      setErrorMsg(
        "Pilih nilai akhir K (1–5) dan B (1–5) secara sadar terlebih dahulu sebelum menyimpan verifikasi."
      );
      return;
    }

    const res = await verifyReport(report.id, {
      final_k: finalK,
      final_b: finalB,
      affected_students: affectedStudents,
      existing_wait_months: waitMonths,
      verification_tier: tier,
      checklist_progress_json: checklistProgress,
      officer_notes: officerNotes,
    });

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    setSuccessMsg(
      `Verifikasi tersimpan. Skor terbaru: ${formatScoreId(res.report.priority_score)}/5,00.`
    );
  };

  const handleCompletionFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingComp(true);
    setErrorMsg(null);
    try {
      const img = await loadFileToImage(file);
      const comp = await compressSourceToTargetKb(
        img,
        Math.round(file.size / 1024)
      );
      setCompletionPhotos((prev) => [
        ...prev,
        { index: prev.length, url: comp.dataUrl, size_kb: comp.sizeKb },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memproses foto bukti selesai."
      );
    } finally {
      setUploadingComp(false);
    }
  };

  const handleTransitionStatus = async (nextStatus: ReportStatus) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await transitionReportStatus(report.id, {
      to_status: nextStatus,
      note: statusNote,
      completion_photos: completionPhotos,
    });
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setStatusNote("");
    setSuccessMsg(
      `Status laporan diperbarui menjadi "${STATUS_LABELS[nextStatus]}".`
    );
  };

  const agreedPreview =
    finalK !== null
      ? isAiOfficerAgreed(finalK, report.ai_recommended_k)
      : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70">
      <div className="h-full w-full max-w-3xl overflow-y-auto bg-white p-4 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                {report.report_code}
              </span>
              <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
                {CATEGORY_LABELS[report.category]}
              </span>
              {school?.is_remote_3t && (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
                  <Compass className="h-3.5 w-3.5" />
                  Sekolah Wilayah 3T
                </span>
              )}
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Panel Verifikasi Human-in-the-Loop — {school?.name}
            </h2>
            <p className="text-xs text-slate-500">
              NPSN {school?.npsn} • Total siswa terdaftar:{" "}
              {school?.student_count ?? "-"} • Status saat ini:{" "}
              <strong>{STATUS_LABELS[report.status]}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {/* 1. Bukti Multi-Foto & Overlay AI */}
          <DamageOverlayImage
            photos={report.photos_json}
            detections={report.ai_detections_json}
            completionPhotos={report.completion_photos_json}
          />

          {/* 2. Deskripsi & Status GPS */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-bold text-slate-800">
                Deskripsi Pelapor
              </div>
              <p className="mt-1 leading-relaxed text-slate-700">
                {report.description}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <MapPin className="h-4 w-4 text-blue-600" />
                Validasi Jarak GPS vs NPSN
              </div>
              <p className="mt-1 font-medium text-slate-700">
                {report.location_verified
                  ? `Lokasi dalam radius sekolah (${formatDistance(report.distance_from_school_m)})`
                  : `Di luar radius 500 m (${formatDistance(report.distance_from_school_m)}) — wajib konfirmasi foto Wide Shot & Korwil.`}
              </p>
              <div className="mt-2 border-t border-slate-200 pt-2">
                <div className="font-semibold text-slate-700">
                  Indikasi Awal AI ({report.ai_model_used ?? "manual"}):
                </div>
                <div className="mt-0.5 text-slate-600">
                  {report.ai_severity ?? "-"} • Est. K=
                  {report.ai_recommended_k ?? "-"}, Est. B=
                  {report.ai_recommended_b ?? "-"} • Confidence:{" "}
                  {report.ai_confidence !== null
                    ? formatScoreId(report.ai_confidence)
                    : "-"}
                </div>
                {report.ai_hazard_summary && (
                  <p className="mt-1 text-slate-600">
                    {report.ai_hazard_summary}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 3. Checklist Inspeksi Lapangan */}
          {report.ai_checklist_json.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Daftar Periksa Inspeksi Lapangan
              </h3>
              <div className="mt-2.5 space-y-2">
                {report.ai_checklist_json.map((item, idx) => (
                  <label
                    key={item}
                    className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs text-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checklistProgress[idx])}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setChecklistProgress((prev) =>
                          report.ai_checklist_json.map((_, i) =>
                            i === idx ? checked : Boolean(prev[i])
                          )
                        );
                      }}
                      className="mt-0.5 rounded accent-blue-700"
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* 4. Form Penetapan K, B (Anti-Anchoring) & Koreksi Klaim */}
          <form
            onSubmit={handleSaveVerification}
            className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/30 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Penetapan Akhir Petugas &amp; Koreksi Data
              </h3>
              {agreedPreview !== null && (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                    agreedPreview
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  )}
                >
                  {agreedPreview
                    ? "Selaras dengan AI (|ΔK| ≤ 1)"
                    : "Override Signifikan (|ΔK| > 1)"}
                </span>
              )}
            </div>

            {report.status === "submitted" && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <strong>Mitigasi Anchoring Bias:</strong> Nilai K &amp; B tidak
                  diisi otomatis dari AI. Petugas wajib memilih penilaian akhir
                  secara sadar berdasarkan foto &amp; inspeksi.
                </span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nilai Final K (Tingkat Kerusakan 1–5) *
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {([1, 2, 3, 4, 5] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setFinalK(val)}
                      className={cn(
                        "rounded-lg border py-2 text-xs font-bold transition",
                        finalK === val
                          ? "border-blue-700 bg-blue-700 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  {finalK ? K_SCALE_LABELS[finalK] : "Belum dipilih"}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nilai Final B (Risiko Keselamatan 1–5) *
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {([1, 2, 3, 4, 5] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setFinalB(val)}
                      className={cn(
                        "rounded-lg border py-2 text-xs font-bold transition",
                        finalB === val
                          ? val === 5
                            ? "border-red-600 bg-red-600 text-white"
                            : "border-blue-700 bg-blue-700 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  {finalB ? B_SCALE_LABELS[finalB] : "Belum dipilih"}
                </p>
                {finalB === 5 && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-red-700">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Memicu Safety Fast-Track (Darurat Keselamatan)
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Koreksi Siswa Terdampak (Maks. {school?.student_count ?? "-"})
                </label>
                <input
                  type="number"
                  min={1}
                  max={school?.student_count ?? 3000}
                  value={affectedStudents}
                  onChange={(e) => setAffectedStudents(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Koreksi Lama Tunggu Awal (Bulan)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={waitMonths}
                  onChange={(e) => setWaitMonths(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Lapis Jalur Verifikasi
                </label>
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as VerificationTier)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="dinas_kabupaten">
                    Dinas Kabupaten (Verifikator Lapangan Dinas)
                  </option>
                  <option value="korwil_3t">
                    Korwil / Pengawas Kecamatan 3T (Verifikasi Berjenjang Lapis
                    1)
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Catatan Petugas / Berita Acara Ringkas
                </label>
                <textarea
                  rows={2}
                  value={officerNotes}
                  onChange={(e) => setOfficerNotes(e.target.value)}
                  placeholder="Contoh: Telah diverifikasi oleh Korwil, ruang kelas 3 dikosongkan sementara..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {successMsg}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
              >
                Simpan Verifikasi &amp; Hitung Skor Resmi
              </button>
            </div>
          </form>

          {/* 5. Transisi Status & Foto Pasca-Perbaikan */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-bold text-slate-900">
              Transisi Siklus Perbaikan &amp; Linimasa Audit
            </h3>
            <StatusTimeline
              currentStatus={report.status}
              history={report.status_history}
              completionPhotos={report.completion_photos_json}
            />

            {report.status !== "submitted" && (
              <div className="space-y-3 border-t border-slate-200 pt-3">
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Catatan transisi status (opsional)..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-800">
                      Foto Bukti Pasca-Perbaikan (Wajib untuk status Selesai)
                    </div>
                    <div className="text-slate-500">
                      {completionPhotos.length} foto siap dilampirkan (≤ 200
                      KB/foto)
                    </div>
                  </div>
                  <div>
                    <input
                      ref={completionFileRef}
                      type="file"
                      accept="image/*"
                      onChange={handleCompletionFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingComp}
                      onClick={() => completionFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      {uploadingComp
                        ? "Mengompresi..."
                        : "Unggah Foto Selesai"}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(["budgeted", "in_progress", "completed"] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={report.status === st}
                        onClick={() => handleTransitionStatus(st)}
                        className={cn(
                          "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                          report.status === st
                            ? "cursor-not-allowed bg-slate-100 text-slate-400"
                            : st === "completed"
                              ? "bg-emerald-700 text-white hover:bg-emerald-800"
                              : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                        )}
                      >
                        Ubah ke: {STATUS_LABELS[st]}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
