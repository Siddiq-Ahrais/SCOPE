import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Compass,
  ExternalLink,
  GitBranch,
  MessageSquarePlus,
  Scale,
  ShieldCheck,
  Users,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Tentang SCOPE & Tim H50C7NOV — Transparansi Sarpras SD Negeri",
  description:
    "Latar belakang misi keadilan sarpras SD Negeri 3T, metodologi SCOPE, profil Tim H50C7NOV (STACK 2026 GDG ITB), dan kanal repositori resmi.",
};

const TEAM_MEMBERS = [
  {
    name: "Ahmad Raisul Siddiq",
    role: "Project Manager & Lead Full-Stack Architect",
    focus:
      "Perumusan PRD dan tata kelola prioritas K·B·D·T, perancangan arsitektur full-stack (REST API, skema & RLS Supabase, mesin skoring, Dual-Gate AI & anti-gaming guardrails), pembangunan seluruh antarmuka serta design system SCOPE, penguatan keamanan RBAC, dan penulisan suite pengujian otomatis.",
  },
  {
    name: "Theodore Christiano Devinto Murti",
    role: "AI Integration & Backend Reliability Engineer",
    focus:
      "Integrasi pipeline triase AI (Gemini) ke dalam alur pelaporan, diagnosis konektivitas Supabase dan kebijakan unggah foto, serta peningkatan keandalan analisis melalui fallback manual dan pengaturan timeout provider.",
  },
  {
    name: "M. Dio Agustian",
    role: "UI/UX Designer & Proposal Research Analyst",
    focus:
      "Riset dan verifikasi data proposal, validasi kualitas desain antarmuka, analisis alur user experience (UX) SCOPE, serta perancangan logo resmi SCOPE.",
  },
];

const CORE_PRINCIPLES = [
  {
    code: "01",
    title: "Pelengkap Dapodik, Bukan Pengganti",
    body: "Dapodik menjadi basis data pokok nasional berbasis sinkronisasi semesteran. SCOPE mengisi celah respons cepat untuk kerusakan mendadak (atap, sanitasi, kelistrikan) di tingkat kabupaten/kota.",
  },
  {
    code: "02",
    title: "AI Hanya Pendukung Keputusan Visual",
    body: "Model VLM hanya memeriksa privasi/relevansi foto (Dual-Gate) dan memberi telaah teknis 5 bagian. Skor prioritas, bobot, jarak GPS, dan peringkat 100% dihitung kode deterministik agar bebas halusinasi.",
  },
  {
    code: "03",
    title: "Keadilan Matematis untuk Sekolah 3T",
    body: "Bobot Kerusakan (K) + Keselamatan (B) dikunci minimal 60%, dampak siswa (D) dibatasi hanya pengguna ruang rusak, jalur Korwil 3T memangkas waktu verifikasi, dan GPS > 500 m tidak memblokir pengiriman.",
  },
  {
    code: "04",
    title: "Transparansi & Audit Sosial Terbuka",
    body: "Laporan terverifikasi dipisahkan tegas dari laporan baru, riwayat perubahan bobot dibuka di /publik, foto wajah anak dilindungi 3 lapis, dan warga dapat menguji bukti Sebelum–Sesudah.",
  },
];

