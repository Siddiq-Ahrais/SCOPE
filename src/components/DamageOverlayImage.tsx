"use client";

import React, { useMemo, useState } from "react";
import { Eye, EyeOff, Info, MapPin } from "lucide-react";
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
}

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

export function DamageOverlayImage({
  photos,
  detections = [],
  completionPhotos = [],
  defaultShowOverlay = true,
}: DamageOverlayImageProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewingCompletion, setViewingCompletion] = useState(false);
  const [completionIdx, setCompletionIdx] = useState(0);
  const [showOverlay, setShowOverlay] = useState(defaultShowOverlay);
  const [selectedDetectionIdx, setSelectedDetectionIdx] = useState<
    number | null
  >(null);

  const activePhoto = photos[activeIndex] ?? photos[0];
  const activeCompletion =
    completionPhotos[completionIdx] ?? completionPhotos[0];

  const activeDetections = useMemo(() => {
    if (viewingCompletion || !activePhoto) return [];
    return detections.filter((d) => d.photo_index === activePhoto.index);
  }, [detections, activePhoto, viewingCompletion]);

  if (photos.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#cfc9bc] bg-[#faf9f5] p-6 text-center text-sm text-[#646964]">
        Belum ada foto bukti kerusakan yang dilampirkan.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Photo Switcher & Overlay Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {photos.map((photo, idx) => {
            const countOnPhoto = detections.filter(
              (d) => d.photo_index === photo.index
            ).length;
            const isSelected = !viewingCompletion && activeIndex === idx;
            return (
              <button
                key={photo.index}
                type="button"
                onClick={() => {
                  setViewingCompletion(false);
                  setActiveIndex(idx);
                  setSelectedDetectionIdx(null);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  isSelected
                    ? "border-[#134e4a] bg-[#eaf4f2] font-semibold text-[#134e4a]"
                    : "border-[#e2dfd6] bg-white text-[#535853] hover:bg-[#f1efe8]"
                )}
              >
                <span>
                  #{photo.index + 1}{" "}
                  {photo.shot_type === "wide_shot" ? "Tampak Depan" : "Detail"}
                </span>
                {countOnPhoto > 0 && (
                  <span className="rounded bg-[#fdf2f2] px-1.5 py-0.2 font-mono text-[10px] font-bold text-[#9f1d22]">
                    {countOnPhoto}
                  </span>
                )}
              </button>
            );
          })}

          {completionPhotos.map((cp, idx) => {
            const isSelected = viewingCompletion && completionIdx === idx;
            return (
              <button
                key={`comp-${cp.index}`}
                type="button"
                onClick={() => {
                  setViewingCompletion(true);
                  setCompletionIdx(idx);
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  isSelected
                    ? "border-[#1b603b] bg-[#edf7f1] font-semibold text-[#1b603b]"
                    : "border-[#b8dfc6] bg-white text-[#1b603b] hover:bg-[#edf7f1]"
                )}
              >
                Bukti Selesai #{idx + 1}
              </button>
            );
          })}
        </div>

        {!viewingCompletion && activeDetections.length > 0 && (
          <button
            type="button"
            onClick={() => setShowOverlay((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#e2dfd6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#535853] transition-colors hover:bg-[#f1efe8]"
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
      </div>

      {/* Photo Stage */}
      <div className="relative aspect-[10/7] w-full overflow-hidden rounded-lg border border-[#e2dfd6] bg-[#181a18]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={viewingCompletion ? activeCompletion?.url : activePhoto.url}
          alt={
            viewingCompletion
              ? `Bukti selesai perbaikan #${completionIdx + 1}`
              : `Foto laporan #${activePhoto.index + 1}`
          }
          className="h-full w-full object-contain"
        />

        {!viewingCompletion && showOverlay && activeDetections.length > 0 && (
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
                      "absolute rounded border-2 transition",
                      palette.box,
                      isHighlighted && "ring-2 ring-white"
                    )}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDetectionIdx((cur) =>
                        cur === idx ? null : idx
                      )
                    }
                    style={{
                      top: `${py / 10}%`,
                      left: `${px / 10}%`,
                    }}
                    title={`${det.label} (Tingkat ${det.severity_point}/5)`}
                    className={cn(
                      "pointer-events-auto absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-[11px] font-bold shadow-md ring-2 transition hover:scale-110",
                      palette.pin
                    )}
                  >
                    #{idx + 1}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        )}

        <div className="absolute bottom-2.5 left-2.5 rounded-md bg-[#181a18]/80 px-2.5 py-1 text-[11px] text-[#f6f5f0] backdrop-blur-xs">
          {viewingCompletion
            ? `Bukti Pasca-Perbaikan · ${activeCompletion?.size_kb ?? 0} KB`
            : `Foto #${activePhoto.index + 1} · ${
                activePhoto.shot_type === "wide_shot"
                  ? "Tampak Depan Sekolah"
                  : "Detail Kerusakan"
              } · ${activePhoto.size_kb} KB`}
        </div>
      </div>

      {/* Detection Findings List */}
      {!viewingCompletion && activeDetections.length > 0 && (
        <div className="space-y-2 rounded-lg border border-[#e7e4dc] bg-[#faf9f5] p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1a1c19]">
            <MapPin className="h-3.5 w-3.5 text-[#9f1d22]" />
            Titik Temuan pada Foto #{activePhoto.index + 1}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {activeDetections.map((det, idx) => {
              const palette = getSeverityColor(det.severity_point);
              return (
                <button
                  key={`note-${idx}-${det.label}`}
                  type="button"
                  onClick={() =>
                    setSelectedDetectionIdx((cur) => (cur === idx ? null : idx))
                  }
                  className={cn(
                    "rounded-md border p-2.5 text-left text-xs transition-colors",
                    selectedDetectionIdx === idx
                      ? "border-[#134e4a] bg-white ring-1 ring-[#134e4a]/20"
                      : "border-[#e2dfd6] bg-white hover:border-[#cfc9bc]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1a1c19]">
                      #{idx + 1} {det.label}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded border px-1.5 py-0.5 tabular-nums text-[10px] font-semibold",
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

      {!viewingCompletion && activeDetections.length === 0 && (
        <p className="flex items-center gap-1.5 text-xs text-[#646964]">
          <Info className="h-3.5 w-3.5 shrink-0" />
          Tidak ada penandaan titik kerusakan otomatis pada foto ini.
        </p>
      )}
    </div>
  );
}
