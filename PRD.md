# Product Requirements Document (PRD) & Rencana Tech Stack — SCOPE

> **SCOPE: School Condition Observation and Prioritization Engine**  
> **Tim:** H50C7NOV (Ahmad Raisul Siddiq, Theodore Christiano Devinto Murti, M. Dio Agustian)  
> **Kompetisi:** STACK 2026 (GDG ITB) — Kasus 2: Penguatan Komunitas dan Layanan Sehari-hari  
> **Versi Dokumen:** v1.2 (Pemisahan Tegas AI vs. Kode Deterministik + Guardrail Anti-Bias Ukuran Sekolah)  
> **Target Biaya Infrastruktur:** **Rp 0 / $0 per bulan** (Free Tier, tanpa kartu kredit)  
> **Target Deployment:** **Vercel** (Rekomendasi Utama) atau **Firebase Hosting** (Alternatif Hybrid)

---

## 1. Ringkasan Eksekutif & Tujuan Produk

### 1.1 Konteks Masalah
Pelaporan kerusakan sarana dan prasarana (sarpras) SD negeri di Indonesia masih bergantung pada surat fisik/spreadsheet ad-hoc di luar siklus sinkronisasi semesteran Dapodik. Data BPS (2025) menunjukkan **10,81% ruang kelas SD mengalami rusak berat** dan hanya **39,68% berkondisi baik**, sementara kebutuhan revitalisasi nasional (~190.000 sekolah hingga 2028) jauh melampaui kuota tahunan (71.744 sekolah pada 2026; rata-rata daerah seperti Cianjur ~100–200 ruang kelas/tahun).

### 1.2 Posisi Strategis Produk
SCOPE dibangun sebagai **sistem pelengkap (complementary layer) tingkat kabupaten/kota** bagi Dapodik—**bukan pengganti Dapodik**—untuk menutup tiga celah operasional:
1. **Respons *On-Demand* di Luar Cut-Off Semesteran:** Pelaporan kerusakan mendadak kapan saja melalui peramban seluler + jalur cepat keselamatan (*Safety Fast-Track*).
2. **Triase Visual Awal & Penandaan Titik Kerusakan Berbantuan AI (*Decision Support Only*):** Membantu operator/kepala sekolah dan verifikator dinas melalui deteksi visual + penandaan titik/kotak area kerusakan (*visual pointing & bounding box*), pemberian poin keparahan mengacu Permen PUPR No. 22/PRT/M/2018, serta 2–3 daftar periksa inspeksi lapangan berbasis **Google Gemini 3.8 Flash / Gemini 3.5 Flash-Lite** (migrasi resmi dari Gemini 2.5 Flash yang dideprekasi mulai 1 Desember 2026).
3. **Transparansi Peringkat & Siklus Perbaikan Publik:** Rubrik prioritas terbuka skala 1,00–5,00, kartu penjelasan bahasa lugas, dan pelacakan publik 5 status.

### 1.3 Batasan Ruang Lingkup Versi 1 (In-Scope vs. Out-of-Scope)

| Kategori | Cakupan V1 (Hackathon & Pilot 1 Kabupaten/Kota) | Di Luar Cakupan V1 (Fase Pasca-Kompetisi) |
| :--- | :--- | :--- |
| **Wilayah & Jenjang** | 1 kabupaten/kota percontohan (ilustrasi: Cianjur/Pandeglang), khusus **SD Negeri** (seed 6–8 profil SD nyata dari data publik Kemendikdasmen). | Skala nasional / SMP–SMA / sekolah swasta. |
| **Kategori Kerusakan** | 3 kategori kritis berdampak tinggi: **Atap**, **Sanitasi**, **Instalasi Kelistrikan**. | Mebelair, pagar, lapangan, pengecatan ringan. |
| **Autentikasi & Peran** | **1-Click Role Switcher** (Kepala Sekolah, Admin Dinas/Verifikator, Publik) dalam 1 aplikasi web untuk kemudahan demonstrasi. | Integrasi SSO Dapodik / login akun resmi berbasis NIP/NPSN. |
| **Integrasi Dapodik** | Menggunakan data referensi publik Kemendikdasmen + input/override manual jumlah siswa. | Sinkronisasi API dua arah langsung ke server Dapodik pusat. |
| **Siklus Status** | 5 status ditampilkan pada linimasa publik; **3 transisi inti interaktif** pada demo (`Terkirim → Terverifikasi → Dalam Perbaikan`), opsi transisi penuh tersedia bagi admin. | Modul e-Budgeting / pengadaan tender kontraktor daerah. |
| **AI Pipeline** | Multimodal *zero-shot/few-shot* via **Gemini 3.8 Flash** (utama) + **Gemini 3.5 Flash-Lite** (fallback cepat) dengan *Structured JSON Output* + *2D Visual Pointing/Bounding Box*. | Pelatihan/fine-tuning model *custom computer vision* (YOLO/Mask R-CNN) mandiri. |

### 1.4 Indikator Keberhasilan (KPI Produk & Teknis)
1. **Verification Lead Time:** Penurunan rata-rata selisih waktu dari status `Terkirim` hingga `Terverifikasi`.
2. **AI–Officer Agreement Rate:** Persentase laporan di mana tingkat keparahan rekomendasi AI sesuai dengan penetapan akhir verifikator lapangan.
3. **Report Completeness Rate:** Persentase laporan yang memiliki seluruh kolom wajib, foto bukti, dan koordinat GPS tervalidasi.
4. **Target Performa Teknis (Low-Bandwidth Ready):**
   - Ukuran foto hasil kompresi sisi klien **≤ 300 KB** (turun >85% dari foto kamera HP 2–5 MB).
   - Waktu respons triase AI multimodal **≤ 8 detik** (p95) dengan *graceful fallback* jika jaringan/kuota API terganggu.
   - Skor Lighthouse Mobile Performance **≥ 85** pada simulasi jaringan 3G lambat.

---

## 2. Profil Pengguna & Hak Akses

| Peran (Role Switcher) | Tujuan Utama | Aksi Utama pada Aplikasi |
| :--- | :--- | :--- |
| **Kepala Sekolah** | Melaporkan kerusakan sarpras secara cepat dari lokasi sekolah tanpa surat fisik. | Pilih SD dari direktori, perbarui jumlah siswa (opsional), pilih kategori kerusakan, unggah foto terkompresi, rekam koordinat GPS, pantau status laporan. |
| **Admin Dinas & Verifikator Lapangan** | Memilah antrean perbaikan secara objektif, memverifikasi lapangan, dan mengatur bobot prioritas daerah. | Lihat antrean peringkat dinamis, tinjau foto + flag GPS + triase AI, centang daftar periksa inspeksi, konfirmasi/ubah (`override`) nilai `K` dan `B`, ubah status laporan, konfigurasi bobot `w₁–w₄`, pantau metrik KPI. |
| **Masyarakat / Orang Tua (Publik)** | Mengetahui status perbaikan sekolah dan alasan objektif urutan prioritas antar-sekolah. | Lihat daftar & peta prioritas publik, baca kartu penjelasan peringkat, lacak linimasa 5 status berstempel waktu tanpa data pribadi siswa. |

---

## 3. Spesifikasi Kebutuhan Fungsional (Functional Requirements)

### FR-01: Direktori Sekolah Percontohan & Penyesuaian Jumlah Siswa
- **Deskripsi:** Sistem memuat 6–8 profil SD negeri nyata dari data referensi publik Kemendikdasmen (`referensi.data.kemdikbud.go.id`) berisi `npsn`, `nama_sekolah`, `kecamatan`, `kabupaten`, `latitude`, `longitude`, dan `jumlah_siswa`.
- **Ketentuan:**
  - Kepala sekolah memilih sekolah melalui pencarian nama atau NPSN.
  - Tersedia opsi penyesuaian manual `jumlah_siswa` jika data Dapodik belum tersedia/terkini, dengan mencatat label sumber (`referensi_publik` vs `input_manual`).

