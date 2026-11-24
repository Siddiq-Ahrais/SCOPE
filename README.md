# SCOPE — School Condition Observation and Prioritization Engine

**SCOPE** adalah aplikasi web pelaporan, verifikasi lapangan berjenjang, dan pemeringkatan prioritas perbaikan sarana dan prasarana (sarpras) **Sekolah Dasar Negeri** berbasis bukti visual. Proyek ini dikembangkan oleh **Tim H50C7NOV** (Ahmad Raisul Siddiq, Theodore Christiano Devinto Murti, M. Dio Agustian) untuk kompetisi **STACK 2026 (GDG ITB)** — Kasus 2: *Penguatan Komunitas dan Layanan Sehari-hari*.

---

## Ringkasan Proyek, Visi & Misi

Pelaporan kerusakan sarpras SD Negeri di tingkat daerah masih kerap bergantung pada surat fisik atau spreadsheet ad-hoc di luar siklus sinkronisasi semesteran Dapodik. Akibatnya, kerusakan mendadak yang mengancam keselamatan siswa—terutama pada sekolah dasar berukuran kecil di wilayah terdepan, terluar, dan tertinggal (3T)—sering tertahan oleh keterlambatan pelaporan, bias jumlah rombongan belajar, dan minimnya visibilitas antrean anggaran bagi masyarakat.

SCOPE hadir sebagai **lapisan pelengkap (*complementary layer*) tingkat kabupaten/kota bagi Dapodik**—bukan pengganti Dapodik—dengan tiga misi utama:

1. **Triase Kondisi Berbasis Bukti di Luar Siklus Semesteran:** Memungkinkan kepala sekolah melaporkan kerusakan mendadak pada tiga kategori kritis (**Atap**, **Sanitasi**, **Instalasi Kelistrikan**) langsung dari ponsel dengan unggahan multi-foto ringan dan triase visual awal berbantuan AI.
2. **Keadilan Prioritas untuk Sekolah Wilayah 3T:** Menjaga agar sekolah dasar kecil di wilayah terpencil tidak kalah peringkat oleh sekolah perkotaan berkapasitas besar melalui penguncian bobot kerusakan fisik dan keselamatan, *Safety Fast-Track*, toleransi sinyal GPS luar radius 500 m, serta verifikasi berjenjang melalui Korwil/pengawas kecamatan.
3. **Transparansi & Audit Sosial Publik (*Social Auditing*):** Membuka urutan prioritas resmi yang terpisah ketat dari laporan mentah, menampilkan bukti foto kerusakan dan bukti pasca-perbaikan secara terbuka (dengan perlindungan privasi wajah 3 lapis), serta mencatat jejak waktu di setiap tahap penanganan dan perubahan bobot kebijakan.

---

## Arsitektur Fitur & Guardrail Utama

### 1. Mesin Skor Prioritas Deterministik & Guardrail Bobot

AI pada SCOPE **hanya membaca bukti visual foto** dan tidak pernah menghitung skor prioritas, bobot, jarak GPS, maupun peringkat. Seluruh kalkulasi dieksekusi secara deterministik oleh kode (`src/lib/scoring.ts`) menggunakan rumus:

$$S = (w_1 \times K) + (w_2 \times B) + (w_3 \times D) + (w_4 \times T)$$

dengan $S \in [1{,}00,\ 5{,}00]$, $K, B, D, T \in \{1, 2, 3, 4, 5\}$, dan $\sum w_i = 1{,}00$.

| Parameter | Arti & Acuan Rubrik | Skala 1 | Skala 3 | Skala 5 |
| :--- | :--- | :--- | :--- | :--- |
| **K** (`w_damage`) | Tingkat kerusakan fisik (mengacu bahasa Permen PUPR No. 22/PRT/M/2018; petugas dapat menetapkan nilai antara `2` dan `4`) | Ringan (≤ 30%) | Sedang (> 30–45%) | Berat (> 45%) |
| **B** (`w_safety`) | Risiko keselamatan siswa & guru | Gangguan kenyamanan, tanpa bahaya cedera | Gangguan kesehatan / fungsi dasar | Kritis mengancam jiwa (*Safety Fast-Track*) |
| **D** (`w_students`) | Siswa **terdampak langsung** di ruang/fasilitas rusak (anti-bias ukuran sekolah; dibatasi `<= school.student_count`) | `< 30` siswa | `61–100` siswa | `> 150` siswa |
| **T** (`w_waiting`) | Akumulasi lama tunggu (`existing_wait_months` + bulan berjalan sejak pelaporan) | `< 3` bulan | `7–12` bulan | `> 24` bulan |

