import type { Metadata } from "next";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { ScopeProvider } from "@/lib/scope-store";
import "./globals.css";

export const metadata: Metadata = {
  title: "SCOPE — School Condition Observation and Prioritization Engine",
  description:
    "Sistem pelaporan kerusakan sarpras SD Negeri berbasis prioritas objektif, penandaan visual AI, dan transparansi publik.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <ScopeProvider>
          <RoleSwitcher />
          <main className="mx-auto w-full max-w-6xl px-4 py-6">{children}</main>
          <footer className="mt-10 border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
            <div className="mx-auto max-w-6xl px-4">
              SCOPE (School Condition Observation and Prioritization Engine) •
              Lapisan Pelengkap Dapodik Tingkat Kabupaten/Kota • Frontend Pilot
              v0 (Data Seed &amp; Simulasi Lokal)
            </div>
          </footer>
        </ScopeProvider>
      </body>
    </html>
  );
}
