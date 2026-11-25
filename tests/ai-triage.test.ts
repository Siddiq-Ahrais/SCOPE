import { afterEach, describe, expect, it, vi } from "vitest";
import { composeAiHazardSummary, parseAiAnalysisDetail } from "@/lib/ai-analysis";
import {
  normalizeAiTriagePayload,
  normalizeCompletionPhotoCheckPayload,
  runCompletionPhotoAiCheck,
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

  it("uses updated Gemini defaults (gemini-2.5-flash -> gemini-2.0-flash) when env vars are unset", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    delete process.env.GEMINI_PRIMARY_MODEL;
    delete process.env.GEMINI_FALLBACK_MODEL;
    delete process.env.GROQ_API_KEY;

    const modelsCalled: string[] = [];
    const geminiInvoker = vi.fn(async (_key: string, model: string) => {
      modelsCalled.push(model);
      if (modelsCalled.length === 1) throw new Error("primary transient error");
      return sampleValidRaw;
    });

    const out = await runMultiPhotoAiTriage(sampleInput, { geminiInvoker });
    expect(modelsCalled).toEqual(["gemini-2.5-flash", "gemini-2.0-flash"]);
    expect(out.outcome).toBe("completed");
    expect(out.ai_model_used).toBe("gemini-2.0-flash");
  });

  it("enforces Dual-Gate rejection for human portrait/selfie (Gate A) and non-facility photos (Gate B)", () => {
    // Gate A: human subject portrait even when face isn't clearly identifiable (e.g. masked/back-view)
    const humanSubject = normalizeAiTriagePayload(
      {
        contains_identifiable_person: false,
        contains_human_subject_only: true,
        flagged_photo_indices: [0],
        rejection_reason: "Foto #1 berupa potret manusia bermasker, bukan kerusakan atap.",
      },
      2,
      "gemini-2.5-flash"
    );
    expect(humanSubject.outcome).toBe("rejected_privacy");
    if (humanSubject.outcome === "rejected_privacy") {
      expect(humanSubject.rejection_code).toBe("PRIVACY_HUMAN_SUBJECT");
      expect(humanSubject.flagged_photo_indices).toEqual([0]);
      expect(humanSubject.rejection_reason).toContain("Foto #1");
    }

    // Gate B: non-facility / irrelevant photo
    const irrelevant = normalizeAiTriagePayload(
      {
        contains_identifiable_person: false,
        contains_human_subject_only: false,
        is_valid_school_facility_damage: false,
        matches_reported_category: false,
        invalid_photo_indices: [1],
        rejection_reason: "Foto #2 menampilkan halaman kosong/objek acak tanpa kerusakan fasilitas.",
      },
      2,
      "gemini-2.5-flash"
    );
    expect(irrelevant.outcome).toBe("rejected_irrelevant");
    if (irrelevant.outcome === "rejected_irrelevant") {
      expect(irrelevant.rejection_code).toBe("IRRELEVANT_PHOTO");
      expect(irrelevant.flagged_photo_indices).toEqual([1]);
      expect(irrelevant.matches_reported_category).toBe(false);
    }
  });

  it("composes and round-trips 5-part structured AI technical commentary without SQL migration", () => {
    const detailedRaw = {
      ...sampleValidRaw,
      analysis_detail: {
        visual_observation: "Pada Foto #1 dan #2 terlihat rangka kuda-kuda kayu melendut dan plafon jebol.",
        k_rationale: "Indikasi kerusakan Berat (K=5) merujuk Permen PUPR 22/2018 karena komponen struktural atap terdampak.",
        safety_risk_b: "Risiko kritis (B=5) berupa potensi reruntuhan material ke area duduk siswa.",
        interim_mitigation: "Kosongkan ruang kelas terdampak dan pasang garis pembatas sebelum inspeksi Dinas.",
        visual_limitations: "Bagian dalam kuda-kuda yang tertutup seng tidak terlihat utuh sehingga perlu cek fisik.",
      },
      inspection_checklist: [
        "Periksa pelapukan balok kuda-kuda utama.",
        "Ukur lendutan gording dan kondisi sambungan baut.",
        "Pastikan ruang kelas dikosongkan sementara.",
        "Cek potensi kebocoran yang mengenai jalur kabel lampu.",
      ],
    };

    const result = normalizeAiTriagePayload(detailedRaw, 2, "gemini-2.5-flash");
    expect(result.outcome).toBe("completed");
    if (result.outcome === "completed") {
      expect(result.ai_checklist_json).toHaveLength(4);
      expect(result.ai_analysis_detail).toEqual(detailedRaw.analysis_detail);
      expect(result.ai_hazard_summary).toContain("[Observasi Visual]");
      expect(result.ai_hazard_summary).toContain("[Mitigasi Darurat Sementara]");

      const parsedBack = parseAiAnalysisDetail(result.ai_hazard_summary);
      expect(parsedBack).toEqual(detailedRaw.analysis_detail);
      expect(composeAiHazardSummary(null, "Ringkasan polos.")).toBe("Ringkasan polos.");
      expect(parseAiAnalysisDetail("Ringkasan polos lama.")).toBeNull();
    }
  });

  it("screens completion photos via runCompletionPhotoAiCheck (approved, privacy, irrelevant, unavailable)", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    delete process.env.GROQ_API_KEY;

    const approved = normalizeCompletionPhotoCheckPayload(
      {
        contains_identifiable_person: false,
        contains_human_subject_only: false,
        is_valid_school_facility_repair: true,
        matches_reported_category: true,
        flagged_photo_indices: [],
        rejection_reason: null,
        completion_summary: "Atap dan plafon ruang kelas tampak sudah diganti rapi.",
      },
      1,
      "gemini-2.5-flash"
    );
    expect(approved.outcome).toBe("approved");

    const privacy = normalizeCompletionPhotoCheckPayload(
      {
        contains_identifiable_person: false,
        contains_human_subject_only: true,
        is_valid_school_facility_repair: false,
        flagged_photo_indices: [0],
        rejection_reason: "Foto pasca-perbaikan berupa foto selfie.",
      },
      1,
      "gemini-2.5-flash"
    );
    expect(privacy.outcome).toBe("rejected_privacy");

    const irrelevant = normalizeCompletionPhotoCheckPayload(
      {
        contains_identifiable_person: false,
        contains_human_subject_only: false,
        is_valid_school_facility_repair: false,
        flagged_photo_indices: [0],
        rejection_reason: "Foto tidak memperlihatkan bangunan sekolah hasil perbaikan.",
      },
      1,
      "gemini-2.5-flash"
    );
    expect(irrelevant.outcome).toBe("rejected_irrelevant");

    const unavailable = await runCompletionPhotoAiCheck(
      {
        category: "atap",
        photos: [{ index: 0, mime_type: "image/webp", base64: "AAAA" }],
      },
      { geminiInvoker: vi.fn().mockRejectedValue(new Error("API down")) }
    );
    expect(unavailable.outcome).toBe("unavailable");
  });
});