### FR-02: Portal Pelaporan Terstruktur (Mobile-First)
- **Input Wajib:**
  1. Sekolah (`school_id` dari direktori).
  2. Kategori kerusakan: `atap` | `sanitasi` | `kelistrikan`.
  3. Deskripsi kondisi singkat (minimal 15 karakter).
  4. Cakupan area terdampak (`damage_scope`: `ruang_tertentu` | `fasilitas_bersama` | `seluruh_sekolah`) & **Jumlah siswa terdampak langsung** (`affected_students`, bilangan bulat dengan validasi kode `1 <= affected_students <= schools.student_count`).
     - *Guardrail Anti-Bias Ukuran Sekolah:* Form secara eksplisit membedakan **Total Siswa Sekolah** (data direktori) dengan **Siswa Terdampak Langsung** di area rusak (contoh: pada SD besar berjumlah 400 siswa, bila kerusakan hanya terjadi di 1 ruang kelas berisi 28 siswa, input `affected_students` adalah `28` → `D = 1`, bukan `400`).
  5. Lama kerusakan telah berlangsung (`existing_wait_months`, default `0` untuk kerusakan baru; memungkinkan pencatatan kerusakan lama yang baru didigitalisasi).
  6. Foto bukti kerusakan (JPEG/PNG/WebP/HEIC).
  7. Koordinat GPS dari peramban (`navigator.geolocation`).
- **Kompresi Citra Sisi Klien (Client-Side Image Compression):**
  - Sebelum diunggah, foto dikompresi di peramban (Canvas / `browser-image-compression`) menjadi resolusi maksimal **1280px** (sisi terpanjang), format WebP/JPEG kualitas ~0,72, target **≤ 300 KB**.
  - Antarmuka menampilkan indikator efisiensi unggahan (mis. *"Foto dikompresi: 3,8 MB → 185 KB"*).
- **Verifikasi Lokasi & Anti-Spoofing (Haversine Distance):**
  - Hitung jarak antara koordinat GPS pelapor dan koordinat NPSN resmi sekolah:
    - **Jarak ≤ 500 meter:** Status `Lokasi Terverifikasi GPS` (`location_verified = true`).
    - **Jarak > 500 meter atau izin GPS ditolak/gagal:** Laporan **tetap diizinkan terkirim** (mengakomodasi kepala sekolah yang harus berpindah mencari sinyal), namun otomatis ditandai **`Perlu Verifikasi Lapangan Wajib`** (`needs_field_verification = true`) lengkap dengan informasi selisih jarak (meter/km).

### FR-03: Pipeline Triase AI Multimodal, Penandaan Titik (*Visual Pointing*) & Pemberian Poin Kerusakan (*Decision Support Only*)
- **Prinsip Pemisahan Tegas (AI *Hanya* Membaca Foto, Kode Melakukan Seluruh Kalkulasi):**
  - AI **dibatasi secara ketat** hanya untuk menganalisis bukti visual dari foto yang diunggah (mendeteksi titik kerusakan + mengestimasi poin kerusakan visual `K` & `B` + menyusun checklist inspeksi).
  - AI **TIDAK PERNAH** menghitung skor prioritas, bobot, `D`, `T`, urutan peringkat, status *Safety Fast-Track*, jarak GPS, maupun KPI. Seluruh perhitungan matematis dan logika bisnis dieksekusi **100% secara deterministik oleh kode aplikasi (`lib/scoring.ts` & `lib/geo.ts`)** yang dapat diaudit dan diuji lewat *unit test*.

| Proses / Kalkulasi | Dikerjakan Oleh | Keterangan |
| :--- | :---: | :--- |
| Deteksi kerusakan pada foto + koordinat titik/kotak (`box_2d`, `point_2d`) | **AI (Vision)** | Membaca foto kerusakan & memberi `severity_point` (1–5) per titik temuan. |
| Estimasi awal nilai visual `recommended_k` (1/3/5), `recommended_b` (1–5), `confidence_score`, `inspection_checklist`, `contains_identifiable_person` | **AI (Vision)** | Hanya rekomendasi awal (*decision support*), wajib dikonfirmasi/di-override petugas. |
| Pemetaan `D` (dari `affected_students`) & `T` (dari `total_waiting_months`) | **Kode (`lib/scoring.ts`)** | 100% deterministik, bebas halusinasi LLM. |
| Rumus `Skor Prioritas = w₁K + w₂B + w₃D + w₄T` & validasi `∑w = 1,00` | **Kode (`lib/scoring.ts`)** | 100% deterministik, real-time saat bobot diubah. |
| Penentuan **Safety Fast-Track (`B = 5`)**, sorting antrean & *tie-breaker* | **Kode (`lib/scoring.ts`)** | 100% deterministik & auditable. |
| Generasi teks **Kartu Penjelasan Peringkat** (*Rank Explainability*) | **Kode (`lib/scoring.ts`)** | Template deterministik Bahasa Indonesia (biaya Rp 0, konsisten 100%). |
| Validasi jarak GPS Haversine (≤500 m vs flag wajib survei) | **Kode (`lib/geo.ts`)** | 100% matematis. |
| Perhitungan 3 KPI & `ai_officer_agreed` | **Kode + SQL** | 100% deterministik. |

- **Strategi Model Berjenjang (Migrasi Resmi Pasca-Deprekasi 1 Desember 2026 — Rp 0 Tanpa Kartu Kredit):**
  - *Konteks Migrasi:* Mulai **1 Desember 2026**, Google menghentikan/me-reroute otomatis `gemini-2.5-flash` ke `gemini-3.5-flash-lite` dan membatasi `gemini-2.5-flash-lite` untuk proyek baru. Oleh karena itu, SCOPE langsung menggunakan keluarga **Gemini 3.x** melalui 1 API key **Google AI Studio Free Tier** yang dapat diatur lewat *environment variable* tanpa ubah kode:
  1. **Model Utama (`GEMINI_PRIMARY_MODEL=gemini-3.8-flash`):** Dipilih sebagai default karena akurasi **spatial grounding / bounding box / visual pointing** yang jauh lebih presisi untuk menandai lokasi spesifik kerusakan (retak dinding/tembok, kuda-kuda atap melendut, kebocoran sanitasi, kabel listrik terbuka) sekaligus tersedia di **Free Tier**.
  2. **Model Fallback #1 (`GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite`):** Pengganti resmi `gemini-2.5-flash` dengan latensi super rendah dan kuota throughput tinggi di **Free Tier**. Dipakai otomatis bila `gemini-3.8-flash` terkena *rate limit* atau *timeout*, atau dapat dijadikan model utama apabila tim memprioritaskan kecepatan respons dibanding presisi batas kotak.
  3. **Model Fallback #2 Lintas Penyedia (Opsional — Rp 0 Tanpa CC):** **Groq Free Tier (`meta-llama/llama-4-scout-17b-16e-instruct`)** sebagai cadangan klasifikasi keparahan, pemberian poin (`K`, `B`), dan checklist apabila Google AI Studio sedang terkena limit harian (catatan: mode cadangan ini fokus pada skor & ringkasan tanpa overlay koordinat presisi).
  4. **Fallback #3 (Zero-Failure Mode):** Bila seluruh API AI gagal/offline, laporan **tetap tersimpan sukses** dengan `ai_status = "fallback_manual"` agar alur pelaporan tidak pernah terputus.
