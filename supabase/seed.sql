-- ============================================================================
-- SCOPE — Deterministic Seed Data (Kabupaten Cianjur Pilot — PRD v2.0)
-- 8 Real SD Negeri from referensi.data.kemdikbud.go.id (2 marked is_remote_3t)
-- + Default priority_weights (35/35/15/15) + 6 varied reports + status history
-- ============================================================================

-- 1. Default priority weights (35/35/15/15)
INSERT INTO priority_weights (id, w_damage, w_safety, w_students, w_waiting, updated_by)
VALUES (1, 0.35, 0.35, 0.15, 0.15, 'system_seed')
ON CONFLICT (id) DO UPDATE SET
  w_damage = EXCLUDED.w_damage,
  w_safety = EXCLUDED.w_safety,
  w_students = EXCLUDED.w_students,
  w_waiting = EXCLUDED.w_waiting,
  updated_by = EXCLUDED.updated_by;

INSERT INTO priority_weight_history (
  id, weight_config_id, w_damage, w_safety, w_students, w_waiting, changed_by_role, reason, created_at
)
VALUES (
  '33333333-3333-4333-8333-000000000001',
  1, 0.35, 0.35, 0.15, 0.15, 'system_seed',
  'Konfigurasi bobot default awal SCOPE (K=35%, B=35%, D=15%, T=15%) sesuai rubrik STACK 2026.',
  NOW() - INTERVAL '65 days'
)
ON CONFLICT (id) DO NOTHING;

-- 2. 8 Real SD Negeri in Kabupaten Cianjur (referensi.data.kemdikbud.go.id)
INSERT INTO schools (
  id, npsn, name, district, regency, latitude, longitude,
  student_count, student_count_source, is_remote_3t
)
VALUES
  (
    '11111111-1111-4111-8111-000000000001',
    '20204787', 'SD Negeri Ibu Dewi 6', 'Cianjur', 'Kab. Cianjur',
    -6.828300, 107.135300, 360, 'referensi_publik', FALSE
  ),
  (
    '11111111-1111-4111-8111-000000000002',
    '20203371', 'SD Negeri Selajambe 3', 'Sukaluyu', 'Kab. Cianjur',
    -6.800600, 107.240300, 240, 'referensi_publik', FALSE
  ),
  (
    '11111111-1111-4111-8111-000000000003',
    '20203472', 'SD Negeri Sawah Gede', 'Mande', 'Kab. Cianjur',
    -6.778100, 107.197900, 165, 'referensi_publik', FALSE
  ),
  (
    '11111111-1111-4111-8111-000000000004',
    '20203491', 'SD Negeri Kubang', 'Sukaresmi', 'Kab. Cianjur',
    -6.741300, 107.044400, 135, 'referensi_publik', FALSE
  ),
  (
    '11111111-1111-4111-8111-000000000005',
    '20203370', 'SD Negeri Simpangsari', 'Sukaresmi', 'Kab. Cianjur',
    -6.700600, 107.104100, 110, 'referensi_publik', FALSE
  ),
  (
    '11111111-1111-4111-8111-000000000006',
    '20203311', 'SD Negeri Padamaju', 'Pagelaran', 'Kab. Cianjur',
    -7.118000, 107.073100, 85, 'referensi_publik', FALSE
  ),
  (
    '11111111-1111-4111-8111-000000000007',
    '20204601', 'SD Negeri Datarnagara', 'Cidaun', 'Kab. Cianjur',
    -7.467300, 107.239700, 52, 'referensi_publik', TRUE
  ),
  (
    '11111111-1111-4111-8111-000000000008',
    '20203323', 'SD Negeri Panyindangan', 'Cidaun', 'Kab. Cianjur',
    -7.466700, 107.357500, 28, 'referensi_publik', TRUE
  )
ON CONFLICT (npsn) DO NOTHING;

