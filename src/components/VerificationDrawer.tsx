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

  useEffect(() => {
    if (!report) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [report, onClose]);

  if (!report) return null;

  const handleSaveVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (finalK === null || finalB === null) {
      setErrorMsg(
        "Pilih nilai akhir Kerusakan (K) dan Keselamatan (B) terlebih dahulu sebelum menyimpan verifikasi."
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
      `Verifikasi tersimpan. Skor prioritas terbaru: ${formatScoreId(res.report.priority_score)}/5,00.`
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

  const checkedCount = checklistProgress.filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#181a18]/65 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-3xl flex-col bg-[#f6f5f0] shadow-2xl">
        {/* Sticky Drawer Header */}
        <div className="sticky top-0 z-20 flex items-start justify-between gap-3 border-b border-[#e2dfd6] bg-white px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded bg-[#1a1c19] px-2 py-0.5 font-mono font-semibold text-white">
                {report.report_code}
              </span>
              <span className="font-medium text-[#535853]">
                {CATEGORY_LABELS[report.category]}
              </span>
              {school?.is_remote_3t && (
                <span className="inline-flex items-center gap-1 rounded bg-[#f2f3fb] px-2 py-0.5 text-[11px] font-semibold text-[#3b428a] ring-1 ring-[#cfd3ee]">
                  <Compass className="h-3 w-3" />
                  Wilayah 3T
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-base font-bold text-[#1a1c19] sm:text-lg">
              Verifikasi Lapangan — {school?.name}
            </h2>
            <p className="mt-0.5 text-xs text-[#646964]">
              NPSN <span className="font-mono">{school?.npsn}</span> · Total
              siswa:{" "}
              <strong className="tabular-nums text-[#1a1c19]">
                {school?.student_count ?? "–"}
              </strong>{" "}
              · Status:{" "}
              <strong className="text-[#1a1c19]">
                {STATUS_LABELS[report.status]}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel verifikasi"
            className="rounded-lg border border-[#e2dfd6] bg-[#faf9f5] p-2 text-[#535853] transition-colors hover:bg-[#f1efe8] hover:text-[#1a1c19]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* 1. Bukti Multi-Foto & Overlay */}
          <section className="rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
              1. Foto Bukti &amp; Penandaan Kerusakan
            </h3>
            <DamageOverlayImage
              photos={report.photos_json}
              detections={report.ai_detections_json}
              completionPhotos={report.completion_photos_json}
            />
          </section>

          {/* 2. Ringkasan Pelapor, GPS & Telaah Awal */}
          <section className="grid gap-3.5 sm:grid-cols-2">
            <div className="rounded-xl border border-[#e2dfd6] bg-white p-4 text-xs">
              <div className="font-semibold text-[#1a1c19]">
                Uraian Kepala Sekolah
              </div>
              <p className="mt-1.5 leading-relaxed text-[#535853]">
                {report.description}
              </p>
            </div>

            <div className="rounded-xl border border-[#e2dfd6] bg-white p-4 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#1a1c19]">
                <MapPin className="h-3.5 w-3.5 text-[#134e4a]" />
                Validasi Jarak GPS
              </div>
              <p
                className={cn(
                  "mt-1 font-medium",
                  report.location_verified
                    ? "text-[#1b603b]"
                    : "text-[#8f510d]"
                )}
              >
                {report.location_verified
                  ? `Dalam radius sekolah (${formatDistance(report.distance_from_school_m)})`
                  : `Di luar radius 500 m (${formatDistance(report.distance_from_school_m)}) — pastikan kecocokan foto tampak depan & konfirmasi Korwil.`}
              </p>

              <div className="mt-3 border-t border-[#efede6] pt-2.5">
                <div className="font-semibold text-[#1a1c19]">
                  Referensi Telaah Awal{" "}
                  <span className="font-normal text-[#737873]">
                    ({report.ai_model_used ?? "manual"})
                  </span>
                </div>
                <div className="mt-0.5 tabular-nums text-[#535853]">
                  {report.ai_severity ?? "–"} · Est. K=
                  {report.ai_recommended_k ?? "–"}, Est. B=
                  {report.ai_recommended_b ?? "–"} · Keyakinan:{" "}
                  {report.ai_confidence !== null
                    ? `${Math.round(report.ai_confidence * 100)}%`
                    : "–"}
                </div>
                {report.ai_hazard_summary && (
                  <p className="mt-1 leading-relaxed text-[#646964]">
                    {report.ai_hazard_summary}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* 3. Daftar Periksa Inspeksi Lapangan */}
          {report.ai_checklist_json.length > 0 && (
            <section className="rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
                  2. Daftar Periksa Inspeksi Lapangan
                </h3>
                <span className="tabular-nums text-[11px] font-medium text-[#737873]">
                  {checkedCount}/{report.ai_checklist_json.length} diperiksa
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {report.ai_checklist_json.map((item, idx) => (
                  <label
                    key={item}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#efede6] bg-[#faf9f5] p-2.5 text-xs text-[#1a1c19] transition-colors hover:border-[#cfc9bc]"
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
                      className="mt-0.5 rounded accent-[#134e4a]"
                    />
                    <span className="leading-relaxed">{item}</span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* 4. Penetapan Akhir Petugas (Anti-Anchoring) */}
          <form
            onSubmit={handleSaveVerification}
            className="space-y-4 rounded-xl border border-[#b6d8d2] bg-white p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efede6] pb-3">
              <h3 className="text-sm font-bold text-[#1a1c19]">
                3. Penetapan Nilai Akhir &amp; Koreksi Data
              </h3>
              {agreedPreview !== null && (
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1",
                    agreedPreview
                      ? "bg-[#edf7f1] text-[#1b603b] ring-[#b8dfc6]"
                      : "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]"
                  )}
                >
                  {agreedPreview
                    ? "Selaras estimasi awal (selisih ≤ 1)"
                    : "Koreksi signifikan (selisih > 1)"}
                </span>
              )}
            </div>

            {report.status === "submitted" && (
              <div className="flex items-start gap-2.5 rounded-lg border border-[#eed39d] bg-[#fef8ec] p-3 text-xs text-[#8f510d]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="leading-relaxed">
                  <strong>Penilaian mandiri petugas:</strong> Nilai Kerusakan
                  (K) dan Keselamatan (B) sengaja dikosongkan agar petugas
                  menilai langsung dari foto dan inspeksi tanpa terpaku pada
                  estimasi awal.
                </span>
              </div>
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
                      onClick={() => setFinalK(val)}
                      className={cn(
                        "rounded-lg border py-2.5 font-mono text-xs font-bold tabular-nums transition-colors",
                        finalK === val
                          ? "border-[#134e4a] bg-[#134e4a] text-white"
                          : "border-[#cfc9bc] bg-[#faf9f5] text-[#1a1c19] hover:bg-[#f1efe8]"
                      )}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-[#535853]">
                  {finalK ? K_SCALE_LABELS[finalK] : "Belum dipilih"}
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
                      onClick={() => setFinalB(val)}
                      className={cn(
                        "rounded-lg border py-2.5 font-mono text-xs font-bold tabular-nums transition-colors",
                        finalB === val
                          ? val === 5
                            ? "border-[#9f1d22] bg-[#9f1d22] text-white"
                            : "border-[#134e4a] bg-[#134e4a] text-white"
                          : "border-[#cfc9bc] bg-[#faf9f5] text-[#1a1c19] hover:bg-[#f1efe8]"
                      )}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-[#535853]">
                  {finalB ? B_SCALE_LABELS[finalB] : "Belum dipilih"}
                </p>
                {finalB === 5 && (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#9f1d22]">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Mengaktifkan Jalur Darurat Keselamatan (puncak antrean)
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="verify-students"
                  className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                >
                  Koreksi Siswa Terdampak (Maks. {school?.student_count ?? "–"})
                </label>
                <input
                  id="verify-students"
                  type="number"
                  min={1}
                  max={school?.student_count ?? 3000}
                  value={affectedStudents}
                  onChange={(e) => setAffectedStudents(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 tabular-nums text-sm text-[#1a1c19]"
                />
              </div>

              <div>
                <label
                  htmlFor="verify-wait"
                  className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                >
                  Koreksi Lama Tunggu Awal (Bulan)
                </label>
                <input
                  id="verify-wait"
                  type="number"
                  min={0}
                  max={240}
                  value={waitMonths}
                  onChange={(e) => setWaitMonths(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 tabular-nums text-sm text-[#1a1c19]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="verify-tier"
                  className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                >
                  Jalur Verifikasi Lapangan
                </label>
                <select
                  id="verify-tier"
                  value={tier}
                  onChange={(e) => setTier(e.target.value as VerificationTier)}
                  className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-sm text-[#1a1c19]"
                >
                  <option value="dinas_kabupaten">
                    Dinas Pendidikan Kabupaten (Verifikator Lapangan)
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
                </label>
                <textarea
                  id="verify-notes"
                  rows={2}
                  value={officerNotes}
                  onChange={(e) => setOfficerNotes(e.target.value)}
                  placeholder="Contoh: Telah dicek bersama pengawas kecamatan, kelas 3 sementara dipindahkan ke ruang perpustakaan..."
                  className="w-full rounded-lg border border-[#cfc9bc] bg-white p-2.5 text-sm text-[#1a1c19] placeholder:text-[#8b8f8b]"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-[#efcaca] bg-[#fdf2f2] px-3 py-2.5 text-xs text-[#9f1d22]">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="flex items-center gap-1.5 rounded-lg border border-[#b8dfc6] bg-[#edf7f1] px-3 py-2.5 text-xs font-medium text-[#1b603b]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {successMsg}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="rounded-lg bg-[#134e4a] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0e3b38]"
              >
                Simpan Verifikasi &amp; Hitung Skor Resmi
              </button>
            </div>
          </form>

          {/* 5. Transisi Siklus Perbaikan */}
          <section className="space-y-4 rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-[#1a1c19]">
              4. Perkembangan Tahap Perbaikan
            </h3>
            <StatusTimeline
              currentStatus={report.status}
              history={report.status_history}
              completionPhotos={report.completion_photos_json}
            />

            {report.status !== "submitted" && (
              <div className="space-y-3 border-t border-[#efede6] pt-4">
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Catatan perubahan tahap (opsional, tampil di linimasa publik)..."
                  className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b]"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e7e4dc] bg-[#faf9f5] p-3 text-xs">
                  <div>
                    <div className="font-semibold text-[#1a1c19]">
                      Foto Bukti Pasca-Perbaikan
                    </div>
                    <div className="mt-0.5 text-[#646964]">
                      Wajib minimal 1 foto sebelum mengubah ke status Selesai ·{" "}
                      <strong className="tabular-nums text-[#1a1c19]">
                        {completionPhotos.length} foto
                      </strong>{" "}
                      terlampir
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      {uploadingComp ? "Memproses..." : "Unggah Foto Selesai"}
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
                          "rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
                          report.status === st
                            ? "cursor-not-allowed bg-[#f1efe8] text-[#8b8f8b]"
                            : st === "completed"
                              ? "bg-[#1b603b] text-white hover:bg-[#144a2d]"
                              : "border border-[#cfc9bc] bg-white text-[#1a1c19] hover:bg-[#f1efe8]"
                        )}
                      >
                        Ubah ke: {STATUS_LABELS[st]}
                      </button>
                    )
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