- **Keluaran Terstruktur Wajib (*Structured JSON Output* — Server-Side Only):**
  - `severity_label`: `"Ringan"` | `"Sedang"` | `"Berat"` (mengacu ambang Permen PUPR No. 22/PRT/M/2018: ≤30%, >30–45%, >45%).
  - `recommended_k`: `1` (Ringan) | `3` (Sedang) | `5` (Berat) — poin tingkat kerusakan fisik keseluruhan.
  - `recommended_b`: `1` | `2` | `3` | `4` | `5` — poin estimasi awal Risiko Keselamatan.
  - `confidence_score`: angka desimal `0.00` – `1.00`.
  - `hazard_summary`: ringkasan bahaya 1–2 kalimat dalam Bahasa Indonesia lugas berdasarkan bukti visual foto.
  - `damage_detections`: array **1–5 temuan kerusakan terlokalisasi** pada foto (mis. retak struktural tembok, atap berlubang, kabel terkelupas), masing-masing memuat:
    - `label`: nama kerusakan singkat (Bahasa Indonesia).
    - `box_2d`: `[ymin, xmin, ymax, xmax]` ter-normalisasi pada grid integer `0–1000` (standar native spatial Gemini).
    - `point_2d`: `[y, x]` koordinat titik pusat kerusakan (`0–1000`) untuk menampilkan **pin/penanda bernomor interaktif** di atas foto.
    - `severity_point`: poin keparahan khusus titik tersebut (`1–5`).
    - `hazard_note`: penjelasan singkat mengapa area tersebut berisiko.
  - `inspection_checklist`: array berisi **2–3 butir** instruksi inspeksi lapangan spesifik kategori & titik temuan pada foto (mis. *"Ukur lebar celah retak vertikal pada tembok penyangga dan periksa pergeseran balok ring"*).
  - `contains_identifiable_person`: boolean (deteksi apakah terdapat wajah/identitas siswa pada foto untuk pengaman privasi).
- **Render Overlay Visual di Antarmuka (Biaya Rp 0 — Pure SVG/CSS):**
  - Pada pratinjau hasil triase dan Dasbor Verifikator Dinas, koordinat `0–1000` dikonversi langsung menjadi persentase responsif (`top: y / 10 %`, `left: x / 10 %`) untuk menggambar kotak area rusak (*bounding box*) + pin bernomor (`#1`, `#2`, ...) berkode warna (Merah: poin 4–5, Oranye: poin 3, Kuning: poin 1–2) tepat di atas foto tanpa pustaka CV berat.
- **Pengamanan & Mitigasi Risiko AI:**
  - **Low-Confidence Guardrail:** Jika `confidence_score < 0.70`, sistem otomatis menetapkan `ai_needs_manual_review = true` dan menampilkan lencana **`Perlu Peninjauan Manual`** agar laporan tidak pernah diturunkan prioritasnya akibat keraguan AI.
  - **Privacy Guardrail:** Jika `contains_identifiable_person = true`, sistem menandai `ai_privacy_flag = true` sehingga foto disamarkan/disembunyikan pada Tampilan Publik sampai diganti atau diverifikasi admin.
  - **Strict Caching:** Hasil AI beserta array `damage_detections` dan `ai_model_used` disimpan permanen di basis data per laporan (tidak pernah dipanggil ulang saat halaman dibuka).

### FR-04: Mesin Pemeringkatan Prioritas (Weighted Rubric Model 1–5 + Safety Fast-Track)
- **Rumus Dasar:**
  $$\text{Skor Prioritas} = (w_1 \times K) + (w_2 \times B) + (w_3 \times D) + (w_4 \times T)$$
  dengan syarat $w_1 + w_2 + w_3 + w_4 = 1{,}00$ dan $K, B, D, T \in \{1, 2, 3, 4, 5\}$. Hasil dibulatkan 2 angka di belakang koma (`1,00` – `5,00`).
- **Bobot Default:** $w_1 (K) = 0{,}35$, $w_2 (B) = 0{,}35$, $w_3 (D) = 0{,}15$, $w_4 (T) = 0{,}15$.
- **Pemetaan Rubrik Skala 1–5:**

| Parameter | Skala 1 | Skala 2 | Skala 3 | Skala 4 | Skala 5 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **K: Tingkat Kerusakan** *(Permen PUPR 22/2018)* | Ringan (≤ 30%) | Ringan–Sedang *(override petugas)* | Sedang (> 30–45%) | Sedang–Berat *(override petugas)* | Berat (> 45%) |
| **B: Risiko Keselamatan** | Mengganggu kenyamanan, tanpa bahaya cedera | Ganggu KBM saat hujan/lembap | Ganggu kesehatan/fungsi dasar (mis. sanitasi macet) | Risiko tinggi kecelakaan dalam waktu dekat | **Kritis mengancam jiwa** (nyaris roboh / kabel terbuka dekat air) |
| **D: Dampak Siswa** *(otomatis)* | `< 30` siswa | `30–60` siswa | `61–100` siswa | `101–150` siswa | `> 150` siswa |
| **T: Lama Tunggu** *(otomatis)* | `< 3` bulan | `3–6` bulan | `7–12` bulan | `13–24` bulan | `> 24` bulan |

- **Aturan Jalur Cepat Keselamatan (*Safety Fast-Track*):**
  - Apabila laporan telah terkonfirmasi memiliki **`B = 5`**, sistem menyematkan lencana **`Darurat Keselamatan`** (`is_safety_fast_track = true`) dan menempatkannya di puncak antrean tanpa menunggu kenaikan skor lama tunggu (`T`).
  - Laporan berstatus `Terkirim` (belum diverifikasi petugas) yang diprediksi AI bernilai `B = 5` diberi lencana sementara **`Dugaan Darurat — Prioritas Survei`** agar segera ditinjau verifikator.
- **Aturan Pengurutan Deterministik (Sorting):**
  1. `is_safety_fast_track` (`true` lebih dulu)
  2. `priority_score` (terbesar ke terkecil)
  3. Tie-breaker: `effective_b DESC`, `effective_k DESC`, `total_waiting_months DESC`, `created_at ASC`.
- **Kartu Penjelasan Peringkat (*Rank Explainability*):**
  - Dihasilkan secara deterministik oleh fungsi template (biaya Rp 0, konsisten 100%) pada Dasbor Dinas dan Tampilan Publik:
    > *“Peringkat #1 (Skor 4,70/5,00 — Darurat Keselamatan): Kerusakan atap berat dengan risiko roboh langsung, berdampak pada 120 siswa, telah menunggu 14 bulan.”*
- **Pembuktian Anti-Bias Ukuran Sekolah (Mengapa Sekolah Besar Rusak Ringan Tidak Mengalahkan Sekolah Kecil Rusak Berat):**
  1. **Dominasi Bobot Fisik & Keselamatan (70% vs 15%):** `K (35%) + B (35%) = 70%`, sedangkan `D` hanya `15%`. Kontribusi maksimum `D = 5` hanyalah `0,15 × 5 = 0,75` poin.
  2. **Pengukuran `D` Berbasis Area Terdampak Langsung:** Jika SD besar (400 siswa) hanya rusak 1 ruang kelas (28 siswa), maka `D = 1` (`0,15` poin), bukan `D = 5`.
  3. **Simulasi Perbandingan Ekstrem:**
     - *SD Besar Rusak Ringan & Aman (bahkan dengan `D = 5` & baru lapor `T = 1`):* `(0,35×1) + (0,35×1) + (0,15×5) + (0,15×1) = 1,60 / 5,00`. Bahkan jika sudah menunggu >2 tahun (`T = 5`), skor maksimalnya hanya **`2,20 / 5,00`**.
     - *SD Kecil Terpencil (25 siswa, `D = 1`, baru lapor `T = 1`) dengan Kerusakan Berat & Risiko Kecelakaan Tinggi (`K = 5, B = 4`):* `(0,35×5) + (0,35×4) + (0,15×1) + (0,15×1) = 3,45 / 5,00` → tetap **jauh mengalahkan** SD besar rusak ringan (`1,60`–`2,20`).
     - *SD Kecil Terpencil (25 siswa, `D = 1`, baru lapor `T = 1`) dengan Bahaya Kritis (`K = 5, B = 5`):* Skor `3,80 / 5,00` + **Safety Fast-Track (`Darurat Keselamatan`)** → otomatis dipin ke **Peringkat #1** di atas seluruh laporan non-darurat tanpa memandang besar sekolah maupun lama tunggu.

