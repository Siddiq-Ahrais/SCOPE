"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  Compass,
  Eye,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { computeKpiSummary } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { formatScoreId } from "@/lib/utils";

export default function HomePage() {
  const { reports, schools, weights, setRole } = useScopeStore();
  const kpi = computeKpiSummary(reports, schools);
  const pendingCount = reports.filter((r) => r.status === "submitted").length;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 ring-1 ring-blue-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Komplementer Dapodik • Transparan &amp; Deterministik
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Pelaporan &amp; Pemeringkatan Prioritas Perbaikan Sarpras SD Negeri
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            SCOPE menjembatani laporan kerusakan mendadak di luar siklus
            semesteran Dapodik melalui unggahan multi-foto berprivasi 3 lapis,
            penandaan titik kerusakan berbantuan AI (*decision support only*),
            verifikasi berjenjang untuk daerah 3T, serta papan peringkat publik
            skala 1,00–5,00.
          </p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs text-slate-500">Sekolah Percontohan</div>
            <div className="mt-1 text-xl font-extrabold text-slate-900">
              {schools.length} SD Negeri
            </div>
            <div className="mt-0.5 text-[11px] text-purple-700">
              {schools.filter((s) => s.is_remote_3t).length} sekolah jalur 3T
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs text-slate-500">Total Laporan Aktif</div>
            <div className="mt-1 text-xl font-extrabold text-slate-900">
              {kpi.total_reports} Laporan
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              {kpi.verified_count} terverifikasi • {pendingCount} menunggu
            </div>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
            <div className="flex items-center gap-1 text-xs font-medium text-red-800">
              <ShieldAlert className="h-3.5 w-3.5" />
              Darurat Keselamatan
            </div>
            <div className="mt-1 text-xl font-extrabold text-red-700">
              {kpi.fast_track_count} Kasus B=5
            </div>
            <div className="mt-0.5 text-[11px] text-red-700">
              Diprioritaskan di puncak antrean
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs text-slate-500">Bobot Aktif (K/B/D/T)</div>
            <div className="mt-1 font-mono text-base font-extrabold text-slate-900">
              {Math.round(weights.w_damage * 100)}/
              {Math.round(weights.w_safety * 100)}/
              {Math.round(weights.w_students * 100)}/
              {Math.round(weights.w_waiting * 100)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              Fisik+Keselamatan{" "}
              {formatScoreId((weights.w_damage + weights.w_safety) * 100, 0)}%
              (min. 60%)
            </div>
          </div>
        </div>
      </section>

      {/* Quick Role Cards */}
      <section className="grid gap-4 md:grid-cols-3">
        <Link
          href="/lapor"
          onClick={() => setRole("kepala_sekolah")}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-400 hover:shadow-md"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Building2 className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              Portal Kepala Sekolah
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Laporkan kerusakan atap, sanitasi, atau kelistrikan secara
              mobile-first dengan 1–5 foto (Wide + Detail), kuas sensor wajah,
              kompresi otomatis ≤ 200 KB, dan GPS sekolah.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-blue-700 group-hover:translate-x-0.5 transition">
            Buka Portal Lapor <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          href="/dinas"
          onClick={() => setRole("admin_dinas")}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-400 hover:shadow-md"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              Dasbor Admin Dinas &amp; Korwil 3T
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Tinjau galeri foto + overlay titik kerusakan, verifikasi berjenjang
              daerah 3T, tetapkan nilai final K &amp; B (anti-anchoring), kelola
              bobot prioritas ber-guardrail, serta pantau 3 KPI pilot.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-indigo-700 group-hover:translate-x-0.5 transition">
            Buka Dasbor Dinas <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          href="/publik"
          onClick={() => setRole("publik")}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-400 hover:shadow-md"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Eye className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              Transparansi Publik (*Social Auditing*)
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Pantau Antrean Prioritas Terverifikasi terpisah dari Laporan Masuk,
              lihat bukti foto terbuka, baca kartu penjelasan peringkat, dan
              lacak linimasa 5 status perbaikan.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 group-hover:translate-x-0.5 transition">
            Buka Tampilan Publik <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </section>

      <section className="rounded-xl border border-purple-200 bg-purple-50/70 p-4 text-xs text-purple-950">
        <div className="flex items-start gap-2.5">
          <Compass className="mt-0.5 h-4 w-4 shrink-0 text-purple-700" />
          <div>
            <strong>Catatan Versi Awal Frontend (v0):</strong> Seluruh kalkulasi
            rubrik prioritas, Haversine GPS 500 m, guardrail bobot, anti-spam
            laporan aktif, dan sensor blur/kompresi canvas berjalan fungsional di
            browser menggunakan state lokal + data seed Cianjur. Integrasi
            endpoint REST API (`/api/*`), Supabase PostgreSQL/Storage, dan
            Gemini 3.x akan disambungkan pada tahap integrasi backend.
          </div>
        </div>
      </section>
    </div>
  );
}