export default function TentangPage() {
  return (
    <div className="space-y-9">
      {/* Editorial Header */}
      <header className="border-b border-[#e2dfd6] pb-6">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
          <span className="h-2 w-2 rounded-full bg-[#134e4a]" />
          <span>Tentang SCOPE · STACK 2026 GDG ITB</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[#1a1c19] sm:text-3xl">
          Menutup Kesenjangan Sarpras SD Negeri &amp; Wilayah 3T Melalui Antrean
          Anggaran Terbuka
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#535853]">
          <strong>
            SCOPE (School Condition Observation and Prioritization Engine)
          </strong>{" "}
          dikembangkan oleh <strong>Tim H50C7NOV</strong> untuk kompetisi{" "}
          <strong>STACK 2026 (GDG ITB)</strong> pada studi kasus{" "}
          <em>Penguatan Komunitas dan Layanan Sehari-hari</em>.
        </p>
      </header>

      {/* Section 1: Problem Background & 3T Equity Mission */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 rounded-xl border border-[#e2dfd6] bg-white p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
            <Compass className="h-4 w-4" />
            <span>Latar Belakang &amp; Misi Keadilan 3T</span>
          </div>
          <h2 className="text-base font-bold text-[#1a1c19]">
            Mengapa Sekolah Dasar di Pelosok Sering Tertinggal dalam Antrean
            Rehabilitasi?
          </h2>
          <p className="text-xs leading-relaxed text-[#535853]">
            Di banyak kabupaten, kerusakan mendadak pada atap ruang kelas,
            sanitasi, maupun instalasi kelistrikan SD Negeri masih dilaporkan
            melalui surat fisik, spreadsheet terpisah, atau pesan singkat di
            luar siklus pemutakhiran semesteran Dapodik. Akibatnya, ketika
            ratusan usulan menumpuk di satu meja anggaran yang terbatas, sekolah
            kecil di wilayah terdepan, terluar, dan tertinggal (3T) kerap kalah
            oleh sekolah perkotaan yang lebih besar jumlah siswanya dan lebih
            dekat akses koordinasinya.
          </p>
          <p className="text-xs leading-relaxed text-[#535853]">
            SCOPE dirancang untuk mengubah dinamika tersebut menjadi tata kelola
            berbasis bukti: Kepala Sekolah sebagai{" "}
            <strong className="text-[#1a1c19]">Pengguna Utama</strong> mengunggah
            dokumentasi ringan yang hemat kuota 3G, Korwil 3T dan Dinas
            Pendidikan memverifikasi secara objektif lewat mode{" "}
            <em>Blind-First</em> anti-anchoring, sementara orang tua dan Komite
            Sekolah dapat mengaudit urutan prioritas serta bukti penyelesaian
            secara terbuka tanpa perlu login.
          </p>
        </div>

        <aside className="flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-[#faf9f5] p-5 sm:p-6 lg:col-span-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
              <Scale className="h-4 w-4" />
              <span>Ringkasan Arsitektur Akuntabilitas</span>
            </div>
            <dl className="divide-y divide-[#e7e4dc] text-xs">
              <div className="py-2.5 first:pt-0">
                <dt className="font-semibold text-[#1a1c19]">
                  Rumus Deterministik
                </dt>
                <dd className="mt-0.5 font-mono text-[11px] text-[#535853]">
                  S = w₁·K + w₂·B + w₃·D + w₄·T (K + B ≥ 60%)
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="font-semibold text-[#1a1c19]">
                  Rujukan Klasifikasi Kerusakan
                </dt>
                <dd className="mt-0.5 text-[#535853]">
                  Kosakata visual Permen PUPR No. 22/PRT/M/2018 (Ringan, Sedang,
                  Berat) + skala antara petugas (2 &amp; 4).
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="font-semibold text-[#1a1c19]">
                  Perlindungan Anak &amp; Foto Bukti
                </dt>
                <dd className="mt-0.5 text-[#535853]">
                  Sensor wajah lokal Canvas + Dual-Gate VLM penolak potret
                  manusia/non-sarpras (HTTP 422) + atestasi Lapis 3.
                </dd>
              </div>
              <div className="pt-2.5">
                <dt className="font-semibold text-[#1a1c19]">
                  Pilot Wilayah Referensi
                </dt>
                <dd className="mt-0.5 text-[#535853]">
                  SD Negeri Kabupaten Cianjur (reguler &amp; wilayah 3T
                  Naringgul–Cidaun) berbasis NPSN referensi publik.
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </section>

      {/* Section 2: 4 Governance & Engineering Principles */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
          <ShieldCheck className="h-4 w-4" />
          <span>4 Pilar Prinsip Rekayasa &amp; Tata Kelola SCOPE</span>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2">
          {CORE_PRINCIPLES.map((item) => (
            <article
              key={item.code}
              className="rounded-xl border border-[#e2dfd6] bg-white p-4 sm:p-5"
            >
              <div className="font-mono text-xs font-bold text-[#134e4a]">
                {item.code}
              </div>
              <h3 className="mt-1 text-sm font-bold text-[#1a1c19]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#535853]">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Section 3: Team H50C7NOV Profile */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#134e4a]">
              <Users className="h-4 w-4" />
              <span>Profil Pengembang</span>
            </div>
            <h2 className="mt-1 text-base font-bold text-[#1a1c19] sm:text-lg">
              Tim H50C7NOV — STACK 2026 (GDG ITB)
            </h2>
          </div>
          <span className="rounded-md border border-[#e2dfd6] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#535853]">
            Kasus 2 · Penguatan Komunitas &amp; Layanan Sehari-hari
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {TEAM_MEMBERS.map((member) => (
            <article
              key={member.name}
              className="flex flex-col justify-between rounded-xl border border-[#e2dfd6] bg-white p-5"
            >
              <div>
                <div className="text-[11px] font-semibold text-[#134e4a]">
                  {member.role}
                </div>
                <h3 className="mt-1 text-base font-bold tracking-[-0.01em] text-[#1a1c19]">
                  {member.name}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#535853]">
                  {member.focus}
                </p>
              </div>
              <div className="mt-4 border-t border-[#efede6] pt-2.5 font-mono text-[10px] font-semibold text-[#737873]">
                Tim H50C7NOV · SCOPE
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Section 4: Official Repository & Issue Reporting Channels */}
      <section className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white">
        <div className="border-b border-[#efede6] bg-[#faf9f5] px-5 py-4">
          <h2 className="text-sm font-bold text-[#1a1c19]">
            Repositori Kode Sumber &amp; Kanal Pelaporan Kendala
          </h2>
          <p className="mt-0.5 text-xs text-[#646964]">
            Kode sumber, skema migrasi SQL, rubrik pengujian otomatis, serta
            pelaporan bug atau masukan kebijakan terbuka melalui repositori
            resmi GitHub tim pengembang.
          </p>
        </div>

        <div className="grid divide-y divide-[#efede6] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <a
            href="https://github.com/Siddiq-Ahrais/SCOPE"
            target="_blank"
            rel="noreferrer"
            className="scope-press group flex items-start justify-between gap-3 p-5 transition-colors hover:bg-[#faf9f5]"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eaf4f2] text-[#134e4a]">
                <GitBranch className="h-4 w-4" />
              </span>
              <div className="space-y-1 text-xs">
                <div className="font-bold text-[#1a1c19] group-hover:text-[#134e4a]">
                  Repositori GitHub Resmi SCOPE
                </div>
                <p className="font-mono text-[11px] text-[#535853]">
                  github.com/Siddiq-Ahrais/SCOPE
                </p>
                <p className="text-[#646964]">
                  Tinjau arsitektur kode, rumus deterministik, skema RLS
                  Supabase, dan dokumentasi PRD v2.0.
                </p>
              </div>
            </div>
            <ExternalLink className="h-4 w-4 shrink-0 text-[#737873] group-hover:text-[#134e4a]" />
          </a>

          <a
            href="https://github.com/Siddiq-Ahrais/SCOPE/issues"
            target="_blank"
            rel="noreferrer"
            className="scope-press group flex items-start justify-between gap-3 p-5 transition-colors hover:bg-[#faf9f5]"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f2f3fb] text-[#3b428a]">
                <MessageSquarePlus className="h-4 w-4" />
              </span>
              <div className="space-y-1 text-xs">
                <div className="font-bold text-[#1a1c19] group-hover:text-[#134e4a]">
                  Pelaporan Bug &amp; Umpan Balik (GitHub Issues)
                </div>
                <p className="font-mono text-[11px] text-[#535853]">
                  github.com/Siddiq-Ahrais/SCOPE/issues
                </p>
                <p className="text-[#646964]">
                  Sampaikan laporan kendala teknis, saran perbaikan alur
                  verifikasi 3T, atau koreksi data percontohan.
                </p>
              </div>
            </div>
            <ExternalLink className="h-4 w-4 shrink-0 text-[#737873] group-hover:text-[#134e4a]" />
          </a>
        </div>
      </section>

      {/* Quick Action Footer */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b6d8d2] bg-[#eaf4f2]/55 p-4 text-xs sm:p-5">
        <div>
          <div className="font-bold text-[#1a1c19]">
            Siap menguji alur lengkap SCOPE?
          </div>
          <p className="mt-0.5 text-[#535853]">
            Coba pelaporan Kepala Sekolah, verifikasi Blind-First Dinas/Korwil
            3T, atau audit papan transparansi publik secara langsung.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/login"
            className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#134e4a] px-3.5 py-1.5 font-semibold text-white hover:bg-[#0e3b38]"
          >
            Masuk Berperan
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/publik"
            className="scope-press inline-flex min-h-9 items-center rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-1.5 font-semibold text-[#1a1c19] hover:bg-[#f1efe8]"
          >
            Buka Papan Publik
          </Link>
        </div>
      </section>
    </div>
  );
}
