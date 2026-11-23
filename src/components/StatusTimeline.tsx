"use client";

import React from "react";
import { Check, Clock } from "lucide-react";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/scoring";
import type {
  CompletionPhoto,
  ReportStatus,
  StatusHistoryEntry,
} from "@/lib/types";
import { cn, formatDateTimeId } from "@/lib/utils";

interface StatusTimelineProps {
  currentStatus: ReportStatus;
  history: StatusHistoryEntry[];
  completionPhotos?: CompletionPhoto[];
}

export function StatusTimeline({
  currentStatus,
  history,
  completionPhotos = [],
}: StatusTimelineProps) {
  const currentIdx = STATUS_ORDER.indexOf(currentStatus);

  const historyByStatus = new Map<ReportStatus, StatusHistoryEntry>();
  history.forEach((entry) => {
    historyByStatus.set(entry.to_status, entry);
  });

  return (
    <div className="space-y-4">
      {/* Horizontal Connected Timeline (Desktop) / Vertical Rail (Mobile) */}
      <ol className="relative space-y-3 sm:grid sm:grid-cols-5 sm:gap-3 sm:space-y-0">
        {STATUS_ORDER.map((status, idx) => {
          const reached = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          const isCompletedStep = idx < currentIdx;
          const log = historyByStatus.get(status);

          return (
            <li key={status} className="relative flex gap-3 sm:block">
              {/* Desktop horizontal connector line */}
              {idx < STATUS_ORDER.length - 1 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "hidden sm:block sm:absolute sm:top-3 sm:left-7 sm:right-[-0.75rem] sm:h-[2px]",
                    idx < currentIdx ? "bg-[#134e4a]" : "bg-[#e2dfd6]"
                  )}
                />
              )}

              {/* Step Node */}
              <div className="relative z-10 flex shrink-0 flex-col items-center sm:mb-2.5 sm:items-start">
                <span
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold tabular-nums",
                    isCurrent
                      ? "border-[#134e4a] bg-[#134e4a] text-white ring-4 ring-[#eaf4f2]"
                      : isCompletedStep
                        ? "border-[#1b603b] bg-[#edf7f1] text-[#1b603b]"
                        : "border-[#cfc9bc] bg-white text-[#737873]"
                  )}
                >
                  {reached ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </span>

                {/* Mobile vertical connector */}
                {idx < STATUS_ORDER.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1 w-[2px] flex-1 sm:hidden",
                      idx < currentIdx ? "bg-[#134e4a]" : "bg-[#e2dfd6]"
                    )}
                  />
                )}
              </div>

              {/* Step Detail */}
              <div
                className={cn(
                  "flex-1 pb-2 sm:pb-0",
                  isCurrent &&
                    "rounded-lg border border-[#b6d8d2] bg-[#eaf4f2]/55 p-2.5 sm:-mx-1"
                )}
              >
                <div
                  className={cn(
                    "text-xs font-semibold",
                    isCurrent
                      ? "text-[#134e4a]"
                      : reached
                        ? "text-[#1a1c19]"
                        : "text-[#8b8f8b]"
                  )}
                >
                  {STATUS_LABELS[status]}
                </div>

                {log ? (
                  <div className="mt-1 space-y-0.5 text-[11px] leading-snug text-[#535853]">
                    <p className="flex items-center gap-1 tabular-nums font-medium text-[#3d423d]">
                      <Clock className="h-3 w-3 shrink-0 text-[#737873]" />
                      {formatDateTimeId(log.created_at)}
                    </p>
                    <p className="text-[#646964]">{log.changed_by_role}</p>
                    {log.note && (
                      <p className="line-clamp-2 text-[#535853]">{log.note}</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-[#8b8f8b]">
                    Belum dimulai
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {completionPhotos.length > 0 && (
        <div className="rounded-lg border border-[#b8dfc6] bg-[#edf7f1]/70 p-3.5">
          <p className="mb-2.5 text-xs font-semibold text-[#1b603b]">
            Foto Bukti Pasca-Perbaikan ({completionPhotos.length} foto)
          </p>
          <div className="flex flex-wrap gap-2.5">
            {completionPhotos.map((cp) => (
              <div
                key={cp.index}
                className="overflow-hidden rounded-lg border border-[#b8dfc6] bg-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cp.url}
                  alt={`Bukti selesai #${cp.index + 1}`}
                  className="h-24 w-36 object-cover"
                />
                <div className="px-2 py-1 tabular-nums text-[10px] font-medium text-[#1b603b]">
                  Foto Selesai #{cp.index + 1} · {cp.size_kb} KB
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