-- 3. 6 Seed Reports covering all 5 statuses, 3 categories, Fast-Track, 3T, Anti-Bias & Low-Confidence
-- Report #1: Proposal benchmark (K=5, B=5, D=4 [120 siswa], T=4 [14 bln] => Skor 4.70, Fast-Track #1)
INSERT INTO reports (
  id, report_code, school_id, category, damage_scope, description,
  affected_students, existing_wait_months,
  photos_json, completion_photos_json, privacy_attested_at,
  reported_lat, reported_lng, distance_from_school_m, location_verified, needs_field_verification,
  verification_tier,
  ai_status, ai_model_used, ai_severity, ai_recommended_k, ai_recommended_b, ai_confidence,
  ai_hazard_summary, ai_detections_json, ai_checklist_json, ai_needs_manual_review,
  final_k, final_b, score_d, score_t, priority_score, is_safety_fast_track, ai_officer_agreed,
  checklist_progress_json, officer_notes, status, created_at, verified_at
)
VALUES
  (
    '22222222-2222-4222-8222-000000000001',
    'SCP-20261112-0001',
    '11111111-1111-4111-8111-000000000002',
    'atap',
    'fasilitas_bersama',
    'Rangka kuda-kuda kayu atap blok ruang kelas 4-6 melendut parah, genteng banyak merosot dan plafon roboh sebagian saat hujan lebat.',
    120, 14,
    '[
      {"index": 0, "url": "https://placehold.co/1280x720/1e293b/f8fafc?text=SDN+Selajambe+3+-+Wide+Shot", "size_kb": 168, "shot_type": "wide_shot"},
      {"index": 1, "url": "https://placehold.co/1280x720/7f1d1d/fef2f2?text=Detail+Kuda-Kuda+Atap+Melendut", "size_kb": 154, "shot_type": "damage_detail"},
      {"index": 2, "url": "https://placehold.co/1280x720/991b1b/fef2f2?text=Detail+Plafon+Runtuh+Kelas+5", "size_kb": 149, "shot_type": "damage_detail"}
    ]'::jsonb,
    '[]'::jsonb,
    NOW() - INTERVAL '10 days',
    -6.800200, 107.240800, 71, TRUE, FALSE,
    'dinas_kabupaten',
    'completed', 'gemini-3.5-flash', 'Berat', 5, 5, 0.920,
    '[Observasi Visual] Pada Foto #1 tampak profil atap blok ruang kelas 4-6 mengalami penurunan garis bubungan, sedangkan Foto #2 dan #3 memperlihatkan balok kuda-kuda kayu melendut ekstrem disertai runtuhan plafon terbuka di atas area belajar siswa.
[Rasionalisasi K (Permen PUPR 22/2018)] Kerusakan mencakup komponen struktural utama penopang atap dan penutup plafon secara masif (>45%), sehingga masuk kategori indikasi Kerusakan Berat (K = 5) merujuk Permen PUPR No. 22/PRT/M/2018.
[Risiko Keselamatan (B)] Deformasi struktur kayu yang menahan beban genteng di atas ruang kelas aktif menciptakan potensi keruntuhan mendadak yang mengancam keselamatan 120 siswa (indikasi kritis B = 5).
[Mitigasi Darurat Sementara] Kosongkan seluruh blok ruang kelas 4-6 segera, pasang pembatas fisik di sepanjang selasar depan, dan alihkan kegiatan belajar ke ruang aman atau sistem shift sampai perbaikan struktural berjalan.
[Keterbatasan Visual] Keyakinan visual tinggi (92%) untuk deformasi plafon dan kuda-kuda terbuka, namun tingkat pelapukan rayap di bagian dalam sambungan ring balk tetap memerlukan pemeriksaan fisik langsung petugas Dinas.',
    '[
      {"photo_index": 1, "label": "Kuda-kuda atap melendut", "box_2d": [180, 210, 560, 790], "point_2d": [360, 500], "severity_point": 5, "hazard_note": "Struktur penopang atap melemah dan berpotensi runtuh sewaktu-waktu."},
      {"photo_index": 2, "label": "Plafon berlubang & gantung", "box_2d": [120, 300, 480, 740], "point_2d": [290, 520], "severity_point": 5, "hazard_note": "Material plafon lapuk menggantung tepat di atas area belajar siswa."}
    ]'::jsonb,
    '[
      "Periksa tingkat pelapukan balok kuda-kuda utama dan sambungan ring balk.",
      "Pastikan pengosongan ruang kelas terdampak sebelum perbaikan struktural dimulai.",
      "Ukur luas bentang atap yang perlu diganti total beserta plafon.",
      "Cek jalur kabel lampu di atas plafon agar aman dari korsleting akibat kebocoran."
    ]'::jsonb,
    FALSE,
    5, 5, 4, 4, 4.70, TRUE, TRUE,
    '[
      {"item": "Periksa tingkat pelapukan balok kuda-kuda utama dan sambungan ring balk.", "checked": true},
      {"item": "Pastikan pengosongan ruang kelas terdampak sebelum perbaikan struktural dimulai.", "checked": true},
      {"item": "Ukur luas bentang atap yang perlu diganti total beserta plafon.", "checked": true},
      {"item": "Cek jalur kabel lampu di atas plafon agar aman dari korsleting akibat kebocoran.", "checked": true}
    ]'::jsonb,
    'Hasil inspeksi lapangan mengonfirmasi kerusakan berat >45% dan bahaya runtuh langsung. Ruang kelas sementara dialihkan.',
    'verified',
    NOW() - INTERVAL '10 days',
    NOW() - INTERVAL '8 days'
  ),

  -- Report #2: 3T Small Remote School (<30 siswa) with B=5 Fast-Track (Skor 3.80 => Fast-Track #2, beats large school!)
  (
    '22222222-2222-4222-8222-000000000002',
    'SCP-20261116-0002',
    '11111111-1111-4111-8111-000000000008',
    'kelistrikan',
    'seluruh_sekolah',
    'Kabel instalasi listrik utama terkelupas dan panel MCB terbuka tepat di dinding selasar yang sering basah terkena tampias hujan.',
    28, 1,
    '[
      {"index": 0, "url": "https://placehold.co/1280x720/1e293b/f8fafc?text=SDN+Panyindangan+3T+-+Wide+Shot", "size_kb": 142, "shot_type": "wide_shot"},
      {"index": 1, "url": "https://placehold.co/1280x720/7f1d1d/fef2f2?text=Detail+Panel+MCB+Terbuka+Basah", "size_kb": 136, "shot_type": "damage_detail"}
    ]'::jsonb,
    '[]'::jsonb,
    NOW() - INTERVAL '6 days',
    -7.456500, 107.352200, 1277, FALSE, TRUE,
    'korwil_3t',
    'completed', 'gemini-3.5-flash', 'Berat', 5, 5, 0.880,
    '[Observasi Visual] Foto #1 memperlihatkan fasad bangunan SDN Panyindangan di wilayah 3T Cidaun, sedangkan Foto #2 menunjukkan kotak panel MCB tanpa penutup pelindung dengan konduktor kabel terkelupas menempel pada dinding selasar yang lembap terkena tampias hujan.
