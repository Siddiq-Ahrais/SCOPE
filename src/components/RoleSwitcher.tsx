"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { RefreshCw, RotateCcw } from "lucide-react";
import { useScopeStore } from "@/lib/scope-store";
import type { RoleType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLE_TABS: {
  role: RoleType;
  href: string;
  label: string;
  mobileLabel: string;
}[] = [
  {
    role: "kepala_sekolah",
    href: "/lapor",
    label: "Lapor Sekolah",
    mobileLabel: "Lapor",
  },
  {
    role: "admin_dinas",
    href: "/dinas",
    label: "Dasbor Dinas",
    mobileLabel: "Dinas",
  },
  {
    role: "publik",
    href: "/publik",
    label: "Papan Publik",
    mobileLabel: "Publik",
  },
];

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

export function RoleSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, setRole, resetDemoData, dataSource } = useScopeStore();

  const activeRole: RoleType | null = pathname.startsWith("/lapor")
    ? "kepala_sekolah"
    : pathname.startsWith("/dinas")
      ? "admin_dinas"
      : pathname.startsWith("/publik")
        ? "publik"
        : pathname === "/"
          ? null
          : role;

  const handleSwitch = (nextRole: RoleType, href: string) => {
    setRole(nextRole);
    router.push(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#e2dfd6] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-15 items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#1a1c19] transition-opacity hover:opacity-85"
          >
            <ScopeMark />
            <div className="leading-tight">
              <div className="text-[15px] font-bold tracking-[-0.02em] text-[#1a1c19]">
                SCOPE
              </div>
              <div className="hidden text-[11px] text-[#646964] sm:block">
                Observasi &amp; Prioritas Sarpras SD Negeri
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Navigasi Ruang Kerja"
            className="hidden items-center gap-1 md:flex"
          >
            {ROLE_TABS.map((tab) => {
              const isActive = activeRole === tab.role;
              return (
                <button
                  key={tab.role}
                  type="button"
                  onClick={() => handleSwitch(tab.role, tab.href)}
                  className={cn(
                    "relative rounded-md px-3.5 py-2 text-[13px] font-medium transition-colors",
                    isActive
                      ? "bg-[#eaf4f2] font-semibold text-[#134e4a]"
                      : "text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-2.5">
            <span
              className="hidden items-center gap-1.5 text-[11px] font-medium text-[#646964] lg:inline-flex"
              title={
                dataSource === "api"
                  ? "Data terhubung langsung dengan server SCOPE"
                  : "Menjalankan data simulasi Kabupaten Cianjur di peramban"
              }
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  dataSource === "api" ? "bg-[#1b603b]" : "bg-[#b0731e]"
                )}
              />
              {dataSource === "api" ? "Data Server" : "Mode Simulasi"}
            </span>

            <button
              type="button"
              onClick={resetDemoData}
              title={
                dataSource === "api"
                  ? "Muat ulang data terbaru dari server"
                  : "Kembalikan data simulasi ke kondisi awal"
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[#e2dfd6] bg-[#faf9f5] px-2.5 py-1.5 text-xs font-medium text-[#535853] transition-colors hover:border-[#cfc9bc] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
            >
              {dataSource === "api" ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Muat Ulang</span>
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reset Simulasi</span>
                  <span className="sm:hidden">Reset</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        <nav
          aria-label="Navigasi Ruang Kerja Mobile"
          className="grid grid-cols-3 gap-1 border-t border-[#efede6] py-1.5 md:hidden"
        >
          {ROLE_TABS.map((tab) => {
            const isActive = activeRole === tab.role;
            return (
              <button
                key={tab.role}
                type="button"
                onClick={() => handleSwitch(tab.role, tab.href)}
                className={cn(
                  "rounded-md px-2 py-1.5 text-center text-xs font-medium transition-colors",
                  isActive
                    ? "bg-[#eaf4f2] font-semibold text-[#134e4a]"
                    : "text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
                )}
              >
                {tab.mobileLabel}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
