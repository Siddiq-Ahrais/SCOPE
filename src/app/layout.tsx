import type { Metadata } from "next";
import Link from "next/link";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { ScopeProvider } from "@/lib/scope-store";
import "./globals.css";

export const metadata: Metadata = {
  title: "SCOPE — Observasi & Prioritas Sarpras SD Negeri",
  description:
    "Platform pelaporan kerusakan sarana prasarana SD Negeri berbasis rubrik prioritas terbuka, verifikasi berjenjang, dan transparansi publik.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="flex min-h-screen flex-col bg-[#f6f5f0] text-[#1a1c19] selection:bg-[#134e4a]/15 selection:text-[#134e4a]">
        <ScopeProvider>
          <RoleSwitcher />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 sm:py-9">
            {children}
          </main>
          <footer className="mt-14 border-t border-[#e2dfd6] bg-[#faf9f5] py-7 text-xs text-[#646964]">
            <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="space-y-1">
                <p className="font-semibold text-[#1a1c19]">
                  SCOPE — School Condition Observation and Prioritization Engine
                </p>
                <p className="text-[#646964]">
                  Lapisan pelengkap Dapodik tingkat kabupaten/kota untuk
                  pelaporan kerusakan mendadak dan transparansi prioritas SD
                  Negeri.
                </p>
              </div>
              <nav
                aria-label="Navigasi Footer"
                className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-medium text-[#535853]"
              >
                <Link href="/" className="hover:text-[#134e4a]">
                  Beranda
                </Link>
                <Link href="/lapor" className="hover:text-[#134e4a]">
                  Lapor Sekolah
                </Link>
                <Link href="/dinas" className="hover:text-[#134e4a]">
                  Dasbor Dinas
                </Link>
                <Link href="/publik" className="hover:text-[#134e4a]">
                  Papan Publik
                </Link>
              </nav>
            </div>
          </footer>
        </ScopeProvider>
      </body>
    </html>
  );
}