[Rasionalisasi K (Permen PUPR 22/2018)] Kerusakan sistem distribusi listrik utama beserta hilangnya isolasi pengaman melumpuhkan kelayakan utilitas bangunan secara menyeluruh, sesuai kategori Kerusakan Berat (K = 5) merujuk Permen PUPR No. 22/PRT/M/2018.
[Risiko Keselamatan (B)] Paparan langsung kabel bertegangan pada dinding basah di jalur lalu-lalang 28 siswa menciptakan bahaya sengatan listrik fatal dan potensi kebakaran korsleting (indikasi darurat B = 5).
[Mitigasi Darurat Sementara] Matikan segera pemutus arus utama dari meteran, larang siswa mendekati dinding selasar basah, dan pasang penghalang sementara hingga Korwil dan teknisi listrik melakukan penanganan.
[Keterbatasan Visual] Pengukuran tegangan bocor dan kondisi grounding tidak dapat terbaca dari citra; karena koordinat dikirim dari titik sinyal 1,28 km, Korwil Kec. Cidaun wajib memverifikasi kecocokan bangunan fisik di lapangan.',
    '[
      {"photo_index": 1, "label": "Panel MCB terbuka & kabel terkelupas", "box_2d": [250, 340, 720, 680], "point_2d": [470, 510], "severity_point": 5, "hazard_note": "Paparan langsung konduktor aktif di dinding basah berisiko sengatan jiwa."}
    ]'::jsonb,
    '[
      "Verifikasi pemutusan aliran listrik utama sebelum pemeriksaan panel.",
      "Periksa jalur kabel utama yang terpapar air hujan di selasar.",
      "Koordinasikan penggantian kotak MCB kedap air (IP65) dan instalasi ulang.",
      "Cocokkan fisik bangunan dengan Foto #1 karena pengiriman dilakukan dari titik sinyal desa."
    ]'::jsonb,
    FALSE,
    5, 5, 1, 1, 3.80, TRUE, TRUE,
    '[
      {"item": "Verifikasi pemutusan aliran listrik utama sebelum pemeriksaan panel.", "checked": true},
      {"item": "Periksa jalur kabel utama yang terpapar air hujan di selasar.", "checked": true},
      {"item": "Koordinasikan penggantian kotak MCB kedap air (IP65) dan instalasi ulang.", "checked": true},
      {"item": "Cocokkan fisik bangunan dengan Foto #1 karena pengiriman dilakukan dari titik sinyal desa.", "checked": true}
    ]'::jsonb,
    'Diverifikasi Lapis 1 oleh Korwil Kec. Cidaun (3T). Pelapor mengunggah dari titik sinyal terdekat (1,28 km). Kondisi darurat terkonfirmasi.',
    'verified',
    NOW() - INTERVAL '6 days',
    NOW() - INTERVAL '6 days' + INTERVAL '14 hours'
  ),

  -- Report #3: 3T School budgeted (officer overrides K=5 -> K=4, |4-5| <= 1 => ai_officer_agreed = true)
  (
    '22222222-2222-4222-8222-000000000003',
    'SCP-20261028-0003',
    '11111111-1111-4111-8111-000000000007',
    'atap',
    'fasilitas_bersama',
    'Atap seng ruang kelas 1 dan 2 berkarat parah serta banyak lubang bocor sehingga proses KBM terhenti setiap hujan turun.',
    48, 8,
    '[
      {"index": 0, "url": "https://placehold.co/1280x720/1e293b/f8fafc?text=SDN+Datarnagara+3T+-+Wide+Shot", "size_kb": 159, "shot_type": "wide_shot"},
      {"index": 1, "url": "https://placehold.co/1280x720/9a3412/fff7ed?text=Detail+Atap+Seng+Korosi+Bocor", "size_kb": 145, "shot_type": "damage_detail"}
    ]'::jsonb,
    '[]'::jsonb,
    NOW() - INTERVAL '25 days',
    -7.467100, 107.239900, 31, TRUE, FALSE,
    'korwil_3t',
    'completed', 'gemini-3.5-flash', 'Berat', 5, 4, 0.810,
    '[Observasi Visual] Foto #1 menunjukkan deretan ruang kelas SDN Datarnagara di wilayah 3T Cidaun, dan Foto #2 menampilkan lembaran atap seng yang mengalami korosi menyeluruh dengan beberapa lubang tembus besar di atas ruang kelas 1 dan 2.