### FR-05: Dasbor Admin Dinas Pendidikan & Verifikasi Human-in-the-Loop
- **Antrean Berperingkat Dinamis:** Tabel/kartu terurut otomatis dengan filter kategori (`Atap`, `Sanitasi`, `Kelistrikan`), filter status, dan filter khusus (`Darurat Keselamatan`, `Perlu Peninjauan Manual`, `Verifikasi Lokasi Wajib`).
- **Panel Verifikasi Lapangan (Human-in-the-Loop):**
  - Menampilkan foto bukti, peta/jarak koordinat GPS vs NPSN, hasil triase AI (`K`, `B`, confidence, ringkasan bahaya), dan 2–3 checklist inspeksi yang dapat dicentang petugas.
  - Petugas **wajib** mengonfirmasi atau menyesuaikan (`override`) nilai akhir `K` (1–5, termasuk skala antara 2 dan 4) dan `B` (1–5), lalu menyimpan verifikasi.
  - Sistem secara otomatis menghitung `ai_officer_agreed` (`true` jika kategori keparahan petugas sejalan dengan rekomendasi AI) untuk metrik KPI.
- **Panel Konfigurasi Bobot Prioritas:**
  - Slider / input numerik untuk `w₁ (K)`, `w₂ (B)`, `w₃ (D)`, `w₄ (T)` dengan validasi real-time bahwa total bobot = `100%` (`1,00`).
  - Perubahan bobot langsung memperbarui urutan peringkat, skor seluruh laporan aktif, dan kartu penjelasan secara real-time, disertai tombol *"Kembalikan Bobot Default (35/35/15/15)"*.
- **Manajemen Transisi Status & Jejak Audit:**
  - Mendukung 5 status standar: `submitted` (*Terkirim*), `verified` (*Terverifikasi*), `budgeted` (*Dianggarkan*), `in_progress` (*Dalam Perbaikan*), `completed` (*Selesai*).
  - Pada antarmuka demo utama, aksi cepat difokuskan pada 3 transisi inti (`Terkirim → Terverifikasi / Penyesuaian Petugas → Dalam Perbaikan`), sementara `Dianggarkan` dan `Selesai` tersedia pada kontrol lanjutan.
  - Setiap perpindahan status menulis baris permanen ke `report_status_history` lengkap dengan stempel waktu (`timestamp`).
- **Ringkasan KPI Langsung:** Menampilkan 3 metrik KPI (Rata-rata Verification Lead Time, AI–Officer Agreement Rate %, Report Completeness Rate %).

### FR-06: Tampilan Transparansi Publik
- Menampilkan daftar peringkat sekolah terbuka beserta lencana `Darurat Keselamatan`, rincian visual skor `(K, B, D, T)`, kartu penjelasan otomatis, serta linimasa 5 status lengkap dengan stempel waktu tiap transisi.
- **Peta Sebaran Ringan (Opsional — Biaya Rp 0):** Peta interaktif lokasi SD percontohan menggunakan **Leaflet + OpenStreetMap** dengan warna pin sesuai tingkat prioritas/status.
- **Privasi Ketat (Privacy by Design):** API publik hanya memproyeksikan data fasilitas, jumlah siswa terdampak anonim, rincian skor, dan status perbaikan—tidak pernah mengekspos data pribadi siswa, identitas pelapor, ataupun foto yang memicu `ai_privacy_flag`.

---

## 4. Kebutuhan Non-Fungsional (Non-Functional Requirements)

1. **Kompatibilitas Perangkat & Jaringan Daerah:** Desain *mobile-first* responsif (360px+), ukuran bundel ringan, kompresi foto di sisi klien, dan tidak bergantung pada pustaka peta berbayar yang berat.
2. **HTTPS Wajib untuk Geolocation:** `navigator.geolocation` hanya aktif pada *secure context* (HTTPS/localhost). Baik Vercel (`*.vercel.app`) maupun Firebase Hosting (`*.web.app`) menyediakan SSL HTTPS gratis otomatis.
3. **Keamanan API & Data:**
   - `GEMINI_API_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` hanya tersimpan di *environment variables* server, tidak pernah memakai prefix `NEXT_PUBLIC_` / `VITE_`.
   - Validasi seluruh payload masukan di sisi server menggunakan **Zod**.
   - Validasi tipe file & ukuran unggahan (maks. 1 MB pasca-kompresi) pada Storage.
4. **Ketahanan Demo Hari Final (Demo-Proofing):**
   - Menyediakan skrip `seed` deterministik untuk memulihkan 6–8 sekolah & contoh laporan awal dalam 1 perintah jika diperlukan sebelum presentasi.
   - Cache hasil AI di DB dan sediakan mode fallback manual bila terjadi gangguan internet/limit API saat demo langsung.

---

## 5. Rencana Tech Stack Biaya Minimum (Target Rp 0 / $0)

### 5.1 Evaluasi Opsi Deployment: Vercel vs. Firebase

Banyak tim hackathon terjebak pada **syarat kartu kredit** di layanan *cloud* (terutama Firebase Blaze Plan). Berikut perbandingan objektif 3 opsi arsitektur untuk deployment **Vercel / Firebase** dengan biaya **Rp 0**:

| Aspek | **Opsi A: Vercel + Supabase + Gemini AI Studio** *(DIREKOMENDASIKAN)* | **Opsi B: Firebase Hosting + Supabase + Gemini AI Studio** *(Alternatif Hybrid)* | **Opsi C: Full Firebase (Hosting + Firestore + Storage + Functions)** |
| :--- | :--- | :--- | :--- |
| **Biaya Hackathon & Pilot** | **Rp 0 / $0** | **Rp 0 / $0** | **Rp 0** *(dalam free quota)* |
| **Butuh Kartu Kredit?** | **TIDAK** | **TIDAK** | **YA (Wajib Blaze Plan)** untuk Cloud Functions & default Cloud Storage |
| **Kesesuaian Proposal Bab 7** | **100% Sesuai** (PostgreSQL / Supabase + Object Storage + Keluarga Gemini Flash) | **100% Sesuai** (PostgreSQL / Supabase + Object Storage + Keluarga Gemini Flash) | **Berbeda sebagian** (Firestore adalah NoSQL, bukan PostgreSQL relasional) |
| **Tempat Eksekusi Server AI (Aman)** | Vercel Serverless Route Handlers (Next.js App Router) | Supabase Edge Functions (Deno/TypeScript) | Firebase Cloud Functions (Node.js) |
| **Kecepatan Pengembangan (1 Repo)** | **Tercepat** (Monolith Next.js: Frontend + Backend API dalam 1 repo & 1 perintah deploy) | Sedang (Frontend Vite di Firebase + Backend terpisah di Supabase Edge Functions) | Sedang (Setup emulator, rules Firestore, Functions, Blaze billing alert) |
| **Risiko & Catatan Penting** | Supabase Free *auto-pause* jika 7 hari tanpa trafik; payload Vercel API maks. 4,5 MB (teratasi kompresi <300 KB). | Sama dengan Opsi A terkait Supabase 7-day pause; perlu kelola CORS antara `*.web.app` dan Supabase. | Risiko tagihan tak terduga jika ada loop read/write tanpa *budget alert* di Blaze. |

> **Keputusan Arsitektur Utama:** Gunakan **Opsi A (Vercel Hobby + Supabase Free + Google AI Studio Free)** sebagai stack utama karena **100% sesuai proposal, biaya Rp 0 tanpa kartu kredit, satu repositori fullstack (Next.js), dan tercepat untuk Final Day Build Session**.  
> Apabila juri atau tim secara khusus ingin URL/hosting di **Firebase**, gunakan **Opsi B (Firebase Hosting Spark + Vite React + Supabase Edge Functions)** agar tetap **Rp 0 tanpa kartu kredit** sambil mempertahankan PostgreSQL/Supabase.

