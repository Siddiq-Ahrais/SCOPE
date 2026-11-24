"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Info,
  Search,
  X,
} from "lucide-react";
import { STATUS_LABELS } from "@/lib/scoring";
import type { ReportStatus } from "@/lib/types";
import {
  STATUS_DOT_COLORS,
  clampNumber,
  cn,
  formatScoreId,
} from "@/lib/utils";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/* ========================================================================== */
/* 1. CivicAlert                                                              */
/* ========================================================================== */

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

/* ========================================================================== */
/* 2. SpringNumber (rAF ease-out cubic interpolation, tabular-nums)           */
/* ========================================================================== */

export interface SpringNumberProps {
  value: number | null | undefined;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  fallback?: string;
  durationMs?: number;
  className?: string;
}

export function SpringNumber({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  fallback = "–",
  durationMs = 320,
  className,
}: SpringNumberProps) {
  const isValid = typeof value === "number" && Number.isFinite(value);
  const targetValue = isValid ? value : 0;

  const [displayValue, setDisplayValue] = useState<number>(targetValue);
  const prevValueRef = useRef<number>(targetValue);

  useEffect(() => {
    if (!isValid) return;

    const start = prevValueRef.current;
    const target = value;
    if (start === target) {
      setDisplayValue(target);
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion || durationMs <= 0) {
      prevValueRef.current = target;
      setDisplayValue(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = clampNumber(elapsed / durationMs, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = start + (target - start) * eased;
      prevValueRef.current = current;
      setDisplayValue(current);

      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        prevValueRef.current = target;
        setDisplayValue(target);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, isValid, durationMs]);

  if (!isValid) {
    return <span className={cn("tabular-nums", className)}>{fallback}</span>;
  }

  const formatted =
    decimals > 0
      ? formatScoreId(displayValue, decimals)
      : Math.round(displayValue).toString();

  return (
    <span className={cn("tabular-nums", className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/* ========================================================================== */
/* 3. CollapsibleDisclosure (CSS Grid 0fr -> 1fr smooth height transition)    */
/* ========================================================================== */

export interface CollapsibleDisclosureProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  id?: string;
}

export function CollapsibleDisclosure({
  open,
  children,
  className,
  contentClassName,
  id,
}: CollapsibleDisclosureProps) {
  return (
    <div
      id={id}
      aria-hidden={!open}
      className={cn(
        "scope-disclosure-grid",
        open
          ? "grid-rows-[1fr] opacity-100"
          : "pointer-events-none grid-rows-[0fr] opacity-0",
        className
      )}
    >
      <div className={cn("overflow-hidden", contentClassName)}>{children}</div>
    </div>
  );
}

/* ========================================================================== */
/* 4. SlidingPillTabs / SegmentedTabs (Measured GPU Sliding Pill + Hover)     */
/* ========================================================================== */

interface PillRect {
  left: number;
  top: number;
  width: number;
  height: number;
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

export interface SegmentedTabsProps<T extends string> {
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

function readOffsetRect(el: HTMLElement | undefined | null): PillRect | null {
  if (!el || (el.offsetWidth === 0 && el.offsetHeight === 0)) return null;
  return {
    left: el.offsetLeft,
    top: el.offsetTop,
    width: el.offsetWidth,
    height: el.offsetHeight,
  };
}

/**
 * GPU-accelerated SlidingPillTabs (Motion Primitives AnimatedBackground + 21st.dev @micka_design).
 * Measures active & hovered button geometry via ResizeObserver for smooth spatial continuity.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "default",
  className,
}: SegmentedTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [activeRect, setActiveRect] = useState<PillRect | null>(null);
  const [hoveredValue, setHoveredValue] = useState<T | null>(null);
  const [hoverRect, setHoverRect] = useState<PillRect | null>(null);

  const measureActive = useCallback(() => {
    if (value === null) {
      setActiveRect(null);
      return;
    }
    const el = buttonRefs.current.get(value);
    setActiveRect(readOffsetRect(el));
  }, [value]);

  const measureHover = useCallback(
    (target: T | null) => {
      if (target === null || target === value) {
        setHoverRect(null);
        return;
      }
      const el = buttonRefs.current.get(target);
      setHoverRect(readOffsetRect(el));
    },
    [value]
  );

  useIsomorphicLayoutEffect(() => {
    measureActive();
  }, [measureActive, options, size]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMeasure = () => {
      measureActive();
      if (hoveredValue !== null) {
        measureHover(hoveredValue);
      }
    };

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(handleMeasure);
      ro.observe(container);
      buttonRefs.current.forEach((btn) => ro.observe(btn));
      return () => ro.disconnect();
    }

    window.addEventListener("resize", handleMeasure);
    return () => window.removeEventListener("resize", handleMeasure);
  }, [measureActive, measureHover, hoveredValue, options]);

  const activeOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );
  const activeTone = activeOption?.activeTone ?? "teal";

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (options.length === 0) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") {
      return;
    }
    e.preventDefault();
    const currentIndex = options.findIndex((o) => o.value === value);
    let nextIndex = currentIndex;
    if (e.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % options.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = options.length - 1;
    }
    const nextOpt = options[nextIndex];
    if (nextOpt) {
      onChange(nextOpt.value);
      buttonRefs.current.get(nextOpt.value)?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      onMouseLeave={() => {
        setHoveredValue(null);
        setHoverRect(null);
      }}
      className={cn(
        "relative inline-flex rounded-lg border border-[#e2dfd6] bg-[#f1efe8] p-1",
        size === "large" && "grid w-full gap-1.5 rounded-xl p-1.5 sm:grid-cols-2",
        className
      )}
    >
      {/* Subtle hover tracking pill */}
      {hoverRect && hoveredValue !== null && hoveredValue !== value && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(${hoverRect.left}px, ${hoverRect.top}px, 0)`,
            width: hoverRect.width,
            height: hoverRect.height,
          }}
          className={cn(
            "scope-sliding-pill pointer-events-none absolute top-0 left-0 z-0 bg-[#e7e4dc]/60",
            size === "large" ? "rounded-lg" : "rounded-md"
          )}
        />
      )}

      {/* GPU-accelerated measured active pill */}
      {activeRect && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(${activeRect.left}px, ${activeRect.top}px, 0)`,
            width: activeRect.width,
            height: activeRect.height,
          }}
          className={cn(
            "scope-sliding-pill pointer-events-none absolute top-0 left-0 z-0 bg-white shadow-xs ring-1",
            size === "large" ? "rounded-lg" : "rounded-md",
            activeTone === "amber"
              ? "ring-[#eed39d]"
              : "ring-[#cfc9bc]/80"
          )}
        />
      )}

      {options.map((opt) => {
        const isActive = value === opt.value;
        const tone = opt.activeTone ?? "teal";
        const fallbackBg = !activeRect && isActive
          ? tone === "amber"
            ? "bg-white shadow-xs ring-1 ring-[#eed39d]"
            : "bg-white shadow-xs ring-1 ring-[#cfc9bc]/80"
          : "";
        const activeText =
          tone === "amber" ? "text-[#8f510d]" : "text-[#134e4a]";

        const bindRef = (node: HTMLButtonElement | null) => {
          if (node) {
            buttonRefs.current.set(opt.value, node);
          } else {
            buttonRefs.current.delete(opt.value);
          }
        };

        if (size === "large") {
          return (
            <button
              key={opt.value}
              ref={bindRef}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(opt.value)}
              onMouseEnter={() => {
                setHoveredValue(opt.value);
                measureHover(opt.value);
              }}
              className={cn(
                "scope-press relative z-10 flex items-center justify-between gap-3 rounded-lg px-4 py-3 text-left transition-colors duration-150",
                isActive ? activeText : "text-[#535853] hover:text-[#1a1c19]",
                fallbackBg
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
                    "shrink-0 rounded-md px-2.5 py-1 font-mono text-sm font-bold tabular-nums ring-1 transition-colors",
                    isActive
                      ? tone === "amber"
                        ? "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]"
                        : "bg-[#eaf4f2] text-[#134e4a] ring-[#b6d8d2]"
                      : "bg-white/80 text-[#535853] ring-[#e2dfd6]"
                  )}
                >
                  <SpringNumber value={opt.count} decimals={0} />
                </span>
              )}
            </button>
          );
        }

        return (
          <button
            key={opt.value}
            ref={bindRef}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            onMouseEnter={() => {
              setHoveredValue(opt.value);
              measureHover(opt.value);
            }}
            className={cn(
              "scope-press relative z-10 inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors duration-150",
              size === "compact"
                ? "min-h-10 px-2.5 py-1.5 text-xs"
                : "px-3 py-1.5 text-[13px]",
              isActive
                ? cn("font-semibold", activeText)
                : "text-[#535853] hover:text-[#1a1c19]",
              fallbackBg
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

/** Explicit alias required by Stage 2 architecture spec */
export const SlidingPillTabs = SegmentedTabs;

/* ========================================================================== */
/* 5. BookmarkTabs (Upgraded with measured sliding top indicator & physics)   */
/* ========================================================================== */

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
 * Replicates 21st.dev Tabs like bookmark (@k3menn) with measured sliding accent rail.
 */
export function BookmarkTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: BookmarkTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [indicator, setIndicator] = useState<PillRect | null>(null);

  const measure = useCallback(() => {
    const el = tabRefs.current.get(value);
    setIndicator(readOffsetRect(el));
  }, [value]);

  useIsomorphicLayoutEffect(() => {
    measure();
  }, [measure, options]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(container);
      tabRefs.current.forEach((btn) => ro.observe(btn));
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, options]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className="relative flex flex-wrap items-end gap-1.5 border-b border-[#e2dfd6] pt-1"
    >
      {indicator && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`,
            width: indicator.width,
            height: 2.5,
          }}
          className="scope-sliding-pill pointer-events-none absolute top-0 left-0 z-20 rounded-t-lg bg-[#134e4a]"
        />
      )}

      {options.map((opt) => {
        const isActive = value === opt.value;
        return (
          <button
            key={opt.value}
            ref={(node) => {
              if (node) tabRefs.current.set(opt.value, node);
              else tabRefs.current.delete(opt.value);
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            className={cn(
              "scope-press relative -mb-px inline-flex items-center gap-2 rounded-t-lg border px-4 py-2.5 text-xs transition-colors sm:text-sm",
              isActive
                ? cn(
                    "z-10 border-[#e2dfd6] border-b-white bg-white font-semibold text-[#134e4a]",
                    !indicator &&
                      "before:absolute before:inset-x-0 before:top-0 before:h-[2.5px] before:rounded-t-lg before:bg-[#134e4a]"
                  )
                : "border-transparent bg-[#f1efe8]/65 font-medium text-[#535853] hover:border-[#e2dfd6] hover:border-b-[#e2dfd6] hover:bg-[#faf9f5] hover:text-[#1a1c19]"
            )}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span>{opt.label}</span>
            {typeof opt.count === "number" && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors",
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

/* ========================================================================== */
/* 6. PartitionBar (21st.dev @8starlabs/partition-bar + 60% Guardrail Marker) */
/* ========================================================================== */

export interface PartitionSegment {
  id: string;
  label: string;
  shortLabel?: string;
  valuePct: number;
  colorClass: string;
  dotColorClass?: string;
}

export interface PartitionBarProps {
  segments: PartitionSegment[];
  thresholdPct?: number;
  thresholdLabel?: string;
  size?: "xs" | "sm" | "md";
  showLegend?: boolean;
  interactiveTooltip?: boolean;
  className?: string;
}

const PARTITION_HEIGHT: Record<"xs" | "sm" | "md", string> = {
  xs: "h-1.5",
  sm: "h-2.5",
  md: "h-3.5",
};

export function PartitionBar({
  segments,
  thresholdPct,
  thresholdLabel,
  size = "sm",
  showLegend = true,
  interactiveTooltip = true,
  className,
}: PartitionBarProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const total = useMemo(
    () =>
      Math.max(
        1,
        segments.reduce((acc, s) => acc + Math.max(0, s.valuePct), 0)
      ),
    [segments]
  );

  const hoveredSeg = hoveredId
    ? segments.find((s) => s.id === hoveredId) ?? null
    : null;
  const clampedThreshold =
    typeof thresholdPct === "number"
      ? clampNumber(thresholdPct, 0, 100)
      : undefined;

  return (
    <div className={cn("space-y-2", className)}>
      <div className={cn("relative", thresholdLabel && "pt-5")}>
        {clampedThreshold !== undefined && (
          <div
            style={{ left: `${clampedThreshold}%` }}
            className={cn(
              "pointer-events-none absolute z-10 -translate-x-1/2 text-center",
              thresholdLabel ? "top-0" : "inset-y-[-3px]"
            )}
          >
            {thresholdLabel && (
              <span className="mb-0.5 block whitespace-nowrap rounded bg-[#f1efe8] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-[#535853] ring-1 ring-[#cfc9bc]">
                {thresholdLabel}
              </span>
            )}
            <span
              className={cn(
                "mx-auto block w-[2px] bg-[#1a1c19]/75",
                thresholdLabel ? "h-4" : "h-full"
              )}
            />
          </div>
        )}

        <div
          className={cn(
            "flex w-full overflow-hidden rounded-full bg-[#f1efe8] ring-1 ring-[#e2dfd6]/80",
            PARTITION_HEIGHT[size]
          )}
          onMouseLeave={() => setHoveredId(null)}
        >
          {segments.map((seg) => {
            const pct = (Math.max(0, seg.valuePct) / total) * 100;
            const isDimmed =
              interactiveTooltip && hoveredId !== null && hoveredId !== seg.id;
            return (
              <div
                key={seg.id}
                onMouseEnter={() => {
                  if (interactiveTooltip) setHoveredId(seg.id);
                }}
                style={{
                  width: `${pct}%`,
                  transition: "width 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease",
                }}
                title={`${seg.label}: ${Math.round(seg.valuePct)}%`}
                className={cn(
                  "h-full",
                  seg.colorClass,
                  interactiveTooltip && "cursor-pointer",
                  isDimmed && "opacity-45"
                )}
              />
            );
          })}
        </div>
      </div>

      {interactiveTooltip && hoveredSeg && !showLegend && (
        <div className="flex items-center gap-1.5 text-[11px] text-[#535853]">
          <span
            className={cn(
              "h-2 w-2 rounded-full",
              hoveredSeg.dotColorClass ?? hoveredSeg.colorClass
            )}
          />
          <span className="font-medium text-[#1a1c19]">{hoveredSeg.label}</span>
          <span className="font-mono font-semibold tabular-nums text-[#134e4a]">
            {Math.round(hoveredSeg.valuePct)}%
          </span>
        </div>
      )}

      {showLegend && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#646964]">
          {segments.map((seg) => {
            const isHovered = hoveredId === seg.id;
            return (
              <span
                key={seg.id}
                onMouseEnter={() => {
                  if (interactiveTooltip) setHoveredId(seg.id);
                }}
                onMouseLeave={() => setHoveredId(null)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded px-1 py-0.5 transition-colors",
                  isHovered && "bg-[#f1efe8] text-[#1a1c19]"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full",
                    seg.dotColorClass ?? seg.colorClass
                  )}
                />
                <span>{seg.shortLabel ?? seg.label}:</span>
                <strong className="font-mono font-semibold text-[#1a1c19]">
                  <SpringNumber
                    value={seg.valuePct}
                    decimals={0}
                    suffix="%"
                  />
                </strong>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* 7. PairedComparisonBar (21st.dev @eugeneshilow/paired-bars)                */
/* ========================================================================== */

export interface PairedComparisonBarProps {
  primaryLabel: string;
  primaryValue: number | null;
  primaryColorClass?: string;
  secondaryLabel: string;
  secondaryValue: number | null;
  secondaryColorClass?: string;
  unit?: string;
  decimals?: number;
  className?: string;
}

export function PairedComparisonBar({
  primaryLabel,
  primaryValue,
  primaryColorClass = "bg-[#535853]",
  secondaryLabel,
  secondaryValue,
  secondaryColorClass = "bg-[#3b428a]",
  unit = "",
  decimals = 1,
  className,
}: PairedComparisonBarProps) {
  const maxVal = Math.max(1, primaryValue ?? 0, secondaryValue ?? 0);
  const primaryPct =
    primaryValue !== null && Number.isFinite(primaryValue)
      ? clampNumber((primaryValue / maxVal) * 100, 6, 100)
      : 0;
  const secondaryPct =
    secondaryValue !== null && Number.isFinite(secondaryValue)
      ? clampNumber((secondaryValue / maxVal) * 100, 6, 100)
      : 0;

  return (
    <div className={cn("space-y-2 text-xs", className)}>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-medium text-[#535853]">{primaryLabel}</span>
          <span className="font-mono font-semibold text-[#1a1c19]">
            <SpringNumber
              value={primaryValue}
              decimals={decimals}
              suffix={unit}
              fallback="–"
            />
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f1efe8]">
          <div
            style={{
              width: `${primaryPct}%`,
              transition: "width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className={cn("h-full rounded-full", primaryColorClass)}
          />
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-medium text-[#3b428a]">{secondaryLabel}</span>
          <span className="font-mono font-semibold text-[#3b428a]">
            <SpringNumber
              value={secondaryValue}
              decimals={decimals}
              suffix={unit}
              fallback="–"
            />
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f1efe8]">
          <div
            style={{
              width: `${secondaryPct}%`,
              transition: "width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className={cn("h-full rounded-full", secondaryColorClass)}
          />
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 8. BeforeAfterSlider (21st.dev @designali-in/compare-2 + Aceternity)       */
/* ========================================================================== */

export interface BeforeAfterSliderProps {
  beforeUrl: string;
  beforeLabel?: string;
  afterUrl: string;
  afterLabel?: string;
  initialPositionPct?: number;
  className?: string;
}

export function BeforeAfterSlider({
  beforeUrl,
  beforeLabel = "Sebelum Perbaikan",
  afterUrl,
  afterLabel = "Bukti Selesai",
  initialPositionPct = 50,
  className,
}: BeforeAfterSliderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [positionPct, setPositionPct] = useState<number>(() =>
    clampNumber(initialPositionPct, 2, 98)
  );
  const [isDragging, setIsDragging] = useState(false);

  const updateFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = clampNumber(((clientX - rect.left) / rect.width) * 100, 2, 98);
    setPositionPct(pct);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 10 : 3;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setPositionPct((p) => clampNumber(p - step, 2, 98));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setPositionPct((p) => clampNumber(p + step, 2, 98));
    } else if (e.key === "Home") {
      e.preventDefault();
      setPositionPct(2);
    } else if (e.key === "End") {
      e.preventDefault();
      setPositionPct(98);
    }
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={cn(
          "relative aspect-[10/7] w-full select-none overflow-hidden rounded-xl border border-[#e2dfd6] bg-[#181a18] touch-none",
          isDragging ? "cursor-grabbing" : "cursor-ew-resize"
        )}
      >
        {/* Base Layer: After (Completed Repair) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={afterUrl}
          alt={afterLabel}
          draggable={false}
          className="pointer-events-none h-full w-full object-contain"
        />

        {/* Clipped Overlay Layer: Before (Damaged School) */}
        <div
          style={{ clipPath: `inset(0 ${100 - positionPct}% 0 0)` }}
          className="pointer-events-none absolute inset-0"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={beforeUrl}
            alt={beforeLabel}
            draggable={false}
            className="h-full w-full object-contain"
          />
        </div>

        {/* Corner Labels */}
        <span className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-md bg-[#9f1d22]/90 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs backdrop-blur-xs">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute top-2.5 right-2.5 z-10 rounded-md bg-[#1b603b]/90 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs backdrop-blur-xs">
          {afterLabel}
        </span>

        {/* Divider Rail + Tactile Grab Handle */}
        <div
          style={{ left: `${positionPct}%` }}
          className="pointer-events-none absolute inset-y-0 z-20 -translate-x-1/2"
        >
          <div className="h-full w-[2px] bg-white shadow-[0_0_8px_rgba(0,0,0,0.5)]" />
          <button
            type="button"
            onKeyDown={handleKeyDown}
            onPointerDown={(e) => {
              e.stopPropagation();
              setIsDragging(true);
              containerRef.current?.setPointerCapture?.(e.pointerId);
            }}
            aria-label="Geser perbandingan foto sebelum dan sesudah perbaikan"
            aria-valuemin={2}
            aria-valuemax={98}
            aria-valuenow={Math.round(positionPct)}
            role="slider"
            className={cn(
              "pointer-events-auto absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#1a1c19] shadow-md ring-2 ring-[#134e4a] transition-transform duration-150",
              isDragging ? "scale-110" : "hover:scale-105"
            )}
          >
            <ChevronLeft className="-mr-0.5 h-3.5 w-3.5 text-[#134e4a]" />
            <ChevronRight className="-ml-0.5 h-3.5 w-3.5 text-[#134e4a]" />
          </button>
        </div>

        {/* Accessible screen-reader range input */}
        <input
          type="range"
          min={2}
          max={98}
          value={Math.round(positionPct)}
          onChange={(e) => setPositionPct(clampNumber(Number(e.target.value), 2, 98))}
          aria-label="Geser perbandingan foto sebelum dan sesudah perbaikan"
          className="sr-only"
        />

        {/* Bottom instruction hint */}
        <div className="pointer-events-none absolute bottom-2.5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#181a18]/80 px-3 py-1 font-mono text-[10px] font-medium tabular-nums text-[#f6f5f0] backdrop-blur-xs">
          Geser kiri/kanan · {Math.round(positionPct)}% Sebelum
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 9. CommandCombobox (Kokonut UI ActionSearchBar — Keyboard School Picker)   */
/* ========================================================================== */

export interface CommandComboboxOption {
  id: string;
  title: string;
  code?: string;
  subtitle?: string;
  badgeText?: string;
  badgeTone?: "indigo" | "teal" | "amber" | "crimson";
  keywords?: string;
}

export interface CommandComboboxProps {
  options: CommandComboboxOption[];
  value: string;
  onChange: (nextId: string) => void;
  label?: string;
  placeholder?: string;
  enableSlashShortcut?: boolean;
  className?: string;
}

const COMBO_BADGE_STYLES: Record<
  NonNullable<CommandComboboxOption["badgeTone"]>,
  string
> = {
  indigo: "bg-[#f2f3fb] text-[#3b428a] ring-[#cfd3ee]",
  teal: "bg-[#eaf4f2] text-[#134e4a] ring-[#b6d8d2]",
  amber: "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]",
  crimson: "bg-[#fdf2f2] text-[#9f1d22] ring-[#efcaca]",
};

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lowerText = text.toLowerCase();
  const lowerQuery = q.toLowerCase();
  const idx = lowerText.indexOf(lowerQuery);
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-[#eaf4f2] px-0.5 font-semibold text-[#134e4a]">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export function CommandCombobox({
  options,
  value,
  onChange,
  label,
  placeholder = "Cari nama SD Negeri, kecamatan, atau ketik NPSN (tekan /)...",
  enableSlashShortcut = false,
  className,
}: CommandComboboxProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const selectedOption = useMemo(
    () => options.find((o) => o.id === value) ?? options[0] ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const haystack = `${opt.title} ${opt.code ?? ""} ${opt.subtitle ?? ""} ${opt.keywords ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query]);

  // Keep highlighted index within filtered bounds
  const safeHighlightIdx =
    filtered.length > 0 ? clampNumber(highlightedIdx, 0, filtered.length - 1) : -1;

  // Global "/" shortcut focus when enabled and not typing in another field
  useEffect(() => {
    if (!enableSlashShortcut) return;
    const handleGlobalKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      setOpen(true);
      setQuery("");
      setHighlightedIdx(0);
      window.requestAnimationFrame(() => inputRef.current?.focus());
    };
    window.addEventListener("keydown", handleGlobalKey);
    return () => window.removeEventListener("keydown", handleGlobalKey);
  }, [enableSlashShortcut]);

  // Click outside to close
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const openMenu = () => {
    setOpen(true);
    const currentIdx = options.findIndex((o) => o.id === value);
    setHighlightedIdx(currentIdx >= 0 ? currentIdx : 0);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const commitSelection = (opt: CommandComboboxOption) => {
    onChange(opt.id);
    setOpen(false);
    setQuery("");
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (safeHighlightIdx >= 0 && filtered[safeHighlightIdx]) {
        commitSelection(filtered[safeHighlightIdx]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      setQuery("");
    }
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      {label && (
        <span className="mb-1.5 block text-xs font-semibold text-[#3d423d]">
          {label}
        </span>
      )}

      {!open ? (
        <button
          type="button"
          role="combobox"
          aria-expanded={false}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          onClick={openMenu}
          className="scope-press flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-2.5 text-left transition-colors hover:border-[#134e4a] hover:bg-[#faf9f5]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Search className="h-4 w-4 shrink-0 text-[#134e4a]" />
            {selectedOption ? (
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-[#1a1c19]">
                    {selectedOption.title}
                  </span>
                  {selectedOption.code && (
                    <span className="rounded bg-[#f1efe8] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#535853]">
                      {selectedOption.code}
                    </span>
                  )}
                  {selectedOption.badgeText && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1",
                        COMBO_BADGE_STYLES[selectedOption.badgeTone ?? "indigo"]
                      )}
                    >
                      <Compass className="h-2.5 w-2.5" />
                      {selectedOption.badgeText}
                    </span>
                  )}
                </div>
                {selectedOption.subtitle && (
                  <p className="mt-0.5 truncate text-xs text-[#646964]">
                    {selectedOption.subtitle}
                  </p>
                )}
              </div>
            ) : (
              <span className="text-sm text-[#737873]">{placeholder}</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {enableSlashShortcut && (
              <kbd className="hidden rounded border border-[#cfc9bc] bg-[#faf9f5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#646964] sm:inline-block">
                /
              </kbd>
            )}
            <ChevronDown className="h-4 w-4 text-[#737873]" />
          </div>
        </button>
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#134e4a] bg-white shadow-lg ring-2 ring-[#134e4a]/15">
          <div className="flex items-center gap-2 border-b border-[#efede6] px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-[#134e4a]" />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded={true}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={
                safeHighlightIdx >= 0 && filtered[safeHighlightIdx]
                  ? `${listboxId}-opt-${filtered[safeHighlightIdx].id}`
                  : undefined
              }
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIdx(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder={placeholder}
              className="min-h-8 w-full bg-transparent text-sm text-[#1a1c19] placeholder:text-[#8b8f8b] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setHighlightedIdx(0);
                  inputRef.current?.focus();
                }}
                aria-label="Hapus kata kunci"
                className="rounded p-1 text-[#737873] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setQuery("");
              }}
              className="rounded border border-[#e2dfd6] bg-[#faf9f5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#646964] hover:bg-[#f1efe8]"
            >
              Esc
            </button>
          </div>

          <ul
            id={listboxId}
            role="listbox"
            className="max-h-64 divide-y divide-[#efede6]/70 overflow-y-auto py-1"
          >
            {filtered.length === 0 ? (
              <li className="px-4 py-6 text-center text-xs text-[#646964]">
                Tidak ada sekolah yang cocok dengan &ldquo;{query}&rdquo;.
              </li>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.id === value;
                const isHighlighted = idx === safeHighlightIdx;
                return (
                  <li
                    key={opt.id}
                    id={`${listboxId}-opt-${opt.id}`}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitSelection(opt);
                    }}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors",
                      isHighlighted
                        ? "bg-[#eaf4f2]/75"
                        : isSelected
                          ? "bg-[#faf9f5]"
                          : "bg-white"
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#1a1c19]">
                          <HighlightMatch text={opt.title} query={query} />
                        </span>
                        {opt.code && (
                          <span className="rounded bg-[#f1efe8] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#535853]">
                            <HighlightMatch text={opt.code} query={query} />
                          </span>
                        )}
                        {opt.badgeText && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1",
                              COMBO_BADGE_STYLES[opt.badgeTone ?? "indigo"]
                            )}
                          >
                            <Compass className="h-2.5 w-2.5" />
                            {opt.badgeText}
                          </span>
                        )}
                      </div>
                      {opt.subtitle && (
                        <p className="mt-0.5 text-[11px] text-[#646964]">
                          <HighlightMatch text={opt.subtitle} query={query} />
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-[#134e4a]" />
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* 10. CivicDialog                                                            */
/* ========================================================================== */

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
            className="scope-press rounded-md border border-transparent p-1.5 text-[#646964] transition-colors hover:border-[#e2dfd6] hover:bg-white hover:text-[#1a1c19] disabled:opacity-40"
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

/* ========================================================================== */
/* 11. StatusBadge (Upgraded with variant?: "pill" | "dot")                   */
/* ========================================================================== */

const STATUS_PILL_STYLES: Record<ReportStatus, string> = {
  submitted: "bg-[#fef8ec] text-[#8f510d] ring-[#eed39d]",
  verified: "bg-[#eaf4f2] text-[#134e4a] ring-[#b6d8d2]",
  budgeted: "bg-[#f2f3fb] text-[#3b428a] ring-[#cfd3ee]",
  in_progress: "bg-[#eef4fa] text-[#1d4d7c] ring-[#bfd5ea]",
  completed: "bg-[#edf7f1] text-[#1b603b] ring-[#b8dfc6]",
};

export function StatusBadge({
  status,
  variant = "pill",
  className,
}: {
  status: ReportStatus;
  variant?: "pill" | "dot";
  className?: string;
}) {
  if (variant === "dot") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 text-xs font-medium text-[#1a1c19]",
          className
        )}
      >
        <span
          aria-hidden="true"
          className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT_COLORS[status])}
        />
        <span>{STATUS_LABELS[status]}</span>
      </span>
    );
  }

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
