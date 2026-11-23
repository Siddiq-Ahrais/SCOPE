"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Eraser,
  ImagePlus,
  Paintbrush,
  ShieldCheck,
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

  // State modal kuas sensor wajah manual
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
      setErrorMsg("Maksimal 5 foto per laporan sudah terpenuhi.");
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

  useEffect(() => {
    if (editingIndex === null) return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setEditingIndex(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editingIndex]);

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
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-xs leading-relaxed text-[#535853]">
          <strong className="text-[#1a1c19]">Foto #1 (Tampak Depan):</strong>{" "}
          tunjukkan bangunan atau papan nama sekolah.{" "}
          <strong className="text-[#1a1c19]">Foto #2–#5:</strong> dekatkan ke
          titik kerusakan. Ukuran otomatis diperkecil hingga ≤{" "}
          {TARGET_IMAGE_MAX_KB} KB agar hemat kuota.
        </p>

        <button
          type="button"
          onClick={handleAddSamplePhotos}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#cfc9bc] bg-[#faf9f5] px-2.5 py-1.5 text-xs font-medium text-[#535853] transition-colors hover:bg-[#f1efe8] hover:text-[#1a1c19]"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          Muat 2 Foto Contoh
        </button>
      </div>

      {/* Upload Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-[#cfc9bc] bg-[#faf9f5] p-3.5">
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
          className="inline-flex items-center gap-2 rounded-lg bg-[#134e4a] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0e3b38] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Camera className="h-4 w-4" />
          {compressing
            ? "Memproses foto..."
            : photos.length === 0
              ? "Ambil atau Pilih Foto"
              : `Tambah Foto (${photos.length}/5)`}
        </button>

        {photos.length > 0 ? (
          <span className="text-xs text-[#1b603b]">
            <strong>{photos.length} foto siap kirim</strong>{" "}
            <span className="font-mono text-[11px] text-[#535853]">
              ({(totalOriginalKb / 1024).toFixed(1).replace(".", ",")} MB →{" "}
              {totalCompressedKb} KB)
            </span>
          </span>
        ) : (
          <span className="text-xs text-[#737873]">
            Unggah minimal 2 foto (tampak depan + detail kerusakan).
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-[#efcaca] bg-[#fdf2f2] px-3 py-2 text-xs text-[#9f1d22]">
          {errorMsg}
        </div>
      )}

      {photos.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo, idx) => (
            <div
              key={`${photo.index}-${idx}`}
              className="overflow-hidden rounded-lg border border-[#e2dfd6] bg-white"
            >
              <div className="relative aspect-[10/7] bg-[#181a18]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={`Pratinjau foto #${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                <span
                  className={cn(
                    "absolute top-2 left-2 rounded px-2 py-0.5 text-[10px] font-semibold tracking-wide",
                    photo.shot_type === "wide_shot"
                      ? "bg-[#134e4a] text-white"
                      : "bg-[#181a18]/80 text-[#f6f5f0]"
                  )}
                >
                  #{idx + 1}{" "}
                  {photo.shot_type === "wide_shot" ? "Tampak Depan" : "Detail"}
                </span>

                {photo.has_blur_applied && (
                  <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded bg-[#1b603b] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    <ShieldCheck className="h-3 w-3" />
                    Disensor
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs">
                <span className="font-mono text-[11px] tabular-nums text-[#646964]">
                  {photo.size_kb} KB
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingIndex(idx)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#e2dfd6] bg-[#faf9f5] px-2 py-1 text-[11px] font-semibold text-[#1a1c19] transition-colors hover:bg-[#f1efe8]"
                  >
                    <Paintbrush className="h-3 w-3 text-[#134e4a]" />
                    Sensor Wajah
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    title="Hapus foto"
                    aria-label={`Hapus foto #${idx + 1}`}
                    className="rounded-md border border-[#efcaca] bg-[#fdf2f2] p-1 text-[#9f1d22] transition-colors hover:bg-[#fae2e2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Kuas Sensor Wajah Canvas */}
      {editingIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181a18]/75 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingIndex(null);
          }}
        >
          <div className="w-full max-w-2xl rounded-xl border border-[#e2dfd6] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#efede6] pb-3.5">
              <div>
                <h4 className="text-sm font-bold text-[#1a1c19]">
                  Sensor Wajah pada Foto #{editingIndex + 1}
                </h4>
                <p className="mt-0.5 text-xs text-[#646964]">
                  Usapkan kursor atau jari di atas wajah siswa/guru agar
                  tersamarkan permanen sebelum foto diunggah.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingIndex(null)}
                aria-label="Tutup editor sensor"
                className="rounded-md p-1.5 text-[#646964] transition-colors hover:bg-[#f1efe8] hover:text-[#1a1c19]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="flex items-center gap-2.5 font-medium text-[#1a1c19]">
                <Eraser className="h-4 w-4 text-[#134e4a]" />
                <span>Ukuran Kuas</span>
                <input
                  type="range"
                  min={12}
                  max={60}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                  className="scope-slider w-28"
                />
                <span className="font-mono tabular-nums text-[#535853]">
                  {brushRadius}px
                </span>
              </label>
              <span className="text-[11px] text-[#646964]">
                Diproses langsung di perangkat Anda
              </span>
            </div>

            <div className="mt-3 overflow-hidden rounded-lg border border-[#cfc9bc] bg-[#181a18]">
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
                className="rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-2 text-xs font-semibold text-[#535853] hover:bg-[#f1efe8]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={compressing}
                onClick={handleSaveBlurredPhoto}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0e3b38] disabled:opacity-60"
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
