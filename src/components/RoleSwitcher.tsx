"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardCheck,
  FilePlus2,
  Globe,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { SegmentedTabs, type SegmentedTabOption } from "@/components/ui/CivicPrimitives";
import { useScopeStore } from "@/lib/scope-store";
import type { RoleType } from "@/lib/types";
import { cn } from "@/lib/utils";

function ScopeMark() {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="h-7 w-7 shrink-0"
    >
      <rect width="28" height="28" rx="6" fill="#134e4a" />
      <path
        d="M5.5 13.2L14 7.2L22.5 13.2"
        stroke="#f6f5f0"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 13.5V20.5H19.5V13.5"
        stroke="#f6f5f0"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 14.5V20.5"
        stroke="#88c7bc"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

const ROLE_HREFS: Record<RoleType, string> = {
  kepala_sekolah: "/lapor",
  admin_dinas: "/dinas",
  publik: "/publik",
};

export function RoleSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, setRole, resetDemoData, dataSource, reports } = useScopeStore();

  const pendingCount = useMemo(
    () => reports.filter((r) => r.status === "submitted").length,
    [reports]
  );

  const activeRole: RoleType | null = pathname.startsWith("/lapor")
    ? "kepala_sekolah"
    : pathname.startsWith("/dinas")
      ? "admin_dinas"
      : pathname.startsWith("/publik")
        ? "publik"
        : pathname === "/"
          ? null
          : role;

  const tabOptions = useMemo<SegmentedTabOption<RoleType>[]>(
    () => [
      {
        value: "kepala_sekolah",
        label: "Lapor Sekolah",
        mobileLabel: "Lapor",
        icon: <FilePlus2 className="h-3.5 w-3.5" />,
      },
      {
        value: "admin_dinas",
        label: "Dasbor Dinas",
        mobileLabel: "Dinas",
        icon: <ClipboardCheck className="h-3.5 w-3.5" />,
        count: pendingCount,
        badgeVariant: "amber",
      },
      {
        value: "publik",
        label: "Papan Publik",
        mobileLabel: "Publik",
        icon: <Globe className="h-3.5 w-3.5" />,
      },
    ],
    [pendingCount]
  );

  const handleSwitch = (nextRole: RoleType) => {
    setRole(nextRole);
    router.push(ROLE_HREFS[nextRole]);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#e2dfd6] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3 md:h-16">
          {/* Left: Civic Brand Identity */}
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 text-[#1a1c19] transition-opacity hover:opacity-85"
          >
            <ScopeMark />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-bold tracking-[-0.02em] text-[#1a1c19]">
                  SCOPE
                </span>
                <span className="hidden rounded bg-[#f1efe8] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#535853] lg:inline">
                  SDN · Cianjur
                </span>
              </div>
              <div className="hidden truncate text-[11px] text-[#646964] sm:block">
                Observasi &amp; Prioritas Sarpras SD Negeri
              </div>
            </div>
          </Link>

          {/* Center: 1-Click Segmented Role Switcher (@micka_design) */}
          <nav
            aria-label="Navigasi Peran Ruang Kerja"
            className="hidden items-center md:flex"
          >
            <SegmentedTabs
              ariaLabel="Pilih peran ruang kerja"
              options={tabOptions}
              value={activeRole}
              onChange={handleSwitch}
            />
          </nav>

          {/* Right: Honest Data Mode Status + Refresh/Reset */}
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold",
                dataSource === "api"
                  ? "border-[#b8dfc6] bg-[#edf7f1] text-[#1b603b]"
                  : "border-[#eed39d] bg-[#fef8ec] text-[#8f510d]"
              )}
              title={
                dataSource === "api"
                  ? "Terhubung langsung ke server Supabase & Gemini SCOPE"
                  : "Menjalankan data simulasi Kabupaten Cianjur di peramban"
              }
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-full",
                  dataSource === "api" ? "bg-[#1b603b]" : "bg-[#8f510d]"
                )}
              />
              <span className="hidden sm:inline">
                {dataSource === "api" ? "Data Server" : "Mode Simulasi"}
              </span>
              <span className="sm:hidden">
                {dataSource === "api" ? "Server" : "Simulasi"}
              </span>
            </span>

            <button
              type="button"
              onClick={resetDemoData}
              title={
                dataSource === "api"
                  ? "Muat ulang data terbaru dari server"
                  : "Kembalikan data simulasi ke kondisi awal"
              }
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] px-2.5 py-1.5 text-xs font-medium text-[#535853] transition-colors hover:border-[#cfc9bc] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
            >
              {dataSource === "api" ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Muat Ulang</span>
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Reset Simulasi</span>
                  <span className="lg:hidden">Reset</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Persistent 3-Segment Role Switcher (< md, >= 40px touch targets) */}
        <nav
          aria-label="Navigasi Ruang Kerja Mobile"
          className="border-t border-[#efede6] py-1.5 md:hidden"
        >
          <SegmentedTabs
            ariaLabel="Pilih peran ruang kerja mobile"
            options={tabOptions}
            value={activeRole}
            onChange={handleSwitch}
            size="compact"
            className="grid w-full grid-cols-3 gap-1"
          />
        </nav>
      </div>
    </header>
  );
}
