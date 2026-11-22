import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type {
  DamageCategory,
  DamageDetection,
  PhotoShotType,
  SeverityLabel,
} from "@/lib/types";
import {
  aiPrivacyCheckSchema,
  aiTriageResponseSchema,
  type AiTriageResponsePayload,
} from "@/lib/validators";

export const AI_LOW_CONFIDENCE_THRESHOLD = 0.7;
const DEFAULT_PRIMARY_MODEL = "gemini-3.8-flash";
const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GROQ_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const DEFAULT_PROVIDER_TIMEOUT_MS = 12_000;

export interface AiPhotoInput {
  index: number;
  shot_type: PhotoShotType;
  mime_type: string;
  base64: string;
}

export interface MultiPhotoTriageInput {
  category: DamageCategory;
  description: string;
  photos: AiPhotoInput[];
}

export type AiTriageOutcome =
  | {
      outcome: "rejected_privacy";
      ai_model_used: string;
      flagged_photo_indices: number[];
      privacy_rejection_reason: string;
    }
  | {
      outcome: "completed";
      ai_status: "completed";
      ai_model_used: string;
      ai_severity: SeverityLabel;
      ai_recommended_k: 1 | 3 | 5;
      ai_recommended_b: 1 | 2 | 3 | 4 | 5;
      ai_confidence: number;
      ai_hazard_summary: string;
      ai_detections_json: DamageDetection[];
      ai_checklist_json: string[];
      ai_needs_manual_review: boolean;
    }
  | {
      outcome: "fallback_manual";
      ai_status: "fallback_manual";
      ai_model_used: null;
      ai_severity: null;
      ai_recommended_k: null;
      ai_recommended_b: null;
      ai_confidence: null;
      ai_hazard_summary: string;
      ai_detections_json: [];
      ai_checklist_json: string[];
      ai_needs_manual_review: true;
      fallback_errors: string[];
    };

const GEMINI_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    contains_identifiable_person: {
      type: Type.BOOLEAN,
      description:
        "True jika pada salah satu foto terlihat wajah manusia/siswa yang belum disensor dan dapat dikenali.",
    },
    flagged_photo_indices: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
      description:
        "Indeks foto (0-4) yang mengandung wajah belum tersensor; kosong jika aman.",
    },
    privacy_rejection_reason: {
      type: Type.STRING,
      description:
        "Alasan singkat Bahasa Indonesia jika contains_identifiable_person bernilai true; string kosong jika aman.",
    },
    severity_label: {
      type: Type.STRING,
      enum: ["Ringan", "Sedang", "Berat"],
      description:
        "Indikasi awal keparahan visual dipetakan ke kategori Permen PUPR No. 22/PRT/M/2018.",
    },
    recommended_k: {
      type: Type.INTEGER,
      description: "Indikasi awal tingkat kerusakan fisik: 1 (Ringan), 3 (Sedang), atau 5 (Berat).",
    },
    recommended_b: {
      type: Type.INTEGER,
      description: "Estimasi awal risiko keselamatan skala 1 hingga 5 (5 = kritis mengancam jiwa).",
    },
    confidence_score: {
      type: Type.NUMBER,
      description: "Tingkat keyakinan visual antara 0.00 sampai 1.00.",
    },
    hazard_summary: {
      type: Type.STRING,
      description: "Ringkasan bahaya visual lintas foto dalam 1-2 kalimat Bahasa Indonesia lugas.",
    },
    damage_detections: {
      type: Type.ARRAY,
      description: "Daftar 0-8 titik/area kerusakan yang terlihat di seluruh foto input.",
      items: {
        type: Type.OBJECT,
        properties: {
          photo_index: {
            type: Type.INTEGER,
            description:
              "Indeks foto asal temuan ini (0 = foto pertama/wide shot, 1-4 = foto detail).",
          },
          label: {
            type: Type.STRING,
            description: "Nama cacat visual singkat dalam Bahasa Indonesia.",
          },
          box_2d: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: "Koordinat bounding box [ymin, xmin, ymax, xmax] skala 0-1000.",
          },
          point_2d: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: "Koordinat titik pusat kerusakan [y, x] skala 0-1000.",
          },
          severity_point: {
            type: Type.INTEGER,
            description: "Poin keparahan lokal titik kerusakan (1=ringan, 5=kritis).",
          },
          hazard_note: {
            type: Type.STRING,
            description: "Penjelasan singkat 1 kalimat risiko pada titik ini.",
          },
        },
        required: [
          "photo_index",
          "label",
          "box_2d",
          "point_2d",
          "severity_point",
          "hazard_note",
        ],
      },
    },
    inspection_checklist: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "2-3 butir daftar periksa inspeksi lapangan spesifik kondisi visual.",
    },
  },
  required: [
    "contains_identifiable_person",
    "flagged_photo_indices",
    "privacy_rejection_reason",
    "severity_label",
    "recommended_k",
    "recommended_b",
    "confidence_score",
    "hazard_summary",
    "damage_detections",
    "inspection_checklist",
  ],
};

