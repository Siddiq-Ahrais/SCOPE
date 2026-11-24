import type { Metadata } from "next";
import Link from "next/link";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { ScopeProvider } from "@/lib/scope-store";
import "./globals.css";

export const metadata: Metadata = {
  title: "SCOPE — Observasi & Prioritas Sarpras SD Negeri",
  description:
    "Lapisan pelengkap Dapodik untuk pelaporan kerusakan sarana prasarana SD Negeri berbasis verifikasi lapangan berjenjang dan transparansi publik.",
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
          <footer className="mt-14 border-t border-[#e2dfd6]/80 bg-[#faf9f5] py-7 text-xs text-[#646964]">
            <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl space-y-1">
                <p className="font-semibold text-[#1a1c19]">
                  SCOPE — School Condition Observation and Prioritization Engine
                </p>
                <p className="leading-relaxed text-[#646964]">
                  Lapisan pelengkap Dapodik tingkat kabupaten/kota (bukan
                  pengganti Dapodik) untuk pelaporan kerusakan mendadak,
                  verifikasi berjenjang wilayah 3T, dan transparansi urutan
                  prioritas perbaikan SD Negeri. Data peta lokasi{" "}
                  <span className="text-[#535853]">
                    © OpenStreetMap contributors
                  </span>
                  .
                </p>
              </div>
              <nav
                aria-label="Navigasi Footer"
                className="flex flex-wrap items-center gap-x-5 gap-y-2 font-semibold text-[#535853]"
              >
                <Link
                  href="/"
                  className="scope-press rounded px-1 py-0.5 transition-colors duration-150 hover:text-[#134e4a]"
                >
                  Beranda
                </Link>
                <Link
                  href="/lapor"
                  className="scope-press rounded px-1 py-0.5 transition-colors duration-150 hover:text-[#134e4a]"
                >
                  Lapor Sekolah
                </Link>
                <Link
                  href="/dinas"
                  className="scope-press rounded px-1 py-0.5 transition-colors duration-150 hover:text-[#134e4a]"
                >
                  Dasbor Dinas
                </Link>
                <Link
                  href="/publik"
                  className="scope-press rounded px-1 py-0.5 transition-colors duration-150 hover:text-[#134e4a]"
                >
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