**Guardrail Tata Kelola Bobot (ditegakkan serempak di UI, Zod, API, dan `CHECK` PostgreSQL):**

- Konfigurasi standar: `w_damage = 0,35`, `w_safety = 0,35`, `w_students = 0,15`, `w_waiting = 0,15`.
- Batas kewajaran wajib: `w_damage >= 0,25`, `w_safety >= 0,25`, **`w_damage + w_safety >= 0,60` (minimal 60%)**, `0,05 <= w_students <= 0,25`, `0,05 <= w_waiting <= 0,25`, dan total tepat `1,00`.
- Dengan batas ini, sekolah kota besar berkapasitas ratusan siswa yang mengalami kerusakan ringan (`K = 1, B = 1`) tidak dapat mengalahkan sekolah kecil 3T (`< 30` siswa) yang mengalami kerusakan struktural berat (`K = 5, B = 4` atau `B = 5`).
- Setiap perubahan bobot melalui `/dinas` wajib menulis entri permanen beserta alasan kebijakan ke tabel `priority_weight_history` dan menghitung ulang skor seluruh laporan secara deterministik.

### 2. Safety Fast-Track (`B = 5`) & Verifikasi Berjenjang 3T

- **Safety Fast-Track:** Laporan terverifikasi dengan `final_b = 5` otomatis menyandang status `is_safety_fast_track = true` (**Darurat Keselamatan**) dan ditempatkan di puncak antrean di atas seluruh laporan `B <= 4`. Jika terdapat lebih dari satu kasus darurat bersamaan, urutan di dalam kelompok Fast-Track ditentukan secara deterministik: `priority_score DESC` → `final_k DESC` → `affected_students DESC` → `total_waiting_months DESC` → `created_at ASC`.
- **Pembedaan Dugaan vs Resmi:** Laporan berstatus `submitted` yang diprediksi AI bernilai `B = 5` tidak langsung masuk peringkat resmi, melainkan hanya diberi penanda internal **Dugaan Darurat** pada Dasbor Dinas untuk prioritas survei.
- **Verifikasi Berjenjang Reguler vs Korwil 3T:**
  - Sekolah non-3T (`is_remote_3t = false`) diverifikasi langsung melalui jalur `dinas_kabupaten`.
  - Sekolah wilayah 3T (`is_remote_3t = true`) mendukung **Verifikasi Berjenjang 2 Lapis** tanpa membentuk unit kerja baru: **Lapis 1** didelegasikan ke aparatur lokal yang sudah ada (`verification_tier = "korwil_3t"`, yakni Korwil/pengawas kecamatan) untuk mempercepat *Verification Lead Time*, kemudian **Lapis 2** oleh tim teknis Dinas kabupaten dilakukan sekali saat laporan masuk tahap penganggaran (`budgeted`).

### 3. Mitigasi Anchoring Bias & Pengendalian Integritas Data (`/dinas`)

- **Anti-Anchoring pada Laci Verifikasi (`VerificationDrawer`):** Untuk setiap laporan baru (`status = "submitted"`), input `final_k` dan `final_b` sengaja diinisialisasi kosong (`null`). Petugas meninjau galeri bukti foto (dengan toggle overlay deteksi AI yang dapat dimatikan) dan daftar periksa inspeksi terlebih dahulu, lalu memilih nilai `K (1–5)` dan `B (1–5)` secara sadar termasuk nilai antara `2` dan `4`.
- **Koreksi Klaim & Tata Kelola Profil Sekolah:** Verifikator berwenang mengoreksi klaim `affected_students` dan `existing_wait_months` saat verifikasi. Hak pemutakhiran `student_count`, koordinat NPSN, dan status `is_remote_3t` (`PATCH /api/schools/[id]`) dibatasi **khusus Admin Dinas** dan dicabut dari Kepala Sekolah.
- **Anti-Spam Laporan Aktif (`HTTP 409 Conflict`):** Baik di level API maupun *partial unique index* PostgreSQL (`uq_active_report_per_school_category`), satu sekolah hanya diizinkan memiliki satu laporan aktif (`submitted` atau `verified`) per kategori kerusakan untuk mencegah manipulasi ulang skor AI.
- **Metrik Evaluasi Pilot Deterministik (`/api/kpi`):** Menghitung *Verification Lead Time* (perbandingan jalur Reguler vs Korwil 3T), *AI–Officer Agreement Rate* dengan aturan eksplisit `|final_k - ai_recommended_k| <= 1`, dan *Report Completeness Rate*.

