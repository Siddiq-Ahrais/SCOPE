import { describe, expect, it } from "vitest";
import {
  completionPhotoUrlSchema,
  createReportFieldsSchema,
  MAX_PHOTO_SIZE_BYTES,
  patchSchoolSchema,
  updateReportStatusSchema,
  updateWeightsSchema,
  validateUploadedPhotos,
  verifyReportSchema,
} from "@/lib/validators";

function makeFakeImageFile(sizeBytes: number, type = "image/webp", name = "shot.webp"): File {
  const bytes = new Uint8Array(sizeBytes);
  return new File([bytes], name, { type });
}

describe("SCOPE Zod Validators & Multi-Photo Constraints (PRD v2.0)", () => {
  it("validates createReportFieldsSchema including privacy_attested requirement", () => {
    const ok = createReportFieldsSchema.safeParse({
      school_id: "11111111-1111-4111-8111-000000000002",
      category: "atap",
      damage_scope: "ruang_tertentu",
      description: "Plafon ruang kelas 5 bocor berat dan sebagian rangka kayu lapuk.",
      affected_students: "28",
      existing_wait_months: "2",
      reported_lat: "-6.8005",
      reported_lng: "107.2404",
      privacy_attested: "true",
    });
    expect(ok.success).toBe(true);

    const noAttestation = createReportFieldsSchema.safeParse({
      school_id: "11111111-1111-4111-8111-000000000002",
      category: "atap",
      damage_scope: "ruang_tertentu",
      description: "Plafon ruang kelas 5 bocor berat dan sebagian rangka kayu lapuk.",
      affected_students: "28",
      existing_wait_months: "2",
      reported_lat: "",
      reported_lng: "",
      privacy_attested: "false",
    });
    expect(noAttestation.success).toBe(false);
  });

  it("validates 1-5 uploaded photos, <= 300KB hard limit, and default shot_type assignment", () => {
    const validFiles = [
      makeFakeImageFile(150 * 1024, "image/webp", "wide.webp"),
      makeFakeImageFile(140 * 1024, "image/jpeg", "detail1.jpg"),
    ];
    const ok = validateUploadedPhotos(validFiles);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.photos[0].shot_type).toBe("wide_shot");
      expect(ok.photos[1].shot_type).toBe("damage_detail");
    }

    // Over 300 KB rejected
    const oversized = validateUploadedPhotos([
      makeFakeImageFile(MAX_PHOTO_SIZE_BYTES + 1, "image/jpeg"),
    ]);
    expect(oversized.ok).toBe(false);

    // Over 5 photos rejected
    const tooMany = validateUploadedPhotos(
      Array.from({ length: 6 }, () => makeFakeImageFile(50 * 1024))
    );
    expect(tooMany.ok).toBe(false);

    // Non-image MIME rejected
    const badMime = validateUploadedPhotos([
      makeFakeImageFile(10 * 1024, "application/pdf", "doc.pdf"),
    ]);
    expect(badMime.ok).toBe(false);
  });

  it("enforces weight guardrails in updateWeightsSchema", () => {
    expect(
      updateWeightsSchema.safeParse({
        w_damage: 0.4,
        w_safety: 0.35,
        w_students: 0.15,
        w_waiting: 0.1,
        reason: "Fokus keselamatan musiman hujan",
      }).success
    ).toBe(true);

    expect(
      updateWeightsSchema.safeParse({
        w_damage: 0.2,
        w_safety: 0.2,
        w_students: 0.3,
        w_waiting: 0.3,
      }).success
    ).toBe(false);
  });

  it("validates school patch, verification, and status transition schemas", () => {
    expect(patchSchoolSchema.safeParse({}).success).toBe(false);
    expect(
      patchSchoolSchema.safeParse({ student_count: 145, is_remote_3t: true }).success
    ).toBe(true);

    expect(
      verifyReportSchema.safeParse({
        final_k: 4,
        final_b: 5,
        affected_students: 50,
        existing_wait_months: 6,
        verification_tier: "korwil_3t",
        checklist_progress_json: [{ item: "Cek rangka", checked: true }],
      }).success
    ).toBe(true);

    expect(
      updateReportStatusSchema.safeParse({
        status: "in_progress",
        note: "Perbaikan dimulai",
      }).success
    ).toBe(true);

    // Weight governance: missing or short reason (< 10 chars) is rejected
    expect(
      updateWeightsSchema.safeParse({
        w_damage: 0.4,
        w_safety: 0.35,
        w_students: 0.15,
        w_waiting: 0.1,
        reason: "terlalu",
      }).success
    ).toBe(false);

    // Completion photo URL schema blocks non-http(s) protocols
    expect(
      completionPhotoUrlSchema.safeParse({
        index: 0,
        url: "javascript:alert(1)",
        size_kb: 100,
      }).success
    ).toBe(false);
    expect(
      completionPhotoUrlSchema.safeParse({
        index: 0,
        url: "https://storage.example.com/completion-0.webp",
        size_kb: 100,
      }).success
    ).toBe(true);
  });
});