function buildTriagePrompt(input: MultiPhotoTriageInput): string {
  const categoryMap: Record<DamageCategory, string> = {
    atap: "Atap / Plafon / Struktur Penutup Bangunan",
    sanitasi: "Sanitasi / Toilet / Air Bersih & Saluran Pembuangan",
    kelistrikan: "Instalasi Kelistrikan / Panel MCB / Kabel & Stop Kontak",
  };

  return [
    "Anda adalah asisten triase visual sarpras Sekolah Dasar Negeri untuk sistem SCOPE (Decision Support Only).",
    "BATASAN TEGAS:",
    "- Anda HANYA menganalisis bukti visual dari foto-foto yang diberikan.",
    "- JANGAN pernah menghitung skor prioritas, bobot, jumlah siswa, lama tunggu, atau peringkat.",
    "- Berikan indikasi awal keparahan visual yang dipetakan ke kosakata Permen PUPR No. 22/PRT/M/2018 (Ringan=1, Sedang=3, Berat=5) tanpa mengklaim pengukuran persentase struktural tersembunyi.",
    "",
    "ATURAN PRIVASI WAJAH (LAPIS 2 — WAJIB DIPERIKSA DULU):",
    "- Periksa SELURUH foto input. Jika terlihat wajah manusia/siswa yang jelas dan BELUM disensor/blur sehingga dapat dikenali identitasnya, set contains_identifiable_person = true, masukkan indeks fotonya (0..4) ke flagged_photo_indices, dan jelaskan singkat pada privacy_rejection_reason.",
    "- Jika wajah sudah diblur/disensor atau tidak ada wajah manusia yang dapat dikenali, set contains_identifiable_person = false, flagged_photo_indices = [], privacy_rejection_reason = ''.",
    "",
    "ATURAN PENANDAAN VISUAL MULTI-FOTO:",
    `- Jumlah foto yang dikirim: ${input.photos.length} (indeks valid: 0 s.d. ${input.photos.length - 1}).`,
    "- Setiap temuan pada damage_detections wajib mencantumkan photo_index yang akurat, box_2d [ymin, xmin, ymax, xmax] skala integer 0-1000, dan point_2d [y, x] skala integer 0-1000.",
    "- Buat 2-3 butir inspection_checklist lapangan spesifik sesuai kondisi visual pada foto.",
    "",
    `Kategori Laporan: ${categoryMap[input.category]} (${input.category})`,
    `Deskripsi Pelapor: ${input.description}`,
    "",
    "Kembalikan HANYA JSON valid sesuai skema yang ditetapkan.",
  ].join("\n");
}