### 4. Proteksi Privasi Foto 3 Lapis & Kompresi Low-Bandwidth

Karena seluruh foto kerusakan dibuka untuk pengawasan masyarakat, SCOPE menerapkan pengendalian privasi dan validasi berkas berlapis:

1. **Lapis 1 — Sensor Wajah Sisi Klien & Kompresi Ringan (`PhotoPrivacyEditor` + `image-utils.ts`):**
   - Komposisi multi-foto 1–5 berkas: Foto #1 (`index: 0`, `wide_shot`) menampilkan fasad/papan nama sekolah sebagai konteks fisik, sedangkan Foto #2–#5 (`index: 1..4`, `damage_detail`) menampilkan detail titik kerusakan.
   - Kuas pikselasi/blur berbasis HTML5 `<canvas>` bekerja 100% di peramban sebelum berkas meninggalkan perangkat pelapor, dilengkapi pratinjau diameter kuas.
   - Kompresi otomatis berbasis Canvas menargetkan sisi terpanjang maksimal `1280 px` dan ukuran `<= 200 KB/foto` agar hemat kuota jaringan 3G dan aman terhadap batas payload server (`300 KB/foto` batas keras validator & bucket Supabase; `2,5 MB` batas total body di middleware).
2. **Lapis 2 — Validasi Biner & Penolakan Wajah di Server (`HTTP 422`):**
   - Sebelum diteruskan ke AI atau Storage, server memeriksa *magic bytes* biner gambar (JPEG, PNG, WebP, HEIC/HEIF) dan menolak konten markup/skrip (SVG, HTML, XML) guna mencegah MIME spoofing dan XSS.
   - Seluruh 1–5 foto dikirim dalam 1 panggilan AI untuk memeriksa `contains_identifiable_person`. Jika wajah belum tersensor masih terdeteksi, `POST /api/reports` **langsung menolak dengan `HTTP 422 Unprocessable Entity`** (`code: "PRIVACY_FACE_DETECTED"`, `flagged_photo_indices`) **sebelum** foto ditulis ke Supabase Storage maupun PostgreSQL. Formulir pelaporan menandai foto terkait dan menyediakan tombol pintas **Buka Sensor Foto #X**.
3. **Lapis 3 — Pernyataan Keabsahan & Privasi Pelapor:**
   - Dialog konfirmasi akhir wajib dicentang pelapor untuk menyatakan kebenaran kondisi lapangan dan ketiadaan wajah teridentifikasi; stempel waktunya dicatat permanen pada `privacy_attested_at`.

### 5. Soft Guardrail GPS Haversine 500 Meter

Pencocokan jarak koordinat pelapor terhadap koordinat NPSN sekolah (`src/lib/geo.ts`) diposisikan sebagai *soft guardrail* yang adil bagi sekolah daerah terpencil:

- **Jarak ≤ 500 meter:** Ditandai `location_verified = true` dan `needs_field_verification = false`.
- **Jarak > 500 meter atau GPS tidak tersedia:** Pengiriman laporan **tidak pernah diblokir**—mengakomodasi kepala sekolah di wilayah *blank-spot* yang harus berpindah ke balai desa atau titik sinyal—namun diberi penanda netral `needs_field_verification = true` untuk konfirmasi melalui Foto #1 *wide shot* dan verifikasi Korwil/lapangan.

### 6. Papan Transparansi Publik & Bukti Sebelum/Sesudah (`/publik`)

