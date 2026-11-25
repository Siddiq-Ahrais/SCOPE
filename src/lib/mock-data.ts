import type {
  Report,
  School,
  WeightHistoryEntry,
} from "./types";
import { composeAiHazardSummary } from "./ai-analysis";
import { DEFAULT_PRIORITY_WEIGHTS, recalculateReportScores } from "./scoring";

function svgDataUrl(svgBody: string): string {
  const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700" width="1000" height="700">${svgBody}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(full)}`;
}

// Ilustrasi foto SVG ringan untuk demo awal agar DamageOverlayImage langsung akurat secara spasial
const SVG_WIDE_SCHOOL = (schoolName: string, roofDamage = false) =>
  svgDataUrl(`
    <rect width="1000" height="700" fill="#e2e8f0"/>
    <rect y="500" width="1000" height="200" fill="#cbd5e1"/>
    <rect x="140" y="250" width="720" height="270" fill="#f8fafc" stroke="#64748b" stroke-width="6"/>
    <polygon points="100,260 500,110 900,260" fill="${roofDamage ? "#991b1b" : "#b45309"}" stroke="#451a03" stroke-width="6"/>
    ${
      roofDamage
        ? `<path d="M360,185 L440,245 L515,210 L470,155 Z" fill="#1e293b" stroke="#fbbf24" stroke-width="4"/>
           <line x1="380" y1="190" x2="490" y2="235" stroke="#ef4444" stroke-width="5"/>`
        : ""
    }
    <rect x="210" y="330" width="110" height="90" fill="#bae6fd" stroke="#475569" stroke-width="4"/>
    <rect x="445" y="340" width="110" height="180" fill="#92400e" stroke="#451a03" stroke-width="4"/>
    <rect x="680" y="330" width="110" height="90" fill="#bae6fd" stroke="#475569" stroke-width="4"/>
    <rect x="280" y="270" width="440" height="46" rx="6" fill="#1e3a8a"/>
    <text x="500" y="300" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="#ffffff">${schoolName}</text>
  `);

const SVG_ROOF_TRUSS_DAMAGE = svgDataUrl(`
  <rect width="1000" height="700" fill="#334155"/>
  <rect x="40" y="40" width="920" height="620" fill="#475569" stroke="#1e293b" stroke-width="8"/>
  <!-- Plafon dan rangka kayu melendut -->
  <path d="M80,140 Q500,320 920,160" fill="none" stroke="#92400e" stroke-width="26"/>
  <path d="M120,240 L480,380 L880,230" fill="none" stroke="#78350f" stroke-width="18"/>
  <!-- Lubang plafon jebol -->
  <polygon points="360,210 610,230 650,430 330,400" fill="#0f172a" stroke="#ef4444" stroke-width="5"/>
  <!-- Bekas rembesan air pada dinding -->
  <path d="M180,450 C200,520 260,550 240,630 L320,630 C330,540 280,500 260,440 Z" fill="#1e293b" opacity="0.65"/>
  <text x="70" y="640" font-family="sans-serif" font-size="24" fill="#cbd5e1">Foto Detail: Rangka Atap &amp; Plafon Ruang Kelas</text>
`);

const SVG_ELECTRICAL_HAZARD = svgDataUrl(`
  <rect width="1000" height="700" fill="#e2e8f0"/>
  <rect x="80" y="70" width="840" height="560" fill="#f1f5f9" stroke="#94a3b8" stroke-width="6"/>
  <!-- Panel MCB terbakar / terbuka -->
  <rect x="330" y="150" width="320" height="310" rx="8" fill="#cbd5e1" stroke="#334155" stroke-width="8"/>
  <rect x="370" y="200" width="240" height="190" fill="#1e293b"/>
  <!-- Kabel terkelupas menjuntai -->
  <path d="M460,390 C440,480 540,510 510,590" fill="none" stroke="#dc2626" stroke-width="10"/>
  <path d="M510,390 C560,460 470,520 550,595" fill="none" stroke="#2563eb" stroke-width="10"/>
  <!-- Noda hangus -->
  <circle cx="490" cy="270" r="65" fill="#0f172a" opacity="0.75"/>
  <!-- Genangan air di lantai -->
  <ellipse cx="520" cy="600" rx="180" ry="38" fill="#38bdf8" opacity="0.7"/>
  <text x="110" y="120" font-family="sans-serif" font-size="24" fill="#334155">Foto Detail: Panel Listrik &amp; Kabel Terbuka</text>
`);

