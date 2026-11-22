"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  ClipboardCheck,
  Eye,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { useScopeStore } from "@/lib/scope-store";
import type { RoleType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLE_TABS: {
  role: RoleType;
  href: string;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    role: "kepala_sekolah",
    href: "/lapor",
    label: "Kepala Sekolah",
    shortDesc: "Portal Lapor",
    icon: Building2,
  },
  {
    role: "admin_dinas",
    href: "/dinas",
    label: "Admin Dinas / Korwil",
    shortDesc: "Verifikasi & Bobot",
    icon: ClipboardCheck,
  },
  {
    role: "publik",
    href: "/publik",
    label: "Masyarakat / Publik",
    shortDesc: "Transparansi",
    icon: Eye,
  },
];

export function RoleSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, setRole, resetDemoData } = useScopeStore();

  const activeRole: RoleType =
    pathname.startsWith("/lapor")
      ? "kepala_sekolah"
      : pathname.startsWith("/dinas")
        ? "admin_dinas"
        : pathname.startsWith("/publik")
          ? "publik"
          : role;

  const handleSwitch = (nextRole: RoleType, href: string) => {
    setRole(nextRole);
    router.push(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-slate-900 hover:opacity-90"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight">
                  SCOPE
                </span>
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 ring-1 ring-blue-200">
                  Pilot v0
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Pelaporan &amp; Prioritas Sarpras SD Negeri
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={resetDemoData}
            title="Kembalikan data demo awal"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 sm:hidden"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="1-Click Role Switcher"
            className="grid w-full grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 sm:w-auto sm:flex"
          >
            {ROLE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeRole === tab.role && pathname !== "/";
              return (
                <button
                  key={tab.role}
                  type="button"
                  onClick={() => handleSwitch(tab.role, tab.href)}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1.5 text-center transition sm:flex-row sm:gap-2 sm:px-3",
                    isActive
                      ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200"
                      : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="text-[11px] font-semibold leading-tight sm:text-xs">
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={resetDemoData}
            title="Kembalikan data demo awal"
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 sm:inline-flex"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo
          </button>
        </div>
      </div>
    </header>
  );
}