- **Pemisahan Antrean Ketat:** Tab **Antrean Prioritas Terverifikasi** hanya menampilkan status `verified`, `budgeted`, `in_progress`, dan `completed` dengan nomor urut resmi `#1..N`. Tab **Laporan Masuk — Menunggu Verifikasi** menampilkan laporan `submitted` secara terbuka tanpa nomor urut resmi agar klaim sepihak tidak menggeser antrean.
- **Penjelasan Bahasa Lugas & Pengungkapan Bertahap:** Setiap kartu prioritas menampilkan ringkasan deterministik berbahasa Indonesia dan tombol buka/tutup rincian rubrik `K·B·D·T`.
- **Linimasa 5 Status & Perbandingan Foto Sebelum/Sesudah:** Mencatat setiap transisi (`Terkirim` → `Terverifikasi` → `Dianggarkan` → `Dalam Perbaikan` → `Selesai`) beserta stempel waktu dan peran pelaku. Transisi ke `completed` mewajibkan minimal 1 foto bukti penyelesaian (`completion_photos_json`), sehingga publik dan petugas dapat membandingkan kondisi kerusakan awal melawan hasil perbaikan menggunakan slider interaktif **Sebelum / Sesudah** (`BeforeAfterSlider`) serta membuka lokasi sekolah di OpenStreetMap.

---

## Tech Stack & Struktur Proyek

### Stack Utama

- **Framework & Bahasa:** Next.js 15 (`App Router`), React 19, TypeScript 5.8.
- **Styling & Primitif UI:** Tailwind CSS v4, Lucide React, serta pustaka primitif antarmuka internal tanpa ketergantungan animasi eksternal (`src/components/ui/CivicPrimitives.tsx` & `src/app/globals.css`) yang mencakup `SlidingPillTabs`/`SegmentedTabs`, `BookmarkTabs`, `SpringNumber` (interpolasi `requestAnimationFrame`), `CollapsibleDisclosure` (transisi CSS Grid `0fr -> 1fr`), `PartitionBar` (dengan penanda ambang `K+B 60%`), `PairedComparisonBar`, `BeforeAfterSlider` (pointer + keyboard), `CommandCombobox` (pintasan `/` + navigasi panah), `CivicDialog`, `CivicAlert`, dan `StatusBadge` (varian `pill` dan `dot`), seluruhnya menghormati `prefers-reduced-motion`.
- **Validasi & Keamanan:** Zod (`src/lib/validators.ts`), Next.js Middleware (`src/middleware.ts` untuk CORS origin guard, security headers, dan batas body `2,5 MB`), serta `src/lib/security.ts` (RBAC `X-Scope-Role`, opsional `SCOPE_ADMIN_TOKEN`, *sliding-window rate limiting* per IP, inspeksi *magic bytes*, dan deteksi kebocoran env publik).
- **Basis Data & Penyimpanan:** Supabase PostgreSQL + Supabase Storage dengan Row Level Security (`001_init_schema.sql` dan `002_security_rls.sql`: baca publik *read-only* untuk transparansi, seluruh operasi tulis terkunci eksklusif melalui `service_role` di API server).
- **Pipeline AI & Ketahanan Demo:**
  - `@google/genai` mengirim 1–5 foto dalam 1 panggilan terstruktur (`GEMINI_PRIMARY_MODEL` → `GEMINI_FALLBACK_MODEL`) dengan dukungan fallback lintas penyedia opsional ke **Groq Vision** (`meta-llama/llama-4-scout-17b-16e-instruct`).
  - **Zero-Failure Manual Fallback:** Jika seluruh penyedia AI tidak tersedia atau timeout (12 detik/model), laporan tetap tersimpan dengan `ai_status = "fallback_manual"`, `ai_needs_manual_review = true`, checklist standar per kategori, dan dapat dipicu ulang oleh petugas lewat `POST /api/reports/[id]/retriage`.
  - **Low-Confidence Guardrail:** Hasil AI dengan `confidence_score < 0,70` otomatis menandai `ai_needs_manual_review = true`.
  - **Dual-Hydration Local Demo (`src/lib/scope-store.tsx`):** Saat aplikasi dimuat, store mencoba menghidrasi data dari endpoint `/api/*`. Apabila backend Supabase belum terhubung, aplikasi otomatis beralih ke mode simulasi lokal memakai data seed SD Negeri Kabupaten Cianjur (`src/lib/mock-data.ts`) dengan penyimpanan `localStorage` ter-debounce (180 ms), indikator jujur di header (**Data Server** vs **Mode Simulasi**), dan tombol **Reset Simulasi**.

### Struktur Direktori

