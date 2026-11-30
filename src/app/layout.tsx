import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { ScopeProvider } from "@/lib/scope-store";
import "./globals.css";

export const metadata: Metadata = {
  title: "SCOPE — Transparansi & Prioritas Sarpras SD Negeri",
  description:
    "Lapisan pelengkap Dapodik untuk pelaporan kerusakan sarana prasarana SD Negeri, verifikasi berjenjang wilayah 3T, dan transparansi urutan prioritas anggaran publik.",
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
          <footer className="mt-14 border-t border-[#e2dfd6]/80 bg-[#faf9f5] py-8 text-xs text-[#646964]">
            <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 md:grid-cols-12">
              <div className="flex items-start gap-3.5 md:col-span-6">
                <Image
                  src="/scope-logo.png"
                  alt="Logo SCOPE"
                  width={56}
                  height={55}
                  className="mt-0.5 h-14 w-auto shrink-0 object-contain"
                />
                <div className="space-y-1.5">
                  <p className="font-semibold text-[#1a1c19]">
                    SCOPE — School Condition Observation and Prioritization Engine
                  </p>
                  <p className="leading-relaxed text-[#646964]">
                    Lapisan pelengkap Dapodik tingkat kabupaten/kota (bukan
                    pengganti Dapodik) untuk pelaporan kerusakan mendadak,
                    verifikasi berjenjang wilayah 3T, dan transparansi urutan
                    prioritas perbaikan SD Negeri. Dikembangkan oleh{" "}
                    <Link
                      href="/tentang"
                      className="font-semibold text-[#134e4a] hover:underline"
                    >
                      Tim H50C7NOV (STACK 2026 GDG ITB)
                    </Link>
                    . Data peta lokasi{" "}
                    <span className="text-[#535853]">
                      © OpenStreetMap contributors
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="space-y-2 md:col-span-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#535853]">
                  3 Kategori Pengguna
                </p>
                <ul className="space-y-1.5 font-medium text-[#535853]">
                  <li>
                    <Link
                      href="/lapor"
                      className="transition-colors hover:text-[#134e4a]"
                    >
                      1. Kepala Sekolah (Utama · /lapor)
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/dinas"
                      className="transition-colors hover:text-[#134e4a]"
                    >
                      2. Korwil 3T &amp; Dinas (/dinas)
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/publik"
                      className="transition-colors hover:text-[#134e4a]"
                    >
                      3. Publik Tanpa Login (/publik)
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-2 md:col-span-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#535853]">
                  Portal &amp; Informasi
                </p>
                <ul className="space-y-1.5 font-medium text-[#535853]">
                  <li>
                    <Link
                      href="/"
                      className="transition-colors hover:text-[#134e4a]"
                    >
                      Beranda
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/login"
                      className="transition-colors hover:text-[#134e4a]"
                    >
                      Masuk Berperan (/login)
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tentang"
                      className="transition-colors hover:text-[#134e4a]"
                    >
                      Tentang SCOPE &amp; Tim H50C7NOV
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </footer>
        </ScopeProvider>
      </body>
    </html>
  );
}