[Rasionalisasi K (Permen PUPR 22/2018)] Kerusakan penutup atap melampaui sebagian besar bidang pelindung ruangan dan berpotensi melemahkan kaso kayu di bawahnya, sehingga AI memberi indikasi awal Berat (K = 5) merujuk Permen PUPR No. 22/PRT/M/2018.
[Risiko Keselamatan (B)] Lembaran seng berkarat tajam berisiko terlepas tertiup angin kencang serta air hujan menggenangi lantai kelas yang dapat menyebabkan siswa kelas rendah terpeleset (indikasi B = 4).
[Mitigasi Darurat Sementara] Alihkan kegiatan belajar ke ruang kelas lain saat hujan deras atau angin kencang, serta hindari menambal seng korosi tanpa papan pijakan yang aman.
[Keterbatasan Visual] Kondisi rangka kuda-kuda kayu di balik lembaran seng tertutup sebagian dari sudut foto; inspeksi fisik Korwil dan tim teknis diperlukan untuk menentukan apakah rangka masih kokoh (skala antara K = 4).',
    '[
      {"photo_index": 1, "label": "Lembaran seng korosi & berlubang", "box_2d": [140, 190, 590, 820], "point_2d": [365, 505], "severity_point": 4, "hazard_note": "Korosi lanjut memperbesar risiko lepasnya atap saat angin kencang."}
    ]'::jsonb,
    '[
      "Periksa kondisi reng, kaso, dan kuda-kuda kayu di bawah penutup atap korosi.",
      "Catat luas penutup atap untuk perhitungan RAB survei teknis Lapis 2.",
      "Pastikan pengamanan sementara ruang kelas 1 dan 2 saat cuaca ekstrem."
    ]'::jsonb,
    FALSE,
    4, 4, 2, 3, 3.55, FALSE, TRUE,
    '[
      {"item": "Periksa kondisi reng, kaso, dan kuda-kuda kayu di bawah penutup atap korosi.", "checked": true},
      {"item": "Catat luas penutup atap untuk perhitungan RAB survei teknis Lapis 2.", "checked": true},
      {"item": "Pastikan pengamanan sementara ruang kelas 1 dan 2 saat cuaca ekstrem.", "checked": true}
    ]'::jsonb,
    'Struktur rangka utama masih cukup kokoh, nilai K disesuaikan menjadi 4 (Sedang-Berat). Lolos survei teknis kabupaten untuk penganggaran.',
    'budgeted',
    NOW() - INTERVAL '25 days',
    NOW() - INTERVAL '24 days'
  ),

  -- Report #4: Large Urban School mild damage (Anti-Bias Proof: D=5 [180 siswa], K=1, B=1, T=1 => Skor 1.60)
  (
    '22222222-2222-4222-8222-000000000004',
    'SCP-20261104-0004',
    '11111111-1111-4111-8111-000000000001',
    'sanitasi',
    'ruang_tertentu',
    'Keran air pada dua bilik toilet siswa sisi timur bocor halus dan cat pintu mulai mengelupas namun saluran pembuangan masih berfungsi.',
    180, 1,
    '[
      {"index": 0, "url": "https://placehold.co/1280x720/1e293b/f8fafc?text=SDN+Ibu+Dewi+6+-+Wide+Shot", "size_kb": 162, "shot_type": "wide_shot"},
      {"index": 1, "url": "https://placehold.co/1280x720/a16207/fefce8?text=Detail+Keran+Bocor+Toilet+Timur", "size_kb": 131, "shot_type": "damage_detail"}
    ]'::jsonb,
    '[]'::jsonb,
    NOW() - INTERVAL '18 days',
    -6.828100, 107.135500, 31, TRUE, FALSE,
    'dinas_kabupaten',
    'completed', 'gemini-3.5-flash-lite', 'Sedang', 3, 2, 0.760,
    '[Observasi Visual] Foto #1 memperlihatkan kompleks bangunan SDN Ibu Dewi 6 dalam kondisi fisik terawat, sedangkan Foto #2 menunjukkan rembesan tetesan air di sambungan keran pada dua bilik toilet timur disertai pengelupasan cat pintu bagian bawah.
