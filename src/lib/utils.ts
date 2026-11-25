import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ReportStatus } from "@/lib/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function clampNumber(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const STATUS_DOT_COLORS: Record<ReportStatus, string> = {
  submitted: "bg-[#8f510d]",
  verified: "bg-[#134e4a]",
  budgeted: "bg-[#3b428a]",
  in_progress: "bg-[#1d4d7c]",
  completed: "bg-[#1b603b]",
};

export function formatScoreId(value: number, decimals = 2): string {
  return value.toFixed(decimals).replace(".", ",");
}

export function formatDateTimeId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDateShortId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

const ACTOR_ROLE_LABELS: Record<string, string> = {
  kepala_sekolah: "Kepala Sekolah",
  admin_dinas: "Admin Dinas",
  dinas_kabupaten: "Verifikator Dinas",
  korwil_3t: "Korwil 3T",
  publik: "Publik",
  system: "Sistem Default",
  system_seed: "Sistem Default",
  system_default: "Sistem Default",
};

export function formatActorRoleLabel(
  rawRole: string | null | undefined
): string {
  if (!rawRole) return "Sistem";
  const key = rawRole.trim().toLowerCase();
  return ACTOR_ROLE_LABELS[key] ?? rawRole;
}

/**
 * Escapes a single CSV cell safely (RFC 4180 + formula-injection guard for spreadsheet apps).
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}