function defaultManualChecklist(category: DamageCategory): string[] {
  switch (category) {
    case "atap":
      return [
        "Periksa kondisi kuda-kuda, kaso, reng, dan tanda lendutan pada struktur atap.",
        "Ukur area kebocoran atau kerusakan plafon serta pastikan keamanan ruang belajar.",
      ];
    case "sanitasi":
      return [
        "Periksa aliran air bersih, kloset, dan kelancaran pipa pembuangan menuju septic tank.",
        "Evaluasi dampak kebersihan dan kesehatan terhadap aktivitas belajar siswa.",
      ];
    case "kelistrikan":
      return [
        "Pastikan pemutusan aliran listrik utama sebelum memeriksa panel MCB dan jalur kabel.",
        "Periksa potensi paparan air, isolasi kabel terkelupas, serta kelayakan stop kontak.",
      ];
  }
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Pure normalization & validation helper for raw JSON parsed from any AI provider.
 * Exported for deterministic unit testing of privacy rejection, low-confidence guardrail,
 * and bounding-box coordinate sanitization.
 */
export function normalizeAiTriagePayload(
  rawJson: unknown,
  photoCount: number,
  modelUsed: string
): Extract<AiTriageOutcome, { outcome: "rejected_privacy" | "completed" }> {
  // Check Layer 2 privacy rejection FIRST so even partial model payloads reject safely
  const privacyHit = aiPrivacyCheckSchema.safeParse(rawJson);
  if (privacyHit.success) {
    const validFlagged = Array.from(
      new Set(
        privacyHit.data.flagged_photo_indices.filter(
          (idx) => idx >= 0 && idx < photoCount
        )
      )
    ).sort((a, b) => a - b);

    return {
      outcome: "rejected_privacy",
      ai_model_used: modelUsed,
      flagged_photo_indices: validFlagged,
      privacy_rejection_reason:
        privacyHit.data.privacy_rejection_reason.trim() ||
        "Terdeteksi wajah manusia/siswa yang belum disensor pada foto laporan. Harap sensor wajah terlebih dahulu sebelum mengunggah ulang.",
    };
  }

  const parsed: AiTriageResponsePayload = aiTriageResponseSchema.parse(rawJson);

  const sanitizedDetections: DamageDetection[] = parsed.damage_detections
    .filter((det) => det.photo_index >= 0 && det.photo_index < photoCount)
    .map((det) => {
      const [y1, x1, y2, x2] = det.box_2d;
      const ymin = clampInt(Math.min(y1, y2), 0, 1000);
      const ymax = clampInt(Math.max(y1, y2), 0, 1000);
      const xmin = clampInt(Math.min(x1, x2), 0, 1000);
      const xmax = clampInt(Math.max(x1, x2), 0, 1000);
      const py = clampInt(det.point_2d[0], 0, 1000);
      const px = clampInt(det.point_2d[1], 0, 1000);

      return {
        photo_index: det.photo_index,
        label: det.label,
        box_2d: [ymin, xmin, ymax, xmax],
        point_2d: [py, px],
        severity_point: det.severity_point,
        hazard_note: det.hazard_note,
      };
    });

  const confidenceRounded = Number(parsed.confidence_score.toFixed(3));

  return {
    outcome: "completed",
    ai_status: "completed",
    ai_model_used: modelUsed,
    ai_severity: parsed.severity_label,
    ai_recommended_k: parsed.recommended_k,
    ai_recommended_b: parsed.recommended_b,
    ai_confidence: confidenceRounded,
    ai_hazard_summary: parsed.hazard_summary,
    ai_detections_json: sanitizedDetections,
    ai_checklist_json: parsed.inspection_checklist,
    ai_needs_manual_review: confidenceRounded < AI_LOW_CONFIDENCE_THRESHOLD,
  };
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timeout (${timeoutMs}ms) saat memanggil ${label}`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function invokeGeminiModel(
  apiKey: string,
  model: string,
  input: MultiPhotoTriageInput,
  timeoutMs: number
): Promise<unknown> {
  const ai = new GoogleGenAI({ apiKey });

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: buildTriagePrompt(input) }];

  for (const photo of input.photos) {
    parts.push({
      text: `Foto index ${photo.index} (shot_type: ${photo.shot_type}):`,
    });
    parts.push({
      inlineData: {
        mimeType: photo.mime_type,
        data: photo.base64,
      },
    });
  }

  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: GEMINI_RESPONSE_SCHEMA,
      },
    }),
    timeoutMs,
    `Gemini (${model})`
  );

  const text = response.text;
  if (!text) {
    throw new Error(`Respons kosong dari model ${model}`);
  }
  return extractJsonObject(text);
}

async function invokeGroqFallback(
  apiKey: string,
  model: string,
  input: MultiPhotoTriageInput,
  timeoutMs: number
): Promise<unknown> {
  const content: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [
    {
      type: "text",
      text: `${buildTriagePrompt(input)}\n\nPastikan output JSON memuat seluruh field wajib: contains_identifiable_person, flagged_photo_indices, privacy_rejection_reason, severity_label ("Ringan"|"Sedang"|"Berat"), recommended_k (1|3|5), recommended_b (1..5), confidence_score (0..1), hazard_summary, damage_detections (boleh array kosong []), inspection_checklist (2-3 string).`,
    },
  ];

  for (const photo of input.photos) {
    content.push({
      type: "text",
      text: `Foto index ${photo.index} (${photo.shot_type}):`,
    });
    content.push({
      type: "image_url",
      image_url: {
        url: `data:${photo.mime_type};base64,${photo.base64}`,
      },
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content }],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Groq HTTP ${response.status}: ${errorText.slice(0, 200)}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = json.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error("Respons kosong dari Groq API");
    }

    return extractJsonObject(rawContent);
  } finally {
    clearTimeout(timer);
  }
}

export interface AiTriageRouterOptions {
  timeoutMs?: number;
  geminiInvoker?: (
    apiKey: string,
    model: string,
    input: MultiPhotoTriageInput,
    timeoutMs: number
  ) => Promise<unknown>;
  groqInvoker?: (
    apiKey: string,
    model: string,
    input: MultiPhotoTriageInput,
    timeoutMs: number
  ) => Promise<unknown>;
}

/**
 * Multi-photo (1-5 shots in 1 call) AI Triage Router (PRD v2.0 FR-03):
 * 1. Primary: GEMINI_PRIMARY_MODEL (default: gemini-3.8-flash)
 * 2. Fallback #1: GEMINI_FALLBACK_MODEL (default: gemini-3.5-flash-lite)
 * 3. Fallback #2 (optional): GROQ_VISION_MODEL (default: meta-llama/llama-4-scout-17b-16e-instruct)
 * 4. Fallback #3 (Zero-Failure Mode): fallback_manual so reporting never breaks
 */
export async function runMultiPhotoAiTriage(
  input: MultiPhotoTriageInput,
  options?: AiTriageRouterOptions
): Promise<AiTriageOutcome> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROVIDER_TIMEOUT_MS;
  const callGemini = options?.geminiInvoker ?? invokeGeminiModel;
  const callGroq = options?.groqInvoker ?? invokeGroqFallback;

  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  const primaryModel =
    process.env.GEMINI_PRIMARY_MODEL?.trim() || DEFAULT_PRIMARY_MODEL;
  const fallbackModel =
    process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
  const groqApiKey = process.env.GROQ_API_KEY?.trim();
  const groqModel = process.env.GROQ_VISION_MODEL?.trim() || DEFAULT_GROQ_MODEL;

  const fallbackErrors: string[] = [];

  if (geminiApiKey) {
    const geminiModels =
      primaryModel === fallbackModel
        ? [primaryModel]
        : [primaryModel, fallbackModel];

    for (const model of geminiModels) {
      try {
        const raw = await callGemini(geminiApiKey, model, input, timeoutMs);
        return normalizeAiTriagePayload(raw, input.photos.length, model);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        fallbackErrors.push(`[${model}] ${message}`);
      }
    }
  } else {
    fallbackErrors.push("[gemini] GEMINI_API_KEY tidak dikonfigurasi.");
  }

  if (groqApiKey) {
    try {
      const raw = await callGroq(groqApiKey, groqModel, input, timeoutMs);
      return normalizeAiTriagePayload(raw, input.photos.length, `groq:${groqModel}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      fallbackErrors.push(`[groq:${groqModel}] ${message}`);
    }
  }

  return {
    outcome: "fallback_manual",
    ai_status: "fallback_manual",
    ai_model_used: null,
    ai_severity: null,
    ai_recommended_k: null,
    ai_recommended_b: null,
    ai_confidence: null,
    ai_hazard_summary:
      "Triase AI sedang tidak tersedia (fallback manual). Laporan tetap tersimpan dan menunggu inspeksi verifikator.",
    ai_detections_json: [],
    ai_checklist_json: defaultManualChecklist(input.category),
    ai_needs_manual_review: true,
    fallback_errors: fallbackErrors,
  };
}