[Rasionalisasi K (Permen PUPR 22/2018)] AI mengindikasikan kerusakan non-struktural tingkat awal hingga menengah akibat genangan di sekitar sambungan pipa, namun tanpa retak struktural sehingga petugas berwenang menurunkan ke Ringan (K = 1) sesuai Permen PUPR No. 22/PRT/M/2018.
[Risiko Keselamatan (B)] Risiko terbatas pada permukaan lantai agak basah dan gangguan kenyamanan ringan tanpa potensi cedera serius maupun kegagalan fungsi sanitasi utama (indikasi B = 2).
[Mitigasi Darurat Sementara] Tutup sementara keran yang menetes setelah digunakan, letakkan keset karet anti-selip di depan bilik timur, dan jadwalkan penggantian seal keran lewat pemeliharaan rutin.
[Keterbatasan Visual] Intensitas kebocoran pipa di dalam dinding tidak terlihat dari luar sehingga petugas perlu memeriksa katup utama serta tekanan aliran saat kunjungan lapangan.',
    '[
      {"photo_index": 1, "label": "Sambungan keran air bocor", "box_2d": [420, 380, 680, 610], "point_2d": [540, 495], "severity_point": 2, "hazard_note": "Lantai menjadi licin namun dapat diperbaiki dengan penggantian keran ringan."}
    ]'::jsonb,
    '[
      "Periksa tekanan pipa utama dan kondisi katup penutup air toilet.",
      "Pastikan kelancaran saluran pembuangan dan kondisi septic tank.",
      "Verifikasi apakah kerusakan cukup ditangani dengan pemeliharaan rutin sekolah."
    ]'::jsonb,
    FALSE,
    1, 1, 5, 1, 1.60, FALSE, FALSE,
    '[
      {"item": "Periksa tekanan pipa utama dan kondisi katup penutup air toilet.", "checked": true},
      {"item": "Pastikan kelancaran saluran pembuangan dan kondisi septic tank.", "checked": true},
      {"item": "Verifikasi apakah kerusakan cukup ditangani dengan pemeliharaan rutin sekolah.", "checked": true}
    ]'::jsonb,
    'Setelah peninjauan langsung, kerusakan bersifat minor (K=1, B=1) dan tidak membahayakan. Sudah masuk jadwal perbaikan rutin.',
    'in_progress',
    NOW() - INTERVAL '18 days',
    NOW() - INTERVAL '16 days'
  ),

  -- Report #5: Completed Report with post-repair completion_photos_json
  (
    '22222222-2222-4222-8222-000000000005',
    'SCP-20260923-0005',
    '11111111-1111-4111-8111-000000000003',
    'sanitasi',
    'fasilitas_bersama',
    'Saluran pembuangan 3 bilik WC siswa tersumbat total dan kloset retak sehingga sanitasi sekolah tidak dapat digunakan secara layak.',
    95, 4,
    '[
      {"index": 0, "url": "https://placehold.co/1280x720/1e293b/f8fafc?text=SDN+Sawah+Gede+-+Wide+Shot", "size_kb": 155, "shot_type": "wide_shot"},
      {"index": 1, "url": "https://placehold.co/1280x720/9a3412/fff7ed?text=Detail+Sanitasi+Tersumbat", "size_kb": 148, "shot_type": "damage_detail"}
    ]'::jsonb,
    '[
      {"index": 0, "url": "https://placehold.co/1280x720/166534/f0fdf4?text=Bukti+Selesai+Rehabilitasi+Toilet+SDN+Sawah+Gede", "size_kb": 161}
    ]'::jsonb,
    NOW() - INTERVAL '60 days',
    -6.778300, 107.197600, 40, TRUE, FALSE,
    'dinas_kabupaten',
    'completed', 'gemini-3.5-flash', 'Sedang', 3, 3, 0.890,
    '[Observasi Visual] Foto #1 menunjukkan area blok sanitasi SDN Sawah Gede secara utuh, sementara Foto #2 memperlihatkan kloset retak dan genangan limbah cair akibat saluran pembuangan tiga bilik WC tersumbat total.
