"use client";

import React, { useMemo, useState } from "react";
import { Eye, EyeOff, MapPin, ShieldAlert } from "lucide-react";
import type { CompletionPhoto, DamageDetection, ReportPhoto } from "@/lib/types";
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
      box: "border-red-500 bg-red-500/15",
      pin: "bg-red-600 text-white ring-red-200",
      badge: "bg-red-100 text-red-800 border-red-200",
    };
  }
  if (severity === 3) {
    return {
      box: "border-orange-500 bg-orange-500/15",
      pin: "bg-orange-500 text-white ring-orange-200",
      badge: "bg-orange-100 text-orange-800 border-orange-200",
    };
  }
  return {
    box: "border-amber-400 bg-amber-400/15",
    pin: "bg-amber-500 text-slate-950 ring-amber-200",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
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
  const [selectedDetectionIdx, setSelectedDetectionIdx] = useState<number | null>(
    null
  );

  const activePhoto = photos[activeIndex] ?? photos[0];
  const activeCompletion =
    completionPhotos[completionIdx] ?? completionPhotos[0];

  const activeDetections = useMemo(() => {
    if (viewingCompletion || !activePhoto) return [];
    return detections.filter((d) => d.photo_index === activePhoto.index);
  }, [detections, activePhoto, viewingCompletion]);

  if (photos.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
        Belum ada foto bukti kerusakan.
      </div>
    );
  }

  return (
    <div className="space-y-3">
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
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                  isSelected
                    ? "border-blue-600 bg-blue-50 text-blue-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                <span>
                  #{photo.index + 1}{" "}
                  {photo.shot_type === "wide_shot" ? "Wide" : "Detail"}
                </span>
                {countOnPhoto > 0 && (
                  <span className="rounded-full bg-red-100 px-1.5 py-0.2 text-[10px] font-bold text-red-700">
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
                  "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                  isSelected
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                    : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {showOverlay ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Sembunyikan Overlay ({activeDetections.length})
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                Tampilkan Overlay ({activeDetections.length})
              </>
            )}
          </button>
        )}
      </div>

      <div className="relative aspect-[10/7] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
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
                      setSelectedDetectionIdx((cur) => (cur === idx ? null : idx))
                    }
                    style={{
                      top: `${py / 10}%`,
                      left: `${px / 10}%`,
                    }}
                    title={`${det.label} (Poin ${det.severity_point}/5)`}
                    className={cn(
                      "pointer-events-auto absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] font-bold shadow-md ring-2 transition hover:scale-110",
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

        <div className="absolute bottom-2 left-2 rounded-md bg-slate-950/75 px-2 py-1 text-[11px] text-white backdrop-blur-sm">
          {viewingCompletion
            ? `Pasca-Perbaikan (${activeCompletion?.size_kb ?? 0} KB)`
            : `Foto #${activePhoto.index + 1} • ${
                activePhoto.shot_type === "wide_shot"
                  ? "Wide Shot Sekolah"
                  : "Detail Kerusakan"
              } • ${activePhoto.size_kb} KB`}
        </div>
      </div>

      {!viewingCompletion && activeDetections.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <MapPin className="h-3.5 w-3.5 text-red-600" />
            Titik Temuan pada Foto #{activePhoto.index + 1} (Skala 0–1000)
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2">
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
                    "rounded-md border p-2 text-left text-xs transition",
                    selectedDetectionIdx === idx
                      ? "border-blue-500 bg-white shadow-sm"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      #{idx + 1} {det.label}
                    </span>
                    <span
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-[10px] font-bold",
                        palette.badge
                      )}
                    >
                      Poin {det.severity_point}/5
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {det.hazard_note}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!viewingCompletion && activeDetections.length === 0 && (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldAlert className="h-3.5 w-3.5" />
          Tidak ada titik bounding box terdeteksi khusus pada foto ini.
        </p>
      )}
    </div>
  );
}
