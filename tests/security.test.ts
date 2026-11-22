import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetSupabaseServerClient } = vi.hoisted(() => ({
  mockGetSupabaseServerClient: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  REPORT_PHOTOS_BUCKET: "report-photos",
  COMPLETION_PHOTOS_BUCKET: "completion-photos",
  getSupabaseServerClient: mockGetSupabaseServerClient,
  uploadReportPhotos: vi.fn(),
  uploadCompletionPhotos: vi.fn(),
  removeStorageFiles: vi.fn(),
  fetchImageAsBase64: vi.fn(),
  isPostgresUniqueViolation: vi.fn(() => false),
}));

import { GET as getKpi } from "@/app/api/kpi/route";
import { GET as getReportDetail } from "@/app/api/reports/[id]/route";
import { POST as retriageReport } from "@/app/api/reports/[id]/retriage/route";
import { PATCH as patchReportStatus } from "@/app/api/reports/[id]/status/route";
import { PATCH as verifyReport } from "@/app/api/reports/[id]/verify/route";
import { GET as getReports, POST as createReport } from "@/app/api/reports/route";
import { PATCH as patchSchool } from "@/app/api/schools/[id]/route";
import { PUT as putWeights } from "@/app/api/weights/route";
import {
  assertNoPublicSecretLeak,
  authorizeRequest,
  resetRateLimitStore,
  resolveRequestRole,
  sanitizeServerError,
  validateImageMagicBytes,
} from "@/lib/security";
import { middleware } from "@/middleware";

const SCHOOL_ID = "11111111-1111-4111-8111-000000000001";
const REPORT_ID = "22222222-2222-4222-8222-000000000001";

function createChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "upsert", "eq", "in", "or", "order", "limit"]) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn().mockResolvedValue(result);
  chain.single = vi.fn().mockResolvedValue(result);
  chain.then = (resolve: (val: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("SCOPE Security Layer (PRD v2.0 — Argon Hardening)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetRateLimitStore();
    process.env = { ...originalEnv };
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe("1. Role-Based Access Control (RBAC) & 1-Click Role Switcher Guard", () => {
    it("revokes PATCH /api/schools/[id] from Kepala Sekolah and Publik (HTTP 403, FR-01)", async () => {
      // Kepala Sekolah via header
      const ksReq = new NextRequest(`http://localhost/api/schools/${SCHOOL_ID}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-scope-role": "kepala_sekolah",
        },
        body: JSON.stringify({ student_count: 999 }),
      });
      const ksRes = await patchSchool(ksReq, {
        params: Promise.resolve({ id: SCHOOL_ID }),
      });
      const ksBody = await ksRes.json();
      expect(ksRes.status).toBe(403);
      expect(ksBody.code).toBe("FORBIDDEN_ROLE");

      // Kepala Sekolah inferred via Referer (/lapor)
      const refReq = new NextRequest(`http://localhost/api/schools/${SCHOOL_ID}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          referer: "http://localhost:3000/lapor",
        },
        body: JSON.stringify({ student_count: 999 }),
      });
      const refRes = await patchSchool(refReq, {
        params: Promise.resolve({ id: SCHOOL_ID }),
      });
      expect(refRes.status).toBe(403);

      // Publik via header
      const pubReq = new NextRequest(`http://localhost/api/schools/${SCHOOL_ID}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-scope-role": "publik",
        },
        body: JSON.stringify({ student_count: 999 }),
      });
      const pubRes = await patchSchool(pubReq, {
        params: Promise.resolve({ id: SCHOOL_ID }),
      });
      expect(pubRes.status).toBe(403);
    });

    it("blocks Kepala Sekolah and Publik from Admin Dinas endpoints (verify, status, retriage, weights, kpi)", async () => {
      const verifyReq = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/verify`, {
        method: "PATCH",
        headers: { "x-scope-role": "kepala_sekolah", "Content-Type": "application/json" },
        body: JSON.stringify({ final_k: 5, final_b: 5 }),
      });
      expect(
        (await verifyReport(verifyReq, { params: Promise.resolve({ id: REPORT_ID }) })).status
      ).toBe(403);

      const statusReq = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/status`, {
        method: "PATCH",
        headers: { "x-scope-role": "kepala_sekolah", "Content-Type": "application/json" },
        body: JSON.stringify({ status: "in_progress" }),
      });
      expect(
        (await patchReportStatus(statusReq, { params: Promise.resolve({ id: REPORT_ID }) })).status
      ).toBe(403);

      const retriageReq = new NextRequest(`http://localhost/api/reports/${REPORT_ID}/retriage`, {
        method: "POST",
        headers: { "x-scope-role": "publik" },
      });
      expect(
        (await retriageReport(retriageReq, { params: Promise.resolve({ id: REPORT_ID }) })).status
      ).toBe(403);

      const weightsReq = new NextRequest("http://localhost/api/weights", {
        method: "PUT",
        headers: { "x-scope-role": "kepala_sekolah", "Content-Type": "application/json" },
        body: JSON.stringify({ w_damage: 0.35, w_safety: 0.35, w_students: 0.15, w_waiting: 0.15 }),
      });
      expect((await putWeights(weightsReq)).status).toBe(403);

      const kpiReq = new NextRequest("http://localhost/api/kpi", {
        headers: { "x-scope-role": "publik" },
      });
      expect((await getKpi(kpiReq)).status).toBe(403);
    });

    it("blocks Publik from internal GET/POST /api/reports and auto-redacts GET /api/reports/[id] for Publik", async () => {
      const listReq = new NextRequest("http://localhost/api/reports", {
        headers: { "x-scope-role": "publik" },
      });
      expect((await getReports(listReq)).status).toBe(403);

      const postReq = new NextRequest("http://localhost/api/reports", {
        method: "POST",
        headers: { "x-scope-role": "publik" },
      });
      expect((await createReport(postReq)).status).toBe(403);

      // GET /api/reports/[id] as Publik must automatically strip officer_notes & GPS coordinates
      mockGetSupabaseServerClient.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "reports") {
            return createChain({
              data: {
                id: REPORT_ID,
                report_code: "SCP-1",
                school_id: SCHOOL_ID,
                category: "atap",
                damage_scope: "ruang_tertentu",
                description: "Kerusakan atap ruang kelas 4.",
                affected_students: 30,
                existing_wait_months: 2,
                photos_json: [],
                completion_photos_json: [],
                privacy_attested_at: "2026-11-20T00:00:00Z",
                reported_lat: -6.8,
                reported_lng: 107.2,
                distance_from_school_m: 20,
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
                score_d: 2,
                score_t: 1,
                priority_score: 4.15,
                is_safety_fast_track: true,
                ai_officer_agreed: true,
                checklist_progress_json: [],
                officer_notes: "CATATAN INTERNAL DINAS",
                status: "verified",
                created_at: "2026-11-20T00:00:00Z",
                verified_at: "2026-11-21T00:00:00Z",
                updated_at: "2026-11-21T00:00:00Z",
                schools: {
                  id: SCHOOL_ID,
                  npsn: "20204787",
                  name: "SDN Ibu Dewi 6",
                  district: "Cianjur",
                  regency: "Kab. Cianjur",
                  latitude: -6.8283,
                  longitude: 107.1353,
                  student_count: 360,
                  student_count_source: "referensi_publik",
                  is_remote_3t: false,
                  updated_at: "2026-11-20T00:00:00Z",
                },
              },
              error: null,
            });
          }
          return createChain({ data: [], error: null });
        }),
      });

      const detailPubReq = new NextRequest(`http://localhost/api/reports/${REPORT_ID}`, {
        headers: { "x-scope-role": "publik" },
      });
      const detailRes = await getReportDetail(detailPubReq, {
        params: Promise.resolve({ id: REPORT_ID }),
      });
      const detailBody = await detailRes.json();
      expect(detailRes.status).toBe(200);
      expect(detailBody.report.officer_notes).toBeUndefined();
      expect(detailBody.report.reported_lat).toBeUndefined();
      expect(detailBody.report.ai_confidence).toBeUndefined();
    });

    it("enforces SCOPE_REQUIRE_ROLE_HEADER=true and SCOPE_ADMIN_TOKEN when configured", () => {
      process.env.SCOPE_REQUIRE_ROLE_HEADER = "true";
      const reqWithoutRole = new NextRequest("http://localhost/api/weights", {
        method: "PUT",
      });
      const missingRoleOut = authorizeRequest(reqWithoutRole, {
        allowedRoles: ["admin_dinas"],
      });
      expect(missingRoleOut.ok).toBe(false);
      if (!missingRoleOut.ok) {
        expect(missingRoleOut.response.status).toBe(401);
      }

      process.env.SCOPE_ADMIN_TOKEN = "secret-dinas-2026";
      const reqWithoutToken = new NextRequest("http://localhost/api/weights", {
        method: "PUT",
        headers: { "x-scope-role": "admin_dinas" },
      });
      const badTokenOut = authorizeRequest(reqWithoutToken, {
        allowedRoles: ["admin_dinas"],
        requireAdminTokenIfConfigured: true,
      });
      expect(badTokenOut.ok).toBe(false);
      if (!badTokenOut.ok) {
        expect(badTokenOut.response.status).toBe(401);
      }

      const reqWithToken = new NextRequest("http://localhost/api/weights", {
        method: "PUT",
        headers: {
          "x-scope-role": "admin_dinas",
          Authorization: "Bearer secret-dinas-2026",
        },
      });
      const okOut = authorizeRequest(reqWithToken, {
        allowedRoles: ["admin_dinas"],
        requireAdminTokenIfConfigured: true,
      });
      expect(okOut.ok).toBe(true);
    });

    it("resolves roles from cookie and query parameters", () => {
      const cookieReq = new NextRequest("http://localhost/api/schools", {
        headers: { cookie: "scope_role=korwil_3t" },
      });
      expect(resolveRequestRole(cookieReq).role).toBe("korwil_3t");

      const queryReq = new NextRequest("http://localhost/api/schools?role=kepala_sekolah");
      expect(resolveRequestRole(queryReq).role).toBe("kepala_sekolah");
    });
  });

  describe("2. Image Magic-Byte Verification & Anti-XSS File Spoofing", () => {
    it("accepts authentic JPEG, PNG, WebP, and HEIC binary headers", () => {
      const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
      expect(validateImageMagicBytes(jpeg, "image/jpeg").ok).toBe(true);

      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
      expect(validateImageMagicBytes(png, "image/png").ok).toBe(true);

      const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 36, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
      expect(validateImageMagicBytes(webp, "image/webp").ok).toBe(true);

      const heic = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
      expect(validateImageMagicBytes(heic, "image/heic").ok).toBe(true);
    });

    it("rejects SVG/HTML/Script XSS payloads and zeroed buffers disguised as image MIME types", async () => {
      const svgPayload = new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'
      );
      const svgCheck = validateImageMagicBytes(svgPayload, "image/jpeg");
      expect(svgCheck.ok).toBe(false);

      const zeroBytes = new Uint8Array(64);
      expect(validateImageMagicBytes(zeroBytes, "image/webp").ok).toBe(false);

      // Verify POST /api/reports rejects spoofed image with 400 INVALID_IMAGE_SIGNATURE
      const fd = new FormData();
      fd.append("school_id", SCHOOL_ID);
      fd.append("category", "atap");
      fd.append("damage_scope", "ruang_tertentu");
      fd.append("description", "Kerusakan atap berat dengan file foto palsu.");
      fd.append("affected_students", "20");
      fd.append("existing_wait_months", "1");
      fd.append("privacy_attested", "true");
      fd.append(
        "photos",
        new File([svgPayload], "exploit.jpg", { type: "image/jpeg" })
      );

      const req = new NextRequest("http://localhost/api/reports", {
        method: "POST",
        body: fd,
      });
      const res = await createReport(req);
      const body = await res.json();
      expect(res.status).toBe(400);
      expect(body.code).toBe("INVALID_IMAGE_SIGNATURE");
    });
  });

  describe("3. Sliding-Window Rate Limiting & Secret Leak Guard", () => {
    it("throttles burst AI triage calls at 10 req/min per IP with HTTP 429 & Retry-After", () => {
      for (let i = 0; i < 10; i += 1) {
        const req = new NextRequest("http://localhost/api/reports", {
          method: "POST",
          headers: { "x-forwarded-for": "203.0.113.77" },
        });
        const out = authorizeRequest(req, {
          allowedRoles: ["kepala_sekolah"],
          rateLimitTier: "ai_triage",
        });
        expect(out.ok).toBe(true);
      }

      const eleventhReq = new NextRequest("http://localhost/api/reports", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.77" },
      });
      const blocked = authorizeRequest(eleventhReq, {
        allowedRoles: ["kepala_sekolah"],
        rateLimitTier: "ai_triage",
      });
      expect(blocked.ok).toBe(false);
      if (!blocked.ok) {
        expect(blocked.response.status).toBe(429);
        expect(blocked.response.headers.get("Retry-After")).toBeTruthy();
      }
    });

    it("detects accidental NEXT_PUBLIC_ secret leaks and redacts tokens from error messages", () => {
      process.env.NEXT_PUBLIC_GEMINI_API_KEY = "AIzaSyLeakedSecretKey1234567890";
      const leak = assertNoPublicSecretLeak();
      expect(leak.ok).toBe(false);

      const scrubbed = sanitizeServerError(
        new Error("Failed call with key AIzaSyLeakedSecretKey1234567890 and gsk_123456789012345678901234")
      );
      expect(scrubbed).toContain("[REDACTED_GEMINI_KEY]");
      expect(scrubbed).toContain("[REDACTED_GROQ_KEY]");
      expect(scrubbed).not.toContain("AIzaSyLeakedSecretKey1234567890");
    });
  });

  describe("4. Next.js Edge Middleware (CORS, Security Headers & 413 Payload Guard)", () => {
    it("blocks disallowed cross-origin API calls with HTTP 403 and allows *.vercel.app", () => {
      const evilReq = new NextRequest("http://localhost:3000/api/reports", {
        method: "GET",
        headers: { origin: "https://malicious-site.example.com" },
      });
      const evilRes = middleware(evilReq);
      expect(evilRes.status).toBe(403);

      const vercelReq = new NextRequest("https://scope-cianjur.vercel.app/api/schools", {
        method: "GET",
        headers: { origin: "https://scope-preview.vercel.app" },
      });
      const vercelRes = middleware(vercelReq);
      expect(vercelRes.status).toBe(200);
      expect(vercelRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(vercelRes.headers.get("X-Frame-Options")).toBe("DENY");
    });

    it("rejects oversized request bodies (> 2.5 MB) with HTTP 413 Payload Too Large", () => {
      const hugeReq = new NextRequest("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "content-length": String(4 * 1024 * 1024) },
      });
      const res = middleware(hugeReq);
      expect(res.status).toBe(413);
    });
  });
});