---

### 5.2 Evaluasi & Pemilihan Model AI Vision + Pointing (Pengganti Gemini 2.5 Flash/Lite)

Karena `gemini-2.5-flash` dideprekasi & otomatis dialihkan mulai **1 Desember 2026** (serta `gemini-2.5-flash-lite` dibatasi untuk proyek baru), berikut evaluasi objektif kandidat model AI yang mampu **melihat kerusakan fisik pada foto (tembok/atap/sanitasi/listrik), menandai titik/area kerusakan (*visual pointing / bounding box*), serta memberi poin keparahan (`1–5`)** dengan biaya **Rp 0**:

| Model / Penyedia | Biaya & Syarat CC | Deteksi Kerusakan & Poin (`1–5`) | Visual Pointing & Bounding Box (`[y,x]` / `box_2d`) | Structured JSON | Putusan untuk SCOPE |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`gemini-3.8-flash`** *(Google AI Studio)* | **Rp 0 Free Tier** (Tanpa CC) | **Sangat Baik** | **Terbaik (Presisi Tinggi)** — native grid `0–1000`, minim *box drift* | **Native & Ketat** | **PILIHAN UTAMA (Primary)** — Terbaik untuk menandai titik kerusakan tembok/atap + poin skor, gratis, selaras ekosistem GDG ITB. |
| **`gemini-3.5-flash-lite`** *(Google AI Studio)* | **Rp 0 Free Tier** (Tanpa CC) | **Baik** | **Cukup (Coarse Box)** — bisa keluar `box_2d`, tapi batas kotak lebih longgar dibanding 3.8 Flash | **Native & Ketat** | **FALLBACK #1 (Wajib)** — Pengganti resmi `2.5-flash`, sangat cepat & kuota lega saat traffic ramai/demo. |
| **`meta-llama/llama-4-scout-17b-16e-instruct`** *(Groq API)* | **Rp 0 Free Tier** (Tanpa CC) | **Baik** | **Lemah** — tidak terlatih khusus untuk koordinat bounding box presisi | **JSON Mode** | **FALLBACK #2 (Opsional)** — Cadangan lintas penyedia tercepat (LPU) bila Google AI Studio terkena rate limit harian. |
| **`gemma-4` multimodal** *(Google AI Studio)* | **Rp 0 Free Tier** (Tanpa CC) | Cukup–Baik | Terbatas | Cukup | Alternatif open-weight satu API key dengan Gemini, namun kalah presisi dari 3.8 Flash. |
| **Kimi (`Kimi K2.5` / `Kimi-VL`)** *(Moonshot AI)* | **Berbayar** (API resmi wajib top-up ~$1–5, tanpa free tier permanen) | Sangat Baik | Baik (visual grounding) | Baik | **Tidak Direkomendasikan untuk Rp 0** — API resmi tidak gratis; endpoint `:free` di aggregator pihak ketiga sering putus/rotasi. |
| **Nous Hermes (`Hermes 3` / `Hermes Agent`)** | Tidak ada API gratis resmi (hanya open-weights / aggregator fluktuatif) | Fokus teks/agentic *(bukan spesialis vision bounding box)* | **Tidak Native** *(Hermes Agent hanya framework wrapper)* | Baik (tool-calling) | **Tidak Cocok sebagai Vision Engine** — Lebih tepat untuk orkestrasi teks/agent daripada deteksi visual & pointing kerusakan bangunan. |
| **`openrouter/free` Router** *(OpenRouter)* | **Rp 0** (Tanpa CC) | Bervariasi *(model rotasi otomatis)* | Tidak konsisten antar model | Bervariasi | Kurang stabil untuk demo penjurian karena model di balik router berubah-ubah. |

> **Kesimpulan Model AI:** Tetap gunakan ekosistem **Google AI Studio Free Tier (`@google/genai`)** dengan konfigurasi **2-lapis dalam 1 API key gratis**:
> - **Utama:** `gemini-3.8-flash` (akurasi tertinggi untuk *detect + point/box + score* kerusakan).
> - **Fallback Cepat:** `gemini-3.5-flash-lite` (otomatis aktif saat limit/timeout, atau bisa dipilih sebagai primary lewat env var jika mengutamakan kecepatan & hemat kuota).
> - **Cadangan Lintas Provider (Opsional):** `meta-llama/llama-4-scout-17b-16e-instruct` via Groq Free Tier (Rp 0 tanpa CC) khusus untuk *scoring & checklist*.

---

### 5.3 Rincian Stack Terpilih (Opsi A — Rp 0 Fullstack)

| Lapisan | Teknologi & Pustaka | Alasan Pemilihan | Batas Free Tier & Cukupan Pilot |
| :--- | :--- | :--- | :--- |
| **Framework Fullstack** | **Next.js 15 (App Router)** + **TypeScript** | Menyatukan UI *mobile-first* dan API server-side aman (proxy Gemini & DB) dalam 1 proyek; *zero-config deploy* ke Vercel. | Vercel Hobby: 100 GB bandwidth/bln, 1 jt invocation/bln, HTTPS otomatis. |
| **Styling & UI** | **Tailwind CSS v4** + **shadcn/ui** + **Lucide React** | Komponen aksesibel siap pakai (slider bobot, modal inspeksi, badge, overlay pin SVG, timeline), bundel sangat ringan. | Open-source (Rp 0). |
| **Kompresi Foto Client** | **browser-image-compression** (atau Canvas API native) | Mengompres foto 3–5 MB menjadi <300 KB langsung di HP sebelum diunggah; aman dari batas 4,5 MB Vercel & hemat kuota HP daerah. | Berjalan 100% di browser klien (Rp 0). |
| **Validasi & Form** | **Zod** + **React Hook Form** | Skema validasi tunggal untuk frontend & backend API; mencegah data cacat masuk ke database. | Open-source (Rp 0). |
| **Peta Interaktif (Opsional)** | **Leaflet** (`react-leaflet`) + **OpenStreetMap Tiles** | **Hindari Google Maps API** (butuh kartu kredit & billing); OSM + Leaflet 100% gratis tanpa API key. | Gratis (wajib cantumkan atribusi OSM). |
| **Database Relasional** | **Supabase PostgreSQL** | Sesuai Bab 7.2 proposal; mendukung relasi `schools → reports → status_history`, penyimpanan JSONB koordinat deteksi AI, agregasi KPI SQL, dan *Row Level Security*. | 500 MB DB (~100.000+ baris laporan), 2 proyek aktif gratis. |
| **Object Storage** | **Supabase Storage** | Satu dashboard dengan PostgreSQL untuk menyimpan foto kerusakan terkompresi via *public/signed URL*. | 1 GB storage (~3.500–5.000 foto @200–300 KB), 2 GB egress/bln. |
| **AI Multimodal & Pointing** | **Google Gemini 3.8 Flash** (utama) + **Gemini 3.5 Flash-Lite** (fallback) via SDK **`@google/genai`** *(+ opsional Groq Llama 4 Scout)* | Migrasi resmi pasca-deprekasi 2.5 Flash (1 Des 2026); mendukung input gambar + *2D Bounding Box/Pointing* + *Structured JSON Output* tanpa biaya pelatihan model. | Google AI Studio Free Tier: Rp 0 tanpa kartu kredit (patuhi batas RPM/RPD + caching DB). |
| **Hosting & CI/CD** | **Vercel (Hobby Plan)** terhubung GitHub | Auto-deploy setiap push, *Preview URL* untuk uji coba di HP panitia/tim, SSL otomatis untuk Geolocation API. | Rp 0 (khusus non-komersial/hackathon/edukasi). |

### 5.4 Estimasi Biaya & Mitigasi Jebakan Free Tier