```text
SCOPE/
├── src/
│   ├── middleware.ts                         # CORS, security headers, batas body 2,5 MB
│   ├── app/
│   │   ├── globals.css                       # Token tema Civic Ledger, utilitas gerak & reduced-motion
│   │   ├── layout.tsx                        # Shell aplikasi, ScopeProvider, RoleSwitcher & footer
│   │   ├── page.tsx                          # Beranda: ringkasan live, KPI, top 3, simulasi anti-bias 3T
│   │   ├── lapor/page.tsx                    # Portal pelaporan Kepala Sekolah (stepper & safeguard 3T)
│   │   ├── dinas/page.tsx                    # Dasbor Dinas & Korwil 3T (antrean, bobot, direktori sekolah)
│   │   ├── publik/page.tsx                   # Papan Transparansi Publik (Verified vs Menunggu Verifikasi)
│   │   └── api/
│   │       ├── schools/route.ts              # GET direktori sekolah
│   │       ├── schools/[id]/route.ts         # PATCH profil sekolah (khusus Admin Dinas)
│   │       ├── reports/route.ts              # GET antrean internal & POST multi-foto (409/422/Haversine)
│   │       ├── reports/[id]/route.ts         # GET detail laporan (redaksi otomatis untuk peran publik)
│   │       ├── reports/[id]/verify/route.ts  # PATCH verifikasi & koreksi K, B, siswa, tunggu, jalur 3T
│   │       ├── reports/[id]/status/route.ts  # PATCH transisi status + bukti foto selesai
│   │       ├── reports/[id]/retriage/route.ts# POST ulang triase AI multi-foto
│   │       ├── weights/route.ts              # GET/PUT konfigurasi bobot + log audit + kalkulasi ulang
│   │       ├── public/reports/route.ts       # GET laporan publik terpisah (verified_ranked & pending)
│   │       └── kpi/route.ts                  # GET agregasi 3 KPI evaluasi pilot
│   ├── components/
│   │   ├── ui/CivicPrimitives.tsx            # Primitif UI zero-bloat (SlidingPillTabs, SpringNumber, dll.)
│   │   ├── RoleSwitcher.tsx                  # Pengalih peran 1 klik + indikator mode Data Server / Simulasi
│   │   ├── ReportForm.tsx                    # Form multi-foto, CommandCombobox, GPS, modal atestasi Lapis 3
│   │   ├── PhotoPrivacyEditor.tsx            # Dropzone, kompresi <= 200 KB & kuas sensor wajah Canvas
│   │   ├── DamageOverlayImage.tsx            # Galeri multi-foto + overlay bounding box 0-1000 + BeforeAfterSlider
│   │   ├── PriorityExplainCard.tsx           # Kartu prioritas dengan pengungkapan bertahap rubrik K·B·D·T
│   │   ├── VerificationDrawer.tsx            # Laci verifikasi anti-anchoring, checklist & manajemen status
│   │   ├── WeightConfigPanel.tsx             # Konfigurasi bobot real-time + PartitionBar + log audit
│   │   ├── StatusTimeline.tsx                # Linimasa 5 tahap perbaikan berstempel waktu
│   │   └── KpiCards.tsx                      # Kartu KPI + PairedComparisonBar Reguler vs 3T
│   └── lib/
│       ├── types.ts                          # Kontrak tipe domain bersama
│       ├── scoring.ts                        # Rumus S, rubrik D/T, Fast-Track, guardrails bobot, KPI
│       ├── geo.ts                            # Haversine & evaluasi radius 500 m
│       ├── validators.ts                     # Skema validasi Zod bersama (FE & API)
│       ├── ai-triage.ts                      # Router AI multi-foto (Gemini -> Groq -> fallback manual)
│       ├── security.ts                       # RBAC, rate limiter, magic bytes, security headers, redaksi error
│       ├── supabase.ts                       # Client service_role & helper unggah/hapus Storage
│       ├── api-utils.ts                      # Normalisasi baris DB, hidrasi & proyeksi data publik
│       ├── image-utils.ts                    # Kompresi Canvas <= 200 KB & konversi upload file
│       ├── mock-data.ts                      # Data seed lokal Kab. Cianjur (7 SDN, 5 laporan)
│       ├── scope-store.tsx                   # React Context dual-hydration (API live / demo lokal)
│       ├── utils.ts                          # Helper cn, clampNumber, format desimal/tanggal ID
│       └── __tests__/scoring.test.ts         # Unit test mesin skor & rubrik
├── supabase/
│   ├── migrations/
│   │   ├── 001_init_schema.sql               # DDL tabel, constraints bobot, anti-spam index & Storage buckets
│   │   └── 002_security_rls.sql              # Row Level Security tabel & kebijakan Storage
│   └── seed.sql                              # 8 SD Negeri nyata Kab. Cianjur + 6 laporan variasi + riwayat
├── tests/                                    # Suite pengujian Vitest (scoring, geo, validators, AI, API, security, UI)
├── .env.example                              # Templat konfigurasi environment
├── PRD.md                                    # Product Requirements Document v2.0
└── package.json
```

