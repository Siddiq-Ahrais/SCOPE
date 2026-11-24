"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  EyeOff,
  Images,
  Info,
  MapPin,
  Maximize2,
  ShieldCheck,
} from "lucide-react";
import {
  BeforeAfterSlider,
  CivicDialog,
  SegmentedTabs,
  type SegmentedTabOption,
} from "@/components/ui/CivicPrimitives";
import type {
  CompletionPhoto,
  DamageDetection,
  ReportPhoto,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface DamageOverlayImageProps {
  photos: ReportPhoto[];
  detections?: DamageDetection[];
  completionPhotos?: CompletionPhoto[];
  defaultShowOverlay?: boolean;
  defaultCompareMode?: boolean;
}

type DeckSlide =
  | { kind: "report"; photo: ReportPhoto; reportIdx: number }
  | { kind: "completion"; photo: CompletionPhoto; compIdx: number };

type StageMode = "gallery" | "compare";

function getSeverityColor(severity: number) {
  if (severity >= 4) {
    return {
      box: "border-[#dc2626] bg-[#dc2626]/15",
      pin: "bg-[#b42318] text-white ring-[#fecaca]",
      badge: "bg-[#fdf2f2] text-[#9f1d22] border-[#efcaca]",
    };
  }
  if (severity === 3) {
    return {
      box: "border-[#d97706] bg-[#d97706]/15",
      pin: "bg-[#b45309] text-white ring-[#fde68a]",
      badge: "bg-[#fef8ec] text-[#8f510d] border-[#eed39d]",
    };
  }
  return {
    box: "border-[#ca8a04] bg-[#ca8a04]/15",
    pin: "bg-[#a16207] text-white ring-[#fef08a]",
    badge: "bg-[#fefce8] text-[#854d0e] border-[#fde047]",
  };
}

/**
 * Multi-photo evidence deck with toggleable 0..1000 AI bounding boxes, full-screen lightbox,
 * and 1-click interactive BeforeAfterSlider comparison mode when completion photos exist.
 */
export function DamageOverlayImage({
  photos,
  detections = [],
  completionPhotos = [],
  defaultShowOverlay = true,
  defaultCompareMode = false,
}: DamageOverlayImageProps) {
  const canCompare = photos.length > 0 && completionPhotos.length > 0;
  const [stageMode, setStageMode] = useState<StageMode>(
    defaultCompareMode && canCompare ? "compare" : "gallery"
  );
  const [deckIndex, setDeckIndex] = useState(0);
  const [showOverlay, setShowOverlay] = useState(defaultShowOverlay);
  const [selectedDetectionIdx, setSelectedDetectionIdx] = useState<
    number | null
  >(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const defaultBeforeIndex = useMemo(() => {
    const detailIdx = photos.findIndex((p) => p.shot_type === "damage_detail");
    return detailIdx >= 0 ? detailIdx : 0;
  }, [photos]);
  const [compareBeforeIdx, setCompareBeforeIdx] =
    useState<number>(defaultBeforeIndex);

  useEffect(() => {
    setCompareBeforeIdx(defaultBeforeIndex);
  }, [defaultBeforeIndex]);

  useEffect(() => {
    if (!canCompare) {
      setStageMode("gallery");
    }
  }, [canCompare]);

  useEffect(() => {
    if (defaultCompareMode && canCompare) {
      setStageMode("compare");
    }
  }, [defaultCompareMode, canCompare]);

  const slides = useMemo<DeckSlide[]>(() => {
    const repSlides: DeckSlide[] = photos.map((photo, idx) => ({
      kind: "report",
      photo,
      reportIdx: idx,
    }));
    const compSlides: DeckSlide[] = completionPhotos.map((photo, idx) => ({
      kind: "completion",
      photo,
      compIdx: idx,
    }));
    return [...repSlides, ...compSlides];
  }, [photos, completionPhotos]);

  const modeTabs = useMemo<SegmentedTabOption<StageMode>[]>(
    () => [
      {
        value: "gallery",
        label: `Galeri & Titik AI (${slides.length})`,
        icon: <Images className="h-3.5 w-3.5" />,
      },
      {
        value: "compare",
        label: "Bandingkan Sebelum / Sesudah",
        icon: <Columns2 className="h-3.5 w-3.5" />,
      },
    ],
    [slides.length]
  );

  const safeIndex =
    slides.length > 0 ? Math.min(deckIndex, slides.length - 1) : 0;
  const activeSlide = slides[safeIndex];

  const activeDetections = useMemo(() => {
    if (!activeSlide || activeSlide.kind !== "report") return [];
    return detections.filter(
      (d) => d.photo_index === activeSlide.photo.index
    );
  }, [detections, activeSlide]);

  if (photos.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#cfc9bc] bg-[#faf9f5] p-6 text-center text-sm text-[#646964]">
        Belum ada foto bukti kerusakan yang dilampirkan.
      </div>
    );
  }

  const beforePhoto = photos[Math.min(compareBeforeIdx, photos.length - 1)] ?? photos[0];
  const afterPhoto = completionPhotos[0];

  const goToSlide = (idx: number) => {
    if (slides.length === 0) return;
    const wrapped = (idx + slides.length) % slides.length;
    setDeckIndex(wrapped);
    setSelectedDetectionIdx(null);
  };

  const renderDetectionLayer = (interactive = true) => {
    if (
      !activeSlide ||
      activeSlide.kind !== "report" ||
      !showOverlay ||
      activeDetections.length === 0
    ) {
      return null;
    }

    return (
      <div className="pointer-events-none absolute inset-0">
        {activeDetections.map((det, idx) => {
          const [ymin, xmin, ymax, xmax] = det.box_2d;
          const [py, px] = det.point_2d;
          const palette = getSeverityColor(det.severity_point);
          const isHighlighted = selectedDetectionIdx === idx;
          return (
            <React.Fragment key={`${det.photo_index}-${idx}-${det.label}`}>
              <div
                style={{
                  top: `${ymin / 10}%`,
                  left: `${xmin / 10}%`,
                  height: `${Math.max(4, (ymax - ymin) / 10)}%`,
                  width: `${Math.max(4, (xmax - xmin) / 10)}%`,
                }}
                className={cn(
                  "absolute rounded border-2 transition-all duration-150",
                  palette.box,
                  isHighlighted && "ring-2 ring-white"
                )}
              />
              <button
                type="button"
                disabled={!interactive}
                onClick={() =>
                  setSelectedDetectionIdx((cur) => (cur === idx ? null : idx))
                }
                style={{
                  top: `${py / 10}%`,
                  left: `${px / 10}%`,
                }}
                title={`${det.label} (Tingkat ${det.severity_point}/5)`}
                className={cn(
                  "pointer-events-auto absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-[11px] font-bold tabular-nums shadow-md ring-2 transition hover:scale-110",
                  palette.pin
                )}
              >
                #{idx + 1}
              </button>
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  const slideLabel =
    activeSlide?.kind === "completion"
      ? `Bukti Pasca-Perbaikan #${activeSlide.compIdx + 1} · ${activeSlide.photo.size_kb} KB`
      : activeSlide
        ? `Foto #${activeSlide.photo.index + 1} · ${
            activeSlide.photo.shot_type === "wide_shot"
              ? "Tampak Depan Sekolah"
              : "Detail Kerusakan"
          } · ${activeSlide.photo.size_kb} KB`
        : "";

  return (
    <div className="space-y-3">
      {/* Mode Switcher when completion photos exist */}
      {canCompare && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedTabs<StageMode>
            ariaLabel="Mode tampilan foto bukti"
            size="compact"
            options={modeTabs}
            value={stageMode}
            onChange={setStageMode}
          />
          {stageMode === "compare" && photos.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[#646964]">Foto sebelum:</span>
              {photos.map((p, idx) => (
                <button
                  key={`cmp-pick-${p.index}-${idx}`}
                  type="button"
                  onClick={() => setCompareBeforeIdx(idx)}
                  className={cn(
                    "scope-press rounded-md border px-2 py-1 font-mono font-semibold tabular-nums transition-colors",
                    compareBeforeIdx === idx
                      ? "border-[#134e4a] bg-[#eaf4f2] text-[#134e4a]"
                      : "border-[#e2dfd6] bg-white text-[#535853] hover:bg-[#faf9f5]"
                  )}
                >
                  #{p.index + 1}{" "}
                  {p.shot_type === "wide_shot" ? "Depan" : "Detail"}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Interactive Before / After Comparison Mode */}
      {stageMode === "compare" && canCompare && afterPhoto ? (
        <BeforeAfterSlider
          beforeUrl={beforePhoto.url}
          beforeLabel="Sebelum Perbaikan (Foto Kerusakan)"
          afterUrl={afterPhoto.url}
          afterLabel="Sesudah Perbaikan (Bukti Selesai)"
        />
      ) : (
        <>
          {/* Top Deck Controls + Anti-Anchoring Overlay Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-[#e2dfd6] bg-[#faf9f5] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#1a1c19]">
                Foto {safeIndex + 1} / {slides.length}
              </span>

              {slides.length > 1 && (
                <div className="inline-flex items-center rounded-lg border border-[#e2dfd6] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => goToSlide(safeIndex - 1)}
                    aria-label="Foto sebelumnya"
                    className="scope-press rounded-md p-1 text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToSlide(safeIndex + 1)}
                    aria-label="Foto berikutnya"
                    className="scope-press rounded-md p-1 text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {activeSlide?.kind === "report" && activeDetections.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOverlay((v) => !v)}
                  className={cn(
                    "scope-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold",
                    showOverlay
                      ? "border-[#e2dfd6] bg-white text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
                      : "border-[#b6d8d2] bg-[#eaf4f2] text-[#134e4a]"
                  )}
                >
                  {showOverlay ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Sembunyikan Penanda ({activeDetections.length})
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Tampilkan Penanda ({activeDetections.length})
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="scope-press inline-flex items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Perbesar
              </button>
            </div>
          </div>

          {/* Photo Stage */}
          {activeSlide && (
            <div className="relative aspect-[10/7] w-full overflow-hidden rounded-xl border border-[#e2dfd6] bg-[#181a18]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeSlide.photo.url}
                alt={slideLabel}
                className="h-full w-full object-contain transition-opacity duration-150"
              />

              {renderDetectionLayer(true)}

              <div className="absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2 rounded-md bg-[#181a18]/85 px-2.5 py-1 text-[11px] text-[#f6f5f0] backdrop-blur-xs">
                <span className="tabular-nums">{slideLabel}</span>
                {activeSlide.kind === "report" &&
                  activeSlide.photo.has_blur_applied && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#1b603b] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      <ShieldCheck className="h-3 w-3" />
                      Disensor
                    </span>
                  )}
                {activeSlide.kind === "completion" && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#1b603b] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    <CheckCircle2 className="h-3 w-3" />
                    Selesai Diperbaiki
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Horizontal Thumbnail Deck Rail */}
          {slides.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {slides.map((slide, idx) => {
                const isSelected = safeIndex === idx;
                if (slide.kind === "completion") {
                  return (
                    <button
                      key={`thumb-comp-${slide.compIdx}`}
                      type="button"
                      onClick={() => goToSlide(idx)}
                      className={cn(
                        "scope-press group flex shrink-0 items-center gap-2 rounded-lg border p-1.5 pr-2.5 text-left",
                        isSelected
                          ? "border-[#1b603b] bg-[#edf7f1] ring-1 ring-[#1b603b]/30"
                          : "border-[#b8dfc6] bg-white hover:bg-[#edf7f1]/50"
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={slide.photo.url}
                        alt={`Miniatur bukti selesai #${slide.compIdx + 1}`}
                        className="h-10 w-14 rounded object-cover"
                      />
                      <div>
                        <div className="text-[11px] font-semibold text-[#1b603b]">
                          Bukti Selesai #{slide.compIdx + 1}
                        </div>
                        <div className="font-mono text-[10px] tabular-nums text-[#535853]">
                          {slide.photo.size_kb} KB
                        </div>
                      </div>
                    </button>
                  );
                }

                const countOnPhoto = detections.filter(
                  (d) => d.photo_index === slide.photo.index
                ).length;

                return (
                  <button
                    key={`thumb-rep-${slide.photo.index}`}
                    type="button"
                    onClick={() => goToSlide(idx)}
                    className={cn(
                      "scope-press group flex shrink-0 items-center gap-2 rounded-lg border p-1.5 pr-2.5 text-left",
                      isSelected
                        ? "border-[#134e4a] bg-[#eaf4f2] ring-1 ring-[#134e4a]/30"
                        : "border-[#e2dfd6] bg-white hover:border-[#cfc9bc] hover:bg-[#faf9f5]"
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={slide.photo.url}
                      alt={`Miniatur foto #${slide.photo.index + 1}`}
                      className="h-10 w-14 rounded bg-[#181a18] object-cover"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1a1c19]">
                        <span>
                          #{slide.photo.index + 1}{" "}
                          {slide.photo.shot_type === "wide_shot"
                            ? "Tampak Depan"
                            : "Detail"}
                        </span>
                        {countOnPhoto > 0 && (
                          <span className="rounded bg-[#fdf2f2] px-1.5 py-0.2 font-mono text-[10px] font-bold tabular-nums text-[#9f1d22] ring-1 ring-[#efcaca]">
                            {countOnPhoto}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-[#646964]">
                        {slide.photo.size_kb} KB
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Synchronized Spatial Findings Cards */}
          {activeSlide?.kind === "report" && activeDetections.length > 0 && (
            <div className="space-y-2 rounded-lg border border-[#e7e4dc] bg-[#faf9f5] p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1a1c19]">
                <MapPin className="h-3.5 w-3.5 text-[#9f1d22]" />
                Titik Temuan pada Foto #{activeSlide.photo.index + 1}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {activeDetections.map((det, idx) => {
                  const palette = getSeverityColor(det.severity_point);
                  return (
                    <button
                      key={`note-${idx}-${det.label}`}
                      type="button"
                      onClick={() =>
                        setSelectedDetectionIdx((cur) =>
                          cur === idx ? null : idx
                        )
                      }
                      className={cn(
                        "scope-press rounded-lg border p-2.5 text-left text-xs",
                        selectedDetectionIdx === idx
                          ? "border-[#134e4a] bg-white ring-2 ring-[#134e4a]/20"
                          : "border-[#e2dfd6] bg-white hover:border-[#cfc9bc]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#1a1c19]">
                          <span className="mr-1 font-mono text-[#134e4a]">
                            #{idx + 1}
                          </span>
                          {det.label}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                            palette.badge
                          )}
                        >
                          Tingkat {det.severity_point}/5
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#535853]">
                        {det.hazard_note}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeSlide?.kind === "report" && activeDetections.length === 0 && (
            <p className="flex items-center gap-1.5 text-xs text-[#646964]">
              <Info className="h-3.5 w-3.5 shrink-0" />
              Tidak ada penandaan titik kerusakan otomatis pada foto ini.
            </p>
          )}
        </>
      )}

      {/* Full-Screen Inspection Lightbox */}
      <CivicDialog
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        maxWidthClass="max-w-4xl"
        title={slideLabel}
        subtitle="Gunakan tombol penanda untuk membandingkan foto mentah dengan titik deteksi kerusakan."
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {slides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => goToSlide(safeIndex - 1)}
                    className="scope-press inline-flex items-center gap-1 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    onClick={() => goToSlide(safeIndex + 1)}
                    className="scope-press inline-flex items-center gap-1 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
                  >
                    Berikutnya
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              {activeSlide?.kind === "report" && activeDetections.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOverlay((v) => !v)}
                  className="scope-press inline-flex items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
                >
                  {showOverlay ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Sembunyikan Penanda
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Tampilkan Penanda
                    </>
                  )}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="scope-press rounded-lg bg-[#134e4a] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
            >
              Tutup Pratinjau
            </button>
          </div>
        }
      >
        {activeSlide && (
          <div className="relative aspect-[10/7] w-full overflow-hidden rounded-lg border border-[#cfc9bc] bg-[#181a18]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeSlide.photo.url}
              alt={slideLabel}
              className="h-full w-full object-contain"
            />
            {renderDetectionLayer(true)}
          </div>
        )}
      </CivicDialog>
    </div>
  );
}