| Komponen | Estimasi Pemakaian Hackathon + Pilot 1 Kabupaten (300 laporan/bln) | Biaya Bulanan | Potensi Jebakan & Mitigasi |
| :--- | :--- | :---: | :--- |
| Vercel Hobby | ~5–10 GB transfer, ~20.000 API calls | **Rp 0** | **Limit body 4,5 MB:** Unggah foto langsung ke Supabase Storage (atau kirim hasil kompresi <300 KB). **Timeout fungsi:** Set `maxDuration = 30` pada route `/api/reports` & `/api/ai/triage`. |
| Supabase Free | ~15 MB DB, ~90 MB foto Storage | **Rp 0** | **Auto-pause 7 hari idle:** Pastikan ada aktivitas/ping ringan sebelum hari penjurian & cek status proyek H-1 demo. |
| Google AI Studio (`gemini-3.8-flash` / `gemini-3.5-flash-lite`) | ~300–500 panggilan inferensi (1x per laporan baru) | **Rp 0** | **Rate limit RPM/RPD & Privasi Free Tier:** Cache hasil AI + koordinat deteksi di PostgreSQL, otomatis fallback dari `3.8-flash` → `3.5-flash-lite` → opsional Groq / manual, dan jangan kirim foto wajah siswa. |
| Leaflet + OpenStreetMap | Peta tampilan publik & verifikator | **Rp 0** | Cantumkan atribusi `© OpenStreetMap contributors`; hindari tile scraping massal. |
| **TOTAL BIAYA** | **Full Prototype + Pilot 1 Kabupaten/Kota** | **Rp 0 / bulan** | *Skalabilitas masa depan:* Next.js + PostgreSQL portabel 100% ke server Pemda/Kominfo atau Google Cloud Run via Docker tanpa *vendor lock-in*. |

---

## 6. Arsitektur Sistem & Alur Data

### 6.1 Diagram Arsitektur Sistem (Opsi A — Vercel + Supabase + Gemini)

```mermaid
flowchart TB
    subgraph Client["Peramban Pengguna (Mobile-First PWA/Web)"]
        UI["Next.js React UI + 1-Click Role Switcher"]
        COMP["Client Image Compression (Max 1280px, <300KB)"]
        GEO["Browser Geolocation API (navigator.geolocation)"]
        OVL["SVG Damage Overlay (Box & Point Pins 0-1000)"]
        MAP["Leaflet + OpenStreetMap (Opsional)"]
    end

    subgraph Vercel["Vercel Hobby (HTTPS Server-Side)"]
        API_REP["API: /api/reports & /api/schools"]
        API_AI["AI Router (lib/ai-triage.ts — Primary & Fallback)"]
        API_VER["API: /api/reports/[id]/verify & /api/weights"]
        API_PUB["API: /api/public/reports & /api/kpi"]
        ENGINE["Shared Priority Engine (lib/scoring.ts + lib/geo.ts)"]
    end

    subgraph Supabase["Supabase Free Tier"]
        PG[("PostgreSQL Database")]
        ST["Supabase Object Storage (Bucket: report-photos)"]
    end

    subgraph AIProviders["AI Inference Free Tier (Rp 0)"]
        GEM1["Primary: Gemini 3.8 Flash (Vision + Spatial Pointing)"]
        GEM2["Fallback #1: Gemini 3.5 Flash-Lite (Fast Vision)"]
        GROQ["Fallback #2 Opsional: Groq Llama 4 Scout"]
    end

    UI --> COMP
    UI --> GEO
    UI --> OVL
    UI --> MAP
    COMP -->|"Foto <= 300KB"| API_REP
    GEO -->|"lat, lng"| API_REP
    UI --> API_VER
    UI --> API_PUB

    API_REP --> ENGINE
    API_VER --> ENGINE
    API_REP -->|"Simpan Foto"| ST
    API_REP -->|"Panggil Triase"| API_AI
    API_AI -->|"1. Utama"| GEM1
    API_AI -.->|"2. Jika Limit/Timeout"| GEM2
    API_AI -.->|"3. Cadangan Scoring"| GROQ
    GEM1 -->|"K, B, Confidence, Detections (box/point), Checklist"| API_AI
    API_REP --> PG
    API_VER --> PG
    API_PUB --> PG
```

### 6.2 Diagram Urutan Alur End-to-End (Pelaporan → Triase & Pointing AI → Verifikasi → Publik)

```mermaid
sequenceDiagram
    actor KS as Kepala Sekolah
    participant FE as Web App (Mobile Browser)
    participant API as Next.js API (Vercel)
    participant ST as Supabase Storage
    participant AI as Gemini 3.8 Flash / 3.5 Flash-Lite
    participant DB as Supabase PostgreSQL
    actor ADM as Verifikator Dinas
    actor PUB as Publik

    KS->>FE: Pilih SD, kategori, deskripsi, foto
    FE->>FE: Kompresi foto (<300KB) & ambil GPS (navigator.geolocation)
    FE->>API: POST /api/reports (multipart/form-data)
    API->>DB: Ambil koordinat NPSN sekolah & bobot aktif
    API->>API: Hitung jarak Haversine (<=500m terverifikasi / >500m flag wajib survei)
    API->>ST: Upload foto terkompresi
    ST-->>API: photo_url
    API->>AI: Kirim foto + kategori + rubrik PUPR (Structured JSON + Spatial 0-1000)
    alt Primary (Gemini 3.8 Flash) Sukses
        AI-->>API: JSON (K, B, confidence, damage_detections [box_2d, point_2d, severity_point], checklist)
    else Fallback #1 (Gemini 3.5 Flash-Lite) / #2 (Groq) / Manual
        API->>API: Retry otomatis ke fallback model atau ai_status = fallback_manual
    end
    API->>API: Hitung skor awal & cek confidence < 0.70
    API->>DB: Simpan reports + ai_detections_json + status_history (Terkirim)
    API-->>FE: Konfirmasi laporan + overlay titik/kotak kerusakan pada foto

    ADM->>API: PATCH /api/reports/:id/verify (konfirmasi/override K, B, checklist)
    API->>API: Hitung ulang Skor Prioritas, Safety Fast-Track (B=5), AI-Officer Agreement
    API->>DB: Update reports + tambah status_history (Terverifikasi)
    API-->>ADM: Antrean peringkat & KPI terbarui

    PUB->>API: GET /api/public/reports (hanya kolom non-PII)
    API->>DB: Query urutan (Fast-Track DESC, Skor DESC)
    API-->>PUB: Daftar peringkat + Kartu Penjelasan + Linimasa 5 Status
```

---

## 7. Desain Basis Data Relasional (PostgreSQL / Supabase)

