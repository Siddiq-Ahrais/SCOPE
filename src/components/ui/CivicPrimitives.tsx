"use client";

import React, { useEffect } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import { STATUS_LABELS } from "@/lib/scoring";
import type { ReportStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export type CivicAlertVariant = "info" | "success" | "warning" | "error";

const ALERT_STYLES: Record<
  CivicAlertVariant,
  {
    container: string;
    icon: string;
    title: string;
    body: string;
  }
> = {
  info: {
    container: "border-[#e2dfd6] bg-[#faf9f5]",
    icon: "text-[#134e4a]",
    title: "text-[#1a1c19]",
    body: "text-[#535853]",
  },
  success: {
    container: "border-[#b8dfc6] bg-[#edf7f1]",
    icon: "text-[#1b603b]",
    title: "text-[#1b603b]",
    body: "text-[#234d36]",
  },
  warning: {
    container: "border-[#eed39d] bg-[#fef8ec]",
    icon: "text-[#8f510d]",
    title: "text-[#8f510d]",
    body: "text-[#6d4010]",
  },
  error: {
    container: "border-[#efcaca] bg-[#fdf2f2]",
    icon: "text-[#9f1d22]",
    title: "text-[#9f1d22]",
    body: "text-[#7d1f23]",
  },
};

function DefaultAlertIcon({ variant }: { variant: CivicAlertVariant }) {
  if (variant === "success") return <CheckCircle2 className="h-4 w-4 shrink-0" />;
  if (variant === "warning") return <AlertTriangle className="h-4 w-4 shrink-0" />;
  if (variant === "error") return <AlertCircle className="h-4 w-4 shrink-0" />;
  return <Info className="h-4 w-4 shrink-0" />;
}

export interface CivicAlertProps {
  variant?: CivicAlertVariant;
  icon?: React.ReactNode;
  title?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/**
 * Replicates 21st.dev Alert (@coss.com) in SCOPE's Warm Editorial Civic Ledger palette.
 */
export function CivicAlert({
  variant = "info",
  icon,
  title,
  children,
  action,
  className,
}: CivicAlertProps) {
  const palette = ALERT_STYLES[variant];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-2.5 rounded-lg border px-3.5 py-3 text-xs sm:flex-row sm:items-start sm:justify-between",
        palette.container,
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <span className={cn("mt-0.5 shrink-0", palette.icon)}>
          {icon ?? <DefaultAlertIcon variant={variant} />}
        </span>
        <div className="min-w-0 space-y-1 leading-relaxed">
          {title && (
            <div className={cn("font-semibold leading-snug", palette.title)}>
              {title}
            </div>
          )}
          <div className={palette.body}>{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0 sm:self-center">{action}</div>}
    </div>
  );
}

export interface SegmentedTabOption<T extends string> {
  value: T;
  label: string;
  mobileLabel?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  count?: number;
  badgeVariant?: "neutral" | "amber" | "teal" | "crimson";
  activeTone?: "teal" | "amber";
}

interface SegmentedTabsProps<T extends string> {
  options: SegmentedTabOption<T>[];
  value: T | null;
  onChange: (next: T) => void;
  ariaLabel: string;
  size?: "compact" | "default" | "large";
  className?: string;
}

const BADGE_VARIANTS = {
  neutral: "bg-[#f1efe8] text-[#535853] ring-[#e2dfd6]",
  amber: "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]",
  teal: "bg-[#eaf4f2] text-[#134e4a] ring-[#b6d8d2]",
  crimson: "bg-[#fdf2f2] text-[#9f1d22] ring-[#efcaca]",
};

/**
 * Replicates 21st.dev Segmented Tabs (@micka_design) with crisp elevated active pill
 * and tabular-nums counter support.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "default",
  className,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex rounded-lg border border-[#e2dfd6] bg-[#f1efe8] p-1",
        size === "large" && "grid w-full gap-1.5 rounded-xl p-1.5 sm:grid-cols-2",
        className
      )}
    >
      {options.map((opt) => {
        const isActive = value === opt.value;
        const tone = opt.activeTone ?? "teal";
        const activeClasses =
          tone === "amber"
            ? "bg-white text-[#8f510d] shadow-xs ring-1 ring-[#eed39d]"
            : "bg-white text-[#134e4a] shadow-xs ring-1 ring-[#cfc9bc]/80";

        if (size === "large") {
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(opt.value)}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg px-4 py-3 text-left transition-all duration-150",
                isActive
                  ? activeClasses
                  : "text-[#535853] hover:bg-[#faf9f5]/75 hover:text-[#1a1c19]"
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                  <span className="truncate">{opt.label}</span>
                </div>
                {opt.subtitle && (
                  <p
                    className={cn(
                      "mt-0.5 text-xs leading-snug",
                      isActive ? "text-[#535853]" : "text-[#737873]"
                    )}
                  >
                    {opt.subtitle}
                  </p>
                )}
              </div>
              {typeof opt.count === "number" && (
                <span
                  className={cn(
                    "shrink-0 rounded-md px-2.5 py-1 font-mono text-sm font-bold tabular-nums ring-1",
                    isActive
                      ? tone === "amber"
                        ? "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]"
                        : "bg-[#eaf4f2] text-[#134e4a] ring-[#b6d8d2]"
                      : "bg-white/80 text-[#535853] ring-[#e2dfd6]"
                  )}
                >
                  {opt.count}
                </span>
              )}
            </button>
          );
        }

        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-all duration-150",
              size === "compact"
                ? "min-h-10 px-2.5 py-1.5 text-xs"
                : "px-3 py-1.5 text-[13px]",
              isActive
                ? cn("font-semibold", activeClasses)
                : "text-[#535853] hover:text-[#1a1c19]"
            )}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            {opt.mobileLabel ? (
              <>
                <span className="hidden sm:inline">{opt.label}</span>
                <span className="sm:hidden">{opt.mobileLabel}</span>
              </>
            ) : (
              <span>{opt.label}</span>
            )}
            {typeof opt.count === "number" && opt.count > 0 && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ring-1",
                  BADGE_VARIANTS[opt.badgeVariant ?? "amber"]
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface BookmarkTabOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

interface BookmarkTabsProps<T extends string> {
  options: BookmarkTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}

/**
 * Replicates 21st.dev Tabs like bookmark (@k3menn) as an archival civic dossier tab bar.
 */
export function BookmarkTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: BookmarkTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap items-end gap-1.5 border-b border-[#e2dfd6] pt-1"
    >
      {options.map((opt) => {
        const isActive = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative -mb-px inline-flex items-center gap-2 rounded-t-lg border px-4 py-2.5 text-xs sm:text-sm transition-colors",
              isActive
                ? "z-10 border-[#e2dfd6] border-b-white bg-white font-semibold text-[#134e4a] before:absolute before:inset-x-0 before:top-0 before:h-[2.5px] before:rounded-t-lg before:bg-[#134e4a]"
                : "border-transparent bg-[#f1efe8]/65 font-medium text-[#535853] hover:border-[#e2dfd6] hover:border-b-[#e2dfd6] hover:bg-[#faf9f5] hover:text-[#1a1c19]"
            )}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span>{opt.label}</span>
            {typeof opt.count === "number" && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                  isActive
                    ? "bg-[#eaf4f2] text-[#134e4a]"
                    : "bg-[#e7e4dc]/80 text-[#535853]"
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface CivicDialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  maxWidthClass?: string;
  preventClose?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Replicates 21st.dev Dialog (App Info) (@efferd) with structured header, body, and footer.
 */
export function CivicDialog({
  open,
  onClose,
  title,
  subtitle,
  icon,
  maxWidthClass = "max-w-lg",
  preventClose = false,
  children,
  footer,
}: CivicDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !preventClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose, preventClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181a18]/75 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !preventClose) {
          onClose();
        }
      }}
    >
      <div
        className={cn(
          "scope-dialog-panel flex max-h-[92vh] w-full flex-col overflow-hidden rounded-xl border border-[#e2dfd6] bg-white shadow-xl",
          maxWidthClass
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#efede6] bg-[#faf9f5] px-5 py-4">
          <div className="flex min-w-0 items-start gap-2.5">
            {icon && (
              <span className="mt-0.5 shrink-0 text-[#134e4a]">{icon}</span>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#1a1c19] sm:text-base">
                {title}
              </h3>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-relaxed text-[#646964]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={preventClose}
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-md border border-transparent p-1.5 text-[#646964] transition-colors hover:border-[#e2dfd6] hover:bg-white hover:text-[#1a1c19] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#efede6] bg-[#faf9f5] px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

const STATUS_PILL_STYLES: Record<ReportStatus, string> = {
  submitted: "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]",
  verified: "bg-[#eaf4f2] text-[#134e4a] ring-[#b6d8d2]",
  budgeted: "bg-[#f2f3fb] text-[#3b428a] ring-[#cfd3ee]",
  in_progress: "bg-[#eef4fa] text-[#1d4d7c] ring-[#bfd5ea]",
  completed: "bg-[#edf7f1] text-[#1b603b] ring-[#b8dfc6]",
};

export function StatusBadge({
  status,
  className,
}: {
  status: ReportStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1",
        STATUS_PILL_STYLES[status],
        className
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
