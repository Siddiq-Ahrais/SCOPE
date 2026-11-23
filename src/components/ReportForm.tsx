"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Lock,
  MapPin,
  Navigation,
  Search,
  Send,
  ShieldCheck,
} from "lucide-react";
import { evaluateSchoolProximity, formatDistance } from "@/lib/geo";
import {
  CATEGORY_LABELS,
  SCOPE_LABELS,
  mapStudentsToScoreD,
} from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import type {
  DamageCategory,
  DamageScope,
  Report,
  ReportPhoto,
} from "@/lib/types";
import { createReportSchema } from "@/lib/validators";
import { cn } from "@/lib/utils";
import { DamageOverlayImage } from "./DamageOverlayImage";
import { PhotoPrivacyEditor } from "./PhotoPrivacyEditor";

export function ReportForm() {
  const { schools, submitReport } = useScopeStore();

  const [schoolSearch, setSchoolSearch] = useState("");
  const [schoolId, setSchoolId] = useState(schools[0]?.id ?? "");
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
    "Belum diambil — tekan tombol Ambil Lokasi Saat Ini"
  );
  const [gpsLoading, setGpsLoading] = useState(false);

  const [showAttestationModal, setShowAttestationModal] = useState(false);
  const [attestDataTruth, setAttestDataTruth] = useState(false);
  const [attestPrivacySafe, setAttestPrivacySafe] = useState(false);

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [submittedResult, setSubmittedResult] = useState<Report | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!showAttestationModal) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !submitting) setShowAttestationModal(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [showAttestationModal, submitting]);

  const filteredSchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.npsn.includes(q) ||
        s.district.toLowerCase().includes(q)
    );
  }, [schools, schoolSearch]);

  const selectedSchool = useMemo(
    () => schools.find((s) => s.id === schoolId) ?? schools[0],
    [schools, schoolId]
  );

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

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsStatusMsg(
        "Peramban tidak mendukung GPS. Laporan tetap bisa dikirim dan akan ditandai untuk konfirmasi lapangan."
      );
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatusMsg("Koordinat lokasi dari perangkat berhasil direkam.");
        setGpsLoading(false);
      },
      (err) => {
        setGpsStatusMsg(
          `Lokasi belum dapat diakses (${err.message}). Laporan tetap bisa dikirim dengan catatan konfirmasi lapangan.`
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSimulateGps = (mode: "near" | "far") => {
    if (!selectedSchool) return;
    if (mode === "near") {
      setLat(Number((selectedSchool.latitude + 0.0004).toFixed(6)));
      setLng(Number((selectedSchool.longitude + 0.0003).toFixed(6)));
      setGpsStatusMsg("Simulasi lokasi di area sekolah (≤ 500 m).");
    } else {
      setLat(Number((selectedSchool.latitude + 0.012).toFixed(6)));
      setLng(Number((selectedSchool.longitude + 0.009).toFixed(6)));
      setGpsStatusMsg(
        "Simulasi lokasi dari titik sinyal desa (> 500 m dari sekolah)."
      );
    }
  };

  const handleValidateBeforeAttest = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: string[] = [];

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
        setFormErrors([result.error]);
        return;
      }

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
  };

  const descLen = description.trim().length;

  if (submittedResult) {
    const school = schools.find((s) => s.id === submittedResult.school_id);
    return (
      <div className="overflow-hidden rounded-xl border border-[#b8dfc6] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efede6] bg-[#edf7f1]/60 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#1b603b]" />
            <div>
              <div className="font-mono text-xs font-semibold text-[#1b603b]">
                {submittedResult.report_code}
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-[#1a1c19]">
                Laporan Berhasil Dikirim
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
            className="rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-2 text-xs font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
          >
            Buat Laporan Lain
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid divide-y divide-[#efede6] overflow-hidden rounded-lg border border-[#e7e4dc] bg-[#faf9f5] text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <div className="text-[#646964]">Status Lokasi GPS</div>
              <div className="mt-1 font-semibold text-[#1a1c19]">
                {submittedResult.location_verified
                  ? `Dalam radius sekolah (${formatDistance(submittedResult.distance_from_school_m)})`
                  : `Di luar 500 m / tanpa GPS (${formatDistance(submittedResult.distance_from_school_m)}) · perlu cek lapangan`}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[#646964]">Telaah Awal Sistem</div>
              <div className="mt-1 tabular-nums font-semibold text-[#1a1c19]">
                {submittedResult.ai_severity} (Est. K=
                {submittedResult.ai_recommended_k}, B=
                {submittedResult.ai_recommended_b})
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[#646964]">Pemetaan Dampak &amp; Tunggu</div>
              <div className="mt-1 tabular-nums font-semibold text-[#1a1c19]">
                D={submittedResult.score_d}/5 (
                {submittedResult.affected_students} siswa) · T=
                {submittedResult.score_t}/5
              </div>
            </div>
          </div>

          {submittedResult.ai_hazard_summary && (
            <p className="border-l-2 border-[#134e4a] bg-[#f7f6f2] px-3.5 py-2.5 text-xs leading-relaxed text-[#343834]">
              <strong className="text-[#1a1c19]">Catatan Telaah Awal:</strong>{" "}
              {submittedResult.ai_hazard_summary}
            </p>
          )}

          <DamageOverlayImage
            photos={submittedResult.photos_json}
            detections={submittedResult.ai_detections_json}
          />

          <div className="flex flex-wrap items-center gap-2.5 border-t border-[#efede6] pt-4">
            <Link
              href="/dinas"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0e3b38]"
            >
              Lihat di Dasbor Verifikasi Dinas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/publik"
              className="rounded-lg border border-[#cfc9bc] bg-white px-4 py-2 text-xs font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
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
      {/* Bagian 1: Identitas Sekolah */}
      <fieldset className="space-y-3.5 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <legend className="text-sm font-bold text-[#1a1c19]">
            <span className="mr-2 font-mono text-xs text-[#134e4a]">01</span>
            Pilih SD Negeri
          </legend>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#646964]">
            <Lock className="h-3 w-3" />
            Data jumlah siswa dikelola Dinas Pendidikan
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#737873]" />
          <input
            type="text"
            value={schoolSearch}
            onChange={(e) => setSchoolSearch(e.target.value)}
            placeholder="Cari nama sekolah, kecamatan, atau NPSN..."
            className="w-full rounded-lg border border-[#cfc9bc] bg-white py-2 pr-3 pl-9 text-sm text-[#1a1c19] placeholder:text-[#8b8f8b] focus:border-[#134e4a]"
          />
        </div>

        <select
          value={selectedSchool?.id ?? ""}
          onChange={(e) => {
            const nextId = e.target.value;
            setSchoolId(nextId);
            const found = schools.find((s) => s.id === nextId);
            if (found && affectedStudents > found.student_count) {
              setAffectedStudents(found.student_count);
            }
          }}
          className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2.5 text-sm font-medium text-[#1a1c19] focus:border-[#134e4a]"
        >
          {filteredSchools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} — NPSN {s.npsn} ({s.district}) · {s.student_count} siswa
              {s.is_remote_3t ? " [3T]" : ""}
            </option>
          ))}
        </select>

        {selectedSchool && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-[#efede6] bg-[#faf9f5] px-3.5 py-2.5 text-xs text-[#535853]">
            <span>
              NPSN{" "}
              <strong className="font-mono text-[#1a1c19]">
                {selectedSchool.npsn}
              </strong>
            </span>
            <span>·</span>
            <span>{selectedSchool.district}</span>
            <span>·</span>
            <span>
              Total terdaftar:{" "}
              <strong className="tabular-nums text-[#1a1c19]">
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
      </fieldset>

      {/* Bagian 2: Detail Kerusakan & Dampak */}
      <fieldset className="space-y-4 p-5 sm:p-6">
        <legend className="text-sm font-bold text-[#1a1c19]">
          <span className="mr-2 font-mono text-xs text-[#134e4a]">02</span>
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
              onChange={(e) => setCategory(e.target.value as DamageCategory)}
              className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2.5 text-sm text-[#1a1c19] focus:border-[#134e4a]"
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
              className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2.5 text-sm text-[#1a1c19] focus:border-[#134e4a]"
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
              <span className="rounded bg-[#eaf4f2] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#134e4a]">
                Skor D = {mapStudentsToScoreD(affectedStudents || 1)}/5
              </span>
            </div>
            <input
              id="scope-affected-students"
              type="number"
              min={1}
              max={selectedSchool?.student_count ?? 3000}
              value={affectedStudents}
              onChange={(e) => setAffectedStudents(Number(e.target.value))}
              className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 tabular-nums text-sm text-[#1a1c19] focus:border-[#134e4a]"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#646964]">
              Isi jumlah siswa yang menggunakan ruang atau fasilitas rusak saja
              (maks. {selectedSchool?.student_count ?? "–"}), bukan otomatis
              seluruh siswa sekolah.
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
              onChange={(e) => setExistingWaitMonths(Number(e.target.value))}
              className="w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 tabular-nums text-sm text-[#1a1c19] focus:border-[#134e4a]"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#646964]">
              Biarkan 0 jika baru terjadi. Angka ini akan dikonfirmasi kembali
              saat verifikasi Dinas atau Korwil.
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
                "tabular-nums text-[11px] font-medium",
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
            placeholder="Ceritakan bagian mana yang rusak dan dampaknya pada kegiatan belajar. Misalnya: Rangka atap ruang kelas 4 lapuk dan plafon berlubang ±3 meter di atas meja siswa, air masuk saat hujan deras."
            className="w-full rounded-lg border border-[#cfc9bc] bg-white p-3 text-sm leading-relaxed text-[#1a1c19] placeholder:text-[#8b8f8b] focus:border-[#134e4a]"
          />
        </div>
      </fieldset>

      {/* Bagian 3: Foto Bukti & Privasi */}
      <fieldset className="space-y-3.5 p-5 sm:p-6">
        <legend className="text-sm font-bold text-[#1a1c19]">
          <span className="mr-2 font-mono text-xs text-[#134e4a]">03</span>
          Foto Bukti &amp; Sensor Wajah (1–5 Foto)
        </legend>

        <PhotoPrivacyEditor
          photos={photos}
          onChange={setPhotos}
          schoolName={selectedSchool?.name}
        />

        <label className="flex items-start gap-2.5 pt-1 text-xs text-[#535853]">
          <input
            type="checkbox"
            checked={allowSinglePhotoEmergency}
            onChange={(e) => setAllowSinglePhotoEmergency(e.target.checked)}
            className="mt-0.5 rounded border-[#cfc9bc] accent-[#134e4a]"
          />
          <span>
            Koneksi internet terbatas: izinkan kirim 1 foto tampak depan saja
            bila foto detail gagal diunggah.
          </span>
        </label>
      </fieldset>

      {/* Bagian 4: Lokasi GPS */}
      <fieldset className="space-y-3.5 p-5 sm:p-6">
        <div>
          <legend className="text-sm font-bold text-[#1a1c19]">
            <span className="mr-2 font-mono text-xs text-[#134e4a]">04</span>
            Titik Lokasi Pengambilan Laporan
          </legend>
          <p className="mt-1 text-xs leading-relaxed text-[#646964]">
            Jika laporan dikirim dari tempat mencari sinyal di luar radius 500 m
            dari sekolah, laporan tetap diterima dan akan diberi penanda
            konfirmasi Korwil/lapangan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleCaptureGps}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a1c19] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2d312d] disabled:opacity-60"
          >
            <Navigation className="h-3.5 w-3.5" />
            {gpsLoading ? "Mengambil lokasi..." : "Ambil Lokasi Saat Ini"}
          </button>

          <div className="flex flex-wrap items-center gap-1.5 border-l border-[#e2dfd6] pl-2">
            <span className="text-[11px] text-[#737873]">Uji lokasi:</span>
            <button
              type="button"
              onClick={() => handleSimulateGps("near")}
              className="rounded-md border border-[#b8dfc6] bg-[#edf7f1] px-2.5 py-1.5 text-xs font-medium text-[#1b603b] transition-colors hover:bg-[#dff1e5]"
            >
              Area Sekolah (≤ 500 m)
            </button>
            <button
              type="button"
              onClick={() => handleSimulateGps("far")}
              className="rounded-md border border-[#eed39d] bg-[#fef8ec] px-2.5 py-1.5 text-xs font-medium text-[#8f510d] transition-colors hover:bg-[#fcefda]"
            >
              Titik Sinyal Desa (&gt; 500 m)
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-[#e7e4dc] bg-[#faf9f5] px-3.5 py-3 text-xs">
          <div className="font-medium text-[#1a1c19]">{gpsStatusMsg}</div>
          {lat !== null && lng !== null && (
            <div className="mt-1 font-mono text-[11px] tabular-nums text-[#646964]">
              Koordinat: {lat}, {lng}
            </div>
          )}
          {proximityPreview && (
            <div
              className={cn(
                "mt-2 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold",
                proximityPreview.location_verified
                  ? "bg-[#edf7f1] text-[#1b603b]"
                  : "bg-[#fef8ec] text-[#8f510d]"
              )}
            >
              <MapPin className="h-3.5 w-3.5" />
              {proximityPreview.status_label}
            </div>
          )}
        </div>
      </fieldset>

      {/* Validasi & Tombol Kirim */}
      <div className="space-y-4 bg-[#faf9f5] p-5 sm:p-6">
        {formErrors.length > 0 && (
          <div className="rounded-lg border border-[#efcaca] bg-[#fdf2f2] p-3.5 text-xs text-[#9f1d22]">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Mohon lengkapi bagian berikut terlebih dahulu:
            </div>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              {formErrors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#646964]">
            Langkah terakhir akan meminta pernyataan singkat mengenai kebenaran
            laporan dan privasi foto siswa.
          </p>
          <button
            type="submit"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#134e4a] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0e3b38]"
          >
            <Send className="h-4 w-4" />
            Lanjut ke Konfirmasi
          </button>
        </div>
      </div>

      {/* Modal Pernyataan Keabsahan & Privasi */}
      {showAttestationModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181a18]/75 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setShowAttestationModal(false);
            }
          }}
        >
          <div className="w-full max-w-md rounded-xl border border-[#e2dfd6] bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center gap-2 text-[#134e4a]">
              <ShieldCheck className="h-5 w-5" />
              <h4 className="text-base font-bold text-[#1a1c19]">
                Konfirmasi Kebenaran &amp; Privasi Foto
              </h4>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#535853]">
              Foto kerusakan akan ditampilkan secara terbuka di Papan
              Transparansi Publik agar warga dapat ikut mengawal proses
              perbaikan. Pastikan dua hal berikut sebelum mengirim:
            </p>

            <div className="mt-4 space-y-2.5 text-xs text-[#1a1c19]">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] p-3">
                <input
                  type="checkbox"
                  checked={attestDataTruth}
                  onChange={(e) => setAttestDataTruth(e.target.checked)}
                  className="mt-0.5 rounded accent-[#134e4a]"
                />
                <span className="leading-relaxed">
                  Seluruh foto, uraian kerusakan, dan jumlah siswa terdampak
                  sesuai kondisi sebenarnya di{" "}
                  <strong>{selectedSchool?.name}</strong>.
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] p-3">
                <input
                  type="checkbox"
                  checked={attestPrivacySafe}
                  onChange={(e) => setAttestPrivacySafe(e.target.checked)}
                  className="mt-0.5 rounded accent-[#134e4a]"
                />
                <span className="leading-relaxed">
                  Tidak ada wajah siswa atau guru yang terlihat jelas pada foto,
                  atau seluruhnya telah disensor menggunakan kuas blur.
                </span>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowAttestationModal(false)}
                className="rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-2 text-xs font-semibold text-[#535853] hover:bg-[#f1efe8]"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={!attestDataTruth || !attestPrivacySafe || submitting}
                onClick={handleConfirmFinalSubmit}
                className="rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0e3b38] disabled:cursor-not-allowed disabled:bg-[#cfc9bc]"
              >
                {submitting ? "Mengirim laporan..." : "Kirim Laporan Sekarang"}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
