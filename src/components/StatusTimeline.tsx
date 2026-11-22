"use client";

import React from "react";
import { CheckCircle2, Circle, Clock } from "lucide-react";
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
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-5">
        {STATUS_ORDER.map((status, idx) => {
          const reached = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          const log = historyByStatus.get(status);

          return (
            <div
              key={status}
              className={cn(
                "rounded-lg border p-2.5 text-xs transition",
                isCurrent
                  ? "border-blue-500 bg-blue-50/70"
                  : reached
                    ? "border-emerald-200 bg-emerald-50/50"
                    : "border-slate-200 bg-slate-50 text-slate-400"
              )}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                {reached ? (
                  <CheckCircle2
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isCurrent ? "text-blue-600" : "text-emerald-600"
                    )}
                  />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                )}
                <span
                  className={cn(
                    reached ? "text-slate-900" : "text-slate-400"
                  )}
                >
                  {STATUS_LABELS[status]}
                </span>
              </div>

              {log ? (
                <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-600">
                  <p className="flex items-center gap-1 font-medium text-slate-700">
                    <Clock className="h-3 w-3 shrink-0" />
                    {formatDateTimeId(log.created_at)}
                  </p>
                  <p className="text-slate-500">{log.changed_by_role}</p>
                  {log.note && (
                    <p className="line-clamp-2 text-slate-600">{log.note}</p>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-slate-400">Menunggu</p>
              )}
            </div>
          );
        })}
      </div>

      {completionPhotos.length > 0 && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
          <p className="mb-2 text-xs font-semibold text-emerald-900">
            Foto Bukti Pasca-Perbaikan ({completionPhotos.length} foto terbuka)
          </p>
          <div className="flex flex-wrap gap-2">
            {completionPhotos.map((cp) => (
              <div
                key={cp.index}
                className="overflow-hidden rounded-lg border border-emerald-200 bg-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cp.url}
                  alt={`Bukti selesai #${cp.index + 1}`}
                  className="h-24 w-36 object-cover"
                />
                <div className="px-2 py-1 text-[10px] font-medium text-emerald-800">
                  Foto Selesai #{cp.index + 1} ({cp.size_kb} KB)
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
