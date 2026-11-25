"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardCheck,
  Compass,
  FilePlus2,
  Globe,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  School as SchoolIcon,
  ShieldCheck,
} from "lucide-react";
import {
  SegmentedTabs,
  type SegmentedTabOption,
} from "@/components/ui/CivicPrimitives";
import { useScopeStore } from "@/lib/scope-store";
import { cn } from "@/lib/utils";

type NavCategory = "lapor" | "dinas" | "publik";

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

const NAV_HREFS: Record<NavCategory, string> = {
  lapor: "/lapor",
  dinas: "/dinas",
  publik: "/publik",
};

export function RoleSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    session,
    schoolMap,
    setRole,
    logoutSession,
    resetDemoData,
    dataSource,
    pendingCount,
  } = useScopeStore();

  const activeCategory: NavCategory | null = pathname.startsWith("/lapor")
    ? "lapor"
    : pathname.startsWith("/dinas")
      ? "dinas"
      : pathname.startsWith("/publik")
        ? "publik"
        : null;

  const isTentangActive = pathname.startsWith("/tentang");
  const isLoginActive = pathname.startsWith("/login");

  const tabOptions = useMemo<SegmentedTabOption<NavCategory>[]>(
    () => [
      {
        value: "lapor",
        label: "Lapor Sekolah",
        mobileLabel: "Lapor · Utama",
        icon: <FilePlus2 className="h-3.5 w-3.5" />,
        activeTone: "teal",
      },
      {
        value: "dinas",
        label: "Dinas & Korwil 3T",
        mobileLabel: "Dinas & 3T",
        icon: <ClipboardCheck className="h-3.5 w-3.5" />,
        count: pendingCount > 0 ? pendingCount : undefined,
        badgeVariant: "neutral",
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

  const handleSwitch = (next: NavCategory) => {
    if (!session.authenticated) {
      setRole(
        next === "lapor"
          ? "kepala_sekolah"
          : next === "dinas"
            ? "admin_dinas"
            : "publik"
      );
    }
    router.push(NAV_HREFS[next]);
  };

  const boundSchool =
    session.authenticated &&
    session.role === "kepala_sekolah" &&
    session.schoolId
      ? schoolMap.get(session.schoolId)
      : undefined;

  const sessionChipLabel = !session.authenticated
    ? null
    : session.role === "kepala_sekolah"
      ? boundSchool
        ? `Kepsek · ${boundSchool.name.replace(/^SD NEGERI\s+/i, "SDN ")}`
        : "Kepala Sekolah"
      : session.role === "korwil_3t"
        ? "Korwil 3T"
        : "Admin Dinas";

  return (
    <header className="sticky top-0 z-40 border-b border-[#e2dfd6] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-2.5 md:h-16">
          {/* Left: Civic Brand Identity */}
          <Link
            href="/"
            className="scope-press flex min-w-0 items-center gap-2.5 rounded-lg py-0.5 text-[#1a1c19] transition-opacity hover:opacity-85"
          >
            <ScopeMark />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-bold tracking-[-0.02em] text-[#1a1c19]">
                  SCOPE
                </span>
                <span className="hidden rounded bg-[#f1efe8] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#535853] xl:inline">
                  SDN · Cianjur
                </span>
              </div>
              <div className="hidden truncate text-[11px] text-[#646964] sm:block">
                Transparansi Sarpras SD Negeri
              </div>
            </div>
          </Link>

          {/* Center: 3-Category Workspace Switcher + About Link */}
          <nav
            aria-label="Navigasi Kategori Pengguna SCOPE"
            className="hidden items-center gap-2 md:flex"
          >
            <SegmentedTabs
              ariaLabel="Pilih ruang kerja berdasarkan kategori pengguna"
              options={tabOptions}
              value={activeCategory}
              onChange={handleSwitch}
            />
            <Link
              href="/tentang"
              className={cn(
                "scope-press rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                isTentangActive
                  ? "bg-[#eaf4f2] text-[#134e4a]"
                  : "text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
              )}
            >
              Tentang
            </Link>
          </nav>

          {/* Right: Session Portal + Honest Data Source + Refresh/Reset */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {session.authenticated && sessionChipLabel ? (
              <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#b6d8d2] bg-[#eaf4f2] text-xs">
                <Link
                  href="/login"
                  title="Kelola sesi atau ganti peran"
                  className={cn(
                    "inline-flex min-h-8 max-w-[140px] items-center gap-1.5 px-2.5 py-1 font-semibold transition-colors hover:bg-[#dceee9] sm:max-w-[180px]",
                    session.role === "korwil_3t"
                      ? "text-[#3b428a]"
                      : "text-[#134e4a]"
                  )}
                >
                  {session.role === "kepala_sekolah" ? (
                    <SchoolIcon className="h-3.5 w-3.5 shrink-0" />
                  ) : session.role === "korwil_3t" ? (
                    <Compass className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{sessionChipLabel}</span>
                </Link>
                <button
                  type="button"
                  onClick={logoutSession}
                  title="Keluar ke mode akses publik"
                  aria-label="Keluar dari sesi login"
                  className="flex min-h-8 items-center border-l border-[#b6d8d2] px-2 text-[#535853] transition-colors hover:bg-white/70 hover:text-[#9f1d22]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className={cn(
                  "scope-press inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                  isLoginActive
                    ? "border-[#134e4a] bg-[#134e4a] text-white"
                    : "border-[#134e4a] bg-[#134e4a] text-white hover:bg-[#0e3b38]"
                )}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Masuk</span>
              </Link>
            )}

            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold lg:inline-flex",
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
              <span>{dataSource === "api" ? "Server" : "Simulasi"}</span>
            </span>

            <button
              type="button"
              onClick={resetDemoData}
              title={
                dataSource === "api"
                  ? "Muat ulang data terbaru dari server"
                  : "Kembalikan data simulasi ke kondisi awal"
              }
              aria-label={
                dataSource === "api"
                  ? "Muat ulang data server"
                  : "Reset data simulasi"
              }
              className="scope-press inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] px-2 py-1.5 text-xs font-medium text-[#535853] hover:border-[#cfc9bc] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
            >
              {dataSource === "api" ? (
                <RefreshCw className="h-3.5 w-3.5" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span className="hidden xl:inline">
                {dataSource === "api" ? "Muat Ulang" : "Reset"}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Persistent 3-Segment Role Switcher (< md) */}
        <nav
          aria-label="Navigasi Ruang Kerja Mobile"
          className="border-t border-[#efede6] py-1.5 md:hidden"
        >
          <SegmentedTabs
            ariaLabel="Pilih peran ruang kerja mobile"
            options={tabOptions}
            value={activeCategory}
            onChange={handleSwitch}
            size="compact"
            className="grid w-full grid-cols-3 gap-1"
          />
        </nav>
      </div>
    </header>
  );
}