### 7.1 Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    schools ||--o{ reports : "memiliki"
    reports ||--o{ report_status_history : "mencatat"

    schools {
        uuid id PK
        varchar npsn UK
        varchar name
        varchar district
        varchar regency
        double latitude
        double longitude
        int student_count
        varchar student_count_source
        timestamptz updated_at
    }

    priority_weights {
        int id PK
        numeric w_damage
        numeric w_safety
        numeric w_students
        numeric w_waiting
        varchar updated_by
        timestamptz updated_at
    }

    reports {
        uuid id PK
        varchar report_code UK
        uuid school_id FK
        varchar category
        varchar damage_scope
        text description
        int affected_students
        int existing_wait_months
        text photo_url
        int photo_size_kb
        double reported_lat
        double reported_lng
        int distance_from_school_m
        boolean location_verified
        boolean needs_field_verification
        varchar ai_status
        varchar ai_model_used
        varchar ai_severity
        smallint ai_recommended_k
        smallint ai_recommended_b
        numeric ai_confidence
        text ai_hazard_summary
        jsonb ai_detections_json
        jsonb ai_checklist_json
        boolean ai_needs_manual_review
        boolean ai_privacy_flag
        smallint final_k
        smallint final_b
        smallint score_d
        smallint score_t
        numeric priority_score
        boolean is_safety_fast_track
        boolean ai_officer_agreed
        jsonb checklist_progress_json
        text officer_notes
        varchar status
        timestamptz created_at
        timestamptz verified_at
        timestamptz updated_at
    }

    report_status_history {
        uuid id PK
        uuid report_id FK
        varchar from_status
        varchar to_status
        varchar changed_by_role
        text note
        timestamptz created_at
    }
```

### 7.2 Aturan Skema & Integritas Data Penting
- `priority_weights` menggunakan 1 baris aktif (`id = 1`) dengan constraint `CHECK (ROUND(w_damage + w_safety + w_students + w_waiting, 2) = 1.00)`.
- `reports.category` dibatasi `CHECK (category IN ('atap', 'sanitasi', 'kelistrikan'))`.
- `reports.damage_scope` dibatasi `CHECK (damage_scope IN ('ruang_tertentu', 'fasilitas_bersama', 'seluruh_sekolah'))`, dan validasi server menjamin `1 <= reports.affected_students <= schools.student_count`.
- `reports.status` dibatasi `CHECK (status IN ('submitted', 'verified', 'budgeted', 'in_progress', 'completed'))`.
- `effective_k = COALESCE(final_k, ai_recommended_k, 1)` dan `effective_b = COALESCE(final_b, ai_recommended_b, 1)` dipakai untuk menghitung `priority_score`, sedangkan **`is_safety_fast_track` bernilai `true` secara resmi saat `final_b = 5`** (terkonfirmasi petugas).
- Nilai `total_waiting_months` dihitung dari `existing_wait_months + bulan_sejak(created_at)` sehingga data historis pilot (mis. menunggu 14 bulan) dan laporan baru terukur akurat pada rubrik `T`.

---

## 8. Kontrak API & Skema AI Gemini 3.8 Flash / 3.5 Flash-Lite

### 8.1 Daftar Endpoint REST API (Next.js Route Handlers)

| Method | Endpoint | Peran | Fungsi Utama |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/schools` | Semua | Daftar 6–8 SD negeri percontohan beserta koordinat & jumlah siswa. |
| `PATCH` | `/api/schools/[id]` | Kepala Sekolah / Admin | Penyesuaian manual `student_count` (jika data Dapodik belum tersedia). |
| `GET` | `/api/reports` | Admin / Kepala Sekolah | Daftar seluruh laporan terurut dinamis + filter kategori/status/flag. |
| `POST` | `/api/reports` | Kepala Sekolah | Terima laporan + foto terkompresi, validasi GPS Haversine, unggah ke Storage, panggil AI Router (`gemini-3.8-flash` → fallback `gemini-3.5-flash-lite`), simpan DB + koordinat deteksi + status `submitted`. |
| `GET` | `/api/reports/[id]` | Semua | Detail laporan lengkap + `ai_detections_json` + `status_history` (mode publik otomatis menyensor kolom sensitif). |
| `POST` | `/api/reports/[id]/retriage` | Admin | Ulangi pemanggilan AI apabila sebelumnya terkena fallback manual. |
| `PATCH` | `/api/reports/[id]/verify` | Admin / Verifikator | Konfirmasi/override `final_k` (1–5), `final_b` (1–5), progres checklist, catatan petugas, set status `verified`, hitung ulang skor & `ai_officer_agreed`. |
| `PATCH` | `/api/reports/[id]/status` | Admin | Transisi status (`budgeted` / `in_progress` / `completed`) + simpan timestamp ke `report_status_history`. |
| `GET` / `PUT` | `/api/weights` | Admin (GET: Semua) | Baca/ubah bobot `(w₁, w₂, w₃, w₄)` (validasi total = `1.00`) + kalkulasi ulang `priority_score` seluruh laporan aktif. |
| `GET` | `/api/public/reports` | Publik | Endpoint ramah privasi: hanya data fasilitas, jumlah siswa agregat, breakdown skor, kartu penjelasan, dan linimasa 5 status. |
| `GET` | `/api/kpi` | Admin | Agregasi 3 KPI: Verification Lead Time, AI–Officer Agreement Rate, Report Completeness Rate. |

### 8.2 Spesifikasi Structured JSON Output (`gemini-3.8-flash` & `gemini-3.5-flash-lite`)
Gunakan SDK resmi `@google/genai` dengan `responseMimeType: "application/json"` dan skema ketat berikut (menghasilkan **poin skor keseluruhan + penandaan titik/kotak kerusakan** dalam 1 panggilan API):

```json
{
  "type": "OBJECT",
  "properties": {
    "severity_label": {
      "type": "STRING",
      "enum": ["Ringan", "Sedang", "Berat"]
    },
    "recommended_k": {
      "type": "INTEGER",
      "enum": [1, 3, 5]
    },
    "recommended_b": {
      "type": "INTEGER",
      "minimum": 1,
      "maximum": 5
    },
    "confidence_score": {
      "type": "NUMBER",
      "minimum": 0,
      "maximum": 1
    },
    "hazard_summary": {
      "type": "STRING",
      "description": "Ringkasan bahaya visual dalam 1-2 kalimat Bahasa Indonesia lugas."
    },
    "damage_detections": {
      "type": "ARRAY",
      "minItems": 0,
      "maxItems": 5,
      "description": "Daftar titik/area kerusakan yang terlihat pada foto (mis. retak tembok, atap lapuk, kabel terbuka).",
      "items": {
        "type": "OBJECT",
        "properties": {
          "label": {
            "type": "STRING",
            "description": "Nama cacat visual singkat dalam Bahasa Indonesia."
          },
          "box_2d": {
            "type": "ARRAY",
            "minItems": 4,
            "maxItems": 4,
            "items": { "type": "INTEGER", "minimum": 0, "maximum": 1000 },
            "description": "Koordinat bounding box [ymin, xmin, ymax, xmax] skala 0-1000."
          },
          "point_2d": {
            "type": "ARRAY",
            "minItems": 2,
            "maxItems": 2,
            "items": { "type": "INTEGER", "minimum": 0, "maximum": 1000 },
            "description": "Koordinat titik pusat kerusakan [y, x] skala 0-1000 untuk pin penanda."
          },
          "severity_point": {
            "type": "INTEGER",
            "minimum": 1,
            "maximum": 5,
            "description": "Poin keparahan lokal titik kerusakan (1=ringan, 5=kritis)."
          },
          "hazard_note": {
            "type": "STRING",
            "description": "Penjelasan singkat 1 kalimat risiko pada titik ini."
          }
        },
        "required": ["label", "box_2d", "point_2d", "severity_point", "hazard_note"]
      }
    },
    "inspection_checklist": {
      "type": "ARRAY",
      "minItems": 2,
      "maxItems": 3,
      "items": { "type": "STRING" },
      "description": "2-3 butir daftar periksa inspeksi lapangan spesifik kondisi foto."
    },
    "contains_identifiable_person": {
      "type": "BOOLEAN",
      "description": "True jika terlihat wajah manusia/peserta didik yang dapat dikenali."
    }
  },
  "required": [
    "severity_label",
    "recommended_k",
    "recommended_b",
    "confidence_score",
    "hazard_summary",
    "damage_detections",
    "inspection_checklist",
    "contains_identifiable_person"
  ]
}
```

> **Konversi Koordinat ke UI Responsif (Tanpa Library Berat):**  
> Karena `box_2d = [ymin, xmin, ymax, xmax]` dan `point_2d = [y, x]` ter-normalisasi `0–1000`, komponen React cukup memetakan langsung ke CSS/SVG persentase di atas elemen `<img>`:
> - `top: ${ymin / 10}%`, `left: ${xmin / 10}%`, `height: ${(ymax - ymin) / 10}%`, `width: ${(xmax - xmin) / 10}%`
> - Pin penanda titik: `top: ${y / 10}%`, `left: ${x / 10}%` (ditambah tooltip label + `severity_point/5`).

---

## 9. Struktur Direktori Proyek (Next.js App Router)

```text
SCOPE/
├── src/
│   ├── app/
│   │   ├── layout.tsx                  # Shell utama + Header + 1-Click Role Switcher
│   │   ├── page.tsx                    # Redirect / Ringkasan Publik & Quick Switch
│   │   ├── lapor/page.tsx              # Portal Pelaporan Kepala Sekolah (Mobile-First)
│   │   ├── dinas/page.tsx              # Dasbor Admin Dinas, Panel Bobot, KPI & Verifikasi
│   │   ├── publik/page.tsx             # Tampilan Transparansi Publik + Linimasa 5 Status
│   │   └── api/
│   │       ├── schools/route.ts
│   │       ├── schools/[id]/route.ts
│   │       ├── reports/route.ts
│   │       ├── reports/[id]/route.ts
│   │       ├── reports/[id]/verify/route.ts
│   │       ├── reports/[id]/status/route.ts
│   │       ├── reports/[id]/retriage/route.ts
│   │       ├── weights/route.ts
│   │       ├── public/reports/route.ts
│   │       └── kpi/route.ts
│   ├── components/
│   │   ├── RoleSwitcher.tsx            # Pengalih peran 1 klik (Sekolah / Dinas / Publik)
│   │   ├── ReportForm.tsx              # Form + Kompresi Foto + Browser Geolocation
│   │   ├── DamageOverlayImage.tsx      # Overlay SVG Bounding Box & Pin Titik Kerusakan (0-1000)
│   │   ├── PriorityExplainCard.tsx     # Kartu Penjelasan Otomatis + Lencana Darurat
│   │   ├── WeightConfigPanel.tsx       # Pengaturan Bobot Real-Time (Total = 100%)
│   │   ├── VerificationDrawer.tsx      # Modal Inspeksi Checklist + Overlay Foto + Override K & B
│   │   ├── StatusTimeline.tsx          # Linimasa 5 Status dengan Timestamp
│   │   └── KpiCards.tsx                # 3 Kartu KPI Evaluasi Pilot
│   └── lib/
│       ├── supabase.ts                 # Client server-side & storage helper
│       ├── ai-triage.ts                # Router AI (@google/genai 3.8-flash → 3.5-flash-lite → opsional Groq)
│       ├── scoring.ts                  # Pure functions: Rubrik D/T, Skor, Fast-Track, Explainability
│       ├── geo.ts                      # Kalkulasi Haversine & ambang jarak 500m
│       └── validators.ts               # Skema Zod bersama (FE & API)
├── supabase/
│   ├── migrations/001_init_schema.sql  # DDL tabel, constraint, indeks
│   └── seed.sql                        # 6-8 profil SD Negeri nyata + contoh laporan awal
├── .env.example                        # Daftar env var tanpa rahasia
└── PRD.md
```

---

## 10. Peta Jalan Implementasi (Selaras Ketentuan STACK 2026)

### Fase 1 — Persiapan Pra-Final (Fondasi, Seeding & CRUD Inti)
- [ ] Inisialisasi proyek Next.js (TypeScript + Tailwind + shadcn/ui) dan hubungkan deploy otomatis ke **Vercel Hobby**.
- [ ] Buat proyek **Supabase Free**, jalankan migrasi SQL (`schools`, `priority_weights`, `reports`, `report_status_history`), dan buat bucket storage `report-photos`.
- [ ] **Seeding Data Nyata:** Isi `seed.sql` dengan **6–8 profil SD negeri nyata** dari 1 kabupaten percontohan (Cianjur atau Pandeglang via `referensi.data.kemdikbud.go.id`: NPSN, koordinat, jumlah siswa) + 4–6 laporan awal dengan variasi lama tunggu (`T`) dan status agar dasbor langsung hidup.
- [ ] Bangun `lib/scoring.ts` & `lib/geo.ts` lengkap dengan unit test rumus (termasuk verifikasi kasus contoh proposal: `K=5, B=5, D=4, T=4 → Skor 4,70/5,00`).
- [ ] Bangun **1-Click Role Switcher**, **Portal Pelaporan Kepala Sekolah** (kompresi foto client + Geolocation Haversine + penyesuaian manual siswa), serta CRUD backend dan pencatatan transisi status berstempel waktu (`Terkirim → Terverifikasi → Dalam Perbaikan`).

### Fase 2 — Hari Final (*Final Day Build Session* — AI Pointing, Bobot Dinamis & E2E)
- [ ] Integrasi langsung router inferensi multimodal **Google Gemini 3.8 Flash** (utama) + fallback **Gemini 3.5 Flash-Lite** (`@google/genai`) dengan *Structured JSON Output*, deteksi koordinat kerusakan (`box_2d` + `point_2d` + `severity_point`), guardrail `confidence < 0.70`, guardrail privasi, dan fallback manual.
- [ ] Implementasi komponen **`DamageOverlayImage.tsx`** untuk merender kotak & pin titik kerusakan berkode warna di atas foto laporan.
- [ ] Implementasi **Panel Konfigurasi Bobot Prioritas** di Dasbor Dinas dengan pembaruan peringkat real-time.
- [ ] Implementasi **Kartu Penjelasan Peringkat Otomatis**, lencana **Darurat Keselamatan** (`B = 5`), **Linimasa 5 Status Publik**, dan **Kartu KPI** (Verification Lead Time, AI–Officer Agreement Rate, Report Completeness Rate).
- [ ] Uji menyeluruh (*end-to-end*) di HP seluler sungguhan via URL HTTPS Vercel: unggah foto lapangan → triase AI → verifikasi/override petugas → perubahan urutan real-time di tampilan publik.

### Fase 3 — Pasca-Kompetisi (Kesiapan Pilot Dinas Pendidikan)
- [ ] Aktifkan autentikasi peran resmi via **Supabase Auth** (menggantikan *1-Click Role Switcher*).
- [ ] Dukungan PWA offline draft (*IndexedDB*) untuk sekolah tanpa sinyal sama sekali agar laporan otomatis tersinkronisasi saat sinyal kembali.
- [ ] Ekspor laporan prioritas berperingkat ke format CSV/PDF siap lampiran usulan **DAK Fisik / Dapodik**.

---

## 11. Checklist Environment Variables & Deployment Cepat

### Variabel Lingkungan (`.env.local` & Vercel Project Settings)
```env
# Server-side only (JANGAN gunakan prefix NEXT_PUBLIC_)
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>

# Google AI Studio Free Tier (Rp 0, tanpa kartu kredit)
GEMINI_API_KEY=<google-ai-studio-api-key>
GEMINI_PRIMARY_MODEL=gemini-3.8-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite

# Opsional: Fallback lintas penyedia gratis tanpa kartu kredit (scoring & checklist)
GROQ_API_KEY=<groq-api-key-optional>
GROQ_VISION_MODEL=meta-llama/llama-4-scout-17b-16e-instruct

# Opsional jika pakai Supabase client di browser
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```

### Catatan Jalur Alternatif Deploy ke Firebase Hosting (Opsi B — Rp 0 Tanpa Kartu Kredit)
Apabila tim memilih deploy di **Firebase Hosting (`*.web.app`)** dibanding Vercel:
1. Gunakan **Vite + React + TypeScript + Tailwind** untuk frontend, lalu deploy folder `dist/` via `firebase deploy --only hosting` (berjalan di **Spark Plan Rp 0 tanpa kartu kredit**).
2. Pindahkan seluruh endpoint server (`/reports`, `/ai/triage`, `/verify`, `/weights`) ke **Supabase Edge Functions** (gratis 500.000 pemanggilan/bulan tanpa kartu kredit) agar `GEMINI_API_KEY` tetap aman di sisi server tanpa perlu upgrade Firebase ke Blaze Plan.