const SVG_SANITASI_BROKEN = svgDataUrl(`
  <rect width="1000" height="700" fill="#f1f5f9"/>
  <rect x="60" y="60" width="880" height="580" fill="#e2e8f0" stroke="#94a3b8" stroke-width="6"/>
  <!-- Pipa air bocor -->
  <rect x="160" y="140" width="40" height="380" fill="#64748b"/>
  <path d="M200,320 Q280,350 260,520" fill="none" stroke="#0284c7" stroke-width="14"/>
  <!-- Dinding keramik retak -->
  <path d="M480,150 L530,270 L495,380 L560,500" fill="none" stroke="#334155" stroke-width="8"/>
  <ellipse cx="320" cy="560" rx="210" ry="45" fill="#7dd3fc" opacity="0.75"/>
  <text x="90" y="110" font-family="sans-serif" font-size="24" fill="#334155">Foto Detail: Saluran Air &amp; Toilet Siswa</text>
`);

const SVG_COMPLETED_REPAIR = svgDataUrl(`
  <rect width="1000" height="700" fill="#ecfdf5"/>
  <rect x="80" y="80" width="840" height="540" rx="12" fill="#d1fae5" stroke="#059669" stroke-width="8"/>
  <rect x="200" y="170" width="600" height="330" fill="#ffffff" stroke="#10b981" stroke-width="6"/>
  <circle cx="500" cy="335" r="78" fill="#10b981"/>
  <path d="M460,335 L490,365 L548,300" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="500" y="565" text-anchor="middle" font-family="sans-serif" font-size="26" font-weight="bold" fill="#065f46">Bukti Selesai Perbaikan Lapangan</text>
`);

/**
 * 7 Profil SD Negeri di Kabupaten Cianjur (menggunakan NPSN nyata dari referensi.data.kemdikbud.go.id;
 * koordinat & jumlah siswa merupakan data seed pilot awal untuk demonstrasi SCOPE).
 */
export const SEED_SCHOOLS: School[] = [
  {
    id: "sch-wargasari",
    npsn: "20203786",
    name: "SD NEGERI WARGASARI",
    district: "Kec. Cianjur",
    regency: "Kab. Cianjur",
    latitude: -6.8245,
    longitude: 107.1412,
    student_count: 245,
    student_count_source: "referensi_publik",
    is_remote_3t: false,
    updated_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: "sch-ibu-dewi-1",
    npsn: "20204782",
    name: "SD NEGERI IBU DEWI 1",
    district: "Kec. Cianjur",
    regency: "Kab. Cianjur",
    latitude: -6.8178,
    longitude: 107.1394,
    student_count: 420,
    student_count_source: "referensi_publik",
    is_remote_3t: false,
    updated_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: "sch-bojongherang-1",
    npsn: "20204269",
    name: "SD NEGERI BOJONGHERANG 1",
    district: "Kec. Cianjur",
    regency: "Kab. Cianjur",
    latitude: -6.8291,
    longitude: 107.1367,
    student_count: 310,
    student_count_source: "referensi_publik",
    is_remote_3t: false,
    updated_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: "sch-dipawangi",
    npsn: "20204592",
    name: "SD NEGERI DIPAWANGI",
    district: "Kec. Cianjur",
    regency: "Kab. Cianjur",
    latitude: -6.8195,
    longitude: 107.1445,
    student_count: 195,
    student_count_source: "referensi_publik",
    is_remote_3t: false,
    updated_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: "sch-gayam",
    npsn: "20204616",
    name: "SD NEGERI GAYAM",
    district: "Kec. Cianjur",
    regency: "Kab. Cianjur",
    latitude: -6.8132,
    longitude: 107.1338,
    student_count: 165,
    student_count_source: "referensi_publik",
    is_remote_3t: false,
    updated_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: "sch-cidaun-1",
    npsn: "20204840",
    name: "SD NEGERI CIDAUN 1",
    district: "Kec. Cidaun",
    regency: "Kab. Cianjur",
    latitude: -7.4792,
    longitude: 107.3508,
    student_count: 138,
    student_count_source: "referensi_publik",
    is_remote_3t: true,
    updated_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: "sch-budiasih",
    npsn: "69883599",
    name: "SD NEGERI BUDIASIH",
    district: "Kec. Naringgul",
    regency: "Kab. Cianjur",
    latitude: -7.3198,
    longitude: 107.4021,
    student_count: 42,
    student_count_source: "input_manual",
    is_remote_3t: true,
    updated_at: "2026-10-01T08:00:00.000Z",
  },
];

export const SEED_WEIGHT_HISTORY: WeightHistoryEntry[] = [
  {
    id: "wh-init",
    weight_config_id: 1,
    w_damage: 0.35,
    w_safety: 0.35,
    w_students: 0.15,
    w_waiting: 0.15,
    changed_by_role: "Sistem Default",
    reason: "Konfigurasi bobot awal sesuai rubrik Proposal STACK 2026 (35/35/15/15).",
    created_at: "2026-11-01T00:00:00.000Z",
  },
];

