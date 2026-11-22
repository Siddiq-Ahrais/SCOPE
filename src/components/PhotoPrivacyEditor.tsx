"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Eraser,
  Paintbrush,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  compressSourceToTargetKb,
  loadFileToImage,
  TARGET_IMAGE_MAX_KB,
} from "@/lib/image-utils";
import { createSampleReportSvgDataUrl } from "@/lib/mock-data";
import type { ReportPhoto, ShotType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PhotoPrivacyEditorProps {
  photos: ReportPhoto[];
  onChange: (photos: ReportPhoto[]) => void;
  schoolName?: string;
}

export function PhotoPrivacyEditor({
  photos,
  onChange,
  schoolName = "SD NEGERI",
}: PhotoPrivacyEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // State modal kuas blur manual
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushRadius, setBrushRadius] = useState(26);
  const [hasAppliedBlurInModal, setHasAppliedBlurInModal] = useState(false);

  const reindexPhotos = (list: ReportPhoto[]): ReportPhoto[] =>
    list.map((item, idx) => ({
      ...item,
      index: idx,
      shot_type: (idx === 0 ? "wide_shot" : "damage_detail") as ShotType,
    }));

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    const remainingSlots = 5 - photos.length;
    if (remainingSlots <= 0) {
      setErrorMsg("Maksimal 5 foto per laporan telah tercapai.");
      return;
    }

    setErrorMsg(null);
    setCompressing(true);

    try {
      const selected = files.slice(0, remainingSlots);
      const nextAdded: ReportPhoto[] = [];

      for (const file of selected) {
        if (!file.type.startsWith("image/")) {
          throw new Error(`Berkas "${file.name}" bukan gambar yang valid.`);
        }
        const originalKb = Math.max(1, Math.round(file.size / 1024));
        const img = await loadFileToImage(file);
        const compressed = await compressSourceToTargetKb(img, originalKb);
        const idx = photos.length + nextAdded.length;
        nextAdded.push({
          index: idx,
          url: compressed.dataUrl,
          size_kb: compressed.sizeKb,
          original_size_kb: compressed.originalSizeKb,
          shot_type: idx === 0 ? "wide_shot" : "damage_detail",
          has_blur_applied: false,
        });
      }

      onChange(reindexPhotos([...photos, ...nextAdded]));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memproses foto."
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleAddSamplePhotos = () => {
    setErrorMsg(null);
    const wide: ReportPhoto = {
      index: 0,
      url: createSampleReportSvgDataUrl(schoolName, "wide"),
      size_kb: 145,
      original_size_kb: 2950,
      shot_type: "wide_shot",
      has_blur_applied: true,
    };
    const detail: ReportPhoto = {
      index: 1,
      url: createSampleReportSvgDataUrl(schoolName, "detail"),
      size_kb: 132,
      original_size_kb: 2480,
      shot_type: "damage_detail",
      has_blur_applied: true,
    };
    onChange(reindexPhotos([wide, detail]));
  };

  const handleRemove = (idx: number) => {
    const next = photos.filter((_, i) => i !== idx);
    onChange(reindexPhotos(next));
  };

  // Muat gambar ke canvas editor ketika modal kuas blur dibuka
  useEffect(() => {
    if (editingIndex === null) return;
    const target = photos[editingIndex];
    if (!target) return;

    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = img.naturalWidth || 1000;
      canvas.height = img.naturalHeight || 700;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setHasAppliedBlurInModal(false);
    };
    img.src = target.url;
  }, [editingIndex, photos]);

  const applyPixelateSpot = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (clientX - rect.left) * scaleX;
    const cy = (clientY - rect.top) * scaleY;
    const r = brushRadius * Math.max(scaleX, scaleY) * 0.85;

    const blockSize = Math.max(10, Math.round(r / 2.2));
    const startX = Math.max(0, Math.floor(cx - r));
    const startY = Math.max(0, Math.floor(cy - r));
    const endX = Math.min(canvas.width, Math.ceil(cx + r));
    const endY = Math.min(canvas.height, Math.ceil(cy + r));

    // Pixelasi blok lokal yang aman dan ringan di seluruh browser
    for (let y = startY; y < endY; y += blockSize) {
      for (let x = startX; x < endX; x += blockSize) {
        const dx = x + blockSize / 2 - cx;
        const dy = y + blockSize / 2 - cy;
        if (dx * dx + dy * dy <= r * r) {
          const w = Math.min(blockSize, canvas.width - x);
          const h = Math.min(blockSize, canvas.height - y);
          const pixel = ctx.getImageData(
            Math.min(canvas.width - 1, x + Math.floor(w / 2)),
            Math.min(canvas.height - 1, y + Math.floor(h / 2)),
            1,
            1
          ).data;
          ctx.fillStyle = `rgb(${pixel[0]}, ${pixel[1]}, ${pixel[2]})`;
          ctx.fillRect(x, y, w, h);
        }
      }
    }
    setHasAppliedBlurInModal(true);
  };

  const handleSaveBlurredPhoto = async () => {
    if (editingIndex === null || !canvasRef.current) return;
    const target = photos[editingIndex];
    if (!target) return;

    setCompressing(true);
    try {
      const compressed = await compressSourceToTargetKb(
        canvasRef.current,
        target.original_size_kb ?? target.size_kb
      );
      const updated = photos.map((p, idx) =>
        idx === editingIndex
          ? {
              ...p,
              url: compressed.dataUrl,
              size_kb: compressed.sizeKb,
              has_blur_applied: p.has_blur_applied || hasAppliedBlurInModal,
            }
          : p
      );
      onChange(updated);
      setEditingIndex(null);
    } finally {
      setCompressing(false);
    }
  };

  const totalCompressedKb = photos.reduce((sum, p) => sum + p.size_kb, 0);
  const totalOriginalKb = photos.reduce(
    (sum, p) => sum + (p.original_size_kb ?? p.size_kb),
    0
  );

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Camera className="h-4 w-4 text-blue-700" />
            Bukti Multi-Foto &amp; Sensor Privasi Wajah (1–5 Foto)
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            <strong>Foto #1 (Wajib Wide Shot):</strong> Tampak depan bangunan /
            papan nama sekolah. <strong>Foto #2–#5:</strong> Detail titik
            kerusakan. Kompresi otomatis ≤ {TARGET_IMAGE_MAX_KB} KB/foto.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddSamplePhotos}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Isi 2 Foto Sampel Demo
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFilesSelected}
          className="hidden"
        />
        <button
          type="button"
          disabled={compressing || photos.length >= 5}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg border border-dashed border-blue-400 bg-white px-4 py-2.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Camera className="h-4 w-4" />
          {compressing
            ? "Mengompresi foto..."
            : photos.length === 0
              ? "Pilih / Ambil Foto (#1 Wide Shot terlebih dulu)"
              : `Tambah Foto (${photos.length}/5)`}
        </button>

        {photos.length > 0 && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900">
            {photos.length} foto terkompresi:{" "}
            <span className="font-mono">
              {(totalOriginalKb / 1024).toFixed(1).replace(".", ",")} MB →{" "}
              {totalCompressedKb} KB
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {photos.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo, idx) => (
            <div
              key={`${photo.index}-${idx}`}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
            >
              <div className="relative aspect-[10/7] bg-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={`Preview foto #${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                <span
                  className={cn(
                    "absolute top-2 left-2 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase shadow",
                    photo.shot_type === "wide_shot"
                      ? "bg-blue-700 text-white"
                      : "bg-slate-900/80 text-white"
                  )}
                >
                  #{idx + 1}{" "}
                  {photo.shot_type === "wide_shot"
                    ? "Wide Shot (Wajib)"
                    : "Detail Kerusakan"}
                </span>

                {photo.has_blur_applied && (
                  <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    <ShieldCheck className="h-3 w-3" />
                    Sensor OK
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 p-2.5 text-xs">
                <span className="font-mono text-slate-600">
                  {photo.size_kb} KB
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingIndex(idx)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Paintbrush className="h-3 w-3 text-blue-600" />
                    Sensor Wajah
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    title="Hapus foto"
                    className="rounded-md border border-red-200 bg-red-50 p-1 text-red-600 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Kuas Blur/Sensor Wajah Canvas (Lapis 1 Privasi) */}
      {editingIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Lapis 1 Privasi — Kuas Sensor Wajah (Foto #{editingIndex + 1})
                </h4>
                <p className="text-xs text-slate-500">
                  Usapkan kursor / jari pada area wajah siswa atau guru agar
                  tersensor permanen sebelum dikirim.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingIndex(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 font-medium text-slate-700">
                <Eraser className="h-4 w-4 text-blue-600" />
                Ukuran Kuas:
                <input
                  type="range"
                  min={12}
                  max={60}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                  className="accent-blue-600"
                />
                <span className="font-mono">{brushRadius}px</span>
              </label>
              <span className="text-[11px] text-slate-500">
                Diproses 100% di browser klien (tanpa upload wajah asli)
              </span>
            </div>

            <div className="mt-3 overflow-hidden rounded-xl border border-slate-300 bg-slate-900">
              <canvas
                ref={canvasRef}
                onPointerDown={(e) => {
                  setIsDrawing(true);
                  applyPixelateSpot(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (isDrawing) applyPixelateSpot(e.clientX, e.clientY);
                }}
                onPointerUp={() => setIsDrawing(false)}
                onPointerLeave={() => setIsDrawing(false)}
                className="max-h-[55vh] w-full cursor-crosshair touch-none object-contain"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingIndex(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={compressing}
                onClick={handleSaveBlurredPhoto}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Check className="h-4 w-4" />
                Simpan Hasil Sensor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
