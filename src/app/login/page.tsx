"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Compass,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  School as SchoolIcon,
  ShieldCheck,
  Zap,
} from "lucide-react";
import {
  CivicAlert,
  CommandCombobox,
  SegmentedTabs,
  type CommandComboboxOption,
  type SegmentedTabOption,
} from "@/components/ui/CivicPrimitives";
import { useScopeStore } from "@/lib/scope-store";
import { formatActorRoleLabel } from "@/lib/utils";

type LoginRoleTab = "kepala_sekolah" | "korwil_3t" | "admin_dinas";

const LOGIN_ROLE_TABS: SegmentedTabOption<LoginRoleTab>[] = [
  {
    value: "kepala_sekolah",
    label: "Kepala Sekolah (Utama)",
    mobileLabel: "Kepala Sekolah",
    icon: <SchoolIcon className="h-3.5 w-3.5" />,
  },
  {
    value: "korwil_3t",
    label: "Korwil 3T / Pengawas",
    mobileLabel: "Korwil 3T",
    icon: <Compass className="h-3.5 w-3.5" />,
  },
  {
    value: "admin_dinas",
    label: "Admin Dinas Pendidikan",
    mobileLabel: "Admin Dinas",
    icon: <Building2 className="h-3.5 w-3.5" />,
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { schools, schoolMap, session, loginSession, logoutSession, dataSource } =
    useScopeStore();

  const [selectedRoleTab, setSelectedRoleTab] = useState<LoginRoleTab>(
    session.authenticated && session.role !== "publik"
      ? session.role
      : "kepala_sekolah"
  );

  // Kepala Sekolah form state
  const defaultPrincipalSchool = useMemo(
    () =>
      schools.find((s) => s.is_remote_3t) ?? schools[0],
    [schools]
  );
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(
    session.schoolId ?? defaultPrincipalSchool?.id ?? ""
  );
  const [principalName, setPrincipalName] = useState("");
  const [schoolAccessCode, setSchoolAccessCode] = useState("");

  // Korwil 3T form state
  const remoteDistricts = useMemo(() => {
    const districts = Array.from(
      new Set(schools.filter((s) => s.is_remote_3t).map((s) => s.district))
    );
    return districts.length > 0
      ? ["Semua Wilayah 3T", ...districts]
      : ["Semua Wilayah 3T", "Kec. Naringgul", "Kec. Cidaun"];
  }, [schools]);
  const [korwilDistrict, setKorwilDistrict] = useState(
    session.district ?? remoteDistricts[0] ?? "Semua Wilayah 3T"
  );
  const [korwilName, setKorwilName] = useState("");
  const [korwilToken, setKorwilToken] = useState("");

  // Admin Dinas form state
  const [adminName, setAdminName] = useState("");
  const [adminToken, setAdminToken] = useState("");

  const [formError, setFormError] = useState<string | null>(null);

  const activeSchool =
    schoolMap.get(selectedSchoolId) ?? defaultPrincipalSchool ?? schools[0];

  const schoolOptions = useMemo<CommandComboboxOption[]>(
    () =>
      schools.map((s) => ({
        id: s.id,
        title: s.name,
        code: `NPSN ${s.npsn}`,
        subtitle: `${s.district} · ${s.student_count} siswa terdaftar`,
        badgeText: s.is_remote_3t ? "Wilayah 3T" : undefined,
        badgeTone: "indigo",
        keywords: `${s.name} ${s.npsn} ${s.district}`,
      })),
    [schools]
  );

  const expectedDemoPin = activeSchool ? activeSchool.npsn.slice(-4) : "3599";

  const handlePrincipalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!activeSchool) {
      setFormError("Pilih SD Negeri terlebih dahulu dari direktori.");
      return;
    }
    const cleanedCode = schoolAccessCode.trim();
    if (cleanedCode.length < 4) {
      setFormError(
        `Masukkan kode akses sekolah (minimal 4 karakter; untuk simulasi gunakan 4 digit terakhir NPSN: ${expectedDemoPin} atau klik Masuk Cepat Demo).`
      );
      return;
    }

    loginSession({
      role: "kepala_sekolah",
      schoolId: activeSchool.id,
      displayName: principalName.trim() || `Kepala Sekolah ${activeSchool.name}`,
      isDemoSession: false,
    });
    router.push("/lapor");
  };

  const handleQuickDemoPrincipal = () => {
    const targetSchool = activeSchool ?? schools[0];
    if (!targetSchool) return;
    loginSession({
      role: "kepala_sekolah",
      schoolId: targetSchool.id,
      displayName: `Kepala Sekolah ${targetSchool.name}`,
      isDemoSession: true,
    });
    router.push("/lapor");
  };

  const handleKorwilSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    loginSession({
      role: "korwil_3t",
      district: korwilDistrict,
      displayName:
        korwilName.trim() || `Korwil Pengawas (${korwilDistrict})`,
      adminToken: korwilToken.trim() || null,
      isDemoSession: false,
    });
    router.push("/dinas");
  };

  const handleQuickDemoKorwil = () => {
    loginSession({
      role: "korwil_3t",
      district: korwilDistrict,
      displayName: `Korwil 3T (${korwilDistrict})`,
      isDemoSession: true,
    });
    router.push("/dinas");
  };

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    loginSession({
      role: "admin_dinas",
      displayName:
        adminName.trim() || "Admin Dinas Pendidikan Kab. Cianjur",
      adminToken: adminToken.trim() || null,
      isDemoSession: false,
    });
    router.push("/dinas");
  };

  const handleQuickDemoAdmin = () => {
    loginSession({
      role: "admin_dinas",
      displayName: "Admin Dinas Pendidikan (Demo)",
      adminToken: adminToken.trim() || null,
      isDemoSession: true,
    });
    router.push("/dinas");
  };

  const activeBoundSchool =
    session.authenticated && session.schoolId
      ? schoolMap.get(session.schoolId)
      : undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Editorial Header */}
      <header className="border-b border-[#e2dfd6] pb-5">
        <div className="text-xs font-semibold text-[#134e4a]">
          Portal Masuk Berperan · Pengendalian Akses (RBAC)
        </div>
        <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.02em] text-[#1a1c19] sm:text-3xl">
          Masuk Sesuai Peran Pengelolaan Sekolah
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#535853]">
          Setiap peran memiliki batas kewenangan tegas: Kepala Sekolah melapor
          terikat NPSN sekolahnya, Korwil 3T memverifikasi lapangan Lapis 1, dan
          Admin Dinas mengelola tahapan anggaran serta bobot prioritas.
        </p>
      </header>

      {/* Open Public Access Banner — No Login Required */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-[#b8dfc6] bg-[#edf7f1]/75 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#1b603b] ring-1 ring-[#b8dfc6]">
            <Globe className="h-5 w-5" />
          </span>
          <div className="space-y-0.5 text-xs">
            <div className="font-bold text-[#1b603b]">
              Akses Publik Terbuka — Tidak Perlu Login
            </div>
            <p className="leading-relaxed text-[#234d36]">
              Orang tua siswa, Komite Sekolah, jurnalis, dan masyarakat umum
              dapat langsung memantau urutan prioritas resmi, rincian rumus
              K·B·D·T, bobot aktif, serta bukti foto sebelum–sesudah tanpa
              membuat akun.
            </p>
          </div>
        </div>
        <Link
          href="/publik"
          className="scope-press inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#1b603b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144a2d]"
        >
          Buka Papan Publik
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>

      {/* Active Session Banner */}
      {session.authenticated && (
        <CivicAlert
          variant="info"
          icon={<ShieldCheck className="h-4 w-4" />}
          title={`Sesi Aktif: ${formatActorRoleLabel(session.role)} — ${session.displayName}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={session.role === "kepala_sekolah" ? "/lapor" : "/dinas"}
                className="scope-press rounded-lg bg-[#134e4a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
              >
                Lanjut ke Ruang Kerja
              </Link>
              <button
                type="button"
                onClick={logoutSession}
                className="scope-press inline-flex items-center gap-1 rounded-lg border border-[#cfc9bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#535853] hover:bg-[#f1efe8]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          }
        >
          {activeBoundSchool ? (
            <span>
              Terikat otomatis ke{" "}
              <strong className="text-[#1a1c19]">
                {activeBoundSchool.name} (NPSN {activeBoundSchool.npsn})
              </strong>
              . Header otorisasi aktif:{" "}
              <code className="rounded bg-[#f1efe8] px-1 py-0.5 font-mono text-[11px]">
                X-Scope-Role: {session.role}
              </code>
              .
            </span>
          ) : (
            <span>
              {session.district ? `Wilayah kerja: ${session.district}. ` : ""}
              Header otorisasi aktif:{" "}
              <code className="rounded bg-[#f1efe8] px-1 py-0.5 font-mono text-[11px]">
                X-Scope-Role: {session.role}
              </code>
              {session.adminToken ? " + X-Admin-Token terpasang." : "."}
            </span>
          )}
        </CivicAlert>
      )}

      {/* Role Selector & Login Form Card */}
      <section className="overflow-hidden rounded-xl border border-[#e2dfd6] bg-white">
        <div className="border-b border-[#efede6] bg-[#faf9f5] p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#1a1c19]">
              Pilih Peran Masuk
            </h2>
            <span className="font-mono text-[11px] text-[#646964]">
              Mode:{" "}
              {dataSource === "api"
                ? "Server API & RBAC Aktif"
                : "Simulasi Lokal (Demo)"}
            </span>
          </div>
          <SegmentedTabs<LoginRoleTab>
            ariaLabel="Pilih jenis peran untuk masuk"
            options={LOGIN_ROLE_TABS}
            value={selectedRoleTab}
            onChange={(next) => {
              setSelectedRoleTab(next);
              setFormError(null);
            }}
            className="grid w-full grid-cols-1 gap-1 sm:grid-cols-3"
          />
        </div>

        <div className="p-5 sm:p-6">
          {formError && (
            <CivicAlert variant="error" className="mb-5">
              {formError}
            </CivicAlert>
          )}

          {/* TAB 1: KEPALA SEKOLAH (MAIN USER) */}
          {selectedRoleTab === "kepala_sekolah" && (
            <form onSubmit={handlePrincipalSubmit} className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efede6] pb-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#eaf4f2] px-2 py-0.5 text-[11px] font-semibold text-[#134e4a] ring-1 ring-[#b6d8d2]">
                    Pengguna Utama (Main User)
                  </span>
                  <h3 className="mt-1.5 text-base font-bold text-[#1a1c19]">
                    Masuk Kepala Sekolah / Operator SD Negeri
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    Setelah masuk, formulir pelaporan di{" "}
                    <code className="font-mono">/lapor</code> akan terkunci
                    otomatis ke NPSN sekolah Anda untuk mencegah pengiriman atas
                    nama sekolah lain.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleQuickDemoPrincipal}
                  className="scope-press inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#134e4a] bg-[#eaf4f2] px-3.5 py-2 text-xs font-semibold text-[#134e4a] hover:bg-[#dceee9]"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Masuk Cepat Demo
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#3d423d]">
                    Pilih Sekolah Dasar Negeri (NPSN) *
                  </label>
                  <CommandCombobox
                    options={schoolOptions}
                    value={activeSchool?.id ?? ""}
                    onChange={setSelectedSchoolId}
                    placeholder="Cari nama SD Negeri, kecamatan, atau NPSN..."
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="login-principal-name"
                      className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                    >
                      Nama Kepala Sekolah / Operator (Opsional)
                    </label>
                    <input
                      id="login-principal-name"
                      type="text"
                      value={principalName}
                      onChange={(e) => setPrincipalName(e.target.value)}
                      placeholder="Contoh: Ibu Siti Rahmawati, S.Pd."
                      className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-sm text-[#1a1c19] placeholder:text-[#8b8f8b]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-school-code"
                      className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                    >
                      Kode Akses / PIN Sekolah *
                    </label>
                    <input
                      id="login-school-code"
                      type="password"
                      value={schoolAccessCode}
                      onChange={(e) => setSchoolAccessCode(e.target.value)}
                      placeholder={`Masukkan PIN (demo: ${expectedDemoPin})`}
                      className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 font-mono text-sm text-[#1a1c19] placeholder:font-sans placeholder:text-[#8b8f8b]"
                    />
                    <p className="mt-1 text-[11px] text-[#646964]">
                      Petunjuk uji coba: gunakan 4 digit terakhir NPSN (
                      <strong className="font-mono text-[#1a1c19]">
                        {expectedDemoPin}
                      </strong>
                      ) atau tekan tombol{" "}
                      <strong>Masuk Cepat Demo</strong>.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#efede6] pt-4">
                <span className="inline-flex items-center gap-1.5 text-xs text-[#646964]">
                  <Lock className="h-3.5 w-3.5 text-[#134e4a]" />
                  Akses terbatas pada pelaporan sekolah terpilih
                </span>
                <button
                  type="submit"
                  className="scope-press inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#134e4a] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
                >
                  Masuk ke Portal Lapor Sekolah
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: KORWIL 3T */}
          {selectedRoleTab === "korwil_3t" && (
            <form onSubmit={handleKorwilSubmit} className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efede6] pb-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#f2f3fb] px-2 py-0.5 text-[11px] font-semibold text-[#3b428a] ring-1 ring-[#cfd3ee]">
                    Tata Kelola · Verifikator Lapis 1 Wilayah 3T
                  </span>
                  <h3 className="mt-1.5 text-base font-bold text-[#1a1c19]">
                    Masuk Korwil / Pengawas Kecamatan 3T
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    Berwenang memverifikasi kondisi lapangan (nilai K, B, dan
                    koreksi siswa/lama tunggu) sekolah wilayah 3T tanpa menunggu
                    tim Dinas Kabupaten, guna memangkas waktu tunggu verifikasi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleQuickDemoKorwil}
                  className="scope-press inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#cfd3ee] bg-[#f2f3fb] px-3.5 py-2 text-xs font-semibold text-[#3b428a] hover:bg-[#e5e7f8]"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Masuk Cepat Demo Korwil 3T
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="login-korwil-district"
                    className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                  >
                    Wilayah Kerja Kecamatan 3T
                  </label>
                  <select
                    id="login-korwil-district"
                    value={korwilDistrict}
                    onChange={(e) => setKorwilDistrict(e.target.value)}
                    className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-sm text-[#1a1c19]"
                  >
                    {remoteDistricts.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="login-korwil-name"
                    className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                  >
                    Nama Pengawas / Korwil (Opsional)
                  </label>
                  <input
                    id="login-korwil-name"
                    type="text"
                    value={korwilName}
                    onChange={(e) => setKorwilName(e.target.value)}
                    placeholder="Contoh: H. Dedi Kusnadi, M.Pd."
                    className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-sm text-[#1a1c19] placeholder:text-[#8b8f8b]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="login-korwil-token"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#3d423d]"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-[#3b428a]" />
                    Token Otorisasi Server (Opsional — X-Admin-Token)
                  </label>
                  <input
                    id="login-korwil-token"
                    type="password"
                    value={korwilToken}
                    onChange={(e) => setKorwilToken(e.target.value)}
                    placeholder="Kosongkan jika server tidak mengaktifkan SCOPE_ADMIN_TOKEN"
                    className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 font-mono text-sm text-[#1a1c19] placeholder:font-sans placeholder:text-[#8b8f8b]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#efede6] pt-4">
                <span className="text-xs text-[#646964]">
                  Kewenangan: Verifikasi Lapis 1 &amp; retriage AI. Perubahan
                  bobot dan status anggaran tetap dikunci khusus Admin Dinas.
                </span>
                <button
                  type="submit"
                  className="scope-press inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#3b428a] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2d336d]"
                >
                  Masuk Dasbor Korwil 3T
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: ADMIN DINAS PENDIDIKAN */}
          {selectedRoleTab === "admin_dinas" && (
            <form onSubmit={handleAdminSubmit} className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efede6] pb-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#f1efe8] px-2 py-0.5 text-[11px] font-semibold text-[#1a1c19] ring-1 ring-[#cfc9bc]">
                    Tata Kelola Penuh · Regulator Anggaran Kabupaten
                  </span>
                  <h3 className="mt-1.5 text-base font-bold text-[#1a1c19]">
                    Masuk Admin Dinas Pendidikan Kabupaten
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    Akses penuh untuk verifikasi teknis, pengelolaan siklus 5
                    tahap anggaran &amp; bukti selesai, pemutakhiran direktori
                    profil SD, serta penyesuaian bobot prioritas dalam koridor
                    K + B ≥ 60%.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleQuickDemoAdmin}
                  className="scope-press inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#134e4a] bg-[#eaf4f2] px-3.5 py-2 text-xs font-semibold text-[#134e4a] hover:bg-[#dceee9]"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Masuk Cepat Demo Admin Dinas
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="login-admin-name"
                    className="mb-1.5 block text-xs font-semibold text-[#3d423d]"
                  >
                    Nama / Unit Kerja Dinas (Opsional)
                  </label>
                  <input
                    id="login-admin-name"
                    type="text"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Contoh: Bidang Sarpras SD Disdikpora"
                    className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-sm text-[#1a1c19] placeholder:text-[#8b8f8b]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-admin-token"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#3d423d]"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-[#134e4a]" />
                    SCOPE_ADMIN_TOKEN (Opsional)
                  </label>
                  <input
                    id="login-admin-token"
                    type="password"
                    value={adminToken}
                    onChange={(e) => setAdminToken(e.target.value)}
                    placeholder="Dikirim via header X-Admin-Token bila server mengunci"
                    className="min-h-11 w-full rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 font-mono text-sm text-[#1a1c19] placeholder:font-sans placeholder:text-[#8b8f8b]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#efede6] pt-4">
                <span className="text-xs text-[#646964]">
                  Setiap mutasi bobot dan perubahan tahap terekam permanen pada
                  log audit publik.
                </span>
                <button
                  type="submit"
                  className="scope-press inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#134e4a] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0e3b38]"
                >
                  Masuk Dasbor Dinas Pendidikan
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Governance & RBAC Matrix Note */}
      <section className="rounded-xl border border-[#e2dfd6] bg-[#faf9f5] p-4 text-xs text-[#535853] sm:p-5">
        <div className="font-semibold text-[#1a1c19]">
          Catatan Keamanan &amp; Pembagian Wewenang (RBAC)
        </div>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <div className="space-y-0.5">
            <div className="font-semibold text-[#134e4a]">
              1. Kepala Sekolah (Utama)
            </div>
            <p className="leading-relaxed">
              Mengirim laporan kerusakan &amp; bukti foto terikat NPSN sendiri;
              tidak dapat mengubah total siswa terdaftar atau skor prioritas.
            </p>
          </div>
          <div className="space-y-0.5">
            <div className="font-semibold text-[#3b428a]">
              2. Korwil 3T &amp; Admin Dinas
            </div>
            <p className="leading-relaxed">
              Korwil 3T memverifikasi Lapis 1 sekolah terpencil; hanya Admin
              Dinas yang dapat mengubah status anggaran, direktori SD, dan bobot
              rumus.
            </p>
          </div>
          <div className="space-y-0.5">
            <div className="font-semibold text-[#1b603b]">
              3. Publik Tanpa Login
            </div>
            <p className="leading-relaxed">
              Akses baca penuh ke antrean resmi, riwayat audit bobot, bukti
              sebelum–sesudah, ekspor data Musrenbang, dan sanggahan warga.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
