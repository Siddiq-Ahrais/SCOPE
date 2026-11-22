# Product Requirements Document (PRD) & Rencana Tech Stack — SCOPE

> **SCOPE: School Condition Observation and Prioritization Engine**  
> **Tim:** H50C7NOV (Ahmad Raisul Siddiq, Theodore Christiano Devinto Murti, M. Dio Agustian)  
> **Kompetisi:** STACK 2026 (GDG ITB) — Kasus 2: Penguatan Komunitas dan Layanan Sehari-hari  
> **Versi Dokumen:** v2.0 (Revisi Aktual Pra-Koding: Multi-Foto 5 Shot, Privasi 3 Lapis, Anti-Kecurangan, Verifikasi Berjenjang 3T & Audit Tata Kelola)  
> **Target Biaya Infrastruktur:** **Rp 0 / $0 per bulan** (Free Tier, tanpa kartu kredit)  
> **Target Deployment:** **Vercel** (Rekomendasi Utama) atau **Firebase Hosting** (Alternatif Hybrid)

---

## 1. Ringkasan Eksekutif & Tujuan Produk

### 1.1 Konteks Masalah
Pelaporan kerusakan sarana dan prasarana (sarpras) SD negeri di Indonesia masih bergantung pada surat fisik/spreadsheet ad-hoc di luar siklus sinkronisasi semesteran Dapodik. Data BPS (2025) menunjukkan **10,81% ruang kelas SD mengalami rusak berat** dan hanya **39,68% berkondisi baik**, sementara kebutuhan revitalisasi nasional (~190.000 sekolah hingga 2028) jauh melampaui kuota tahunan (71.744 sekolah pada 2026; rata-rata daerah seperti Cianjur ~100–200 ruang kelas/tahun).

### 1.2 Posisi Strategis Produk
SCOPE dibangun sebagai **sistem pelengkap (*complementary layer*) tingkat kabupaten/kota** bagi Dapodik—**bukan pengganti Dapodik**—untuk menutup tiga celah operasional:
1. **Respons *On-Demand* di Luar Cut-Off Semesteran:** Pelaporan kerusakan mendadak kapan saja melalui peramban seluler + jalur cepat keselamatan (*Safety Fast-Track*) serta mekanisme **Verifikasi Berjenjang 2 Lapis** untuk sekolah daerah 3T.
2. **Triase Visual Awal & Penandaan Titik Kerusakan Berbantuan AI (*Decision Support Only*):** Membantu pelapor dan verifikator melalui analisis **multi-foto (hingga 5 foto)** dalam 1 panggilan AI, penandaan titik/kotak area kerusakan (*visual pointing & bounding box* per indeks foto), indikasi awal keparahan visual yang dipetakan ke kosakata **Permen PUPR No. 22/PRT/M/2018**, serta 2–3 daftar periksa inspeksi lapangan.
3. **Transparansi Peringkat & *Social Auditing* Publik:** Rubrik prioritas terbuka skala 1,00–5,00, foto kerusakan terbuka untuk kontrol sosial masyarakat (dengan 3 lapis kendali privasi wajah), kartu penjelasan bahasa lugas, dan pelacakan publik 5 status.

### 1.3 Catatan Migrasi Model AI terhadap Proposal Semifinal
> **Catatan Penyelarasan Proposal:** Proposal Semifinal STACK 2026 masih mencantumkan `gemini-2.5-flash`. Karena Google memberlakukan **deprekasi dan pengalihan otomatis (*rerouting*) `gemini-2.5-flash` mulai 1 Desember 2026** (serta pembatasan `gemini-2.5-flash-lite` untuk proyek baru), implementasi SCOPE dimigrasikan ke keluarga **Gemini 3.x** melalui konfigurasi terpusat berbasis *environment variable* (`GEMINI_PRIMARY_MODEL` & `GEMINI_FALLBACK_MODEL`). Sebelum penulisan kode integrasi AI di Fase 2, tim **wajib memverifikasi ID model aktif yang stabil di akun Google AI Studio tim** agar 100% seragam antara PRD, kode, dan presentasi Hari Final.

### 1.4 Batasan Ruang Lingkup Versi 1 (*In-Scope* vs. *Out-of-Scope*)

