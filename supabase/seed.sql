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
    'completed', 'gemini-3.8-flash', 'Berat', 5, 5, 0.920,
    'Teridentifikasi lendutan berat pada kuda-kuda kayu dan runtuhan plafon yang berisiko roboh langsung menimpa peserta didik.',
    '[
      {"photo_index": 1, "label": "Kuda-kuda atap melendut", "box_2d": [180, 210, 560, 790], "point_2d": [360, 500], "severity_point": 5, "hazard_note": "Struktur penopang atap melemah dan berpotensi runtuh sewaktu-waktu."},
      {"photo_index": 2, "label": "Plafon berlubang & gantung", "box_2d": [120, 300, 480, 740], "point_2d": [290, 520], "severity_point": 5, "hazard_note": "Material plafon lapuk menggantung tepat di atas area belajar siswa."}
    ]'::jsonb,
    '[
      "Periksa tingkat pelapukan balok kuda-kuda utama dan sambungan ring balk.",
      "Pastikan pengosongan ruang kelas terdampak sebelum perbaikan struktural dimulai.",
      "Ukur luas bentang atap yang perlu diganti total beserta plafon."
    ]'::jsonb,
    FALSE,
    5, 5, 4, 4, 4.70, TRUE, TRUE,
    '[
      {"item": "Periksa tingkat pelapukan balok kuda-kuda utama dan sambungan ring balk.", "checked": true},
      {"item": "Pastikan pengosongan ruang kelas terdampak sebelum perbaikan struktural dimulai.", "checked": true},
      {"item": "Ukur luas bentang atap yang perlu diganti total beserta plafon.", "checked": true}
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
    'completed', 'gemini-3.8-flash', 'Berat', 5, 5, 0.880,
    'Panel listrik terbuka dengan isolasi kabel terkelupas di area lembap menimbulkan bahaya sengatan listrik dan korsleting fatal.',
    '[
      {"photo_index": 1, "label": "Panel MCB terbuka & kabel terkelupas", "box_2d": [250, 340, 720, 680], "point_2d": [470, 510], "severity_point": 5, "hazard_note": "Paparan langsung konduktor aktif di dinding basah berisiko sengatan jiwa."}
    ]'::jsonb,
    '[
      "Verifikasi pemutusan aliran listrik utama sebelum pemeriksaan panel.",
      "Periksa jalur kabel utama yang terpapar air hujan di selasar.",
      "Koordinasikan penggantian kotak MCB kedap air dan instalasi ulang."
    ]'::jsonb,
    FALSE,
    5, 5, 1, 1, 3.80, TRUE, TRUE,
    '[
      {"item": "Verifikasi pemutusan aliran listrik utama sebelum pemeriksaan panel.", "checked": true},
      {"item": "Periksa jalur kabel utama yang terpapar air hujan di selasar.", "checked": true},
      {"item": "Koordinasikan penggantian kotak MCB kedap air dan instalasi ulang.", "checked": true}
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
    'completed', 'gemini-3.8-flash', 'Berat', 5, 4, 0.810,
    'Penutup atap mengalami korosi luas dengan bukaan lubang besar yang memicu kebocoran masif dan risiko jatuhnya lembaran atap.',
    '[
      {"photo_index": 1, "label": "Lembaran seng korosi & berlubang", "box_2d": [140, 190, 590, 820], "point_2d": [365, 505], "severity_point": 4, "hazard_note": "Korosi lanjut memperbesar risiko lepasnya atap saat angin kencang."}
    ]'::jsonb,
    '[
      "Periksa kondisi reng dan kaso kayu di bawah penutup atap korosi.",
      "Catat luas penutup atap untuk perhitungan RAB survei teknis Lapis 2."
    ]'::jsonb,
    FALSE,
    4, 4, 2, 3, 3.55, FALSE, TRUE,
    '[
      {"item": "Periksa kondisi reng dan kaso kayu di bawah penutup atap korosi.", "checked": true},
      {"item": "Catat luas penutup atap untuk perhitungan RAB survei teknis Lapis 2.", "checked": true}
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
    'Terlihat kebocoran keran dan genangan ringan pada lantai toilet tanpa indikasi kerusakan struktur atau bahaya berat.',
    '[
      {"photo_index": 1, "label": "Sambungan keran air bocor", "box_2d": [420, 380, 680, 610], "point_2d": [540, 495], "severity_point": 2, "hazard_note": "Lantai menjadi licin namun dapat diperbaiki dengan penggantian keran ringan."}
    ]'::jsonb,
    '[
      "Periksa tekanan pipa utama dan kondisi katup penutup air toilet.",
      "Pastikan kelancaran saluran pembuangan dan kondisi septic tank."
    ]'::jsonb,
    FALSE,
    1, 1, 5, 1, 1.60, FALSE, FALSE,
    '[
      {"item": "Periksa tekanan pipa utama dan kondisi katup penutup air toilet.", "checked": true},
      {"item": "Pastikan kelancaran saluran pembuangan dan kondisi septic tank.", "checked": true}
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
    'completed', 'gemini-3.8-flash', 'Sedang', 3, 3, 0.890,
    'Fasilitas sanitasi mengalami sumbatan dan keretakan kloset yang mengganggu kesehatan dasar serta kebersihan lingkungan belajar.',
    '[
      {"photo_index": 1, "label": "Kloset retak & genangan limbah", "box_2d": [460, 260, 840, 720], "point_2d": [650, 490], "severity_point": 3, "hazard_note": "Berisiko menimbulkan gangguan kesehatan dan bau menyengat di area kelas."}
    ]'::jsonb,
    '[
      "Cek kondisi pipa saluran menuju septic tank untuk memastikan tidak pecah.",
      "Verifikasi kebutuhan penggantian kloset dan pelapisan ulang lantai kedap air."
    ]'::jsonb,
    FALSE,
    3, 3, 3, 2, 2.85, FALSE, TRUE,
    '[
      {"item": "Cek kondisi pipa saluran menuju septic tank untuk memastikan tidak pecah.", "checked": true},
      {"item": "Verifikasi kebutuhan penggantian kloset dan pelapisan ulang lantai kedap air.", "checked": true}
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
    'completed', 'gemini-3.8-flash', 'Sedang', 3, 5, 0.620,
    'Tampak bekas hangus pada stop kontak di dinding lembap, namun pencahayaan foto kurang tajam sehingga memerlukan peninjauan manual segera.',
    '[
      {"photo_index": 1, "label": "Bekas hangus stop kontak", "box_2d": [350, 410, 600, 620], "point_2d": [475, 515], "severity_point": 5, "hazard_note": "Indikasi percikan korsleting pada dinding lembap berpotensi memicu kebakaran."}
    ]'::jsonb,
    '[
      "Periksa tingkat kelembapan dinding dan kondisi kabel tanam di ruang kelas 3-4.",
      "Uji kestabilan MCB dan pastikan penggantian stop kontak berstandar SNI."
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
