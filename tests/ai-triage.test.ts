import { afterEach, describe, expect, it, vi } from "vitest";
import {
  normalizeAiTriagePayload,
  runMultiPhotoAiTriage,
  type MultiPhotoTriageInput,
} from "@/lib/ai-triage";

const sampleInput: MultiPhotoTriageInput = {
  category: "atap",
  description: "Kuda-kuda atap melendut dan plafon sebagian ambruk di ruang kelas 5.",
  photos: [
    { index: 0, shot_type: "wide_shot", mime_type: "image/webp", base64: "AAAA" },
    { index: 1, shot_type: "damage_detail", mime_type: "image/webp", base64: "BBBB" },
  ],
};

const sampleValidRaw = {
  contains_identifiable_person: false,
  flagged_photo_indices: [],
  privacy_rejection_reason: "",
  severity_label: "Berat",
  recommended_k: 5,
  recommended_b: 5,
  confidence_score: 0.91,
  hazard_summary: "Terdeteksi lendutan rangka atap dan kerusakan plafon berat.",
  damage_detections: [
    {
      photo_index: 1,
      label: "Kuda-kuda melendut",
      box_2d: [500, 700, 180, 200], // Intentionally reversed to test normalization
      point_2d: [340, 450],
      severity_point: 5,
      hazard_note: "Berisiko runtuh langsung.",
    },
    {
      photo_index: 4, // Out of range for 2-photo input -> should be filtered out
      label: "Invalid index detection",
      box_2d: [10, 10, 20, 20],
      point_2d: [15, 15],
      severity_point: 2,
      hazard_note: "Harus terfilter.",
    },
  ],
  inspection_checklist: [
    "Periksa pelapukan balok kuda-kuda utama.",
    "Kosongkan ruang kelas terdampak sebelum perbaikan.",
  ],
};

describe("SCOPE Multi-Photo AI Triage Router (PRD v2.0 FR-03)", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("normalizes detections, fixes reversed box coordinates, and filters out-of-range photo_index", () => {
    const result = normalizeAiTriagePayload(sampleValidRaw, 2, "gemini-3.8-flash");
    expect(result.outcome).toBe("completed");
    if (result.outcome === "completed") {
      expect(result.ai_needs_manual_review).toBe(false);
      expect(result.ai_detections_json).toHaveLength(1);
      expect(result.ai_detections_json[0].box_2d).toEqual([180, 200, 500, 700]);
    }
  });

  it("triggers low-confidence guardrail when confidence_score < 0.70", () => {
    const lowConf = normalizeAiTriagePayload(
      { ...sampleValidRaw, confidence_score: 0.65 },
      2,
      "gemini-3.8-flash"
    );
    expect(lowConf.outcome).toBe("completed");
    if (lowConf.outcome === "completed") {
      expect(lowConf.ai_needs_manual_review).toBe(true);
    }
  });

  it("returns rejected_privacy immediately when unblurred face is detected (Layer 2)", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GEMINI_PRIMARY_MODEL = "gemini-3.8-flash";
    process.env.GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";

    const geminiInvoker = vi.fn().mockResolvedValueOnce({
      ...sampleValidRaw,
      contains_identifiable_person: true,
      flagged_photo_indices: [0, 9],
      privacy_rejection_reason: "Terlihat wajah siswa belum disensor pada Foto #1.",
    });

    const outcome = await runMultiPhotoAiTriage(sampleInput, { geminiInvoker });
    expect(geminiInvoker).toHaveBeenCalledTimes(1); // Must NOT retry fallback on privacy reject
    expect(outcome.outcome).toBe("rejected_privacy");
    if (outcome.outcome === "rejected_privacy") {
      expect(outcome.flagged_photo_indices).toEqual([0]);
      expect(outcome.privacy_rejection_reason).toContain("Foto #1");
    }
  });

  it("falls back automatically from primary Gemini -> fallback Gemini -> Groq -> fallback_manual", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GEMINI_PRIMARY_MODEL = "gemini-3.8-flash";
    process.env.GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
    process.env.GROQ_API_KEY = "test-groq-key";

    // Case 1: Primary fails, Fallback #1 succeeds
    const geminiInvoker1 = vi
      .fn()
      .mockRejectedValueOnce(new Error("429 rate limit"))
      .mockResolvedValueOnce(sampleValidRaw);

    const out1 = await runMultiPhotoAiTriage(sampleInput, {
      geminiInvoker: geminiInvoker1,
    });
    expect(out1.outcome).toBe("completed");
    expect(out1.ai_model_used).toBe("gemini-3.5-flash-lite");

    // Case 2: Both Gemini fail, Groq Fallback #2 succeeds
    const geminiInvoker2 = vi.fn().mockRejectedValue(new Error("Gemini unavailable"));
    const groqInvoker2 = vi.fn().mockResolvedValueOnce(sampleValidRaw);

    const out2 = await runMultiPhotoAiTriage(sampleInput, {
      geminiInvoker: geminiInvoker2,
      groqInvoker: groqInvoker2,
    });
    expect(out2.outcome).toBe("completed");
    expect(out2.ai_model_used).toContain("groq:");

    // Case 3: All providers fail => Zero-Failure fallback_manual
    const groqInvoker3 = vi.fn().mockRejectedValueOnce(new Error("Groq down"));
    const out3 = await runMultiPhotoAiTriage(sampleInput, {
      geminiInvoker: geminiInvoker2,
      groqInvoker: groqInvoker3,
    });
    expect(out3.outcome).toBe("fallback_manual");
    if (out3.outcome === "fallback_manual") {
      expect(out3.ai_needs_manual_review).toBe(true);
      expect(out3.ai_checklist_json.length).toBeGreaterThanOrEqual(2);
      expect(out3.fallback_errors.length).toBeGreaterThanOrEqual(3);
    }
  });
});