const RAW_SEED_REPORTS: Report[] = [
  {
    id: "rep-001",
    report_code: "SCP-2026-001",
    school_id: "sch-wargasari",
    category: "atap",
    damage_scope: "fasilitas_bersama",
    description:
      "Kuda-kuda kayu atap ruang kelas 4 dan 5 lapuk berat disertai plafon jebol seluas hampir separuh ruangan, berisiko roboh saat hujan angin.",
    affected_students: 120,
    existing_wait_months: 14,
    photos_json: [
      {
        index: 0,
        url: SVG_WIDE_SCHOOL("SDN WARGASARI", true),
        size_kb: 168,
        shot_type: "wide_shot",
        original_size_kb: 3420,
      },
      {
        index: 1,
        url: SVG_ROOF_TRUSS_DAMAGE,
        size_kb: 154,
        shot_type: "damage_detail",
        original_size_kb: 2890,
      },
    ],
    completion_photos_json: [],
    privacy_attested_at: "2026-11-10T02:10:00.000Z",
    reported_lat: -6.8246,
    reported_lng: 107.1414,
    distance_from_school_m: 25,
    location_verified: true,
    needs_field_verification: false,
    verification_tier: "dinas_kabupaten",
    ai_status: "completed",
    ai_model_used: "gemini-2.5-flash",
    ai_severity: "Berat",
    ai_recommended_k: 5,
    ai_recommended_b: 5,
    ai_confidence: 0.93,
    ai_hazard_summary: composeAiHazardSummary(
      {
        visual_observation:
          "Pada Foto #1 (tampak depan) terlihat bukaan genteng dan reng yang melorot di bagian tengah fasad, sedangkan Foto #2 (detail ruang kelas) memperlihatkan balok kuda-kuda kayu melendut ekstrem disertai lubang plafon jebol di atas area duduk siswa serta rembesan lembap memanjang pada dinding penyangga.",
        k_rationale:
          "Kerusakan mencakup elemen struktural penopang atap (kuda-kuda/gording) dan penutup plafon dalam luasan masif, sehingga selaras dengan indikasi Kerusakan Berat (K = 5, >45%) menurut kategori visual Permen PUPR No. 22/PRT/M/2018.",
        safety_risk_b:
          "Deformasi rangka kayu yang menahan beban genteng di atas ruang belajar aktif menimbulkan ancaman keruntuhan mendadak sewaktu-waktu, terutama saat hujan lebat atau angin kencang (indikasi kritis B = 5).",
        interim_mitigation:
          "Segera kosongkan ruang kelas 4 dan 5, pasang garis pembatas di selasar depan, dan pindahkan sementara kegiatan belajar ke perpustakaan atau sistem shift hingga tim teknis Dinas melakukan pembongkaran aman.",
        visual_limitations:
          "Keyakinan visual tinggi (93%) untuk kondisi plafon terbuka, namun sambungan baut kuda-kuda di balik genteng dan tingkat kelapukan rayap di bagian dalam balok tetap wajib diperiksa fisik secara langsung oleh petugas.",
      },
      "Kerusakan berat pada rangka atap dan plafon ruang kelas dengan risiko runtuh langsung."
    ),
    ai_detections_json: [
      {
        photo_index: 0,
        label: "Atap fasad bangunan berlubang",
        box_2d: [215, 355, 360, 520],
        point_2d: [285, 440],
        severity_point: 4,
        hazard_note: "Bagian genteng dan reng terbuka tampak dari tampilan luar.",
      },
      {
        photo_index: 1,
        label: "Plafon jebol & kuda-kuda patah",
        box_2d: [290, 325, 625, 655],
        point_2d: [455, 490],
        severity_point: 5,
        hazard_note: "Lubang terbuka lebar di atas area duduk siswa, ancaman roboh langsung.",
      },
      {
        photo_index: 1,
        label: "Rembesan lembap pada dinding penyangga",
        box_2d: [620, 175, 905, 330],
        point_2d: [760, 255],
        severity_point: 3,
        hazard_note: "Rembesan air hujan melemahkan plesteran dinding penyangga.",
      },
    ],
    ai_checklist_json: [
      "Periksa kondisi kuda-kuda utama, gording, dan sambungan kayu penyangga dari potensi patah mendadak.",
      "Pastikan ruang kelas 4 dan 5 telah dikosongkan sementara serta dipasangi pembatas akses siswa.",
      "Ukur bentangan area atap dan plafon yang terlepas untuk estimasi volume penggantian rangka.",
      "Cek kondisi instalasi kabel lampu di atas plafon untuk memastikan tidak terjadi korsleting akibat rembesan.",
    ],
    ai_needs_manual_review: false,
    final_k: 5,
    final_b: 5,
    score_d: 4,
    score_t: 4,
    priority_score: 4.7,
    is_safety_fast_track: true,
    ai_officer_agreed: true,
    checklist_progress_json: [true, true, true, true],
    officer_notes:
      "Hasil pengecekan lapangan mengonfirmasi kondisi kritis. Kelas 4B dipindah sementara ke perpustakaan sambil menunggu perbaikan darurat.",
    status: "in_progress",
    created_at: "2026-11-10T02:12:00.000Z",
    verified_at: "2026-11-10T06:30:00.000Z",
    updated_at: "2026-11-15T09:00:00.000Z",
    status_history: [
      {
        id: "sh-001-1",
        report_id: "rep-001",
        from_status: null,
        to_status: "submitted",
        changed_by_role: "Kepala Sekolah",
        note: "Laporan multi-foto dikirim dari lokasi sekolah.",
        created_at: "2026-11-10T02:12:00.000Z",
      },
      {
        id: "sh-001-2",
        report_id: "rep-001",
        from_status: "submitted",
        to_status: "verified",
        changed_by_role: "Verifikator Dinas",
        note: "Ditetapkan K=5, B=5 (Darurat Keselamatan).",
        created_at: "2026-11-10T06:30:00.000Z",
      },
      {
        id: "sh-001-3",
        report_id: "rep-001",
        from_status: "verified",
        to_status: "budgeted",
        changed_by_role: "Admin Dinas",
        note: "Masuk alokasi tanggap darurat sarpras triwulan IV.",
        created_at: "2026-11-12T04:15:00.000Z",
      },
      {
        id: "sh-001-4",
        report_id: "rep-001",
        from_status: "budgeted",
        to_status: "in_progress",
        changed_by_role: "Admin Dinas",
        note: "Pekerjaan pembongkaran rangka atap lapuk dimulai.",
        created_at: "2026-11-15T09:00:00.000Z",
      },
    ],
  },
  {
    id: "rep-002",
    report_code: "SCP-2026-002",
    school_id: "sch-budiasih",
    category: "atap",
    damage_scope: "ruang_tertentu",
    description:
      "Sekolah terpencil di Naringgul dengan 25 siswa kelas 1-2 terdampak atap bocor parah dan penyangga rapuh. Laporan dikirim dari balai desa untuk mendapat sinyal.",
    affected_students: 25,
    existing_wait_months: 1,
    photos_json: [
      {
        index: 0,
        url: SVG_WIDE_SCHOOL("SDN BUDIASIH (3T)", true),
        size_kb: 142,
        shot_type: "wide_shot",
        original_size_kb: 2450,
      },
      {
        index: 1,
        url: SVG_ROOF_TRUSS_DAMAGE,
        size_kb: 138,
        shot_type: "damage_detail",
        original_size_kb: 2100,
      },
    ],
    completion_photos_json: [],
    privacy_attested_at: "2026-11-14T03:00:00.000Z",
    reported_lat: -7.309,
    reported_lng: 107.405,
    distance_from_school_m: 1242,
    location_verified: false,
    needs_field_verification: true,
    verification_tier: "korwil_3t",
    ai_status: "completed",
    ai_model_used: "gemini-2.5-flash",
    ai_severity: "Berat",
    ai_recommended_k: 5,
    ai_recommended_b: 4,
    ai_confidence: 0.87,
    ai_hazard_summary: composeAiHazardSummary(
      {
        visual_observation:
          "Foto #1 (tampak depan SDN Budiasih) menampilkan celah terbuka pada bidang atap utama, dan Foto #2 (detail ruang kelas 1–2) menunjukkan rangka kayu yang melengkung disertai lubang plafon cukup lebar di atas bangku siswa.",
        k_rationale:
          "Terdapat indikasi kerusakan struktural pada penopang atap dan penutup plafon yang mengganggu fungsi ruang belajar secara menyeluruh, sesuai kategori Kerusakan Berat (K = 5) pada rujukan visual Permen PUPR No. 22/PRT/M/2018.",
        safety_risk_b:
          "Reng dan papan plafon yang lapuk berisiko tinggi terlepas dan mencederai siswa kelas rendah dalam waktu dekat apabila terbebani air hujan deras atau hembusan angin pegunungan (indikasi B = 4).",
        interim_mitigation:
          "Pindahkan sementara bangku siswa menjauh dari zona bawah plafon terbuka, pasang terpal darurat bila memungkinkan tanpa naik ke rangka rapuh, dan hentikan penggunaan ruang saat hujan deras.",
        visual_limitations:
          "Karena koordinat laporan dikirim dari titik sinyal balai desa (1,24 km), Korwil Kecamatan Naringgul wajib mencocokkan fisik papan nama pada Foto #1 serta memeriksa kelembapan balok ring atas secara langsung.",
      },
      "Kerusakan berat pada penutup atap dan rangka kayu berpotensi menjatuhkan material saat jam belajar."
    ),
    ai_detections_json: [
      {
        photo_index: 1,
        label: "Kerusakan plafon & rangka atap",
        box_2d: [290, 325, 625, 655],
        point_2d: [455, 490],
        severity_point: 5,
        hazard_note: "Area terbuka tepat di atas ruang KBM kelas rendah.",
      },
    ],
    ai_checklist_json: [
      "Konfirmasi kecocokan bangunan dan papan nama SDN Budiasih melalui kunjungan Korwil Kec. Naringgul.",
      "Periksa kestabilan kaso, reng, dan balok penyangga dari pelapukan akibat rembesan hujan.",
      "Pastikan pengaturan ruang belajar sementara yang aman bagi 25 siswa kelas 1–2.",
    ],
    ai_needs_manual_review: false,
    final_k: 5,
    final_b: 4,
    score_d: 1,
    score_t: 1,
    priority_score: 3.45,
    is_safety_fast_track: false,
    ai_officer_agreed: true,
    checklist_progress_json: [true, true, true],
    officer_notes:
      "Diverifikasi Lapis 1 oleh Korwil Kec. Naringgul (jalur 3T). Jarak 1,24 km wajar karena titik sinyal berada di jalan kecamatan.",
    status: "verified",
    created_at: "2026-11-14T03:05:00.000Z",
    verified_at: "2026-11-14T07:20:00.000Z",
    updated_at: "2026-11-14T07:20:00.000Z",
    status_history: [
      {
        id: "sh-002-1",
        report_id: "rep-002",
        from_status: null,
        to_status: "submitted",
        changed_by_role: "Kepala Sekolah",
        note: "Dikirim dari titik sinyal terdekat (1,24 km dari sekolah).",
        created_at: "2026-11-14T03:05:00.000Z",
      },
      {
        id: "sh-002-2",
        report_id: "rep-002",
        from_status: "submitted",
        to_status: "verified",
        changed_by_role: "Korwil 3T Kec. Naringgul",
        note: "Verifikasi berjenjang Lapis 1 selesai: K=5, B=4.",
        created_at: "2026-11-14T07:20:00.000Z",
      },
    ],
  },
  {
    id: "rep-003",
    report_code: "SCP-2026-003",
    school_id: "sch-ibu-dewi-1",
    category: "atap",
    damage_scope: "ruang_tertentu",
    description:
      "Terdapat rembesan ringan di sudut plafon ruang UKS (1 ruangan, berdampak hanya pada ±28 siswa yang bergantian memakai ruangan). Struktur utama aman.",
    affected_students: 28,
    existing_wait_months: 1,
    photos_json: [
      {
        index: 0,
        url: SVG_WIDE_SCHOOL("SDN IBU DEWI 1", false),
        size_kb: 161,
        shot_type: "wide_shot",
        original_size_kb: 3100,
      },
    ],
    completion_photos_json: [],
    privacy_attested_at: "2026-11-16T04:00:00.000Z",
    reported_lat: -6.8179,
    reported_lng: 107.1395,
    distance_from_school_m: 16,
    location_verified: true,
    needs_field_verification: false,
    verification_tier: "dinas_kabupaten",
    ai_status: "completed",
    ai_model_used: "gemini-2.0-flash",
    ai_severity: "Ringan",
    ai_recommended_k: 1,
    ai_recommended_b: 1,
    ai_confidence: 0.89,
    ai_hazard_summary: composeAiHazardSummary(
      {
        visual_observation:
          "Foto #1 (tampak depan SDN Ibu Dewi 1) memperlihatkan profil atap dan dinding utama masih lurus serta utuh tanpa bukaan besar, selaras dengan uraian rembesan ringan lokal pada satu sudut ruang UKS.",
        k_rationale:
          "Tidak ditemukan tanda deformasi komponen struktural maupun kerusakan luas; kondisi terbatas pada elemen non-struktural minor sehingga sesuai dengan Kerusakan Ringan (K = 1, <=30%) mengacu Permen PUPR No. 22/PRT/M/2018.",
        safety_risk_b:
          "Dampak terbatas pada gangguan kenyamanan ringan di ruang UKS saat hujan tanpa ancaman cedera fisik maupun gangguan struktur (indikasi B = 1).",
        interim_mitigation:
          "Letakkan wadah penampung tetesan di sudut ruangan, bersihkan talang air dari tumpukan daun, dan rapikan susunan genteng bergeser menggunakan dana pemeliharaan rutin sekolah.",
        visual_limitations:
          "Hanya tersedia 1 foto tampak luar tanpa foto detail sudut plafon bagian dalam ruang UKS; petugas tetap disarankan memeriksa kondisi reng di balik genteng sudut saat kunjungan berkala.",
      },
      "Kerusakan minor pada area sudut plafon tanpa tanda pelapukan rangka struktural."
    ),
    ai_detections_json: [],
    ai_checklist_json: [
      "Periksa posisi genteng bergeser di atas sudut ruang UKS saat cuaca cerah.",
      "Bersihkan talang air dan saluran pembuangan atap dari sumbatan daun.",
      "Verifikasi bahwa tidak ada rembesan yang merambat ke titik lampu ruang UKS.",
    ],
    ai_needs_manual_review: false,
    final_k: 1,
    final_b: 1,
    score_d: 1,
    score_t: 1,
    priority_score: 1.0,
    is_safety_fast_track: false,
    ai_officer_agreed: true,
    checklist_progress_json: [true, false, true],
    officer_notes:
      "Contoh anti-bias ukuran sekolah: walau total siswa 420, kerusakan hanya di 1 ruang UKS (28 siswa -> D=1) dan ringan, sehingga skor tetap rendah.",
    status: "verified",
    created_at: "2026-11-16T04:02:00.000Z",
    verified_at: "2026-11-16T09:10:00.000Z",
    updated_at: "2026-11-16T09:10:00.000Z",
    status_history: [
      {
        id: "sh-003-1",
        report_id: "rep-003",
        from_status: null,
        to_status: "submitted",
        changed_by_role: "Kepala Sekolah",
        note: "Laporan awal dikirim dari sekolah.",
        created_at: "2026-11-16T04:02:00.000Z",
      },
      {
        id: "sh-003-2",
        report_id: "rep-003",
        from_status: "submitted",
        to_status: "verified",
        changed_by_role: "Verifikator Dinas",
        note: "Ditetapkan K=1, B=1 (Ringan).",
        created_at: "2026-11-16T09:10:00.000Z",
      },
    ],
  },
  {
    id: "rep-004",
    report_code: "SCP-2026-004",
    school_id: "sch-dipawangi",
    category: "sanitasi",
    damage_scope: "fasilitas_bersama",
    description:
      "Pipa saluran air bersih toilet siswa pecah dan keramik dinding retak sehingga air menggenangi selasar kamar mandi.",
    affected_students: 95,
    existing_wait_months: 8,
    photos_json: [
      {
        index: 0,
        url: SVG_WIDE_SCHOOL("SDN DIPAWANGI", false),
        size_kb: 155,
        shot_type: "wide_shot",
      },
      {
        index: 1,
        url: SVG_SANITASI_BROKEN,
        size_kb: 149,
        shot_type: "damage_detail",
      },
    ],
    completion_photos_json: [
      {
        index: 0,
        url: SVG_COMPLETED_REPAIR,
        size_kb: 121,
      },
    ],
    privacy_attested_at: "2026-10-18T02:00:00.000Z",
    reported_lat: -6.8194,
    reported_lng: 107.1446,
    distance_from_school_m: 15,
    location_verified: true,
    needs_field_verification: false,
    verification_tier: "dinas_kabupaten",
    ai_status: "completed",
    ai_model_used: "gemini-2.5-flash",
    ai_severity: "Sedang",
    ai_recommended_k: 3,
    ai_recommended_b: 3,
    ai_confidence: 0.91,
    ai_hazard_summary: composeAiHazardSummary(
      {
        visual_observation:
          "Foto #1 menampilkan bangunan utama SDN Dipawangi dalam kondisi struktur baik, sedangkan Foto #2 (detail sanitasi) menunjukkan kebocoran aktif pada pipa vertikal distribusi air, keretakan memanjang pada keramik dinding, dan genangan air yang meluas di lantai toilet.",
        k_rationale:
          "Kerusakan memengaruhi utilitas sanitasi bersama serta komponen non-struktural dinding dan lantai dalam cakupan menengah, sesuai kategori Kerusakan Sedang (K = 3, >30–45%) merujuk Permen PUPR No. 22/PRT/M/2018.",
        safety_risk_b:
          "Genangan air terus-menerus pada lantai keramik menimbulkan risiko terpeleset bagi 95 siswa pengguna sekaligus menurunkan kualitas higiene dan fungsi sanitasi dasar sekolah (indikasi B = 3).",
        interim_mitigation:
          "Tutup sementara katup cabang pipa yang pecah, beri keset anti-selip atau tanda lantai licin di selasar kamar mandi, dan alihkan penggunaan siswa ke bilik toilet yang masih kering.",
        visual_limitations:
          "Foto tidak memperlihatkan kondisi pipa tanam di bawah lantai maupun kapasitas saluran menuju septic tank sehingga pemeriksaan tekanan air dan kemiringan drainase wajib dilakukan langsung di lokasi.",
      },
      "Kebocoran pipa vertikal dan genangan di lantai toilet mengganggu fungsi sanitasi dasar dan berisiko licin."
    ),
    ai_detections_json: [
      {
        photo_index: 1,
        label: "Pipa saluran air bocor aktif",
        box_2d: [200, 150, 740, 290],
        point_2d: [450, 215],
        severity_point: 3,
        hazard_note: "Aliran bocor memicu genangan licin di area toilet.",
      },
      {
        photo_index: 1,
        label: "Retak vertikal keramik dinding",
        box_2d: [210, 470, 720, 580],
        point_2d: [470, 520],
        severity_point: 2,
        hazard_note: "Celah keramik berisiko menampung kelembapan.",
      },
    ],
    ai_checklist_json: [
      "Periksa titik sambungan pipa PVC utama ke tangki air serta katup penutup cabang.",
      "Evaluasi kemiringan drainase lantai toilet dan kelancaran saluran pembuangan.",
      "Cek kondisi plesteran di balik keramik dinding retak dari potensi rembesan lanjutan.",
    ],
    ai_needs_manual_review: false,
    final_k: 3,
    final_b: 3,
    score_d: 3,
    score_t: 3,
    priority_score: 3.0,
    is_safety_fast_track: false,
    ai_officer_agreed: true,
    checklist_progress_json: [true, true, true],
    officer_notes: "Pipa dan keramik telah diperbaiki dan diuji fungsi alirannya.",
    status: "completed",
    created_at: "2026-10-18T02:00:00.000Z",
    verified_at: "2026-10-19T05:00:00.000Z",
    updated_at: "2026-11-05T08:30:00.000Z",
    status_history: [
      {
        id: "sh-004-1",
        report_id: "rep-004",
        from_status: null,
        to_status: "submitted",
        changed_by_role: "Kepala Sekolah",
        note: "Laporan sanitasi dikirim.",
        created_at: "2026-10-18T02:00:00.000Z",
      },
      {
        id: "sh-004-2",
        report_id: "rep-004",
        from_status: "submitted",
        to_status: "verified",
        changed_by_role: "Verifikator Dinas",
        note: "Verifikasi lapangan K=3, B=3.",
        created_at: "2026-10-19T05:00:00.000Z",
      },
      {
        id: "sh-004-3",
        report_id: "rep-004",
        from_status: "verified",
        to_status: "budgeted",
        changed_by_role: "Admin Dinas",
        note: "Dianggarkan melalui dana pemeliharaan sanitasi.",
        created_at: "2026-10-23T03:00:00.000Z",
      },
      {
        id: "sh-004-4",
        report_id: "rep-004",
        from_status: "budgeted",
        to_status: "in_progress",
        changed_by_role: "Admin Dinas",
        note: "Penggantian pipa dan perbaikan lantai dikerjakan.",
        created_at: "2026-10-29T02:30:00.000Z",
      },
      {
        id: "sh-004-5",
        report_id: "rep-004",
        from_status: "in_progress",
        to_status: "completed",
        changed_by_role: "Admin Dinas",
        note: "Perbaikan tuntas dan foto pasca-perbaikan telah diunggah.",
        created_at: "2026-11-05T08:30:00.000Z",
      },
    ],
  },
  {
    id: "rep-005",
    report_code: "SCP-2026-005",
    school_id: "sch-cidaun-1",
    category: "kelistrikan",
    damage_scope: "fasilitas_bersama",
    description:
      "Panel MCB utama koridor sekolah tampak menghitam bekas korsleting dengan kabel terbuka menjuntai dekat genangan air hujan di lantai.",
    affected_students: 138,
    existing_wait_months: 4,
    photos_json: [
      {
        index: 0,
        url: SVG_WIDE_SCHOOL("SDN CIDAUN 1 (3T)", false),
        size_kb: 162,
        shot_type: "wide_shot",
      },
      {
        index: 1,
        url: SVG_ELECTRICAL_HAZARD,
        size_kb: 151,
        shot_type: "damage_detail",
      },
    ],
    completion_photos_json: [],
    privacy_attested_at: "2026-11-21T01:30:00.000Z",
    reported_lat: -7.4795,
    reported_lng: 107.3506,
    distance_from_school_m: 40,
    location_verified: true,
    needs_field_verification: false,
    verification_tier: null,
    ai_status: "completed",
    ai_model_used: "gemini-2.5-flash",
    ai_severity: "Berat",
    ai_recommended_k: 5,
    ai_recommended_b: 5,
    ai_confidence: 0.68,
    ai_hazard_summary: composeAiHazardSummary(
      {
        visual_observation:
          "Foto #1 mengonfirmasi fasad SDN Cidaun 1, sementara Foto #2 (detail panel koridor) memperlihatkan bekas hangus menghitam di dalam box MCB terbuka dengan dua jalur kabel terkelupas menjuntai tepat di atas genangan air di lantai selasar.",
        k_rationale:
          "Kegagalan komponen distribusi kelistrikan utama disertai kerusakan isolasi dan bekas pembakaran tergolong kerusakan utilitas kritis yang melumpuhkan keamanan jaringan sekolah (indikasi Berat K = 5 merujuk klasifikasi utilitas Permen PUPR No. 22/PRT/M/2018).",
        safety_risk_b:
          "Kombinasi konduktor terbuka, jejak korsleting, dan genangan air pada koridor yang dilalui 138 siswa menciptakan risiko sengatan listrik fatal serta potensi kebakaran bangunan (indikasi darurat B = 5).",
        interim_mitigation:
          "Segera putuskan sakelar utama KWH meter, larang seluruh siswa maupun guru melintasi koridor basah di bawah panel, dan pasang barikade fisik hingga teknisi listrik bersertifikat atau Korwil memeriksa instalasi.",
        visual_limitations:
          "Tingkat keyakinan AI berada di bawah ambang 70% (68%) karena pantulan cahaya pada genangan dan kontras box panel; pemeriksaan fisik tegangan serta kondisi grounding wajib segera dilakukan petugas sebelum penetapan resmi.",
      },
      "Panel MCB menunjukkan bekas hangus dengan kabel terkelupas di atas genangan air — berisiko sengatan listrik fatal."
    ),
    ai_detections_json: [
      {
        photo_index: 1,
        label: "Panel MCB bekas terbakar",
        box_2d: [215, 330, 560, 650],
        point_2d: [385, 490],
        severity_point: 5,
        hazard_note: "Indikasi panas berlebih dan korsleting pada box distribusi.",
      },
      {
        photo_index: 1,
        label: "Kabel terbuka dekat genangan air",
        box_2d: [555, 340, 910, 700],
        point_2d: [740, 515],
        severity_point: 5,
        hazard_note: "Risiko tersengat listrik sangat tinggi bagi siswa yang melintas.",
      },
    ],
    ai_checklist_json: [
      "Pastikan sakelar utama KWH meter telah dimatikan dan area koridor dipasangi pembatas sebelum inspeksi.",
      "Periksa kondisi isolasi kabel induk, nilai arus MCB, serta sistem pentanahan (grounding).",
      "Evaluasi sumber tampias air hujan dan kebutuhan penggantian box panel kedap air (IP65).",
    ],
    ai_needs_manual_review: true,
    final_k: null,
    final_b: null,
    score_d: 4,
    score_t: 2,
    priority_score: 4.4,
    is_safety_fast_track: false,
    ai_officer_agreed: null,
    checklist_progress_json: [false, false, false],
    officer_notes: null,
    status: "submitted",
    created_at: "2026-11-21T01:32:00.000Z",
    verified_at: null,
    updated_at: "2026-11-21T01:32:00.000Z",
    status_history: [
      {
        id: "sh-005-1",
        report_id: "rep-005",
        from_status: null,
        to_status: "submitted",
        changed_by_role: "Kepala Sekolah",
        note: "Laporan darurat kelistrikan menunggu verifikasi (confidence 0,68 — perlu peninjauan manual).",
        created_at: "2026-11-21T01:32:00.000Z",
      },
    ],
  },
];

export const SEED_REPORTS: Report[] = RAW_SEED_REPORTS.map((r) =>
  recalculateReportScores(r, DEFAULT_PRIORITY_WEIGHTS)
);

export function createSampleReportSvgDataUrl(
  title: string,
  variant: "wide" | "detail"
): string {
  if (variant === "wide") return SVG_WIDE_SCHOOL(title, true);
  return SVG_ROOF_TRUSS_DAMAGE;
}
