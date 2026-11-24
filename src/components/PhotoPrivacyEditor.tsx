"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  Eraser,
  ImagePlus,
  Minus,
  Paintbrush,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { CivicAlert, CivicDialog } from "@/components/ui/CivicPrimitives";
import {
  compressSourceToTargetKb,
  loadFileToImage,
  TARGET_IMAGE_MAX_KB,
} from "@/lib/image-utils";
import { createSampleReportSvgDataUrl } from "@/lib/mock-data";
import type { ReportPhoto, ShotType } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PhotoPrivacyEditorProps {
  photos: ReportPhoto[];
  onChange: (photos: ReportPhoto[]) => void;
  schoolName?: string;
  flaggedIndices?: number[];
  onClearFlaggedIndex?: (idx: number) => void;
  openBlurRequest?: { index: number; nonce: number } | null;
}

/**
 * Replicates 21st.dev File Upload (Multiple Images) (@anubra266) + FileUpload (@arunjdass)
 * + Dialog (@efferd) for 3-layer photo privacy protection & <= 200 KB client compression.
 */
export function PhotoPrivacyEditor({
  photos,
  onChange,
  schoolName = "SD NEGERI",
  flaggedIndices = [],
  onClearFlaggedIndex,
  openBlurRequest,
}: PhotoPrivacyEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Canvas manual face-blur editor modal state
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushRadius, setBrushRadius] = useState(28);
  const [hasAppliedBlurInModal, setHasAppliedBlurInModal] = useState(false);
  const [canvasResetTick, setCanvasResetTick] = useState(0);

  useEffect(() => {
    if (!openBlurRequest) return;
    if (photos[openBlurRequest.index]) {
      setEditingIndex(openBlurRequest.index);
    }
  }, [openBlurRequest, photos]);

  const reindexPhotos = (list: ReportPhoto[]): ReportPhoto[] =>
    list.map((item, idx) => ({
      ...item,
      index: idx,
      shot_type: (idx === 0 ? "wide_shot" : "damage_detail") as ShotType,
    }));

  const processFiles = async (files: File[]) => {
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
          throw new Error(`Berkas "${file.name}" bukan format gambar yang didukung.`);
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

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    await processFiles(files);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (compressing || photos.length >= 5) return;
    const files = Array.from(e.dataTransfer.files ?? []);
    await processFiles(files);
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
    onClearFlaggedIndex?.(idx);
    onChange(reindexPhotos(next));
  };

  // Render target image onto HTML5 Canvas when modal opens or resets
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
  }, [editingIndex, photos, canvasResetTick]);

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
      if (hasAppliedBlurInModal) {
        onClearFlaggedIndex?.(editingIndex);
      }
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
  const savingsPct =
    totalOriginalKb > totalCompressedKb
      ? Math.round(((totalOriginalKb - totalCompressedKb) / totalOriginalKb) * 100)
      : 0;
  const anyOverTarget = photos.some((p) => p.size_kb > TARGET_IMAGE_MAX_KB);

  return (
    <div className="space-y-3.5">
      {/* Guided Composition Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-md bg-[#eaf4f2] px-2.5 py-1 font-semibold text-[#134e4a] ring-1 ring-[#b6d8d2]">
            Foto #1 Wajib: Tampak Depan / Papan Nama
          </span>
          <span className="rounded-md bg-[#f1efe8] px-2.5 py-1 font-medium text-[#535853] ring-1 ring-[#e2dfd6]">
            Foto #2–#5: Detail Titik Kerusakan
          </span>
        </div>

        <button
          type="button"
          onClick={handleAddSamplePhotos}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-[#faf9f5] px-3 py-1.5 text-xs font-semibold text-[#535853] transition-colors hover:bg-[#f1efe8] hover:text-[#1a1c19]"
        >
          <ImagePlus className="h-3.5 w-3.5 text-[#134e4a]" />
          Muat 2 Foto Contoh
        </button>
      </div>

      {/* Native Multi-Image Dropzone with tactile drag elevation */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (photos.length < 5) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "rounded-xl border border-dashed p-4 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          isDragging
            ? "scale-[1.005] border-[#134e4a] bg-[#eaf4f2]/60 shadow-sm"
            : "border-[#cfc9bc] bg-[#faf9f5]"
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFilesSelected}
          className="hidden"
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e2dfd6] bg-white text-[#134e4a]">
              <UploadCloud className="h-5 w-5" />
            </span>
            <div className="text-xs leading-relaxed">
              <div className="font-semibold text-[#1a1c19]">
                Ketuk untuk memotret atau seret foto ke kotak ini
              </div>
              <p className="text-[#646964]">
                Otomatis dikompresi ke target ≤ {TARGET_IMAGE_MAX_KB} KB/foto
                (maks. 1280px) agar hemat kuota 3G.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={compressing || photos.length >= 5}
            onClick={() => fileInputRef.current?.click()}
            className="scope-press inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0e3b38] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Camera className="h-4 w-4" />
            {compressing
              ? "Mengompresi foto..."
              : photos.length === 0
                ? "Ambil atau Pilih Foto"
                : `Tambah Foto (${photos.length}/5)`}
          </button>
        </div>

        {/* Bandwidth & Slot Status Strip */}
        {photos.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e7e4dc] pt-2.5 text-xs">
            <span className="font-medium text-[#1b603b]">
              <strong className="font-mono tabular-nums">
                {photos.length}/5
              </strong>{" "}
              foto siap kirim
              {savingsPct > 0 && (
                <span className="ml-1.5 rounded bg-[#edf7f1] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#1b603b] ring-1 ring-[#b8dfc6]">
                  hemat {savingsPct}%
                </span>
              )}
            </span>

            <span
              className={cn(
                "font-mono text-[11px] tabular-nums",
                anyOverTarget ? "font-semibold text-[#8f510d]" : "text-[#535853]"
              )}
            >
              {(totalOriginalKb / 1024).toFixed(1).replace(".", ",")} MB →{" "}
              {totalCompressedKb} KB total
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <CivicAlert variant="error" title="Gagal memproses berkas foto">
          {errorMsg}
        </CivicAlert>
      )}

      {/* Multi-Image Preview Grid */}
      {photos.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo, idx) => {
            const isFlagged = flaggedIndices.includes(idx);
            return (
              <div
                key={`${photo.index}-${idx}`}
                className={cn(
                  "overflow-hidden rounded-xl border bg-white transition-all",
                  isFlagged
                    ? "border-[#9f1d22] ring-2 ring-[#efcaca]"
                    : "border-[#e2dfd6]"
                )}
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
                      "absolute top-2 left-2 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide tabular-nums",
                      photo.shot_type === "wide_shot"
                        ? "bg-[#134e4a] text-white"
                        : "bg-[#181a18]/85 text-[#f6f5f0]"
                    )}
                  >
                    #{idx + 1}{" "}
                    {photo.shot_type === "wide_shot"
                      ? "Tampak Depan"
                      : "Detail"}
                  </span>

                  {isFlagged ? (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#9f1d22] px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                      <AlertTriangle className="h-3 w-3" />
                      Wajah Terdeteksi
                    </span>
                  ) : (
                    photo.has_blur_applied && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#1b603b] px-2 py-0.5 text-[10px] font-semibold text-white">
                        <ShieldCheck className="h-3 w-3" />
                        Disensor
                      </span>
                    )
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 bg-[#faf9f5] px-3 py-2 text-xs">
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[#535853]">
                    {photo.size_kb} KB
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingIndex(idx)}
                      className={cn(
                        "inline-flex min-h-8 items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                        isFlagged
                          ? "border-[#9f1d22] bg-[#9f1d22] text-white hover:bg-[#7d171b]"
                          : "border-[#cfc9bc] bg-white text-[#1a1c19] hover:bg-[#f1efe8]"
                      )}
                    >
                      <Paintbrush
                        className={cn(
                          "h-3 w-3",
                          isFlagged ? "text-white" : "text-[#134e4a]"
                        )}
                      />
                      Sensor Wajah
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      title="Hapus foto"
                      aria-label={`Hapus foto #${idx + 1}`}
                      className="inline-flex min-h-8 items-center justify-center rounded-md border border-[#efcaca] bg-[#fdf2f2] px-2 py-1 text-[#9f1d22] transition-colors hover:bg-[#fae2e2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Layer-1 HTML5 Canvas Face-Blur Modal (@efferd Dialog) */}
      <CivicDialog
        open={editingIndex !== null}
        onClose={() => setEditingIndex(null)}
        maxWidthClass="max-w-2xl"
        preventClose={compressing}
        icon={<Paintbrush className="h-5 w-5" />}
        title={`Sensor Wajah pada Foto #${(editingIndex ?? 0) + 1}`}
        subtitle="Usapkan jari atau kursor di atas wajah siswa/guru agar disamarkan permanen sebelum foto keluar dari perangkat Anda."
        footer={
          <>
            <button
              type="button"
              disabled={compressing}
              onClick={() => setCanvasResetTick((t) => t + 1)}
              className="mr-auto inline-flex items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-xs font-semibold text-[#535853] hover:bg-[#f1efe8]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ulangi Goresan
            </button>
            <button
              type="button"
              disabled={compressing}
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
              {compressing ? "Menyimpan..." : "Simpan Hasil Sensor"}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e7e4dc] bg-[#faf9f5] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-medium text-[#1a1c19]">
              <Eraser className="h-4 w-4 text-[#134e4a]" />
              <span>Ukuran Kuas</span>
              <button
                type="button"
                onClick={() => setBrushRadius((r) => Math.max(12, r - 6))}
                aria-label="Perkecil kuas"
                className="scope-press rounded border border-[#cfc9bc] bg-white p-1 text-[#535853] hover:bg-[#f1efe8]"
              >
                <Minus className="h-3 w-3" />
              </button>
              <input
                type="range"
                min={12}
                max={60}
                value={brushRadius}
                onChange={(e) => setBrushRadius(Number(e.target.value))}
                style={
                  {
                    "--range-fill-pct": `${((brushRadius - 12) / (60 - 12)) * 100}%`,
                  } as React.CSSProperties
                }
                className="scope-slider w-24 sm:w-32"
              />
              <button
                type="button"
                onClick={() => setBrushRadius((r) => Math.min(60, r + 6))}
                aria-label="Perbesar kuas"
                className="scope-press rounded border border-[#cfc9bc] bg-white p-1 text-[#535853] hover:bg-[#f1efe8]"
              >
                <Plus className="h-3 w-3" />
              </button>
              <span
                aria-hidden="true"
                title={`Diameter pratinjau kuas ${brushRadius}px`}
                className="flex h-9 w-9 items-center justify-center rounded-md border border-[#e2dfd6] bg-white"
              >
                <span
                  style={{
                    width: Math.min(36, brushRadius * 0.7),
                    height: Math.min(36, brushRadius * 0.7),
                  }}
                  className="rounded-full bg-[#134e4a]/25 ring-1 ring-[#134e4a] transition-all duration-150"
                />
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#134e4a]">
                {brushRadius}px
              </span>
            </div>

            <span className="inline-flex items-center gap-1 rounded-md bg-[#edf7f1] px-2 py-0.5 text-[11px] font-semibold text-[#1b603b] ring-1 ring-[#b8dfc6]">
              <ShieldCheck className="h-3 w-3" />
              Diproses 100% di perangkat Anda
            </span>
          </div>

          <div className="overflow-hidden rounded-lg border border-[#cfc9bc] bg-[#181a18]">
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
        </div>
      </CivicDialog>
    </div>
  );
}