[Rasionalisasi K (Permen PUPR 22/2018)] Kerusakan utilitas sanitasi bersama dan perlengkapan saniter melumpuhkan fungsi tiga bilik utama namun struktur bangunan dinding dan atap tetap aman, sesuai Kerusakan Sedang (K = 3, >30-45%) merujuk Permen PUPR No. 22/PRT/M/2018.
[Risiko Keselamatan (B)] Limbah menggenang menimbulkan risiko gangguan kesehatan lingkungan, bau menyengat di sekitar kelas, serta bahaya terpeleset bagi 95 siswa pengguna (indikasi B = 3).
[Mitigasi Darurat Sementara] Kunci sementara ketiga bilik yang tersumbat, arahkan siswa ke fasilitas sanitasi guru atau bilik cadangan yang berfungsi, dan bersihkan area selasar dengan disinfektan.
[Keterbatasan Visual] Jalur pipa pembuangan bawah tanah menuju tangki septik tidak terlihat pada foto sehingga pembongkaran terbatas dan uji kelancaran aliran wajib dicek langsung saat survei.',
    '[
      {"photo_index": 1, "label": "Kloset retak & genangan limbah", "box_2d": [460, 260, 840, 720], "point_2d": [650, 490], "severity_point": 3, "hazard_note": "Berisiko menimbulkan gangguan kesehatan dan bau menyengat di area kelas."}
    ]'::jsonb,
    '[
      "Cek kondisi pipa saluran menuju septic tank untuk memastikan tidak pecah.",
      "Verifikasi kebutuhan penggantian kloset dan pelapisan ulang lantai kedap air.",
      "Uji kelancaran aliran pembuangan dan ventilasi udara pasca-rehabilitasi."
    ]'::jsonb,
    FALSE,
    3, 3, 3, 2, 2.85, FALSE, TRUE,
    '[
      {"item": "Cek kondisi pipa saluran menuju septic tank untuk memastikan tidak pecah.", "checked": true},
      {"item": "Verifikasi kebutuhan penggantian kloset dan pelapisan ulang lantai kedap air.", "checked": true},
      {"item": "Uji kelancaran aliran pembuangan dan ventilasi udara pasca-rehabilitasi.", "checked": true}
    ]'::jsonb,
    'Rehabilitasi 3 bilik WC dan perbaikan saluran pembuangan telah tuntas serta difoto sebagai bukti penyelesaian publik.',
    'completed',
    NOW() - INTERVAL '60 days',
    NOW() - INTERVAL '58 days'
  ),

  -- Report #6: Pending verification (submitted, low AI confidence < 0.70, suspected emergency B=5)
  (
    '22222222-2222-4222-8222-000000000006',
    'SCP-20261122-0006',
    '11111111-1111-4111-8111-000000000004',
    'kelistrikan',
    'ruang_tertentu',
    'Stop kontak dan kabel lampu ruang kelas 3 dan 4 mengeluarkan percikan saat sakelar dinyalakan ketika dinding lembap.',
    64, 0,
    '[
      {"index": 0, "url": "https://placehold.co/1280x720/1e293b/f8fafc?text=SDN+Kubang+-+Wide+Shot", "size_kb": 152, "shot_type": "wide_shot"},
      {"index": 1, "url": "https://placehold.co/1280x720/7f1d1d/fef2f2?text=Detail+Stop+Kontak+Hangus", "size_kb": 144, "shot_type": "damage_detail"}
    ]'::jsonb,
    '[]'::jsonb,
    NOW() - INTERVAL '12 hours',
    -6.741100, 107.044600, 31, TRUE, FALSE,
    NULL,
    'completed', 'gemini-3.5-flash', 'Sedang', 3, 5, 0.620,
    '[Observasi Visual] Foto #1 menunjukkan ruang kelas SDN Kubang dari sisi luar, sedangkan Foto #2 menampilkan jejak noda hangus di sekitar stop kontak pada dinding bercak lembap ruang kelas 3 dan 4.