---

## Cara Menjalankan secara Lokal

### Prasyarat

- **Node.js** versi 20 atau lebih baru dan **npm**.

### 1. Mode Cepat / Demo Lokal (Tanpa Konfigurasi `.env.local`)

Mode ini dirancang agar penilai maupun kontributor dapat langsung menjalankan dan menguji seluruh antarmuka SCOPE tanpa membuat akun Supabase atau kunci API:

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. Karena endpoint backend belum terhubung ke Supabase, header akan menampilkan lencana **Mode Simulasi** dan aplikasi otomatis memuat data seed Kabupaten Cianjur (`src/lib/mock-data.ts`: 7 SD Negeri termasuk 2 sekolah wilayah 3T serta 5 laporan awal termasuk contoh laporan selesai untuk menguji perbandingan foto Sebelum/Sesudah). Seluruh fitur inti—pengalihan peran 1 klik, kuas sensor wajah kanvas, kompresi `<= 200 KB`, simulasi GPS `<= 500 m` / `> 500 m`, laci verifikasi anti-anchoring, guardrail bobot `K+B >= 60%`, dan pemisahan tab publik—berjalan penuh di peramban dan dapat dikembalikan ke kondisi awal kapan saja lewat tombol **Reset Simulasi**.

### 2. Mode Full Backend (Supabase + Gemini / Groq)

#### Langkah A — Siapkan Variabel Lingkungan

Salin `.env.example` menjadi `.env.local` lalu isi dengan kredensial proyek Anda:

```bash
cp .env.example .env.local
```