| Kategori | Cakupan V1 (Hackathon & Pilot 1 Kabupaten/Kota) | Di Luar Cakupan V1 (Fase Pasca-Kompetisi) |
| :--- | :--- | :--- |
| **Wilayah & Jenjang** | 1 kabupaten/kota percontohan (ilustrasi: Cianjur/Pandeglang), khusus **SD Negeri** (seed 6–8 profil SD nyata dari `referensi.data.kemdikbud.go.id`, termasuk 1–2 sekolah bertanda `is_remote_3t = true`). | Skala nasional / SMP–SMA / sekolah swasta. |
| **Kategori Kerusakan** | 3 kategori kritis berdampak tinggi: **Atap**, **Sanitasi**, **Instalasi Kelistrikan**. | Mebelair, pagar, lapangan, pengecatan ringan. |
| **Bukti Visual** | **Multi-foto hingga 5 foto per laporan** (komposisi wajib: Foto #1 *wide shot* bangunan/papan nama sekolah + Foto #2–#5 detail kerusakan), tampil terbuka di publik dengan 3 lapis kendali privasi wajah. | Video panjang beresolusi tinggi / inspeksi drone 3D. |
| **Autentikasi & Peran** | **1-Click Role Switcher** (Kepala Sekolah, Admin Dinas/Verifikator, Publik) dalam 1 aplikasi web untuk kemudahan demonstrasi. | Integrasi SSO Dapodik / login akun resmi berbasis NIP/NPSN. |
| **Integrasi Dapodik** | Data referensi publik Kemendikdasmen + hak pemutakhiran manual `student_count` **khusus Admin Dinas**. | Sinkronisasi API dua arah langsung ke server Dapodik pusat. |
| **Siklus Status** | 5 status ditampilkan pada linimasa publik; **3 transisi inti interaktif** pada demo (`Terkirim → Terverifikasi → Dalam Perbaikan`), opsi transisi penuh (`Dianggarkan`, `Selesai` + foto pasca-perbaikan) tersedia bagi admin. | Modul e-Budgeting / pengadaan tender kontraktor daerah. |
| **AI Pipeline** | 1x panggilan multimodal (hingga 5 foto) via **Keluarga Gemini 3.x** (*Structured JSON Output* + *2D Visual Pointing/Bounding Box* berindeks foto) + fallback berjenjang. | Pelatihan/fine-tuning model *custom computer vision* (YOLO/Mask R-CNN) mandiri. |
| **Konektivitas 3T** | Unggah berbandwith rendah (`≤ 200 KB/foto`) + pelaporan dari luar radius 500 m tidak diblokir + **Verifikasi Berjenjang 2 Lapis (Korwil/Pengawas → Dinas)**. | Mode *offline-first* penuh (`IndexedDB` background sync — dijadwalkan Fase 3). |

### 1.5 Indikator Keberhasilan (KPI Produk & Teknis)
1. **Verification Lead Time:** Penurunan rata-rata selisih waktu dari status `Terkirim` hingga `Terverifikasi` (termasuk percepatan jalur 3T melalui Verifikasi Lapis 1 oleh Korwil/Pengawas setempat).
2. **AI–Officer Agreement Rate (Definisi Deterministik):** Persentase laporan terverifikasi di mana penilaian akhir petugas selaras dengan indikasi awal AI menggunakan aturan eksplisit **`|final_k - ai_recommended_k| <= 1`** (mengakomodasi AI yang mengeluarkan `1/3/5` sementara petugas dapat menetapkan skala antara `2` dan `4`).
3. **Report Completeness Rate:** Persentase laporan yang memenuhi seluruh kolom wajib, komposisi multi-foto valid (wide shot + detail), koordinat GPS terekam, dan lolos konfirmasi privasi.
4. **Target Performa Teknis (*Low-Bandwidth & Multi-Photo Ready*):**
   - Ukuran tiap foto hasil kompresi sisi klien **≤ 200 KB** (total 5 foto maksimal **~1,0 MB**, aman jauh di bawah batas payload API Vercel **4,5 MB**).
   - Waktu respons triase AI multimodal untuk **1–5 foto dalam 1 panggilan API** adalah **≤ 15 detik (p95)** dengan *graceful fallback* jika jaringan/kuota API terganggu.
   - Skor Lighthouse Mobile Performance **≥ 85** pada simulasi jaringan 3G lambat.

---

## 2. Profil Pengguna & Hak Akses

| Peran (*Role Switcher*) | Tujuan Utama | Aksi Utama & Batasan Hak Akses |
| :--- | :--- | :--- |
| **Kepala Sekolah** | Melaporkan kerusakan sarpras secara cepat dari sekolah tanpa surat fisik. | Pilih SD dari direktori, isi kategori/cakupan/klaim siswa terdampak & lama tunggu, unggah **maks. 5 foto** (wajib Foto #1 *wide shot* + detail), gunakan kuas blur wajah manual, konfirmasi dialog validitas & privasi, rekam GPS, pantau status laporan. **Tidak berhak mengubah `student_count` profil sekolah.** |
| **Admin Dinas & Verifikator Lapangan** *(termasuk delegasi Lapis 1 Korwil/Pengawas untuk 3T)* | Memilah antrean perbaikan secara objektif, memverifikasi lapangan/berjenjang, dan menjaga integritas data daerah. | Lihat antrean peringkat dinamis, kelola data profil sekolah (termasuk pemutakhiran manual `student_count` & koordinat NPSN), tinjau multi-foto + overlay titik AI + flag GPS/3T, centang checklist inspeksi, konfirmasi/koreksi (`override`) **`K`, `B`, `affected_students`, dan `existing_wait_months`**, ubah status (+ unggah foto pasca-perbaikan saat `Selesai`), konfigurasi bobot `w₁–w₄` dalam batas aman, pantau KPI. |
| **Masyarakat / Orang Tua (Publik)** | Memantau status perbaikan, transparansi peringkat, dan melakukan **kontrol sosial (*Social Auditing*)**. | Lihat **Antrean Prioritas Terverifikasi** (terpisah dari laporan mentah `Terkirim`), lihat foto kerusakan secara terbuka, baca kartu penjelasan peringkat, lacak linimasa 5 status berstempel waktu, serta pantau peta sebaran ringan. |

---

## 3. Spesifikasi Kebutuhan Fungsional (*Functional Requirements*)

### FR-01: Direktori Sekolah Percontohan, Penanda Wilayah 3T & Tata Kelola Profil
- **Deskripsi:** Sistem memuat 6–8 profil SD negeri nyata dari data referensi publik Kemendikdasmen (`referensi.data.kemdikbud.go.id`) berisi `npsn` (*bukan NISN*), `name`, `district`, `regency`, `latitude`, `longitude`, `student_count`, `student_count_source`, dan penanda wilayah **`is_remote_3t`** (`boolean`).
- **Ketentuan Akses & Anti-Manipulasi:**
  - Kepala sekolah hanya dapat **memilih (read-only)** sekolah dari direktori melalui pencarian nama atau NPSN.
  - **Pencabutan Hak Ubah `student_count` dari Kepala Sekolah:** Endpoint `PATCH /api/schools/[id]` dibatasi **hanya untuk peran Admin Dinas** agar pelapor tidak dapat menggelembungkan batas atas `affected_students` secara sepihak. Admin Dinas juga dapat mengoreksi koordinat sekolah apabila titik referensi Kemendikdasmen terbukti meleset di lapangan.
  - Di `seed.sql`, **1–2 sekolah** ditandai `is_remote_3t = true` untuk mendemonstrasikan **Jalur Verifikasi Berjenjang (3T)**.

### FR-02: Portal Pelaporan Multi-Foto, Privasi 3 Lapis & Anti-Kecurangan (Mobile-First)
- **Input Wajib:**
  1. Sekolah (`school_id` dari direktori).
  2. Kategori kerusakan: `atap` | `sanitasi` | `kelistrikan`.
  3. Deskripsi kondisi singkat (minimal 15 karakter).
  4. Cakupan area terdampak (`damage_scope`: `ruang_tertentu` | `fasilitas_bersama` | `seluruh_sekolah`) & **Klaim awal jumlah siswa terdampak langsung** (`affected_students`, validasi server `1 <= affected_students <= schools.student_count`).
     - *Guardrail Anti-Bias Ukuran Sekolah:* Form membedakan tegas **Total Siswa Sekolah** dengan **Siswa Terdampak Langsung** di area rusak (contoh: SD besar 400 siswa yang rusak 1 ruang kelas berisi 28 siswa diisi `28` → `D = 1`, bukan `400`). Nilai ini berstatus **klaim awal** yang dapat dikoreksi petugas saat verifikasi.
  5. **Klaim awal lama kerusakan berlangsung** (`existing_wait_months`, default `0`; berstatus klaim awal yang dapat dikoreksi verifikator agar tidak dimanipulasi menjadi `T = 5`).
  6. **Unggahan Multi-Foto (Minimal 2 foto untuk kepatuhan komposisi, Maksimal 5 foto per laporan; fallback minimal 1 jika darurat demo):**
     - **Foto #1 (`index: 0`, `shot_type: "wide_shot"` — Wajib):** Sudut lebar yang memperlihatkan bangunan/fasad atau papan nama sekolah sebagai bukti konteks lokasi fisik (mempersulit pemalsuan foto dari internet).
     - **Foto #2–#5 (`index: 1..4`, `shot_type: "damage_detail"` — Min. 1, Maks. 4):** Foto detail/close-up titik kerusakan dari berbagai sudut.
  7. Koordinat GPS dari peramban (`navigator.geolocation`).
- **Kompresi Citra Sisi Klien (*Client-Side Image Compression*):**
  - Setiap foto dikompresi di peramban (Canvas / `browser-image-compression`) menjadi resolusi maksimal **1280px** (sisi terpanjang), format WebP/JPEG kualitas ~0,70, target **≤ 200 KB per foto**.
  - Total 5 foto maksimal **~1,0 MB**, tetap ringan di jaringan daerah dan jauh di bawah limit payload API Vercel **4,5 MB**.
  - Antarmuka menampilkan penghematan ukuran total (mis. *"4 foto dikompresi: 14,2 MB → 680 KB"*).
- **Alur Privasi Foto 3 Lapis (Keterbukaan Penuh Tanpa Ekspos Wajah Siswa):**
  - Karena foto kerusakan ditampilkan **terbuka penuh** di Tampilan Transparansi Publik (*Social Auditing*), sistem menerapkan **3 Lapis Kendali Privasi**:
    1. **Lapis 1 — Alat Sensor Wajah Manual + Pra-Deteksi Klien (`PhotoPrivacyEditor.tsx`):**
       - Pelapor disediakan **kuas blur/sensor manual di atas `<canvas>`** untuk menutup wajah siswa/guru sebelum unggah.
       - *Sangat Disarankan (Opsi Paling Aman untuk Free Tier):* Jalankan deteksi wajah ringan **100% di browser klien** menggunakan **MediaPipe Face Detector JS** (`@mediapipe/tasks-vision`) sebelum tombol kirim diaktifkan, sehingga sistem otomatis memunculkan peringatan *"Terdeteksi wajah pada Foto #X — harap sensor dulu"* dan foto berwajah siswa **tidak pernah terkirim ke server AI eksternal**.
    2. **Lapis 2 — Pengecekan Otomatis AI saat Unggah (Reject-on-Detect):**
       - Saat `POST /api/reports` berjalan, AI mengevaluasi seluruh foto terhadap parameter `contains_identifiable_person` beserta `flagged_photo_indices`.
       - Jika masih ada wajah belum tersensor yang lolos, API **LANGSUNG MENOLAK permintaan (`HTTP 422 Unprocessable Entity`)** disertai alasan jelas dan nomor foto terkait—**foto ditolak sebelum pernah disimpan ke Supabase Storage maupun database publik**.
    3. **Lapis 3 — Dialog Konfirmasi Akhir Pelapor (*Final Attestation Modal*):**
       - Sebelum laporan dikirim, pelapor wajib mencentang dan mengonfirmasi dialog pernyataan bahwa: (a) seluruh data & foto merupakan kondisi aktual sekolah, dan (b) tidak ada wajah siswa/individu yang dapat dikenali (atau seluruhnya telah disensor). Timestamp persetujuan dicatat di `privacy_attested_at`.
- **Verifikasi Lokasi (Haversine *Soft Guardrail*) & Anti-Spam:**
  - **Kejujuran Teknis GPS:** Peramban web tidak dapat mendeteksi aplikasi *Fake GPS* secara absolut pada `navigator.geolocation`. Oleh karena itu, pencocokan jarak Haversine terhadap koordinat NPSN diposisikan sebagai ***soft guardrail*** yang diperkuat oleh aturan Foto #1 *wide shot* dan *Social Auditing* publik:
    - **Jarak ≤ 500 meter:** `location_verified = true` (lencana hijau: *Lokasi dalam Radius Sekolah*).
    - **Jarak > 500 meter atau GPS tidak tersedia:** Laporan **tetap diizinkan terkirim** (mengakomodasi sekolah 3T tanpa sinyal yang harus berpindah mencari jaringan serta potensi deviasi koordinat NPSN), namun otomatis menandai `needs_field_verification = true` dengan label netral **`Di Luar Radius 500 m — Perlu Konfirmasi Lapangan/Korwil`** beserta selisih jarak.
  - **Pencegahan Spam / "Gacha" Skor AI:** Pada `POST /api/reports`, backend memeriksa apakah `school_id` yang sama masih memiliki laporan aktif berstatus `submitted` atau `verified` pada `category` yang sama. Jika ada, permintaan **ditolak (`HTTP 409 Conflict`)** dengan pesan informatif bahwa laporan sebelumnya pada kategori tersebut masih dalam proses penanganan.

### FR-03: Pipeline Triase AI Multimodal (Multi-Foto), Penandaan Titik & Batas Tegas AI vs. Kode
- **Prinsip Pemisahan Tegas (AI *Hanya* Membaca Foto, Kode Melakukan Seluruh Kalkulasi):**
  - AI **dibatasi secara ketat** hanya untuk menganalisis bukti visual dari 1–5 foto yang diunggah.
  - AI **TIDAK PERNAH** menghitung skor prioritas, bobot, `D`, `T`, urutan peringkat, *Safety Fast-Track*, jarak GPS, maupun KPI. Seluruh perhitungan matematis dieksekusi **100% secara deterministik oleh kode (`lib/scoring.ts` & `lib/geo.ts`)**.
- **Pelurusan Klaim Permen PUPR No. 22/PRT/M/2018 & Keterbatasan Foto 2D:**
  - AI **tidak diklaim mampu menghitung persentase kerusakan bangunan secara eksak** dari foto 2D (foto 2D tidak dapat mendeteksi kerusakan struktural tersembunyi seperti pelapukan bagian dalam atau korosi tulangan).
  - Fungsi resmi AI adalah **"memberikan indikasi awal tingkat keparahan visual yang dipetakan ke kategori Ringan / Sedang / Berat mengacu bahasa Permen PUPR No. 22/PRT/M/2018"** agar selaras dengan kosakata formulir Dapodik, sedangkan penilaian teknis struktur sepenuhnya menjadi wewenang petugas lapangan.

| Proses / Kalkulasi | Dikerjakan Oleh | Keterangan |
| :--- | :---: | :--- |
| Pengecekan privasi wajah (*reject-on-detect*), deteksi titik/kotak kerusakan berindeks foto (`photo_index`, `box_2d`, `point_2d`, `severity_point`) | **AI (Vision — 1x call untuk 1–5 foto)** | Hanya observasi visual dari foto input. |
| Indikasi awal visual `recommended_k` (1/3/5), `recommended_b` (1–5), `confidence_score`, `hazard_summary`, `inspection_checklist` (2–3 butir) | **AI (Vision)** | Hanya rekomendasi awal (*decision support*), wajib dikonfirmasi/di-override petugas. |
| Validasi anti-spam laporan aktif (`409 Conflict`) & batas `affected_students <= student_count` | **Kode + SQL** | 100% deterministik. |
| Pemetaan `D` (dari `affected_students`) & `T` (dari `total_waiting_months`) | **Kode (`lib/scoring.ts`)** | 100% deterministik, bebas halusinasi LLM. |
| Rumus `Skor Prioritas = w₁K + w₂B + w₃D + w₄T` & guardrails bobot (`w₁+w₂ ≥ 0,60`, `∑w = 1,00`) | **Kode (`lib/scoring.ts`)** | 100% deterministik, real-time saat bobot diubah. |
| Penentuan **Safety Fast-Track (`B = 5`)**, sub-ranking Fast-Track, pemisahan antrean `verified` vs `submitted` | **Kode (`lib/scoring.ts`)** | 100% deterministik & auditable. |
| Generasi teks **Kartu Penjelasan Peringkat** (*Rank Explainability*) | **Kode (`lib/scoring.ts`)** | Template deterministik Bahasa Indonesia (Rp 0). |
| Validasi jarak GPS Haversine (`≤ 500 m`) | **Kode (`lib/geo.ts`)** | 100% matematis (*soft guardrail*). |
| Perhitungan 3 KPI termasuk `ai_officer_agreed = (\|final_k - ai_recommended_k\| <= 1)` | **Kode + SQL** | 100% deterministik. |

- **Strategi Model Berjenjang (Seragam via Env Var — Rp 0 Tanpa Kartu Kredit):**
  1. **Model Utama (`GEMINI_PRIMARY_MODEL`):** Default rekomendasi **`gemini-3.8-flash`** *(wajib diverifikasi ketersediaannya di akun Google AI Studio tim sebelum koding; apabila tim memilih satu model seragam tercepat, set `GEMINI_PRIMARY_MODEL=gemini-3.5-flash-lite`)*. Dipanggil **1 kali saja** dengan seluruh array 1–5 foto untuk hemat kuota RPM/RPD dan konsistensi analisis lintas sudut.
  2. **Model Fallback #1 (`GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite`):** Pengganti resmi `gemini-2.5-flash` pasca-1 Desember 2026 dengan latensi rendah dan throughput tinggi di Free Tier; aktif otomatis jika primary terkena limit/timeout.
  3. **Model Fallback #2 Lintas Penyedia (Opsional — Rp 0 Tanpa CC):** **Groq Free Tier (`meta-llama/llama-4-scout-17b-16e-instruct`)** khusus cadangan scoring & checklist jika Google AI Studio terkena limit harian.
  4. **Fallback #3 (Zero-Failure Mode):** Bila seluruh API AI gagal, laporan tetap dapat disimpan (jika sudah lolos pra-deteksi privasi klien + dialog konfirmasi) dengan `ai_status = "fallback_manual"`.
- **Render Overlay Visual Multi-Foto (`DamageOverlayImage.tsx` — Pure SVG/CSS):**
  - Setiap temuan pada `damage_detections` menyertakan **`photo_index` (`0`–`4`)**, sehingga saat pengguna menggeser galeri/thumbnail Foto #1 s.d. #5, komponen hanya menggambar kotak `box_2d` dan pin bernomor `point_2d` milik `photo_index` aktif tersebut.
- **Pengamanan Risiko AI:**
  - **Low-Confidence Guardrail:** Jika `confidence_score < 0.70` → otomatis tandai `ai_needs_manual_review = true` (**`Perlu Peninjauan Manual`**).
  - **Strict Caching:** Hasil AI (`ai_detections_json`, `ai_checklist_json`, `ai_model_used`) disimpan permanen di PostgreSQL; tidak pernah memanggil AI ulang saat halaman dibaca.

### FR-04: Mesin Pemeringkatan Prioritas (Weighted Rubric 1–5, Guardrail Bobot & Pemisahan Status)
- **Rumus Dasar:**
  $$\text{Skor Prioritas} = (w_1 \times K) + (w_2 \times B) + (w_3 \times D) + (w_4 \times T)$$
  dengan syarat $w_1 + w_2 + w_3 + w_4 = 1{,}00$ dan $K, B, D, T \in \{1, 2, 3, 4, 5\}$. Hasil dibulatkan 2 angka di belakang koma (`1,00` – `5,00`).
- **Bobot Default & Batas Pengaman Tata Kelola (*Weight Guardrails*):**
  - Default: $w_1 (K) = 0{,}35$, $w_2 (B) = 0{,}35$, $w_3 (D) = 0{,}15$, $w_4 (T) = 0{,}15$.
  - **Batas Minimum/Maksimum Wajib di Kode & DB** (agar guardrail anti-bias ukuran sekolah tidak bisa dibatalkan oleh konfigurasi bobot ekstrem):
    - `w_damage (K) >= 0.25` dan `w_safety (B) >= 0.25`, dengan **`w_damage + w_safety >= 0.60`** (kondisi fisik & keselamatan selalu menguasai minimal 60%).
    - `0.05 <= w_students (D) <= 0.25`.
    - `0.05 <= w_waiting (T) <= 0.25`.
    - Total wajib `ROUND(w_damage + w_safety + w_students + w_waiting, 2) = 1.00`.
- **Pemetaan Rubrik Skala 1–5:**

| Parameter | Skala 1 | Skala 2 | Skala 3 | Skala 4 | Skala 5 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **K: Tingkat Kerusakan** *(Bahasa Permen PUPR 22/2018)* | Ringan (≤ 30%) | Ringan–Sedang *(override petugas)* | Sedang (> 30–45%) | Sedang–Berat *(override petugas)* | Berat (> 45%) |
| **B: Risiko Keselamatan** | Mengganggu kenyamanan, tanpa bahaya cedera | Ganggu KBM saat hujan/lembap | Ganggu kesehatan/fungsi dasar (mis. sanitasi macet) | Risiko tinggi kecelakaan dalam waktu dekat | **Kritis mengancam jiwa** (nyaris roboh / kabel terbuka dekat air) |
| **D: Dampak Siswa** *(otomatis dari siswa terdampak langsung)* | `< 30` siswa | `30–60` siswa | `61–100` siswa | `101–150` siswa | `> 150` siswa |
| **T: Lama Tunggu** *(otomatis dari bulan tunggu terverifikasi)* | `< 3` bulan | `3–6` bulan | `7–12` bulan | `13–24` bulan | `> 24` bulan |

- **Pemisahan Tegas Peringkat Resmi (`Verified`) vs. Antrean Awal (`Submitted`):**
  - **Peringkat Resmi Publik** hanya mencakup laporan yang telah melewati verifikasi petugas (`status IN ('verified', 'budgeted', 'in_progress', 'completed')`) menggunakan nilai sah **`final_k`** dan **`final_b`**.
  - Laporan berstatus `submitted` **tidak dicampur** ke dalam urutan peringkat resmi publik (ditampilkan di tab terpisah *"Laporan Masuk — Menunggu Verifikasi"* tanpa nomor peringkat).
  - Penggunaan `COALESCE(final_k, ai_recommended_k)` hanya berlaku pada **Antrean Triage Internal Dasbor Dinas** untuk membantu petugas memprioritaskan laporan mana yang harus disurvei/diverifikasi lebih dulu.
- **Aturan *Safety Fast-Track (`B = 5`)* & Penanganan Penumpukan Antrean Darurat:**
  - Laporan terverifikasi dengan **`final_b = 5`** menyandang lencana **`Darurat Keselamatan`** (`is_safety_fast_track = true`) dan menempati kelompok teratas di atas seluruh laporan `B ≤ 4`.
  - **Penanganan Penumpukan Fast-Track:** Apabila banyak sekolah masuk `B = 5` secara bersamaan, urutan **di dalam** kelompok `Darurat Keselamatan` tidak bersifat acak/FIFO, melainkan diurutkan otomatis berdasarkan **`priority_score DESC` → `final_k DESC` → `affected_students DESC` → `total_waiting_months DESC` → `created_at ASC`**.
  - Laporan `submitted` yang diprediksi AI bernilai `B = 5` hanya mendapat label internal **`Dugaan Darurat — Prioritas Survei`** di Dasbor Dinas.
- **Kartu Penjelasan Peringkat (*Rank Explainability*):**
  - Template deterministik (Rp 0): *“Peringkat #1 (Skor 4,70/5,00 — Darurat Keselamatan): Kerusakan atap berat dengan risiko roboh langsung, berdampak pada 120 siswa, telah menunggu 14 bulan.”*
- **Pembuktian Anti-Bias Ukuran Sekolah:**
  1. Dengan bobot minimal `K + B ≥ 60%` (default 70%) dan `D ≤ 25%` (default 15%), kontribusi maksimal `D = 5` pada default hanyalah `0,75` poin.
  2. SD besar rusak ringan & aman (`K=1, B=1, D=5, T=1`) hanya memperoleh **`1,60/5,00`** (maksimal **`2,20/5,00`** walau `T=5`), tetap kalah jauh dibanding SD kecil terpencil (`<30` siswa, `D=1, T=1`) yang rusak berat & rawan celaka (`K=5, B=4` → **`3,45/5,00`**) apalagi darurat kritis (`K=5, B=5` → **`3,80/5,00` + Fast-Track #1**).

### FR-05: Dasbor Admin Dinas, Verifikasi Berjenjang 3T & Audit Tata Kelola
- **Antrean Berperingkat Dinamis & Filter Khusus:** Filter kategori, status, `Darurat Keselamatan`, `Perlu Peninjauan Manual`, `Di Luar Radius 500 m`, dan **`Jalur Verifikasi Berjenjang (3T)`** (`schools.is_remote_3t = true`).
- **Alur Verifikasi Berjenjang 2 Lapis untuk Daerah 3T (Tanpa "Tim Khusus" Baru):**
  - Menghindari usulan pembentukan tim kabupaten baru yang membebani anggaran terbatas daerah:
    - **Lapis 1 (Verifikasi Awal Lokal → `Terverifikasi`):** Untuk sekolah `is_remote_3t = true`, verifikasi tahap awal didelegasikan kepada aparatur jejaring lokal yang sudah ada (**Koordinator Wilayah / Korwil kecamatan atau pengawas sekolah setempat**) melalui pemeriksaan bukti multi-foto/video tambahan agar *Verification Lead Time* tetap cepat. Status dicatat dengan `verification_tier = "korwil_3t"`.
    - **Lapis 2 (Survei Teknis Kabupaten → `Dianggarkan`):** Tim teknis Dinas kabupaten cukup turun **satu kali** ketika laporan sudah masuk kandidat alokasi anggaran (`budgeted`) untuk validasi RAB & pemeriksaan struktur mendalam.
  - Untuk sekolah non-3T (`is_remote_3t = false`), verifikasi langsung dijalankan verifikator Dinas (`verification_tier = "dinas_kabupaten"`).
- **Panel Verifikasi Human-in-the-Loop & Mitigasi *Anchoring Bias*:**
  - Menampilkan galeri 1–5 foto (Foto #1 *wide shot* + detail dengan toggle overlay titik/kotak AI `DamageOverlayImage`), jarak GPS vs NPSN, penanda 3T, dan 2–3 checklist inspeksi interaktif.
  - **Mitigasi *Anchoring Bias*:** Petugas memeriksa foto & checklist terlebih dahulu; nilai `final_k` (1–5) dan `final_b` (1–5) **tidak disimpan otomatis tanpa aksi sadar**—petugas wajib memilih/mengonfirmasi `final_k`, `final_b`, serta berwenang **mengoreksi klaim `affected_students` dan `existing_wait_months`** sebelum menekan tombol *"Simpan Verifikasi"*.
  - Sistem otomatis mencatat `ai_officer_agreed = (Math.abs(final_k - ai_recommended_k) <= 1)`.
- **Panel Konfigurasi Bobot & Audit Histori:**
  - Slider/input `w₁–w₄` dengan penegakan *weight guardrails* (`K+B ≥ 60%`, `D ≤ 25%`, `T ≤ 25%`, total `100%`) + kolom opsional `alasan_perubahan`.
  - Setiap penyimpanan bobot baru mencatat baris riwayat permanen di **`priority_weight_history`** dan langsung menghitung ulang skor seluruh laporan aktif secara real-time.
- **Manajemen Transisi Status & Bukti Pasca-Perbaikan:**
  - 5 status standar: `submitted` → `verified` → `budgeted` → `in_progress` → `completed` (demo utama menyoroti 3 transisi inti `Terkirim → Terverifikasi → Dalam Perbaikan`, dengan kontrol penuh tersedia bagi admin).
  - **Bukti Foto Pasca-Perbaikan:** Transisi ke status `completed` (*Selesai*) menyediakan/mewajibkan unggahan minimal 1 foto bukti penyelesaian (`completion_photos_json`, ≤ 200 KB) agar masyarakat dapat memverifikasi hasil perbaikan secara terbuka.
  - Setiap transisi menulis jejak waktu permanen ke `report_status_history`.
- **Ringkasan KPI Langsung:** Verification Lead Time (termasuk perbandingan normal vs 3T), AI–Officer Agreement Rate (`|ΔK| ≤ 1`), dan Report Completeness Rate.

### FR-06: Tampilan Transparansi Publik (*Social Auditing*)
- **Pemisahan Tab yang Jelas:**
  - **Tab 1 — Antrean Prioritas Terverifikasi (Resmi):** Menampilkan seluruh laporan berstatus `verified`, `budgeted`, `in_progress`, `completed` yang sudah diurutkan resmi (Fast-Track terlebih dulu, lalu skor prioritas).
  - **Tab 2 — Laporan Masuk (Menunggu Verifikasi):** Menampilkan laporan `submitted` secara transparan tanpa nomor peringkat resmi agar tidak mencampur data mentah dengan data terverifikasi.
- **Keterbukaan Foto & Bukti Selesai:** Menampilkan galeri 1–5 foto kerusakan (yang telah lolos 3 lapis privasi wajah) secara terbuka sebagai kontrol sosial masyarakat, ditambah foto pasca-perbaikan saat status mencapai `Selesai`.
- **Kartu Penjelasan, Linimasa 5 Status & Peta Ringan:** Rincian visual `(K, B, D, T)`, kartu penjelasan deterministik, linimasa 5 status berstempel waktu, serta peta sebaran **Leaflet + OpenStreetMap** (Rp 0).

---

## 4. Kebutuhan Non-Fungsional (*Non-Functional Requirements*)

1. **Kompatibilitas Perangkat & Jaringan Daerah:** Desain *mobile-first* (360px+), kompresi multi-foto `≤ 200 KB/foto`, total unggahan 5 foto `~1 MB`.
2. **HTTPS Wajib untuk Geolocation:** Disediakan gratis & otomatis oleh Vercel (`*.vercel.app`) dan Firebase Hosting (`*.web.app`).
3. **Keamanan API, Privasi & Integritas Data:**
   - `GEMINI_API_KEY`, `GROQ_API_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` murni server-side (tanpa prefix `NEXT_PUBLIC_` / `VITE_`).
   - Validasi payload ketat dengan **Zod** (jumlah foto 1–5, ukuran per foto ≤ 300 KB batas keras server / target klien ≤ 200 KB, validasi `affected_students <= school.student_count`, validasi *weight guardrails*, anti-duplikasi laporan aktif).
   - Foto gagal privasi (`contains_identifiable_person = true`) langsung ditolak sebelum diunggah ke Supabase Storage (tidak ada file yatim/bocor di bucket publik).
4. **Ketahanan Demo Hari Final (*Demo-Proofing*):** Skrip `seed.sql` deterministik (6–8 SD termasuk 1–2 sekolah 3T + laporan berbagai status) dan fallback manual bila terjadi gangguan API.

---

## 5. Rencana Tech Stack Biaya Minimum (Target Rp 0 / $0)

### 5.1 Evaluasi Opsi Deployment: Vercel vs. Firebase

| Aspek | **Opsi A: Vercel + Supabase + Gemini AI Studio** *(DIREKOMENDASIKAN)* | **Opsi B: Firebase Hosting + Supabase + Gemini AI Studio** *(Alternatif Hybrid)* | **Opsi C: Full Firebase (Hosting + Firestore + Storage + Functions)** |
| :--- | :--- | :--- | :--- |
| **Biaya Hackathon & Pilot** | **Rp 0 / $0** | **Rp 0 / $0** | **Rp 0** *(dalam free quota)* |
| **Butuh Kartu Kredit?** | **TIDAK** | **TIDAK** | **YA (Wajib Blaze Plan)** untuk Cloud Functions & default Storage |
| **Kesesuaian Proposal Bab 7** | **100% Sesuai** (PostgreSQL / Supabase + Object Storage + Keluarga Gemini Flash) | **100% Sesuai** (PostgreSQL / Supabase + Object Storage + Keluarga Gemini Flash) | **Berbeda sebagian** (Firestore adalah NoSQL, bukan PostgreSQL) |
| **Tempat Eksekusi Server AI** | Vercel Serverless Route Handlers (Next.js App Router) | Supabase Edge Functions (Deno/TypeScript) | Firebase Cloud Functions (Node.js) |
| **Kecepatan Pengembangan** | **Tercepat** (1 repo fullstack Next.js, 1 perintah deploy) | Sedang (Frontend Vite + Backend Edge Functions terpisah) | Sedang (Setup emulator, rules, Blaze billing alert) |
| **Kesiapan Multi-Foto 5 Shot** | Aman (~1 MB total vs limit body 4,5 MB Vercel) | Aman | Aman (tapi butuh Blaze) |

> **Keputusan Infrastruktur (Final):** Gunakan **Opsi A (Vercel Hobby + Supabase Free + Google AI Studio Free)**. Batas egress 2 GB Supabase Free dan keterbukaan URL prototipe telah disepakati tidak menjadi hambatan pada tahap pengujian maupun kompetisi STACK 2026.

---

### 5.2 Evaluasi & Penyeragaman Model AI Vision + Pointing (Pasca-Deprekasi 1 Des 2026)

| Model / Penyedia | Biaya & Syarat CC | Multi-Foto (5 gambar / 1 call) & Poin (`1–5`) | Visual Pointing & Bounding Box (`photo_index` + `box_2d`) | Structured JSON | Peran di SCOPE |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`gemini-3.8-flash`** *(Google AI Studio)* | **Rp 0 Free Tier** (Tanpa CC) | **Sangat Baik** | **Terbaik (Presisi Tinggi)** — grid `0–1000`, minim *box drift* | **Native & Ketat** | **Default Primary** *(verifikasi ID aktif di akun AI Studio tim sebelum Fase 2)* |
| **`gemini-3.5-flash-lite`** *(Google AI Studio)* | **Rp 0 Free Tier** (Tanpa CC) | **Baik & Sangat Cepat** | **Cukup (Coarse Box)** | **Native & Ketat** | **Fallback #1 Wajib** *(atau Primary tunggal jika tim memilih kecepatan maksimum & 1 ID model seragam)* |
| **`meta-llama/llama-4-scout-17b-16e-instruct`** *(Groq)* | **Rp 0 Free Tier** (Tanpa CC) | **Baik** *(dukung maks. 5 gambar/request)* | **Lemah** | **JSON Mode** | **Fallback #2 Opsional** — cadangan scoring & checklist lintas penyedia |
| **Kimi (`K2.5` / `Kimi-VL`)** *(Moonshot)* | **Berbayar** (wajib top-up, tanpa free tier permanen) | Sangat Baik | Baik | Baik | Tidak dipakai (melanggar target Rp 0) |
| **Nous Hermes (`Hermes 3` / `Hermes Agent`)** | Tidak ada API gratis resmi | Fokus teks/agentic | **Tidak Native** | Baik | Tidak cocok sebagai vision engine utama |

---

### 5.3 Rincian Stack Terpilih (Opsi A — Rp 0 Fullstack)

| Lapisan | Teknologi & Pustaka | Alasan Pemilihan | Batas Free Tier & Cukupan |
| :--- | :--- | :--- | :--- |
| **Framework Fullstack** | **Next.js 15 (App Router)** + **TypeScript** | UI *mobile-first* + Server Route Handlers aman dalam 1 repo; auto-deploy Vercel. | Vercel Hobby: 100 GB bandwidth/bln, HTTPS otomatis. |
| **Styling & UI** | **Tailwind CSS v4** + **shadcn/ui** + **Lucide React** | Komponen aksesibel, slider guardrails bobot, galeri multi-foto + overlay SVG, timeline. | Open-source (Rp 0). |
| **Kompresi & Privasi Foto Klien** | **`browser-image-compression`** + HTML5 **`<canvas>`** *(kuas blur manual)* + **`@mediapipe/tasks-vision`** *(Face Detector JS — sangat disarankan)* | Kompres 1–5 foto ke **≤ 200 KB/foto** + deteksi & sensor wajah langsung di browser sebelum menyentuh server/AI eksternal. | 100% di sisi klien (Rp 0). |
| **Validasi & Form** | **Zod** + **React Hook Form** | Skema validasi tunggal FE & API (multi-foto, `affected_students <= student_count`, *weight guardrails*). | Open-source (Rp 0). |
| **Peta Interaktif (Opsional)** | **Leaflet** (`react-leaflet`) + **OpenStreetMap** | 100% gratis tanpa kartu kredit/API key Google Maps. | Gratis (cantumkan atribusi OSM). |
| **Database & Storage** | **Supabase PostgreSQL** + **Supabase Storage** | Relasional + JSONB (`photos_json`, `ai_detections_json`) + bucket `report-photos` & `completion-photos`. | 500 MB DB, 1 GB Storage (~5.000 foto @200 KB), 2 GB egress/bln *(disepakati cukup untuk kompetisi/testing)*. |
| **AI Multimodal & Pointing** | **`@google/genai`** (`GEMINI_PRIMARY_MODEL` → `GEMINI_FALLBACK_MODEL`) *(+ opsional Groq)* | 1x panggilan multimodal hingga 5 foto + *Structured JSON Output* + `photo_index` & koordinat `0–1000`. | Google AI Studio Free Tier: Rp 0 tanpa kartu kredit. |

### 5.4 Estimasi Biaya & Mitigasi Jebakan *Free Tier* (Terselaraskan)

| Komponen | Estimasi Pemakaian Kompetisi & Pilot | Biaya | Jebakan & Mitigasi Aktual |
| :--- | :--- | :---: | :--- |
| Vercel Hobby | ~5–10 GB transfer, ~20.000 API calls | **Rp 0** | **Limit body 4,5 MB:** Kompres klien `≤ 200 KB/foto` (5 foto ≈ 1 MB). **Timeout:** Set `maxDuration = 30` pada `POST /api/reports` & `/retriage` (SLA multi-foto ≤ 15 detik). |
| Supabase Free | ~15 MB DB, ~100–250 MB foto | **Rp 0** | **Auto-pause 7 hari idle:** Cek status proyek H-1 penjurian / ping berkala. **Egress 2 GB:** Disepakati cukup untuk pengujian & kompetisi. |
| Google AI Studio Free Tier | ~1 panggilan per laporan (multi-foto digabung 1 call) | **Rp 0** | **Privasi Wajah Free Tier (Terselaraskan):** (1) *Jalur Paling Aman:* Deteksi wajah **client-side** (MediaPipe JS) + kuas blur `<canvas>` mencegah foto berwajah terkirim ke server AI. (2) *Jalur Lapis 2 (Server):* Apabila wajah belum tersensor tetap lolos ke server, AI menolak permintaan (`HTTP 422`) sebelum foto disimpan ke penyimpanan publik/DB. **Rate Limit:** Cache hasil di DB + fallback model otomatis. |
| Leaflet + OpenStreetMap | Peta sebaran publik & verifikator | **Rp 0** | Cantumkan atribusi `© OpenStreetMap contributors`. |
| **TOTAL BIAYA** | **Full Prototype + Pengujian + Demo STACK 2026** | **Rp 0 / bulan** | Portabel ke server Pemda/Kominfo atau Cloud Run via Docker di masa depan. |

---

## 6. Arsitektur Sistem & Alur Data

### 6.1 Diagram Arsitektur Sistem (Opsi A — Multi-Foto & Privasi 3 Lapis)

```mermaid
flowchart TB
    subgraph Client["Peramban Pengguna (Mobile-First Web)"]
        UI["Next.js React UI + 1-Click Role Switcher"]
        PRIV["Lapis 1 Privasi: MediaPipe Face Check + Kuas Blur Canvas + Dialog Konfirmasi"]
        COMP["Kompresi Multi-Foto (1-5 Foto, <=200KB/foto, Total ~1MB)"]
        GEO["Browser Geolocation API (Soft Guardrail 500m)"]
        OVL["SVG Damage Overlay Multi-Foto (photo_index + Box/Point 0-1000)"]
    end

    subgraph Vercel["Vercel Hobby (HTTPS Server-Side)"]
        API_REP["POST /api/reports (Anti-Spam 409 + Privasi Reject 422 + Haversine)"]
        API_AI["AI Router (lib/ai-triage.ts — 1 Call utk Maks 5 Foto)"]
        API_VER["PATCH /verify (Override K, B, Siswa, Tunggu + 3T Tier) & PUT /weights"]
        API_PUB["GET /api/public/reports (Pisah Verified vs Submitted) & /api/kpi"]
        ENGINE["Deterministic Engine (lib/scoring.ts + lib/geo.ts)"]
    end

    subgraph Supabase["Supabase Free Tier"]
        PG[("PostgreSQL (schools, reports, status_history, weight_history)")]
        ST["Supabase Storage (Hanya Simpan Jika Lolos Privasi)"]
    end

    subgraph AIProviders["AI Inference Free Tier (Rp 0)"]
        GEM1["Primary: GEMINI_PRIMARY_MODEL (Default: gemini-3.8-flash)"]
        GEM2["Fallback #1: GEMINI_FALLBACK_MODEL (gemini-3.5-flash-lite)"]
        GROQ["Fallback #2 Opsional: Groq Llama 4 Scout"]
    end

    UI --> PRIV --> COMP -->|"1-5 Foto (<=1MB) + Attestation"| API_REP
    UI --> GEO -->|"lat, lng"| API_REP
    UI --> OVL
    UI --> API_VER
    UI --> API_PUB

    API_REP --> ENGINE
    API_VER --> ENGINE
    API_REP -->|"1. Cek Privasi & Triase Dulu"| API_AI
    API_AI --> GEM1
    API_AI -.->|"Fallback"| GEM2
    API_AI -.->|"Fallback"| GROQ
    API_REP -->|"2. Upload Hanya Jika Lolos 422"| ST
    API_REP --> PG
    API_VER --> PG
    API_PUB --> PG
```

### 6.2 Diagram Urutan Alur End-to-End (Multi-Foto, Reject Privasi & Verifikasi Berjenjang)

```mermaid
sequenceDiagram
    actor KS as Kepala Sekolah
    participant FE as Web App (Canvas Blur + MediaPipe)
    participant API as Next.js API (Vercel)
    participant AI as Gemini 3.x (1 Call / Maks 5 Foto)
    participant ST as Supabase Storage
    participant DB as Supabase PostgreSQL
    actor ADM as Verifikator (Korwil 3T / Dinas)
    actor PUB as Publik (Social Auditing)

    KS->>FE: Pilih SD, kategori, klaim siswa/tunggu, unggah Foto #1 Wide + #2-5 Detail
    FE->>FE: Lapis 1: MediaPipe cek wajah -> Kuas blur manual -> Kompres <=200KB/foto
    KS->>FE: Lapis 3: Konfirmasi dialog validitas & privasi wajah
    FE->>API: POST /api/reports (maks 5 foto ~1MB + GPS)
    API->>DB: Cek anti-spam (laporan aktif kategori sama?) & validasi affected_students <= student_count
    alt Duplikat Aktif
        API-->>FE: HTTP 409 Conflict (Laporan kategori ini masih diproses)
    end
    API->>AI: Kirim 1-5 foto dalam 1 call (Cek Wajah + Pointing photo_index + Indikasi K, B)
    alt Lapis 2: Terdeteksi Wajah Belum Tersensor
        AI-->>API: contains_identifiable_person = true (flagged_photo_indices)
        API-->>FE: HTTP 422 Rejected (Sebutkan nomor foto — TIDAK disimpan ke Storage/DB)
    else Lolos Privasi
        AI-->>API: JSON (K, B, confidence, damage_detections + photo_index, checklist)
        API->>ST: Upload 1-5 foto terkompresi
        ST-->>API: photos_json (array URL + shot_type)
        API->>DB: Simpan reports + status_history (Terkirim)
        API-->>FE: Sukses + pratinjau overlay titik kerusakan per foto
    end

    ADM->>API: PATCH /api/reports/:id/verify (Override K, B, siswa, tunggu + verification_tier)
    API->>API: Hitung Skor Prioritas, Fast-Track (B=5), ai_officer_agreed (|dK|<=1)
    API->>DB: Update reports (Terverifikasi) + status_history
    API-->>ADM: Peringkat & KPI terbarui

    PUB->>API: GET /api/public/reports
    API->>DB: Ambil Tab Verified (peringkat resmi) & Tab Submitted (terpisah)
    API-->>PUB: Daftar peringkat + galeri foto terbuka + kartu penjelasan + linimasa 5 status
```

---

## 7. Desain Basis Data Relasional (PostgreSQL / Supabase)

### 7.1 Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    schools ||--o{ reports : "memiliki"
    reports ||--o{ report_status_history : "mencatat"
    priority_weights ||--o{ priority_weight_history : "diaudit_oleh"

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
        boolean is_remote_3t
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

    priority_weight_history {
        uuid id PK
        int weight_config_id FK
        numeric w_damage
        numeric w_safety
        numeric w_students
        numeric w_waiting
        varchar changed_by_role
        text reason
        timestamptz created_at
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
        jsonb photos_json
        jsonb completion_photos_json
        timestamptz privacy_attested_at
        double reported_lat
        double reported_lng
        int distance_from_school_m
        boolean location_verified
        boolean needs_field_verification
        varchar verification_tier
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
- **`schools.is_remote_3t`:** Penanda wilayah 3T berbasis profil NPSN (default `false`); 1–2 sekolah pada `seed.sql` diset `true`.
- **`reports.photos_json` (`JSONB`):** Menggantikan kolom tunggal `photo_url`. Format array **1–5 objek**:
  ```json
  [
    { "index": 0, "url": "https://.../wide.webp", "size_kb": 172, "shot_type": "wide_shot" },
    { "index": 1, "url": "https://.../detail-1.webp", "size_kb": 158, "shot_type": "damage_detail" }
  ]
  ```
- **`reports.completion_photos_json` (`JSONB`, opsional hingga `completed`):** Menyimpan bukti foto pasca-perbaikan (`[{ "index": 0, "url": "...", "size_kb": 165 }]`) sebelum status ditandai `completed`.
- **`reports.verification_tier`:** `CHECK (verification_tier IN ('dinas_kabupaten', 'korwil_3t'))` (nullable sebelum diverifikasi).
- **`priority_weights` Constraints (Weight Guardrails):**
  - `CHECK (ROUND(w_damage + w_safety + w_students + w_waiting, 2) = 1.00)`
  - `CHECK (w_damage >= 0.25 AND w_safety >= 0.25 AND (w_damage + w_safety) >= 0.60)`
  - `CHECK (w_students BETWEEN 0.05 AND 0.25 AND w_waiting BETWEEN 0.05 AND 0.25)`
- **Partial Unique Index Anti-Spam (Opsional/Direkomendasikan di PostgreSQL):**
  - `CREATE UNIQUE INDEX uq_active_report_per_school_category ON reports (school_id, category) WHERE status IN ('submitted', 'verified');`
  - Menjamin di level database maupun API bahwa 1 sekolah tidak bisa melakukan spam/"gacha" skor AI pada kategori kerusakan yang masih aktif.
- **Pemisahan Peringkat & `ai_officer_agreed`:**
  - Peringkat resmi publik **hanya** memeringkatkan `status IN ('verified', 'budgeted', 'in_progress', 'completed')` dengan `final_k` & `final_b`.
  - `ai_officer_agreed` dihitung deterministik saat verifikasi: `ABS(final_k - ai_recommended_k) <= 1`.

---

## 8. Kontrak API & Skema AI Multi-Foto

### 8.1 Daftar Endpoint REST API (Next.js Route Handlers)

| Method | Endpoint | Peran Diizinkan | Fungsi Utama |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/schools` | Semua | Daftar 6–8 SD negeri percontohan beserta koordinat, `student_count`, dan `is_remote_3t`. |
| `PATCH` | `/api/schools/[id]` | **Khusus Admin Dinas** | Pemutakhiran manual `student_count`, koordinat NPSN, atau flag `is_remote_3t` (**ditolak bagi Kepala Sekolah**). |
| `GET` | `/api/reports` | Admin / Kepala Sekolah | Daftar laporan + filter kategori/status/flag lokasi/`is_remote_3t`. |
| `POST` | `/api/reports` | Kepala Sekolah | Validasi Zod + anti-spam (`409`) + batas siswa + Haversine + **1x call AI (maks 5 foto)** → tolak `422` jika ada wajah tak tersensor → upload ke Storage → simpan DB (`submitted`). |
| `GET` | `/api/reports/[id]` | Semua | Detail laporan lengkap + `photos_json` + `ai_detections_json` (berindeks foto) + `status_history`. |
| `POST` | `/api/reports/[id]/retriage` | Admin | Ulangi 1x panggilan AI multi-foto apabila sebelumnya terkena fallback manual. |
| `PATCH` | `/api/reports/[id]/verify` | Admin / Verifikator | Konfirmasi/override `final_k`, `final_b`, **`affected_students`**, **`existing_wait_months`**, `verification_tier`, checklist, catatan → hitung ulang skor, Fast-Track, & `ai_officer_agreed` (`\|ΔK\| ≤ 1`) → status `verified`. |
| `PATCH` | `/api/reports/[id]/status` | Admin | Transisi status (`budgeted` / `in_progress` / `completed` + unggah `completion_photos_json`) + tulis `report_status_history`. |
| `GET` / `PUT` | `/api/weights` | `GET`: Semua, `PUT`: **Admin Dinas** | Baca/ubah bobot `(w₁–w₄)` sesuai guardrails + catat ke `priority_weight_history` + kalkulasi ulang skor seluruh laporan aktif. |
| `GET` | `/api/public/reports` | Publik | Mengembalikan `{ verified_ranked: [...], pending_verification: [...] }` terpisah, foto kerusakan & foto selesai terbuka, tanpa data pribadi. |
| `GET` | `/api/kpi` | Admin | Agregasi 3 KPI: Verification Lead Time (keseluruhan & 3T), AI–Officer Agreement Rate (`\|ΔK\| ≤ 1`), Report Completeness Rate. |

### 8.2 Spesifikasi *Structured JSON Output* (Multi-Foto 1 Call — `@google/genai`)
Seluruh 1–5 foto dikirim dalam 1 payload `contents` berurutan (`Foto index 0 [wide_shot]`, `Foto index 1 [damage_detail]`, dst.) dengan skema ketat berikut:

```json
{
  "type": "OBJECT",
  "properties": {
    "contains_identifiable_person": {
      "type": "BOOLEAN",
      "description": "True jika pada salah satu foto terlihat wajah manusia/siswa yang belum disensor dan dapat dikenali."
    },
    "flagged_photo_indices": {
      "type": "ARRAY",
      "items": { "type": "INTEGER", "minimum": 0, "maximum": 4 },
      "description": "Indeks foto (0-4) yang mengandung wajah belum tersensor; kosong jika aman."
    },
    "privacy_rejection_reason": {
      "type": "STRING",
      "description": "Alasan singkat Bahasa Indonesia jika contains_identifiable_person bernilai true; string kosong jika aman."
    },
    "severity_label": {
      "type": "STRING",
      "enum": ["Ringan", "Sedang", "Berat"],
      "description": "Indikasi awal keparahan visual dipetakan ke kategori Permen PUPR No. 22/PRT/M/2018."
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
      "description": "Ringkasan bahaya visual lintas foto dalam 1-2 kalimat Bahasa Indonesia lugas."
    },
    "damage_detections": {
      "type": "ARRAY",
      "minItems": 0,
      "maxItems": 8,
      "description": "Daftar titik/area kerusakan yang terlihat di seluruh foto input.",
      "items": {
        "type": "OBJECT",
        "properties": {
          "photo_index": {
            "type": "INTEGER",
            "minimum": 0,
            "maximum": 4,
            "description": "Indeks foto asal temuan ini (0 = foto pertama/wide shot, 1-4 = foto detail)."
          },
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
            "description": "Koordinat titik pusat kerusakan [y, x] skala 0-1000."
          },
          "severity_point": {
            "type": "INTEGER",
            "minimum": 1,
            "maximum": 5
          },
          "hazard_note": {
            "type": "STRING",
            "description": "Penjelasan singkat 1 kalimat risiko pada titik ini."
          }
        },
        "required": ["photo_index", "label", "box_2d", "point_2d", "severity_point", "hazard_note"]
      }
    },
    "inspection_checklist": {
      "type": "ARRAY",
      "minItems": 2,
      "maxItems": 3,
      "items": { "type": "STRING" },
      "description": "2-3 butir daftar periksa inspeksi lapangan spesifik kondisi visual."
    }
  },
  "required": [
    "contains_identifiable_person",
    "flagged_photo_indices",
    "privacy_rejection_reason",
    "severity_label",
    "recommended_k",
    "recommended_b",
    "confidence_score",
    "hazard_summary",
    "damage_detections",
    "inspection_checklist"
  ]
}
```

---

## 9. Struktur Direktori Proyek (Next.js App Router)

```text
SCOPE/
├── src/
│   ├── app/
│   │   ├── layout.tsx                  # Shell utama + Header + 1-Click Role Switcher
│   │   ├── page.tsx                    # Redirect / Ringkasan Publik & Quick Switch
│   │   ├── lapor/page.tsx              # Portal Pelaporan Multi-Foto Kepala Sekolah
│   │   ├── dinas/page.tsx              # Dasbor Admin Dinas, Jalur 3T, Panel Bobot, KPI & Verifikasi
│   │   ├── publik/page.tsx             # Tampilan Transparansi Publik (Tab Verified vs Pending)
│   │   └── api/
│   │       ├── schools/route.ts
│   │       ├── schools/[id]/route.ts   # PATCH khusus Admin Dinas
│   │       ├── reports/route.ts        # Anti-spam 409 + Privasi Reject 422 + Multi-foto
│   │       ├── reports/[id]/route.ts
│   │       ├── reports/[id]/verify/route.ts
│   │       ├── reports/[id]/status/route.ts
│   │       ├── reports/[id]/retriage/route.ts
│   │       ├── weights/route.ts        # Guardrails bobot + priority_weight_history
│   │       ├── public/reports/route.ts # Terpisah verified_ranked vs pending_verification
│   │       └── kpi/route.ts
│   ├── components/
│   │   ├── RoleSwitcher.tsx            # Pengalih peran 1 klik (Sekolah / Dinas / Publik)
│   │   ├── ReportForm.tsx              # Form Multi-Foto (Wide + Detail) + Geolocation + Dialog Privasi
│   │   ├── PhotoPrivacyEditor.tsx      # MediaPipe Client Face Check + Kuas Blur Canvas + Kompres <=200KB
│   │   ├── DamageOverlayImage.tsx      # Galeri 1-5 Foto + Overlay SVG Box/Point terfilter photo_index
│   │   ├── PriorityExplainCard.tsx     # Kartu Penjelasan Otomatis + Lencana Darurat & 3T
│   │   ├── WeightConfigPanel.tsx       # Pengaturan Bobot Real-Time + Guardrails + Histori Audit
│   │   ├── VerificationDrawer.tsx      # Modal Inspeksi Anti-Anchoring + Koreksi K, B, Siswa, Tunggu
│   │   ├── StatusTimeline.tsx          # Linimasa 5 Status + Foto Pasca-Perbaikan
│   │   └── KpiCards.tsx                # 3 Kartu KPI Evaluasi Pilot
│   └── lib/
│       ├── supabase.ts                 # Client server-side & storage helper
│       ├── ai-triage.ts                # Router AI (1 call maks 5 foto, env-driven model IDs + fallback)
│       ├── scoring.ts                  # Pure functions: D/T, Skor, Fast-Track, |dK|<=1, Weight Guardrails
│       ├── geo.ts                      # Kalkulasi Haversine & ambang soft guardrail 500m
│       └── validators.ts               # Skema Zod bersama (FE & API)
├── supabase/
│   ├── migrations/001_init_schema.sql  # DDL tabel, constraints, partial unique anti-spam
│   └── seed.sql                        # 6-8 SD Negeri nyata (1-2 bertanda is_remote_3t=true) + laporan awal
├── .env.example
└── PRD.md
```

---

## 10. Rencana Pengujian & Peta Jalan Implementasi (STACK 2026)

### 10.1 Skenario Pengujian 3 Daerah Sekolah (Simulasi Tanpa Perlu ke Lokasi 3T Sungguhan)
Untuk memvalidasi seluruh jalur operasional secara realistis sebelum penjurian:
1. **Skenario Sekolah 1 (Normal — Dalam Radius ≤ 500 m):** Pelaporan multi-foto (1 wide shot + 2 detail) dari dalam radius koordinat sekolah → `location_verified = true`, lolos privasi 3 lapis, triase AI ≤ 15 detik, verifikasi Dinas (`dinas_kabupaten`).
2. **Skenario Sekolah 2 (Unggah Luar Radius > 500 m — Simulasi Cari Sinyal):** Pelaporan dari titik > 500 m → laporan tetap diterima dengan flag `needs_field_verification = true`, diuji juga penolakan **anti-spam (`HTTP 409`)** saat mengirim kategori sama dua kali dan penolakan **privasi (`HTTP 422`)** pada foto berwajah belum disensor.
3. **Skenario Sekolah 3 (Sekolah Wilayah 3T — `is_remote_3t = true`):** Pelaporan menggunakan profil SD bertanda 3T → muncul lencana **`Jalur Verifikasi Berjenjang (3T)`** di Dasbor Dinas, diverifikasi Lapis 1 (`verification_tier = "korwil_3t"`) disertai koreksi klaim `existing_wait_months` & `affected_students` oleh petugas.

### 10.2 Peta Jalan Implementasi

#### Fase 1 — Persiapan Pra-Final (Fondasi, Seeding, Privasi Klien & CRUD Inti)
- [ ] Inisialisasi proyek Next.js 15 (TypeScript + Tailwind + shadcn/ui) + deploy otomatis **Vercel Hobby**.
- [ ] Setup **Supabase Free**, jalankan migrasi SQL (`schools` + `is_remote_3t`, `priority_weights` + guardrails, `priority_weight_history`, `reports` + `photos_json` + partial unique anti-spam, `report_status_history`), buat bucket `report-photos` & `completion-photos`.
- [ ] **Seeding Data Nyata:** Isi `seed.sql` dengan **6–8 SD Negeri nyata** (NPSN, koordinat, `student_count`, 1–2 bertanda `is_remote_3t = true`) + 4–6 laporan awal berbagai status.
- [ ] Bangun `lib/scoring.ts` & `lib/geo.ts` lengkap dengan unit test (`4,70/5,00`, `|ΔK| ≤ 1`, *weight guardrails*, *Fast-Track sub-ranking*, pemisahan `verified` vs `submitted`).
- [ ] Bangun **1-Click Role Switcher**, **`PhotoPrivacyEditor.tsx`** (kuas blur canvas + MediaPipe Face Detector JS + kompresi `≤ 200 KB/foto`), **Portal Pelaporan Multi-Foto** (Wide + Detail + dialog konfirmasi akhir), proteksi `PATCH /api/schools/[id]` khusus Admin, anti-spam `409`, dan transisi status berstempel waktu.

#### Fase 2 — Hari Final (*Final Day Build Session* — AI Multi-Foto, Bobot & E2E)
- [ ] Verifikasi ID model aktif di akun **Google AI Studio** tim dan kunci `GEMINI_PRIMARY_MODEL` & `GEMINI_FALLBACK_MODEL` di Vercel Env.
- [ ] Integrasi **1x panggilan AI multimodal (maks 5 foto)** di `lib/ai-triage.ts` dengan reject privasi `422`, deteksi koordinat berindeks `photo_index`, guardrail `confidence < 0.70`, dan fallback otomatis.
- [ ] Implementasi **`DamageOverlayImage.tsx`** (galeri multi-foto + overlay box/pin per `photo_index`), **Panel Verifikasi Anti-Anchoring** (+ koreksi `affected_students`, `existing_wait_months`, dan `verification_tier`), **Panel Bobot + Histori Audit**, **Tab Publik Terpisah**, dan **Kartu KPI**.
- [ ] Jalankan **Skenario Pengujian 3 Daerah Sekolah** secara *end-to-end* di HP seluler melalui URL HTTPS Vercel.

#### Fase 3 — Pasca-Kompetisi (Kesiapan Pilot Dinas Pendidikan)
- [ ] Aktivasi autentikasi resmi berbasis peran (Kepala Sekolah, Korwil Kecamatan, Admin Dinas) via **Supabase Auth**.
- [ ] Dukungan **PWA *offline-first* (`IndexedDB` + background sync)** untuk sekolah 3T di zona *blank-spot* total.
- [ ] Ekspor antrean prioritas berperingkat ke CSV/PDF siap lampiran usulan **DAK Fisik / Dapodik**.

---

## 11. Checklist Environment Variables & Jalur Alternatif Firebase

### Variabel Lingkungan (`.env.local` & Vercel Project Settings)
```env
# Server-side only (JANGAN gunakan prefix NEXT_PUBLIC_)
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>

# Google AI Studio Free Tier (Rp 0, tanpa kartu kredit)
# Pastikan ID model di bawah sudah diverifikasi aktif pada akun AI Studio tim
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

### Catatan Alternatif Deploy ke Firebase Hosting (Opsi B — Rp 0 Tanpa Kartu Kredit)
Jika tim memilih **Firebase Hosting (`*.web.app`)** dibanding Vercel:
1. Gunakan **Vite + React + TypeScript + Tailwind**, deploy `dist/` via `firebase deploy --only hosting` (**Spark Plan Rp 0 tanpa kartu kredit**).
2. Pindahkan seluruh endpoint server (`/reports`, `/verify`, `/weights`, AI Router) ke **Supabase Edge Functions** (500.000 pemanggilan/bulan gratis tanpa kartu kredit) agar `GEMINI_API_KEY` tetap aman di sisi server tanpa upgrade Firebase ke Blaze Plan.

---

## 12. Batasan Terdokumentasi & Keputusan yang Diparkir untuk Kajian Pasca-Kompetisi

Bagian ini mencatat secara transparan batasan yang diakui pada Versi 1 serta poin kajian yang sengaja diparkir agar ruang lingkup STACK 2026 tetap fokus dan dapat dipertanggungjawabkan di hadapan juri:

1. **Angka Absolut vs. Rasio pada Parameter `D` (Dampak Siswa):** Versi 1 tetap menggunakan rubrik angka absolut (`<30`, `30–60`, ..., `>150` siswa terdampak langsung) agar 100% konsisten dengan rumus di Proposal Semifinal. Potensi bias terhadap SD terpencil `<30` siswa telah dimitigasi oleh dominasi bobot `K + B ≥ 60%`, pengukuran `affected_students` berbasis area rusak, dan jalur *Safety Fast-Track (`B = 5`)*. Kajian penggantian/kombinasi dengan *rasio persentase siswa terdampak* diparkir untuk evaluasi bersama Dinas Pendidikan pasca-pilot.
2. **Mode *Offline-First* Total untuk Daerah 3T:** Penyimpanan draf lokal otomatis (*IndexedDB* PWA) diparkir di Fase 3. Pada V1, sekolah di area *blank-spot* tetap dapat mengunggah saat berada di titik bersinyal tanpa diblokir oleh *soft guardrail* radius 500 m, lalu diverifikasi cepat lewat jejaring lokal Korwil/Pengawas.
3. **Akurasi Koordinat NPSN & *Fake GPS* Browser:** Karena peramban web tidak dapat memblokir aplikasi *Fake GPS* secara absolut dan koordinat referensi publik Kemendikdasmen terkadang memiliki deviasi, sistem secara sadar tidak mengandalkan GPS sebagai penentu tunggal, melainkan menggabungkannya dengan **Foto #1 *wide shot* bangunan/papan nama**, **Admin override koordinat sekolah**, **Verifikasi Berjenjang 3T**, dan ***Social Auditing* publik**.
