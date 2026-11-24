"use client";

import React from "react";
import { Check, CheckCircle2, Clock } from "lucide-react";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/scoring";
import type {
  CompletionPhoto,
  ReportStatus,
  StatusHistoryEntry,
} from "@/lib/types";
import { cn, formatActorRoleLabel, formatDateTimeId } from "@/lib/utils";

interface StatusTimelineProps {
  currentStatus: ReportStatus;
  history: StatusHistoryEntry[];
  completionPhotos?: CompletionPhoto[];
}

/**
 * 5-stage civic repair accountability timeline with subtle active-stage pulse
 * and hairline progress connectors.
 */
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
      <ol className="relative space-y-3 sm:grid sm:grid-cols-5 sm:gap-3 sm:space-y-0">
        {STATUS_ORDER.map((status, idx) => {
          const reached = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          const isCompletedStep =
            idx < currentIdx ||
            (currentStatus === "completed" && idx === currentIdx);
          const isActiveInProgress =
            isCurrent && currentStatus !== "completed";
          const log = historyByStatus.get(status);

          return (
            <li key={status} className="relative flex gap-3 sm:block">
              {/* Desktop horizontal hairline connector */}
              {idx < STATUS_ORDER.length - 1 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "hidden transition-colors duration-300 sm:absolute sm:top-3.5 sm:right-[-0.75rem] sm:left-7 sm:block sm:h-[2px]",
                    idx < currentIdx ? "bg-[#1b603b]" : "bg-[#e2dfd6]"
                  )}
                />
              )}

              {/* Step Node */}
              <div className="relative z-10 flex shrink-0 flex-col items-center sm:mb-2.5 sm:items-start">
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full border font-mono text-xs font-bold tabular-nums transition-colors duration-200",
                    isCompletedStep
                      ? cn(
                          "border-[#1b603b] bg-[#1b603b] text-white",
                          isCurrent && "ring-4 ring-[#edf7f1]"
                        )
                      : isActiveInProgress
                        ? "scope-stage-pulse border-[#134e4a] bg-[#134e4a] text-white ring-4 ring-[#eaf4f2]"
                        : "border-[#cfc9bc] bg-white text-[#737873]"
                  )}
                >
                  {reached ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </span>

                {/* Mobile vertical hairline connector */}
                {idx < STATUS_ORDER.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1 w-[2px] flex-1 transition-colors duration-300 sm:hidden",
                      idx < currentIdx ? "bg-[#1b603b]" : "bg-[#e2dfd6]"
                    )}
                  />
                )}
              </div>

              {/* Step Detail Card */}
              <div
                className={cn(
                  "flex-1 pb-2 transition-colors sm:pb-0",
                  isCurrent &&
                    (currentStatus === "completed"
                      ? "rounded-lg border border-[#b8dfc6] bg-[#edf7f1]/65 p-2.5 sm:-mx-1"
                      : "rounded-lg border border-[#b6d8d2] bg-[#eaf4f2]/60 p-2.5 sm:-mx-1")
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "text-xs font-semibold",
                      isCurrent
                        ? currentStatus === "completed"
                          ? "text-[#1b603b]"
                          : "text-[#134e4a]"
                        : reached
                          ? "text-[#1a1c19]"
                          : "text-[#8b8f8b]"
                    )}
                  >
                    {STATUS_LABELS[status]}
                  </span>
                </div>

                {log ? (
                  <div className="mt-1 space-y-1 text-[11px] leading-snug text-[#535853]">
                    <p className="flex items-center gap-1 font-mono text-[10px] font-medium tabular-nums text-[#3d423d]">
                      <Clock className="h-3 w-3 shrink-0 text-[#737873]" />
                      {formatDateTimeId(log.created_at)}
                    </p>
                    <span className="inline-block rounded bg-[#f1efe8] px-1.5 py-0.5 text-[10px] font-semibold text-[#535853]">
                      {formatActorRoleLabel(log.changed_by_role)}
                    </span>
                    {log.note && (
                      <p className="line-clamp-3 text-[#535853]">{log.note}</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-[#8b8f8b]">
                    Menunggu tahap sebelumnya
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {completionPhotos.length > 0 && (
        <div className="rounded-xl border border-[#b8dfc6] bg-[#edf7f1]/70 p-3.5">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#1b603b]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Bukti Terbuka Pasca-Perbaikan ({completionPhotos.length} foto)
          </p>
          <div className="flex flex-wrap gap-2.5">
            {completionPhotos.map((cp, i) => (
              <div
                key={`tl-comp-${cp.index}-${i}`}
                className="overflow-hidden rounded-lg border border-[#b8dfc6] bg-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cp.url}
                  alt={`Bukti selesai #${i + 1}`}
                  className="h-24 w-36 object-cover"
                />
                <div className="px-2.5 py-1 font-mono text-[10px] font-medium tabular-nums text-[#1b603b]">
                  Bukti Selesai #{i + 1} · {cp.size_kb} KB
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