[Rasionalisasi K (Permen PUPR 22/2018)] Kerusakan terlokalisasi pada titik instalasi stop kontak dan jalur sakelar dua ruang kelas sehingga diindikasikan Kerusakan Sedang (K = 3) pada komponen utilitas listrik merujuk Permen PUPR No. 22/PRT/M/2018.
[Risiko Keselamatan (B)] Adanya bekas hangus disertai riwayat percikan api di dinding lembap menimbulkan ancaman sengatan listrik dan kebakaran mendadak bagi 64 siswa (dugaan kritis B = 5, menunggu verifikasi lapangan).
[Mitigasi Darurat Sementara] Matikan jalur MCB khusus ruang kelas 3 dan 4 segera, larang penggunaan stop kontak maupun sakelar yang bermasalah, dan pindahkan sementara aktivitas belajar hingga pengecekan fisik selesai.
[Keterbatasan Visual] Keyakinan visual rendah (62%, di bawah ambang 70%) akibat pencahayaan ruang kurang tajam dan kabel tanam berada di balik plesteran; laporan otomatis ditandai Telaah Manual agar petugas memeriksa langsung.',
    '[
      {"photo_index": 1, "label": "Bekas hangus stop kontak", "box_2d": [350, 410, 600, 620], "point_2d": [475, 515], "severity_point": 5, "hazard_note": "Indikasi percikan korsleting pada dinding lembap berpotensi memicu kebakaran."}
    ]'::jsonb,
    '[
      "Pastikan pemutusan jalur MCB ruang kelas 3-4 sebelum membuka rumah stop kontak.",
      "Periksa tingkat kelembapan dinding dan kondisi isolasi kabel tanam di ruang kelas 3-4.",
      "Uji kestabilan MCB serta ganti stop kontak dan sakelar dengan perangkat berstandar SNI."
    ]'::jsonb,
    TRUE,
    NULL, NULL, 3, 1, 3.40, FALSE, NULL,
    '[]'::jsonb,
    NULL,
    'submitted',
    NOW() - INTERVAL '12 hours',
    NULL
  )
ON CONFLICT (report_code) DO NOTHING;