| Variabel | Lingkup | Wajib | Default / Keterangan |
| :--- | :--- | :---: | :--- |
| `SUPABASE_URL` | Server-only | Ya (Full mode) | URL proyek Supabase (`https://<project-ref>.supabase.co`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Ya (Full mode) | Service role key Supabase untuk operasi tulis API (jangan pernah beri prefix `NEXT_PUBLIC_`). |
| `GEMINI_API_KEY` | Server-only | Direkomendasikan | API key Google AI Studio untuk triase multi-foto dan pengecekan privasi Lapis 2. Tanpa kunci ini, sistem jatuh aman ke `fallback_manual`. |
| `GEMINI_PRIMARY_MODEL` | Server-only | Opsional | Default: `gemini-3.8-flash` (pastikan ID model aktif pada akun AI Studio Anda). |
| `GEMINI_FALLBACK_MODEL` | Server-only | Opsional | Default: `gemini-3.5-flash-lite` (otomatis dipanggil bila primary gagal/timeout). |
| `GROQ_API_KEY` | Server-only | Opsional | Kunci Groq untuk fallback lintas penyedia. |
| `GROQ_VISION_MODEL` | Server-only | Opsional | Default: `meta-llama/llama-4-scout-17b-16e-instruct`. |
| `SCOPE_REQUIRE_ROLE_HEADER` | Server-only | Opsional | Default: `false`. Set `true` untuk menolak permintaan API yang tidak menyertakan header peran eksplisit (`401`). |
| `SCOPE_ADMIN_TOKEN` | Server-only | Opsional | Jika diisi, seluruh mutasi khusus Admin Dinas/Korwil mewajibkan header `Authorization: Bearer <token>` atau `X-Admin-Token`. |
| `ALLOWED_ORIGINS` | Server-only | Opsional | Daftar origin CORS tambahan dipisahkan koma (selain same-origin, `localhost`, `*.vercel.app`, `*.web.app`, `*.firebaseapp.com`). |
| `NEXT_PUBLIC_SUPABASE_URL` | Publik | Opsional | Disiapkan bila diperlukan client Supabase read-only di sisi peramban. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publik | Opsional | Anon key read-only Supabase (dibatasi RLS hanya untuk `SELECT`). |

> **Catatan Keamanan:** Server secara aktif menolak permintaan API (`HTTP 500 PUBLIC_SECRET_LEAK_DETECTED`) apabila kunci rahasia (`GEMINI_API_KEY`, `GROQ_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) tidak sengaja diletakkan di bawah prefix `NEXT_PUBLIC_` atau `VITE_`.

#### Langkah B — Jalankan Migrasi & Seed SQL di Supabase

Buka **SQL Editor** pada proyek Supabase Anda dan jalankan berkas berikut **secara berurutan**:

1. **`supabase/migrations/001_init_schema.sql`** — Membuat 5 tabel inti (`schools`, `priority_weights`, `priority_weight_history`, `reports`, `report_status_history`), trigger `updated_at`, constraint guardrail bobot, *partial unique index* anti-spam (`uq_active_report_per_school_category`), serta bucket Storage publik `report-photos` dan `completion-photos` (batas 300 KB dan whitelist MIME gambar).
2. **`supabase/migrations/002_security_rls.sql`** — Mengaktifkan Row Level Security pada seluruh tabel dan `storage.objects`: akses `SELECT` dibuka untuk transparansi publik, sedangkan seluruh operasi tulis dikunci khusus bagi `service_role`.
3. **`supabase/seed.sql`** — Memasukkan bobot default `35/35/15/15`, 8 profil SD Negeri nyata di Kabupaten Cianjur (termasuk 2 sekolah wilayah 3T di Kec. Cidaun), dan 6 laporan awal yang mencakup 5 status perbaikan, Fast-Track `B = 5`, bukti anti-bias ukuran sekolah, kasus `confidence < 0,70`, serta bukti pasca-perbaikan.

#### Langkah C — Jalankan Aplikasi

```bash
npm run dev
```

Setelah `http://localhost:3000` terbuka dan seluruh endpoint merespons normal, indikator di bilah atas otomatis berubah menjadi **Data Server**.

---

## Skrip NPM

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server pengembangan Next.js dengan Turbopack (`http://localhost:3000`). |
| `npm run build` | Membangun bundel produksi Next.js (`next build`). |
| `npm run start` | Menjalankan server produksi dari hasil build (`next start`). |
| `npm run typecheck` | Memeriksa tipe TypeScript ketat tanpa emit (`tsc --noEmit --incremental false`). |
| `npm run lint` | Menjalankan ESLint pada seluruh proyek (`eslint .`). |
| `npm test` | Menjalankan seluruh suite pengujian otomatis sekali jalan (`vitest run`). |
| `npm run test:watch` | Menjalankan Vitest dalam mode watch interaktif. |

---

## Ringkasan Endpoint API (`/api/*`)

Seluruh route handler berada di bawah `src/app/api/` dan dilindungi oleh middleware CORS/payload (`2,5 MB`), security headers, RBAC berbasis header `X-Scope-Role`, serta *sliding-window rate limiting* (`read`: 120 req/mnt, `mutation`: 30 req/mnt, `ai_triage`: 10 req/mnt).

| Method | Endpoint | Peran Diizinkan | Tier Limit | Fungsi & Respons Utama |
| :--- | :--- | :--- | :---: | :--- |
| `GET` | `/api/schools` | Semua peran | `read` | Mengambil direktori SD Negeri; mendukung query `?q=` (nama/NPSN/kecamatan) dan `?is_remote_3t=true\|false`. |
| `PATCH` | `/api/schools/[id]` | `admin_dinas` | `mutation` | Memperbarui `student_count`, koordinat NPSN, dan `is_remote_3t`. Mengembalikan `403` untuk Kepala Sekolah/Publik. |
| `GET` | `/api/reports` | `admin_dinas`, `korwil_3t`, `kepala_sekolah` | `read` | Mengambil antrean triase internal terurut lengkap dengan filter `category`, `status`, `school_id`, `fast_track`, `manual_review`, `needs_field_verification`, dan `is_remote_3t`. |
| `POST` | `/api/reports` | `kepala_sekolah`, `admin_dinas` | `ai_triage` | Menerima `multipart/form-data` (1–5 foto + data lapangan). Menjalankan validasi Zod, cek *magic bytes*, batas siswa, anti-spam (`409`), Haversine 500 m, lalu 1 panggilan AI: tolak `422` jika ada wajah tak tersensor sebelum unggah ke Storage, atau simpan laporan baru (`201`). |
| `GET` | `/api/reports/[id]` | Semua peran | `read` | Mengambil detail laporan, foto, deteksi AI, dan `status_history`. Otomatis meredaksi kolom internal bila dipanggil dengan peran `publik` atau `?view=public`. |
| `PATCH` | `/api/reports/[id]/verify` | `admin_dinas`, `korwil_3t` | `mutation` | Menyimpan keputusan `final_k`, `final_b`, koreksi `affected_students` & `existing_wait_months`, `verification_tier`, checklist, dan catatan petugas; menghitung ulang skor, Fast-Track, serta `ai_officer_agreed` (`\|ΔK\| <= 1`). |
| `PATCH` | `/api/reports/[id]/status` | `admin_dinas` | `mutation` | Memindahkan status laporan terverifikasi ke `budgeted`, `in_progress`, atau `completed` (JSON atau `multipart/form-data` dengan foto bukti selesai). Menolak transisi ke `completed` tanpa minimal 1 foto pasca-perbaikan (`400`). |
| `POST` | `/api/reports/[id]/retriage` | `admin_dinas`, `korwil_3t` | `ai_triage` | Menjalankan ulang triase AI multi-foto untuk laporan yang sebelumnya masuk `fallback_manual`, tetap memberlakukan proteksi privasi `422`. |
| `GET` | `/api/weights` | Semua peran | `read` | Mengambil konfigurasi bobot aktif `(w₁–w₄)` dan 20 entri terbaru `priority_weight_history`. |
| `PUT` | `/api/weights` | `admin_dinas` | `mutation` | Memperbarui bobot prioritas sesuai batas pengaman (`K+B >= 60%`, `∑w = 1,00`), menulis log audit, dan menghitung ulang skor seluruh laporan di basis data. |
| `GET` | `/api/public/reports` | Semua peran | `read` | Mengembalikan `{ verified_ranked, pending_verification, weights, counts }` secara terpisah dengan data publik bersih; mendukung filter `?category=` dan `?is_remote_3t=`. |
| `GET` | `/api/kpi` | `admin_dinas`, `korwil_3t` | `read` | Mengagregasi *Verification Lead Time* (keseluruhan, reguler, 3T), *AI–Officer Agreement Rate*, *Report Completeness Rate*, dan ringkasan distribusi laporan. |

---

## Pengujian Otomatis (Vitest)

Suite pengujian otomatis dijalankan dengan `npm test` (`vitest run`) dan mencakup 8 berkas uji:

- `src/lib/__tests__/scoring.test.ts` & `tests/scoring.test.ts` — Verifikasi rumus prioritas, bukti anti-bias sekolah 3T vs sekolah kota besar, sub-ranking *Safety Fast-Track*, aturan keselarasan `|ΔK| <= 1`, guardrail bobot, pemisahan antrean publik, serta template penjelasan peringkat.
- `tests/geo.test.ts` — Akurasi perhitungan Haversine dan *soft guardrail* radius 500 m (termasuk ketiadaan GPS).
- `tests/validators.test.ts` — Validasi Zod multi-foto, batas ukuran 300 KB, tipe MIME, batas `affected_students`, dan guardrail bobot.
- `tests/ai-triage.test.ts` — Normalisasi payload AI, penolakan privasi wajah Lapis 2, *low-confidence guardrail* `< 0,70`, pemotongan koordinat `0–1000`, dan rantai fallback Gemini → Groq → `fallback_manual`.
- `tests/api-routes.test.ts` — Pengujian integrasi route handler (RBAC `403`, anti-spam `409`, penolakan privasi `422` tanpa mengunggah ke Storage, verifikasi & koreksi data, kewajiban foto selesai, serta redaksi tampilan publik).
- `tests/security.test.ts` — Pengujian rate limiter, *magic bytes* gambar (termasuk penolakan SVG/HTML), deteksi kebocoran kunci publik, dan sanitasi pesan error.
- `tests/ui-utils.test.ts` — Utilitas UI untuk kontrol slider/clamp, pemetaan warna semantik status, dan format desimal bahasa Indonesia.
