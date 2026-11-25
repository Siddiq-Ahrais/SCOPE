import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetSupabaseServerClient,
  mockUploadReportPhotos,
  mockUploadCompletionPhotos,
  mockRemoveStorageFiles,
  mockFetchImageAsBase64,
  mockRunMultiPhotoAiTriage,
  mockRunCompletionPhotoAiCheck,
} = vi.hoisted(() => ({
  mockGetSupabaseServerClient: vi.fn(),
  mockUploadReportPhotos: vi.fn(),
  mockUploadCompletionPhotos: vi.fn(),
  mockRemoveStorageFiles: vi.fn(),
  mockFetchImageAsBase64: vi.fn(),
  mockRunMultiPhotoAiTriage: vi.fn(),
  mockRunCompletionPhotoAiCheck: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  REPORT_PHOTOS_BUCKET: "report-photos",
  COMPLETION_PHOTOS_BUCKET: "completion-photos",
  getSupabaseServerClient: mockGetSupabaseServerClient,
  uploadReportPhotos: mockUploadReportPhotos,
  uploadCompletionPhotos: mockUploadCompletionPhotos,
  removeStorageFiles: mockRemoveStorageFiles,
  fetchImageAsBase64: mockFetchImageAsBase64,
  isPostgresUniqueViolation: vi.fn(() => false),
}));

vi.mock("@/lib/ai-triage", () => ({
  runMultiPhotoAiTriage: mockRunMultiPhotoAiTriage,
  runCompletionPhotoAiCheck: mockRunCompletionPhotoAiCheck,
}));

import { GET as getKpi } from "@/app/api/kpi/route";
import { GET as getPublicReports } from "@/app/api/public/reports/route";
import { POST as retriageReport } from "@/app/api/reports/[id]/retriage/route";
import { PATCH as patchReportStatus } from "@/app/api/reports/[id]/status/route";
import { PATCH as verifyReport } from "@/app/api/reports/[id]/verify/route";
import { POST as createReport } from "@/app/api/reports/route";
import { PUT as putWeights } from "@/app/api/weights/route";
import { buildQuarantineHazardSummary } from "@/lib/ai-analysis";

const SCHOOL_ID = "11111111-1111-4111-8111-000000000008";
const REPORT_ID = "22222222-2222-4222-8222-000000000002";

const sample3tSchool = {
  id: SCHOOL_ID,
  npsn: "20203323",
  name: "SD Negeri Panyindangan",
  district: "Cidaun",
  regency: "Kab. Cianjur",
  latitude: -7.4667,
  longitude: 107.3575,
  student_count: 28,
  student_count_source: "referensi_publik",
  is_remote_3t: true,
  updated_at: "2026-11-22T00:00:00Z",
};

const defaultWeightsRow = {
  id: 1,
  w_damage: 0.35,
  w_safety: 0.35,
  w_students: 0.15,
  w_waiting: 0.15,
  updated_by: "system_seed",
  updated_at: "2026-11-22T00:00:00Z",
};

function createChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = [
    "select",
    "insert",
    "update",
    "upsert",
    "eq",
    "in",
    "or",
    "order",
    "limit",
  ];
  for (const method of methods) {
    chain[method] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn().mockResolvedValue(result);
  chain.single = vi.fn().mockResolvedValue(result);
  chain.then = (resolve: (val: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

function makeValidWebpBytes(size = 1024, seed = 0) {
  const bytes = new Uint8Array(size);
  // RIFF....WEBP magic header
  bytes.set([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50], 0);
  if (size > 16) {
    bytes[16] = seed & 0xff;
  }
  return bytes;
}

function makeReportFormData(overrides?: Record<string, string>) {
  const fd = new FormData();
  fd.append("school_id", overrides?.school_id ?? SCHOOL_ID);
  fd.append("category", overrides?.category ?? "atap");
  fd.append("damage_scope", overrides?.damage_scope ?? "ruang_tertentu");
  fd.append(
    "description",
    overrides?.description ??
      "Rangka atap ruang kelas 1 melendut dan beberapa genteng jatuh saat hujan deras."
  );
  fd.append("affected_students", overrides?.affected_students ?? "24");
  fd.append("existing_wait_months", overrides?.existing_wait_months ?? "2");
  fd.append("reported_lat", overrides?.reported_lat ?? "-7.4665");
  fd.append("reported_lng", overrides?.reported_lng ?? "107.3577");
  fd.append("privacy_attested", overrides?.privacy_attested ?? "true");
  fd.append("photos", new File([makeValidWebpBytes(1024, 1)], "wide.webp", { type: "image/webp" }));
  fd.append("photos", new File([makeValidWebpBytes(1024, 2)], "detail.webp", { type: "image/webp" }));
  return fd;
}

describe("SCOPE API Route Handlers (PRD v2.0 — No Auth/Security Yet)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST /api/reports returns 400 when affected_students exceeds school.student_count", async () => {
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "schools") return createChain({ data: sample3tSchool, error: null });
        return createChain({ data: null, error: null });
      }),
    });

    const req = new NextRequest("http://localhost/api/reports", {
      method: "POST",
      body: makeReportFormData({ affected_students: "50" }), // > 28
    });

    const res = await createReport(req);
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.code).toBe("AFFECTED_STUDENTS_EXCEEDS_TOTAL");
    expect(mockRunMultiPhotoAiTriage).not.toHaveBeenCalled();
  });

  it("POST /api/reports returns 409 Conflict when an active report already exists for same school + category", async () => {
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "schools") return createChain({ data: sample3tSchool, error: null });
        if (table === "reports") {
          return createChain({
            data: { id: REPORT_ID, report_code: "SCP-20261120-AAAA", status: "submitted" },
            error: null,
          });
        }
        return createChain({ data: null, error: null });
      }),
    });

    const req = new NextRequest("http://localhost/api/reports", {
      method: "POST",
      body: makeReportFormData(),
    });

    const res = await createReport(req);
    const body = await res.json();
    expect(res.status).toBe(409);
    expect(body.code).toBe("DUPLICATE_ACTIVE_REPORT");
    expect(mockRunMultiPhotoAiTriage).not.toHaveBeenCalled();
  });

  it("POST /api/reports returns 422 BEFORE uploading to Storage when AI detects an unblurred face (Layer 2)", async () => {
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "schools") return createChain({ data: sample3tSchool, error: null });
        if (table === "reports") return createChain({ data: null, error: null });
        return createChain({ data: null, error: null });
      }),
    });

    mockRunMultiPhotoAiTriage.mockResolvedValueOnce({
      outcome: "rejected_privacy",
      ai_model_used: "gemini-3.8-flash",
      flagged_photo_indices: [0],
      privacy_rejection_reason: "Terdeteksi wajah siswa belum disensor pada Foto #1.",
    });

    const req = new NextRequest("http://localhost/api/reports", {
      method: "POST",
      body: makeReportFormData(),
    });

    const res = await createReport(req);
    const body = await res.json();
    expect(res.status).toBe(422);
    expect(body.code).toBe("PRIVACY_FACE_DETECTED");
    expect(body.flagged_photo_indices).toEqual([0]);
    expect(mockUploadReportPhotos).not.toHaveBeenCalled();
  });

  it("PATCH /api/reports/[id]/verify calculates |dK|<=1 agreement, korwil_3t tier, and Fast-Track (B=5)", async () => {
    const existingReport = {
      id: REPORT_ID,
      report_code: "SCP-20261120-0002",
      school_id: SCHOOL_ID,
      category: "atap",
      damage_scope: "seluruh_sekolah",
      description: "Atap lapuk dan rawan roboh di seluruh ruang kelas SDN Panyindangan.",
      affected_students: 28,
      existing_wait_months: 1,
      photos_json: [],
      completion_photos_json: [],
      privacy_attested_at: "2026-11-20T00:00:00Z",
      reported_lat: -7.4667,
      reported_lng: 107.3575,
      distance_from_school_m: 0,
      location_verified: true,
      needs_field_verification: false,
      verification_tier: null,
      ai_status: "completed",
      ai_model_used: "gemini-3.8-flash",
      ai_severity: "Berat",
      ai_recommended_k: 5,
      ai_recommended_b: 5,
      ai_confidence: 0.9,
      ai_hazard_summary: "Bahaya roboh",
      ai_detections_json: [],
      ai_checklist_json: ["Cek rangka"],
      ai_needs_manual_review: false,
      final_k: null,
      final_b: null,
      score_d: 1,
      score_t: 1,
      priority_score: 3.8,
      is_safety_fast_track: false,
      ai_officer_agreed: null,
      checklist_progress_json: [],
      officer_notes: null,
      status: "submitted",
      created_at: "2026-11-20T00:00:00Z",
      verified_at: null,
      updated_at: "2026-11-20T00:00:00Z",
      schools: sample3tSchool,
    };

    let reportsCallCount = 0;
    let capturedUpdatePayload: Record<string, unknown> | null = null;

    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "priority_weights") {
          return createChain({ data: defaultWeightsRow, error: null });
        }
        if (table === "report_status_history") {
          return createChain({ data: [], error: null });
        }
        if (table === "reports") {
          reportsCallCount += 1;
          if (reportsCallCount === 1) {
            return createChain({ data: existingReport, error: null });
          }
          const updateChain = createChain({
            data: {
              ...existingReport,
              final_k: 4,
              final_b: 5,
              verification_tier: "korwil_3t",
              is_safety_fast_track: true,
              ai_officer_agreed: true,
              priority_score: 3.45,
              status: "verified",
              verified_at: "2026-11-22T00:00:00Z",
            },
            error: null,
          });
          updateChain.update = vi.fn((payload: Record<string, unknown>) => {
            capturedUpdatePayload = payload;
            return updateChain;
          });
          return updateChain;
        }
        return createChain({ data: null, error: null });
      }),
    });

    const req = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        final_k: 4, // |4 - 5| = 1 <= 1 => ai_officer_agreed = true
        final_b: 5, // Safety Fast-Track
        checklist_progress_json: [{ item: "Cek rangka", checked: true }],
        officer_notes: "Konfirmasi Korwil Cidaun",
      }),
    });

    const res = await verifyReport(req, { params: Promise.resolve({ id: REPORT_ID }) });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(capturedUpdatePayload).toMatchObject({
      final_k: 4,
      final_b: 5,
      verification_tier: "korwil_3t",
      is_safety_fast_track: true,
      ai_officer_agreed: true,
      status: "verified",
    });
    expect(body.report.is_safety_fast_track).toBe(true);
    expect(body.report.ai_officer_agreed).toBe(true);
  });

  it("PATCH /api/reports/[id]/status rejects transition to completed without completion photo", async () => {
    const verifiedReport = {
      id: REPORT_ID,
      report_code: "SCP-20261120-0002",
      school_id: SCHOOL_ID,
      category: "atap",
      damage_scope: "ruang_tertentu",
      description: "Atap ruang kelas bocor dan sedang diperbaiki.",
      affected_students: 28,
      existing_wait_months: 1,
      photos_json: [],
      completion_photos_json: [],
      privacy_attested_at: "2026-11-20T00:00:00Z",
      reported_lat: -7.4667,
      reported_lng: 107.3575,
      distance_from_school_m: 0,
      location_verified: true,
      needs_field_verification: false,
      verification_tier: "korwil_3t",
      ai_status: "completed",
      ai_model_used: "gemini-3.8-flash",
      ai_severity: "Berat",
      ai_recommended_k: 5,
      ai_recommended_b: 5,
      ai_confidence: 0.9,
      ai_hazard_summary: "Bahaya",
      ai_detections_json: [],
      ai_checklist_json: [],
      ai_needs_manual_review: false,
      final_k: 5,
      final_b: 5,
      score_d: 1,
      score_t: 1,
      priority_score: 3.8,
      is_safety_fast_track: true,
      ai_officer_agreed: true,
      checklist_progress_json: [],
      officer_notes: null,
      status: "in_progress",
      created_at: "2026-11-20T00:00:00Z",
      verified_at: "2026-11-21T00:00:00Z",
      updated_at: "2026-11-21T00:00:00Z",
      schools: sample3tSchool,
    };

    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn(() => createChain({ data: verifiedReport, error: null })),
    });

    const req = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed" }),
    });

    const res = await patchReportStatus(req, { params: Promise.resolve({ id: REPORT_ID }) });
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.code).toBe("COMPLETION_PHOTO_REQUIRED");
  });

  it("PUT /api/weights rejects weight configurations violating K+B >= 0.60 guardrail", async () => {
    const req = new NextRequest("http://localhost/api/weights", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        w_damage: 0.25,
        w_safety: 0.25,
        w_students: 0.25,
        w_waiting: 0.25,
      }),
    });

    const res = await putWeights(req);
    expect(res.status).toBe(400);
  });

  it("GET /api/public/reports strictly separates verified_ranked vs pending_verification and strips internal fields", async () => {
    const mockRows = [
      {
        id: "22222222-2222-4222-8222-000000000001",
        report_code: "SCP-1",
        school_id: SCHOOL_ID,
        category: "atap",
        damage_scope: "seluruh_sekolah",
        description: "Kerusakan berat terverifikasi dengan catatan internal.",
        affected_students: 28,
        existing_wait_months: 1,
        photos_json: [],
        completion_photos_json: [],
        privacy_attested_at: "2026-11-20T00:00:00Z",
        reported_lat: -7.4667,
        reported_lng: 107.3575,
        distance_from_school_m: 15,
        location_verified: true,
        needs_field_verification: false,
        verification_tier: "korwil_3t",
        ai_status: "completed",
        ai_model_used: "gemini-3.8-flash",
        ai_severity: "Berat",
        ai_recommended_k: 5,
        ai_recommended_b: 5,
        ai_confidence: 0.9,
        ai_hazard_summary: "Ringkasan bahaya",
        ai_detections_json: [],
        ai_checklist_json: [],
        ai_needs_manual_review: false,
        final_k: 5,
        final_b: 5,
        score_d: 1,
        score_t: 1,
        priority_score: 3.8,
        is_safety_fast_track: true,
        ai_officer_agreed: true,
        checklist_progress_json: [],
        officer_notes: "CATATAN INTERNAL RAHASIA",
        status: "verified",
        created_at: "2026-11-20T00:00:00Z",
        verified_at: "2026-11-21T00:00:00Z",
        updated_at: "2026-11-21T00:00:00Z",
        schools: sample3tSchool,
      },
      {
        id: "22222222-2222-4222-8222-000000000006",
        report_code: "SCP-6",
        school_id: SCHOOL_ID,
        category: "kelistrikan",
        damage_scope: "ruang_tertentu",
        description: "Laporan baru menunggu verifikasi petugas.",
        affected_students: 28,
        existing_wait_months: 0,
        photos_json: [],
        completion_photos_json: [],
        privacy_attested_at: "2026-11-22T00:00:00Z",
        reported_lat: -7.4667,
        reported_lng: 107.3575,
        distance_from_school_m: 10,
        location_verified: true,
        needs_field_verification: false,
        verification_tier: null,
        ai_status: "completed",
        ai_model_used: "gemini-3.8-flash",
        ai_severity: "Berat",
        ai_recommended_k: 5,
        ai_recommended_b: 5,
        ai_confidence: 0.65,
        ai_hazard_summary: "Dugaan bahaya",
        ai_detections_json: [],
        ai_checklist_json: [],
        ai_needs_manual_review: true,
        final_k: null,
        final_b: null,
        score_d: 1,
        score_t: 1,
        priority_score: 3.8,
        is_safety_fast_track: false,
        ai_officer_agreed: null,
        checklist_progress_json: [],
        officer_notes: null,
        status: "submitted",
        created_at: "2026-11-22T00:00:00Z",
        verified_at: null,
        updated_at: "2026-11-22T00:00:00Z",
        schools: sample3tSchool,
      },
    ];

    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "reports") return createChain({ data: mockRows, error: null });
        if (table === "report_status_history") return createChain({ data: [], error: null });
        if (table === "priority_weights") return createChain({ data: defaultWeightsRow, error: null });
        return createChain({ data: null, error: null });
      }),
    });

    const req = new NextRequest("http://localhost/api/public/reports");
    const res = await getPublicReports(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.verified_ranked).toHaveLength(1);
    expect(body.pending_verification).toHaveLength(1);
    expect(body.verified_ranked[0].rank).toBe(1);
    expect(body.pending_verification[0].rank).toBeNull();
    expect(body.verified_ranked[0].officer_notes).toBeUndefined();
    expect(body.verified_ranked[0].reported_lat).toBeUndefined();
  });

  it("GET /api/kpi aggregates verification lead time (normal vs 3T), agreement rate, and completeness", async () => {
    const mockRows = [
      {
        id: "r1",
        report_code: "SCP-1",
        school_id: "s1",
        category: "atap",
        damage_scope: "fasilitas_bersama",
        description: "Kerusakan atap berat terverifikasi dinas kabupaten.",
        affected_students: 120,
        existing_wait_months: 14,
        photos_json: [
          { index: 0, url: "https://ex.com/0.webp", size_kb: 150, shot_type: "wide_shot" },
          { index: 1, url: "https://ex.com/1.webp", size_kb: 140, shot_type: "damage_detail" },
        ],
        completion_photos_json: [],
        privacy_attested_at: "2026-11-10T00:00:00Z",
        reported_lat: -6.8,
        reported_lng: 107.2,
        distance_from_school_m: 40,
        location_verified: true,
        needs_field_verification: false,
        verification_tier: "dinas_kabupaten",
        ai_status: "completed",
        ai_model_used: "gemini-3.8-flash",
        ai_severity: "Berat",
        ai_recommended_k: 5,
        ai_recommended_b: 5,
        ai_confidence: 0.9,
        ai_hazard_summary: "Bahaya",
        ai_detections_json: [],
        ai_checklist_json: [],
        ai_needs_manual_review: false,
        final_k: 5,
        final_b: 5,
        score_d: 4,
        score_t: 4,
        priority_score: 4.7,
        is_safety_fast_track: true,
        ai_officer_agreed: true,
        checklist_progress_json: [],
        officer_notes: null,
        status: "verified",
        created_at: "2026-11-10T00:00:00Z",
        verified_at: "2026-11-12T00:00:00Z", // 48 hours
        updated_at: "2026-11-12T00:00:00Z",
        schools: { id: "s1", is_remote_3t: false },
      },
      {
        id: "r2",
        report_code: "SCP-2",
        school_id: "s2",
        category: "kelistrikan",
        damage_scope: "seluruh_sekolah",
        description: "Panel listrik terbuka di sekolah wilayah 3T.",
        affected_students: 28,
        existing_wait_months: 1,
        photos_json: [
          { index: 0, url: "https://ex.com/0.webp", size_kb: 150, shot_type: "wide_shot" },
        ], // Only 1 photo -> incomplete multi-photo composition
        completion_photos_json: [],
        privacy_attested_at: "2026-11-15T00:00:00Z",
        reported_lat: -7.46,
        reported_lng: 107.35,
        distance_from_school_m: 1200,
        location_verified: false,
        needs_field_verification: true,
        verification_tier: "korwil_3t",
        ai_status: "completed",
        ai_model_used: "gemini-3.8-flash",
        ai_severity: "Sedang",
        ai_recommended_k: 3,
        ai_recommended_b: 5,
        ai_confidence: 0.85,
        ai_hazard_summary: "Bahaya",
        ai_detections_json: [],
        ai_checklist_json: [],
        ai_needs_manual_review: false,
        final_k: 1, // |1 - 3| = 2 > 1 => disagreed
        final_b: 5,
        score_d: 1,
        score_t: 1,
        priority_score: 2.4,
        is_safety_fast_track: true,
        ai_officer_agreed: false,
        checklist_progress_json: [],
        officer_notes: null,
        status: "verified",
        created_at: "2026-11-15T00:00:00Z",
        verified_at: "2026-11-15T12:00:00Z", // 12 hours
        updated_at: "2026-11-15T12:00:00Z",
        schools: { id: "s2", is_remote_3t: true },
      },
    ];

    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn(() => createChain({ data: mockRows, error: null })),
    });

    const req = new NextRequest("http://localhost/api/kpi");
    const res = await getKpi(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.verification_lead_time.overall_avg_hours).toBe(30);
    expect(body.verification_lead_time.normal_avg_hours).toBe(48);
    expect(body.verification_lead_time.remote_3t_avg_hours).toBe(12);
    expect(body.ai_officer_agreement.rate_percent).toBe(50);
    expect(body.report_completeness.rate_percent).toBe(50);
  });

  it("POST /api/reports rejects duplicate identical photo buffers via SHA-256 hash check", async () => {
    const fd = new FormData();
    fd.append("school_id", SCHOOL_ID);
    fd.append("category", "atap");
    fd.append("damage_scope", "ruang_tertentu");
    fd.append(
      "description",
      "Rangka atap ruang kelas 1 melendut dan beberapa genteng jatuh saat hujan deras."
    );
    fd.append("affected_students", "24");
    fd.append("existing_wait_months", "2");
    fd.append("privacy_attested", "true");
    const identicalBytes = makeValidWebpBytes(1024, 9);
    fd.append("photos", new File([identicalBytes], "wide.webp", { type: "image/webp" }));
    fd.append("photos", new File([identicalBytes], "dup.webp", { type: "image/webp" }));

    const req = new NextRequest("http://localhost/api/reports", {
      method: "POST",
      body: fd,
    });
    const res = await createReport(req);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.code).toBe("DUPLICATE_PHOTO_HASH");
    expect(body.duplicate_photo_indices).toEqual([0, 1]);
    expect(mockRunMultiPhotoAiTriage).not.toHaveBeenCalled();
    expect(mockUploadReportPhotos).not.toHaveBeenCalled();
  });

  it("POST /api/reports rejects irrelevant non-facility photos (Gate B) with 422 BEFORE uploading", async () => {
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "schools") return createChain({ data: sample3tSchool, error: null });
        if (table === "reports") return createChain({ data: null, error: null });
        return createChain({ data: null, error: null });
      }),
    });

    mockRunMultiPhotoAiTriage.mockResolvedValueOnce({
      outcome: "rejected_irrelevant",
      ai_model_used: "gemini-2.5-flash",
      flagged_photo_indices: [1],
      rejection_reason: "Foto #2 bukan kerusakan fasilitas sekolah (tangkapan layar acak).",
      rejection_code: "IRRELEVANT_PHOTO",
      matches_reported_category: false,
    });

    const req = new NextRequest("http://localhost/api/reports", {
      method: "POST",
      body: makeReportFormData(),
    });
    const res = await createReport(req);
    const body = await res.json();

    expect(res.status).toBe(422);
    expect(body.code).toBe("IRRELEVANT_PHOTO");
    expect(body.outcome).toBe("rejected_irrelevant");
    expect(body.flagged_photo_indices).toEqual([1]);
    expect(mockUploadReportPhotos).not.toHaveBeenCalled();
  });

  it("POST /api/reports/[id]/retriage quarantines report when AI rejects privacy or relevance", async () => {
    const existingRow = {
      id: REPORT_ID,
      report_code: "SCP-20261120-0099",
      school_id: SCHOOL_ID,
      category: "atap",
      damage_scope: "ruang_tertentu",
      description: "Laporan dengan foto yang sebelumnya lolos fallback manual.",
      affected_students: 20,
      existing_wait_months: 1,
      photos_json: [
        { index: 0, url: "https://example.com/photo0.webp", size_kb: 120, shot_type: "wide_shot" },
      ],
      completion_photos_json: [],
      privacy_attested_at: "2026-11-20T00:00:00Z",
      reported_lat: -7.4667,
      reported_lng: 107.3575,
      distance_from_school_m: 10,
      location_verified: true,
      needs_field_verification: false,
      verification_tier: null,
      ai_status: "fallback_manual",
      ai_model_used: null,
      ai_severity: null,
      ai_recommended_k: null,
      ai_recommended_b: null,
      ai_confidence: null,
      ai_hazard_summary: "Fallback manual",
      ai_detections_json: [],
      ai_checklist_json: [],
      ai_needs_manual_review: true,
      final_k: null,
      final_b: null,
      score_d: 1,
      score_t: 1,
      priority_score: 1,
      is_safety_fast_track: false,
      ai_officer_agreed: null,
      checklist_progress_json: [],
      officer_notes: null,
      status: "submitted",
      created_at: "2026-11-20T00:00:00Z",
      verified_at: null,
      updated_at: "2026-11-20T00:00:00Z",
      schools: sample3tSchool,
    };

    let reportsCallCount = 0;
    const captured: {
      quarantineUpdate: Record<string, unknown> | null;
      historyInsert: Record<string, unknown> | null;
    } = { quarantineUpdate: null, historyInsert: null };

    mockFetchImageAsBase64.mockResolvedValueOnce({
      mimeType: "image/webp",
      base64: "AAAA",
    });

    mockRunMultiPhotoAiTriage.mockResolvedValueOnce({
      outcome: "rejected_privacy",
      ai_model_used: "gemini-2.5-flash",
      flagged_photo_indices: [0],
      privacy_rejection_reason: "Foto #1 berupa selfie manusia tanpa objek kerusakan sekolah.",
      rejection_reason: "Foto #1 berupa selfie manusia tanpa objek kerusakan sekolah.",
      rejection_code: "PRIVACY_HUMAN_SUBJECT",
    });

    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "reports") {
          reportsCallCount += 1;
          if (reportsCallCount === 1) {
            return createChain({ data: existingRow, error: null });
          }
          const updateChain = createChain({ data: null, error: null });
          updateChain.update = vi.fn((payload: Record<string, unknown>) => {
            captured.quarantineUpdate = payload;
            return updateChain;
          });
          return updateChain;
        }
        if (table === "report_status_history") {
          const histChain = createChain({ data: null, error: null });
          histChain.insert = vi.fn((payload: Record<string, unknown>) => {
            captured.historyInsert = payload;
            return histChain;
          });
          return histChain;
        }
        return createChain({ data: null, error: null });
      }),
    });

    const req = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/retriage`, {
      method: "POST",
      headers: { "x-scope-role": "admin_dinas" },
    });
    const res = await retriageReport(req, { params: Promise.resolve({ id: REPORT_ID }) });
    const body = await res.json();

    expect(res.status).toBe(422);
    expect(body.code).toBe("PRIVACY_HUMAN_SUBJECT");
    expect(body.quarantined).toBe(true);
    expect(captured.quarantineUpdate).toMatchObject({
      ai_status: "fallback_manual",
      ai_needs_manual_review: true,
      ai_detections_json: [],
    });
    expect(String(captured.quarantineUpdate?.ai_hazard_summary)).toContain("[KARANTINA AI]");
    expect(captured.historyInsert?.changed_by_role).toBe("admin_dinas");
  });

  it("GET /api/public/reports redacts photos for unverified fallback_manual and quarantined reports", async () => {
    const baseRow = {
      school_id: SCHOOL_ID,
      category: "atap",
      damage_scope: "ruang_tertentu",
      description: "Kerusakan atap ruang kelas dengan foto.",
      affected_students: 28,
      existing_wait_months: 1,
      photos_json: [
        { index: 0, url: "https://example.com/raw.webp", size_kb: 110, shot_type: "wide_shot" },
      ],
      completion_photos_json: [],
      privacy_attested_at: "2026-11-20T00:00:00Z",
      reported_lat: -7.4667,
      reported_lng: 107.3575,
      distance_from_school_m: 15,
      location_verified: true,
      needs_field_verification: false,
      verification_tier: null,
      ai_model_used: null,
      ai_severity: null,
      ai_recommended_k: null,
      ai_recommended_b: null,
      ai_confidence: null,
      ai_detections_json: [],
      ai_checklist_json: [],
      ai_needs_manual_review: true,
      final_k: null,
      final_b: null,
      score_d: 1,
      score_t: 1,
      priority_score: 1,
      is_safety_fast_track: false,
      ai_officer_agreed: null,
      checklist_progress_json: [],
      officer_notes: null,
      created_at: "2026-11-20T00:00:00Z",
      verified_at: null,
      updated_at: "2026-11-20T00:00:00Z",
      schools: sample3tSchool,
    };

    const mockRows = [
      {
        ...baseRow,
        id: "22222222-2222-4222-8222-000000000010",
        report_code: "SCP-FALLBACK",
        ai_status: "fallback_manual",
        ai_hazard_summary: "Triase AI fallback manual.",
        status: "submitted",
      },
      {
        ...baseRow,
        id: "22222222-2222-4222-8222-000000000011",
        report_code: "SCP-QUARANTINED",
        ai_status: "fallback_manual",
        ai_hazard_summary: buildQuarantineHazardSummary("Selfie manusia terdeteksi.", [0]),
        status: "verified",
        final_k: 3,
        final_b: 3,
        priority_score: 2.4,
        verified_at: "2026-11-21T00:00:00Z",
      },
    ];

    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "reports") return createChain({ data: mockRows, error: null });
        if (table === "report_status_history") return createChain({ data: [], error: null });
        if (table === "priority_weights") return createChain({ data: defaultWeightsRow, error: null });
        return createChain({ data: null, error: null });
      }),
    });

    const req = new NextRequest("http://localhost/api/public/reports");
    const res = await getPublicReports(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.pending_verification[0].photos_json).toEqual([]);
    expect(body.pending_verification[0].photos_redacted).toBe(true);
    expect(body.pending_verification[0].photos_redaction_reason).toBe("ai_fallback_unscreened");

    expect(body.verified_ranked[0].photos_json).toEqual([]);
    expect(body.verified_ranked[0].photos_redacted).toBe(true);
    expect(body.verified_ranked[0].photos_redaction_reason).toBe("ai_quarantine");
  });

  it("PATCH /api/reports/[id]/status blocks skipping verified -> completed and screens completion photos with AI", async () => {
    const baseReport = {
      id: REPORT_ID,
      report_code: "SCP-20261120-0002",
      school_id: SCHOOL_ID,
      category: "atap",
      damage_scope: "ruang_tertentu",
      description: "Atap ruang kelas bocor.",
      affected_students: 28,
      existing_wait_months: 1,
      photos_json: [],
      completion_photos_json: [],
      privacy_attested_at: "2026-11-20T00:00:00Z",
      reported_lat: -7.4667,
      reported_lng: 107.3575,
      distance_from_school_m: 0,
      location_verified: true,
      needs_field_verification: false,
      verification_tier: "korwil_3t",
      ai_status: "completed",
      ai_model_used: "gemini-2.5-flash",
      ai_severity: "Berat",
      ai_recommended_k: 5,
      ai_recommended_b: 5,
      ai_confidence: 0.9,
      ai_hazard_summary: "Bahaya",
      ai_detections_json: [],
      ai_checklist_json: [],
      ai_needs_manual_review: false,
      final_k: 5,
      final_b: 5,
      score_d: 1,
      score_t: 1,
      priority_score: 3.8,
      is_safety_fast_track: true,
      ai_officer_agreed: true,
      checklist_progress_json: [],
      officer_notes: "Validasi lapangan.",
      created_at: "2026-11-20T00:00:00Z",
      verified_at: "2026-11-21T00:00:00Z",
      updated_at: "2026-11-21T00:00:00Z",
      schools: sample3tSchool,
    };

    // 1. State-machine violation: verified -> completed directly
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn(() => createChain({ data: { ...baseReport, status: "verified" }, error: null })),
    });

    const skipReq = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-scope-role": "admin_dinas" },
      body: JSON.stringify({
        status: "completed",
        completion_photos_json: [
          { index: 0, url: "https://example.com/done.webp", size_kb: 120 },
        ],
      }),
    });
    const skipRes = await patchReportStatus(skipReq, { params: Promise.resolve({ id: REPORT_ID }) });
    const skipBody = await skipRes.json();
    expect(skipRes.status).toBe(400);
    expect(skipBody.code).toBe("INVALID_STATUS_TRANSITION");
    expect(skipBody.allowed_next_statuses).toEqual(["budgeted"]);

    // 2. Completion photo AI rejection (human selfie) -> HTTP 422 BEFORE Storage upload
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn(() => createChain({ data: { ...baseReport, status: "in_progress" }, error: null })),
    });
    mockRunCompletionPhotoAiCheck.mockResolvedValueOnce({
      outcome: "rejected_privacy",
      ai_model_used: "gemini-2.5-flash",
      flagged_photo_indices: [0],
      rejection_reason: "Foto pasca-perbaikan menampilkan potret selfie manusia.",
      rejection_code: "PRIVACY_HUMAN_SUBJECT",
    });

    const fd = new FormData();
    fd.append("status", "completed");
    fd.append("changed_by_role", "spoofed_role");
    fd.append(
      "completion_photos",
      new File([makeValidWebpBytes(1024, 5)], "selfie.webp", { type: "image/webp" })
    );

    const aiRejectReq = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/status`, {
      method: "PATCH",
      headers: { "x-scope-role": "admin_dinas" },
      body: fd,
    });
    const aiRejectRes = await patchReportStatus(aiRejectReq, {
      params: Promise.resolve({ id: REPORT_ID }),
    });
    const aiRejectBody = await aiRejectRes.json();
    expect(aiRejectRes.status).toBe(422);
    expect(aiRejectBody.code).toBe("PRIVACY_HUMAN_SUBJECT");
    expect(mockUploadCompletionPhotos).not.toHaveBeenCalled();

    // 3. Valid transition in_progress -> completed with AI-approved completion photo ignores spoofed role
    let statusCalls = 0;
    const capturedStatus: { historyInsert: Record<string, unknown> | null } = {
      historyInsert: null,
    };
    mockRunCompletionPhotoAiCheck.mockResolvedValueOnce({
      outcome: "approved",
      ai_model_used: "gemini-2.5-flash",
      completion_summary: "Atap dan plafon sudah diganti rapi.",
      matches_reported_category: true,
    });
    mockUploadCompletionPhotos.mockResolvedValueOnce({
      photos: [{ index: 0, url: "https://example.com/repaired.webp", size_kb: 95 }],
      storagePaths: ["SCP/completion-0.webp"],
    });
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "priority_weights") return createChain({ data: defaultWeightsRow, error: null });
        if (table === "report_status_history") {
          const histChain = createChain({ data: [], error: null });
          histChain.insert = vi.fn((payload: Record<string, unknown>) => {
            capturedStatus.historyInsert = payload;
            return histChain;
          });
          return histChain;
        }
        if (table === "reports") {
          statusCalls += 1;
          if (statusCalls === 1) {
            return createChain({ data: { ...baseReport, status: "in_progress" }, error: null });
          }
          return createChain({
            data: {
              ...baseReport,
              status: "completed",
              completion_photos_json: [
                { index: 0, url: "https://example.com/repaired.webp", size_kb: 95 },
              ],
            },
            error: null,
          });
        }
        return createChain({ data: null, error: null });
      }),
    });

    const okFd = new FormData();
    okFd.append("status", "completed");
    okFd.append("changed_by_role", "spoofed_contractor");
    okFd.append(
      "completion_photos",
      new File([makeValidWebpBytes(1024, 7)], "repaired.webp", { type: "image/webp" })
    );
    const okRes = await patchReportStatus(
      new NextRequest(`http://localhost/api/reports/${REPORT_ID}/status`, {
        method: "PATCH",
        headers: { "x-scope-role": "admin_dinas" },
        body: okFd,
      }),
      { params: Promise.resolve({ id: REPORT_ID }) }
    );
    const okBody = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(okBody.report.status).toBe("completed");
    expect(okBody.completion_ai_check?.outcome).toBe("approved");
    expect(capturedStatus.historyInsert?.changed_by_role).toBe("admin_dinas");
  });

  it("PATCH /api/reports/[id]/verify requires officer_notes when final_b === 5 and derives changed_by_role from auth.role", async () => {
    const existingReport = {
      id: REPORT_ID,
      report_code: "SCP-20261120-0002",
      school_id: SCHOOL_ID,
      category: "atap",
      damage_scope: "seluruh_sekolah",
      description: "Atap lapuk dan rawan roboh di seluruh ruang kelas.",
      affected_students: 28,
      existing_wait_months: 1,
      photos_json: [],
      completion_photos_json: [],
      privacy_attested_at: "2026-11-20T00:00:00Z",
      reported_lat: -7.4667,
      reported_lng: 107.3575,
      distance_from_school_m: 0,
      location_verified: true,
      needs_field_verification: false,
      verification_tier: null,
      ai_status: "completed",
      ai_model_used: "gemini-2.5-flash",
      ai_severity: "Berat",
      ai_recommended_k: 5,
      ai_recommended_b: 5,
      ai_confidence: 0.9,
      ai_hazard_summary: "Bahaya",
      ai_detections_json: [],
      ai_checklist_json: ["Cek rangka"],
      ai_needs_manual_review: false,
      final_k: null,
      final_b: null,
      score_d: 1,
      score_t: 1,
      priority_score: 3.8,
      is_safety_fast_track: false,
      ai_officer_agreed: null,
      checklist_progress_json: [],
      officer_notes: null,
      status: "submitted",
      created_at: "2026-11-20T00:00:00Z",
      verified_at: null,
      updated_at: "2026-11-20T00:00:00Z",
      schools: sample3tSchool,
    };

    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn(() => createChain({ data: existingReport, error: null })),
    });

    const missingNotesReq = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-scope-role": "korwil_3t" },
      body: JSON.stringify({
        final_k: 5,
        final_b: 5,
        officer_notes: "   ",
      }),
    });
    const missingNotesRes = await verifyReport(missingNotesReq, {
      params: Promise.resolve({ id: REPORT_ID }),
    });
    const missingNotesBody = await missingNotesRes.json();
    expect(missingNotesRes.status).toBe(400);
    expect(missingNotesBody.code).toBe("FAST_TRACK_NOTES_REQUIRED");

    // Verify changed_by_role is strictly derived from auth.role (ignoring spoofed body field)
    let reportsCallCount = 0;
    const capturedVerify: { historyInsert: Record<string, unknown> | null } = {
      historyInsert: null,
    };
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "priority_weights") return createChain({ data: defaultWeightsRow, error: null });
        if (table === "report_status_history") {
          const histChain = createChain({ data: [], error: null });
          histChain.insert = vi.fn((payload: Record<string, unknown>) => {
            capturedVerify.historyInsert = payload;
            return histChain;
          });
          return histChain;
        }
        if (table === "reports") {
          reportsCallCount += 1;
          if (reportsCallCount === 1) return createChain({ data: existingReport, error: null });
          return createChain({
            data: { ...existingReport, final_k: 3, final_b: 3, status: "verified" },
            error: null,
          });
        }
        return createChain({ data: null, error: null });
      }),
    });

    const spoofReq = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-scope-role": "korwil_3t" },
      body: JSON.stringify({
        final_k: 3,
        final_b: 3,
        changed_by_role: "spoofed_superadmin",
      }),
    });
    const spoofRes = await verifyReport(spoofReq, { params: Promise.resolve({ id: REPORT_ID }) });
    expect(spoofRes.status).toBe(200);
    expect(capturedVerify.historyInsert?.changed_by_role).toBe("korwil_3t");
  });

  it("PUT /api/weights enforces substantive reason (>= 10 chars) and derives changed_by_role from auth.role", async () => {
    const shortReasonReq = new NextRequest("http://localhost/api/weights", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-scope-role": "admin_dinas" },
      body: JSON.stringify({
        w_damage: 0.4,
        w_safety: 0.35,
        w_students: 0.15,
        w_waiting: 0.1,
        reason: "singkat",
      }),
    });
    const shortRes = await putWeights(shortReasonReq);
    const shortBody = await shortRes.json();
    expect(shortRes.status).toBe(400);
    expect(shortBody.code).toBe("WEIGHT_REASON_REQUIRED");

    const capturedWeights: { historyInsert: Record<string, unknown> | null } = {
      historyInsert: null,
    };
    mockGetSupabaseServerClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "priority_weights") {
          return createChain({
            data: {
              id: 1,
              w_damage: 0.4,
              w_safety: 0.35,
              w_students: 0.15,
              w_waiting: 0.1,
              updated_by: "admin_dinas",
              updated_at: "2026-11-25T00:00:00Z",
            },
            error: null,
          });
        }
        if (table === "priority_weight_history") {
          const chain = createChain({
            data: {
              id: "hist-1",
              weight_config_id: 1,
              w_damage: 0.4,
              w_safety: 0.35,
              w_students: 0.15,
              w_waiting: 0.1,
              changed_by_role: "admin_dinas",
              reason: "Penyesuaian musim penghujan wilayah rawan longsor",
              created_at: "2026-11-25T00:00:00Z",
            },
            error: null,
          });
          chain.insert = vi.fn((payload: Record<string, unknown>) => {
            capturedWeights.historyInsert = payload;
            return chain;
          });
          return chain;
        }
        return createChain({ data: [], error: null });
      }),
    });

    const validReq = new NextRequest("http://localhost/api/weights", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-scope-role": "admin_dinas" },
      body: JSON.stringify({
        w_damage: 0.4,
        w_safety: 0.35,
        w_students: 0.15,
        w_waiting: 0.1,
        reason: "Penyesuaian musim penghujan wilayah rawan longsor",
        changed_by_role: "spoofed_role",
      }),
    });
    const validRes = await putWeights(validReq);
    expect(validRes.status).toBe(200);
    expect(capturedWeights.historyInsert?.changed_by_role).toBe("admin_dinas");
  });
});