-- 4. Status History Timeline Entries for all 6 Seed Reports
INSERT INTO report_status_history (id, report_id, from_status, to_status, changed_by_role, note, created_at)
VALUES
  -- Report #1
  ('44444444-4444-4444-8444-000000000001', '22222222-2222-4222-8222-000000000001', NULL, 'submitted', 'kepala_sekolah', 'Laporan kerusakan atap kelas 4-6 dikirim disertai 3 foto bukti.', NOW() - INTERVAL '10 days'),
  ('44444444-4444-4444-8444-000000000002', '22222222-2222-4222-8222-000000000001', 'submitted', 'verified', 'admin_dinas', 'Terverifikasi Dinas Kabupaten sebagai Darurat Keselamatan (B=5, K=5).', NOW() - INTERVAL '8 days'),

  -- Report #2 (3T Fast-Track)
  ('44444444-4444-4444-8444-000000000003', '22222222-2222-4222-8222-000000000002', NULL, 'submitted', 'kepala_sekolah', 'Laporan darurat panel MCB terbuka di SDN Panyindangan (3T).', NOW() - INTERVAL '6 days'),
  ('44444444-4444-4444-8444-000000000004', '22222222-2222-4222-8222-000000000002', 'submitted', 'verified', 'korwil_3t', 'Verifikasi Lapis 1 oleh Korwil Kec. Cidaun mengonfirmasi status Darurat Keselamatan (B=5).', NOW() - INTERVAL '6 days' + INTERVAL '14 hours'),

  -- Report #3 (3T Budgeted)
  ('44444444-4444-4444-8444-000000000005', '22222222-2222-4222-8222-000000000003', NULL, 'submitted', 'kepala_sekolah', 'Laporan kerusakan atap seng korosi di SDN Datarnagara (3T).', NOW() - INTERVAL '25 days'),
  ('44444444-4444-4444-8444-000000000006', '22222222-2222-4222-8222-000000000003', 'submitted', 'verified', 'korwil_3t', 'Verifikasi Lapis 1 oleh Korwil Cidaun: K=4, B=4.', NOW() - INTERVAL '24 days'),
  ('44444444-4444-4444-8444-000000000007', '22222222-2222-4222-8222-000000000003', 'verified', 'budgeted', 'admin_dinas', 'Lolos survei teknis Lapis 2 kabupaten dan masuk alokasi anggaran revitalisasi.', NOW() - INTERVAL '14 days'),

  -- Report #4 (In Progress)
  ('44444444-4444-4444-8444-000000000008', '22222222-2222-4222-8222-000000000004', NULL, 'submitted', 'kepala_sekolah', 'Laporan kebocoran keran toilet timur SDN Ibu Dewi 6.', NOW() - INTERVAL '18 days'),
  ('44444444-4444-4444-8444-000000000009', '22222222-2222-4222-8222-000000000004', 'submitted', 'verified', 'admin_dinas', 'Terverifikasi sebagai kerusakan ringan (K=1, B=1).', NOW() - INTERVAL '16 days'),
  ('44444444-4444-4444-8444-000000000010', '22222222-2222-4222-8222-000000000004', 'verified', 'budgeted', 'admin_dinas', 'Dialokasikan pada pos pemeliharaan rutin sanitasi.', NOW() - INTERVAL '10 days'),
  ('44444444-4444-4444-8444-000000000011', '22222222-2222-4222-8222-000000000004', 'budgeted', 'in_progress', 'admin_dinas', 'Pekerjaan penggantian keran dan perbaikan pintu sedang berlangsung.', NOW() - INTERVAL '4 days'),

  -- Report #5 (Completed)
  ('44444444-4444-4444-8444-000000000012', '22222222-2222-4222-8222-000000000005', NULL, 'submitted', 'kepala_sekolah', 'Laporan sanitasi tersumbat dan kloset retak di SDN Sawah Gede.', NOW() - INTERVAL '60 days'),
  ('44444444-4444-4444-8444-000000000013', '22222222-2222-4222-8222-000000000005', 'submitted', 'verified', 'admin_dinas', 'Terverifikasi Dinas Kabupaten (K=3, B=3).', NOW() - INTERVAL '58 days'),
  ('44444444-4444-4444-8444-000000000014', '22222222-2222-4222-8222-000000000005', 'verified', 'budgeted', 'admin_dinas', 'Masuk anggaran rehabilitasi sanitasi triwulan berjalan.', NOW() - INTERVAL '48 days'),
  ('44444444-4444-4444-8444-000000000015', '22222222-2222-4222-8222-000000000005', 'budgeted', 'in_progress', 'admin_dinas', 'Tim pelaksana memulai pembongkaran saluran dan penggantian kloset.', NOW() - INTERVAL '35 days'),
  ('44444444-4444-4444-8444-000000000016', '22222222-2222-4222-8222-000000000005', 'in_progress', 'completed', 'admin_dinas', 'Perbaikan sanitasi selesai 100% dan foto bukti pasca-perbaikan telah diunggah.', NOW() - INTERVAL '20 days'),

  -- Report #6 (Submitted — Pending Verification)
  ('44444444-4444-4444-8444-000000000017', '22222222-2222-4222-8222-000000000006', NULL, 'submitted', 'kepala_sekolah', 'Laporan dugaan bahaya kelistrikan di SDN Kubang menunggu verifikasi lapangan.', NOW() - INTERVAL '12 hours')
ON CONFLICT (id) DO NOTHING;
