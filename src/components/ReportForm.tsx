"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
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
import type { DamageCategory, DamageScope, Report, ReportPhoto } from "@/lib/types";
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
    "Belum diambil — tekan tombol Ambil Lokasi GPS"
  );
  const [gpsLoading, setGpsLoading] = useState(false);

  const [showAttestationModal, setShowAttestationModal] = useState(false);
  const [attestDataTruth, setAttestDataTruth] = useState(false);
  const [attestPrivacySafe, setAttestPrivacySafe] = useState(false);

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [submittedResult, setSubmittedResult] = useState<Report | null>(null);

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
        "Peramban tidak mendukung Geolocation. Laporan tetap dapat dikirim dengan penanda verifikasi lapangan."
      );
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatusMsg("Koordinat GPS peramban berhasil direkam.");
        setGpsLoading(false);
      },
      (err) => {
        setGpsStatusMsg(
          `GPS tidak dapat diakses (${err.message}). Laporan tetap diizinkan terkirim dengan status perlu konfirmasi lapangan.`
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
      setGpsStatusMsg("Simulasi GPS di area sekolah (≤ 500 m).");
    } else {
      setLat(Number((selectedSchool.latitude + 0.012).toFixed(6)));
      setLng(Number((selectedSchool.longitude + 0.009).toFixed(6)));
      setGpsStatusMsg(
        "Simulasi GPS di titik cari sinyal desa (> 500 m dari sekolah)."
      );
    }
  };

  const handleValidateBeforeAttest = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: string[] = [];

    if (!selectedSchool) {
      errs.push("Pilih SD Negeri dari direktori terlebih dahulu.");
    } else if (
      affectedStudents < 1 ||
      affectedStudents > selectedSchool.student_count
    ) {
      errs.push(
        `Siswa terdampak langsung harus antara 1 sampai ${selectedSchool.student_count} (total siswa ${selectedSchool.name}).`
      );
    }

    if (!allowSinglePhotoEmergency && photos.length < 2) {
      errs.push(
        "Minimal unggah 2 foto (Foto #1 Wide Shot bangunan/papan nama + Foto #2 Detail kerusakan), atau centang mode darurat koneksi."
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

  const [submitting, setSubmitting] = useState(false);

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

  if (submittedResult) {
    const school = schools.find((s) => s.id === submittedResult.school_id);
    return (
      <div className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Laporan Terkirim ({submittedResult.report_code})
              </h2>
              <p className="text-xs text-slate-600">
                {school?.name} • Status:{" "}
                <strong>Terkirim (Menunggu Verifikasi Petugas)</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetForNewReport}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Buat Laporan Baru
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3 text-xs">
            <div className="text-slate-500">Status Lokasi GPS</div>
            <div className="mt-1 font-semibold text-slate-900">
              {submittedResult.location_verified
                ? `Terverifikasi ≤ 500 m (${formatDistance(submittedResult.distance_from_school_m)})`
                : `Di Luar Radius / Tanpa GPS (${formatDistance(submittedResult.distance_from_school_m)}) — Perlu Konfirmasi Lapangan`}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-xs">
            <div className="text-slate-500">Indikasi Awal Pra-Triase</div>
            <div className="mt-1 font-semibold text-slate-900">
              {submittedResult.ai_severity} (K={submittedResult.ai_recommended_k}
              , B={submittedResult.ai_recommended_b})
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-xs">
            <div className="text-slate-500">Pemetaan Otomatis D &amp; T</div>
            <div className="mt-1 font-semibold text-slate-900">
              D={submittedResult.score_d}/5 ({submittedResult.affected_students}{" "}
              siswa) • T={submittedResult.score_t}/5
            </div>
          </div>
        </div>

        <p className="rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-xs text-slate-700">
          <strong>Ringkasan Indikasi Awal:</strong>{" "}
          {submittedResult.ai_hazard_summary}
        </p>

        <DamageOverlayImage
          photos={submittedResult.photos_json}
          detections={submittedResult.ai_detections_json}
        />

        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          <Link
            href="/dinas"
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Lihat &amp; Verifikasi di Dasbor Dinas →
          </Link>
          <Link
            href="/publik"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Pantau di Tab Laporan Masuk Publik
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleValidateBeforeAttest}
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
    >
      {/* 1. Direktori Sekolah (Read-Only untuk Kepala Sekolah) */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-sm font-bold text-slate-900">
            1. Pilih SD Negeri (Data Referensi Kemendikdasmen)
          </label>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
            <Lock className="h-3 w-3" />
            Total siswa hanya dapat diubah Admin Dinas
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={schoolSearch}
            onChange={(e) => setSchoolSearch(e.target.value)}
            placeholder="Cari nama sekolah, kecamatan, atau NPSN..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-blue-500 focus:outline-none"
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
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
        >
          {filteredSchools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} — NPSN {s.npsn} ({s.district}) • {s.student_count} siswa
              {s.is_remote_3t ? " [3T]" : ""}
            </option>
          ))}
        </select>

        {selectedSchool && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>
              NPSN: <strong className="font-mono">{selectedSchool.npsn}</strong>
            </span>
            <span>•</span>
            <span>
              Total Siswa Terdaftar:{" "}
              <strong>{selectedSchool.student_count} siswa</strong>
            </span>
            {selectedSchool.is_remote_3t && (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
                <Compass className="h-3 w-3" />
                Wilayah 3T (Verifikasi Berjenjang Korwil)
              </span>
            )}
          </div>
        )}
      </div>

      {/* 2. Kategori, Cakupan & Klaim Awal */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
            2. Kategori Kerusakan
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as DamageCategory)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
          >
            {(Object.keys(CATEGORY_LABELS) as DamageCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
            3. Cakupan Area Terdampak
          </label>
          <select
            value={damageScope}
            onChange={(e) => setDamageScope(e.target.value as DamageScope)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
          >
            {(Object.keys(SCOPE_LABELS) as DamageScope[]).map((sc) => (
              <option key={sc} value={sc}>
                {SCOPE_LABELS[sc]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
            4. Siswa Terdampak Langsung (Klaim Awal)
          </label>
          <input
            type="number"
            min={1}
            max={selectedSchool?.student_count ?? 3000}
            value={affectedStudents}
            onChange={(e) => setAffectedStudents(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            <strong>Guardrail Anti-Bias:</strong> Isi jumlah siswa di ruang/area
            rusak saja (maks. {selectedSchool?.student_count ?? "-"}), bukan
            otomatis seluruh siswa sekolah → Nilai{" "}
            <strong>D = {mapStudentsToScoreD(affectedStudents || 1)}/5</strong>.
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
            5. Lama Kerusakan Berlangsung (Bulan)
          </label>
          <input
            type="number"
            min={0}
            max={240}
            value={existingWaitMonths}
            onChange={(e) => setExistingWaitMonths(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Default 0 untuk kerusakan baru. Berstatus klaim awal dan dapat
            dikoreksi verifikator Dinas/Korwil.
          </p>
        </div>
      </div>

      {/* 3. Deskripsi Kondisi */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
          6. Deskripsi Kondisi Kerusakan (Min. 15 Karakter)
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Contoh: Kuda-kuda atap ruang kelas 4 lapuk dan plafon berlubang ±3 meter di atas meja siswa, bocor deras saat hujan..."
          className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-blue-500 focus:outline-none"
        />
        <div className="mt-1 text-right text-[11px] text-slate-500">
          {description.trim().length} / 15 karakter minimum
        </div>
      </div>

      {/* 4. Multi-Foto & Privasi Lapis 1 */}
      <div className="space-y-2">
        <PhotoPrivacyEditor
          photos={photos}
          onChange={setPhotos}
          schoolName={selectedSchool?.name}
        />
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={allowSinglePhotoEmergency}
            onChange={(e) => setAllowSinglePhotoEmergency(e.target.checked)}
            className="rounded border-slate-300 accent-blue-700"
          />
          Mode darurat koneksi/demo (izinkan kirim hanya 1 foto Wide Shot jika
          gagal mengunggah detail)
        </label>
      </div>

      {/* 5. Lokasi GPS (Soft Guardrail 500m) */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-blue-700" />
              7. Koordinat GPS Pelapor (Soft Guardrail 500 m)
            </h3>
            <p className="text-xs text-slate-600">
              Jika jarak &gt; 500 m atau tanpa sinyal, laporan tetap diizinkan
              terkirim dengan penanda konfirmasi lapangan/Korwil.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleCaptureGps}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Navigation className="h-3.5 w-3.5" />
            {gpsLoading ? "Mengambil GPS..." : "Ambil Lokasi GPS Peramban"}
          </button>

          <button
            type="button"
            onClick={() => handleSimulateGps("near")}
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
          >
            Simulasi GPS Sekolah (≤500 m)
          </button>

          <button
            type="button"
            onClick={() => handleSimulateGps("far")}
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100"
          >
            Simulasi Titik Sinyal Desa (&gt;500 m)
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
          <div className="font-medium text-slate-800">{gpsStatusMsg}</div>
          {lat !== null && lng !== null && (
            <div className="mt-1 font-mono text-[11px] text-slate-500">
              Koordinat: {lat}, {lng}
            </div>
          )}
          {proximityPreview && (
            <div
              className={cn(
                "mt-2 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold",
                proximityPreview.location_verified
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-amber-50 text-amber-800"
              )}
            >
              <MapPin className="h-3.5 w-3.5" />
              {proximityPreview.status_label}
            </div>
          )}
        </div>
      </div>

      {formErrors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Periksa kembali isian berikut:
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {formErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 sm:w-auto"
        >
          <Send className="h-4 w-4" />
          Lanjut ke Konfirmasi Privasi &amp; Kirim Laporan
        </button>
      </div>

      {/* Modal Lapis 3 Privasi: Final Attestation Modal */}
      {showAttestationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center gap-2 text-blue-700">
              <ShieldCheck className="h-5 w-5" />
              <h4 className="text-base font-bold text-slate-900">
                Pernyataan Keabsahan &amp; Privasi (Lapis 3)
              </h4>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Foto kerusakan akan ditampilkan secara terbuka pada halaman
              Transparansi Publik (*Social Auditing*). Mohon konfirmasi dua hal
              berikut sebelum mengirim laporan:
            </p>

            <div className="mt-4 space-y-3 text-xs text-slate-800">
              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3">
                <input
                  type="checkbox"
                  checked={attestDataTruth}
                  onChange={(e) => setAttestDataTruth(e.target.checked)}
                  className="mt-0.5 rounded accent-blue-700"
                />
                <span>
                  Seluruh foto (Wide Shot &amp; Detail), deskripsi, serta klaim
                  siswa terdampak menggambarkan kondisi aktual di{" "}
                  <strong>{selectedSchool?.name}</strong>.
                </span>
              </label>

              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3">
                <input
                  type="checkbox"
                  checked={attestPrivacySafe}
                  onChange={(e) => setAttestPrivacySafe(e.target.checked)}
                  className="mt-0.5 rounded accent-blue-700"
                />
                <span>
                  Tidak ada wajah peserta didik/guru yang dapat dikenali pada
                  foto, atau seluruhnya telah disensor dengan kuas blur.
                </span>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAttestationModal(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={!attestDataTruth || !attestPrivacySafe || submitting}
                onClick={handleConfirmFinalSubmit}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {submitting
                  ? "Mengirim & Triase AI..."
                  : "Konfirmasi & Kirim Laporan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
