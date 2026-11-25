import { z } from "zod";
import { validateWeights, WEIGHT_CHANGE_REASON_MIN_LENGTH } from "@/lib/scoring";
import type { PhotoShotType } from "@/lib/types";

export const MIN_PHOTOS_PER_REPORT = 1;
export const MAX_PHOTOS_PER_REPORT = 5;
export const MAX_PHOTO_SIZE_BYTES = 300 * 1024; // Hard server limit: 300 KB (PRD v2.0 NFR #3)

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export const uuidSchema = z.string().uuid("Format UUID tidak valid.");

export const damageCategorySchema = z.enum(["atap", "sanitasi", "kelistrikan"]);
export const damageScopeSchema = z.enum([
  "ruang_tertentu",
  "fasilitas_bersama",
  "seluruh_sekolah",
]);
export const reportStatusSchema = z.enum([
  "submitted",
  "verified",
  "budgeted",
  "in_progress",
  "completed",
]);
export const verificationTierSchema = z.enum(["dinas_kabupaten", "korwil_3t"]);
export const photoShotTypeSchema = z.enum(["wide_shot", "damage_detail"]);

export const patchSchoolSchema = z
  .object({
    student_count: z
      .number()
      .int("Jumlah siswa harus bilangan bulat.")
      .min(1, "Jumlah siswa minimal 1.")
      .max(5000, "Jumlah siswa melebihi batas wajar SD.")
      .optional(),
    student_count_source: z.enum(["referensi_publik", "input_manual"]).optional(),
    latitude: z
      .number()
      .min(-90, "Latitude minimal -90.")
      .max(90, "Latitude maksimal 90.")
      .optional(),
    longitude: z
      .number()
      .min(-180, "Longitude minimal -180.")
      .max(180, "Longitude maksimal 180.")
      .optional(),
    is_remote_3t: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.student_count !== undefined ||
      data.student_count_source !== undefined ||
      data.latitude !== undefined ||
      data.longitude !== undefined ||
      data.is_remote_3t !== undefined,
    {
      message: "Minimal satu kolom pembaruan sekolah wajib disertakan.",
    }
  );

const optionalFiniteCoordinate = (min: number, max: number, label: string) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === null || val === "") return null;
      const num = typeof val === "number" ? val : Number(val);
      return Number.isNaN(num) ? val : num;
    },
    z
      .number({ invalid_type_error: `${label} harus berupa angka.` })
      .min(min, `${label} minimal ${min}.`)
      .max(max, `${label} maksimal ${max}.`)
      .nullable()
  );

const booleanFromForm = z.preprocess((val) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    if (normalized === "true" || normalized === "1" || normalized === "yes") return true;
    if (normalized === "false" || normalized === "0" || normalized === "no") return false;
  }
  return val;
}, z.boolean());

export const createReportFieldsSchema = z.object({
  school_id: uuidSchema,
  category: damageCategorySchema,
  damage_scope: damageScopeSchema,
  description: z
    .string()
    .trim()
    .min(15, "Deskripsi kondisi minimal 15 karakter.")
    .max(2000, "Deskripsi kondisi maksimal 2000 karakter."),
  affected_students: z.coerce
    .number({ invalid_type_error: "Jumlah siswa terdampak harus berupa angka." })
    .int("Jumlah siswa terdampak harus bilangan bulat.")
    .min(1, "Jumlah siswa terdampak minimal 1."),
  existing_wait_months: z.coerce
    .number({ invalid_type_error: "Lama tunggu harus berupa angka." })
    .int("Lama tunggu harus bilangan bulat.")
    .min(0, "Lama tunggu tidak boleh negatif.")
    .max(240, "Lama tunggu maksimal 240 bulan.")
    .default(0),
  reported_lat: optionalFiniteCoordinate(-90, 90, "Latitude pelapor"),
  reported_lng: optionalFiniteCoordinate(-180, 180, "Longitude pelapor"),
  privacy_attested: booleanFromForm.refine((val) => val === true, {
    message:
      "Konfirmasi dialog validitas & privasi wajah (Lapis 3) wajib disetujui sebelum mengirim laporan.",
  }),
});

export interface ValidatedUploadPhoto {
  index: number;
  file: File;
  size_kb: number;
  mime_type: string;
  shot_type: PhotoShotType;
}

export function validateUploadedPhotos(
  files: File[],
  options?: {
    minCount?: number;
    maxCount?: number;
    shotTypes?: unknown[];
  }
): { ok: true; photos: ValidatedUploadPhoto[] } | { ok: false; error: string } {
  const minCount = options?.minCount ?? MIN_PHOTOS_PER_REPORT;
  const maxCount = options?.maxCount ?? MAX_PHOTOS_PER_REPORT;

  if (files.length < minCount) {
    return {
      ok: false,
      error: `Minimal ${minCount} foto bukti kerusakan wajib diunggah.`,
    };
  }
  if (files.length > maxCount) {
    return {
      ok: false,
      error: `Maksimal ${maxCount} foto per laporan diperbolehkan.`,
    };
  }

  const validated: ValidatedUploadPhoto[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const mime = (file.type || "").toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
      return {
        ok: false,
        error: `Foto #${i + 1} memiliki format tidak didukung (${mime || "unknown"}). Gunakan JPEG, PNG, WebP, atau HEIC.`,
      };
    }
    if (file.size <= 0) {
      return {
        ok: false,
        error: `Foto #${i + 1} kosong (0 byte).`,
      };
    }
    if (file.size > MAX_PHOTO_SIZE_BYTES) {
      const sizeKb = Math.ceil(file.size / 1024);
      return {
        ok: false,
        error: `Foto #${i + 1} berukuran ${sizeKb} KB, melebihi batas server 300 KB. Mohon kompres ulang di klien (target <= 200 KB).`,
      };
    }

    const rawShotType = options?.shotTypes?.[i];
    const parsedShot = photoShotTypeSchema.safeParse(rawShotType);
    const shot_type: PhotoShotType = parsedShot.success
      ? parsedShot.data
      : i === 0
        ? "wide_shot"
        : "damage_detail";

    validated.push({
      index: i,
      file,
      size_kb: Math.max(1, Math.round(file.size / 1024)),
      mime_type: mime === "image/jpg" ? "image/jpeg" : mime,
      shot_type,
    });
  }

  return { ok: true, photos: validated };
}

export const checklistProgressItemSchema = z.object({
  item: z.string().trim().min(1),
  checked: z.boolean(),
});

export const verifyReportSchema = z.object({
  final_k: z
    .number()
    .int("Nilai K harus bilangan bulat 1-5.")
    .min(1, "Nilai K minimal 1.")
    .max(5, "Nilai K maksimal 5."),
  final_b: z
    .number()
    .int("Nilai B harus bilangan bulat 1-5.")
    .min(1, "Nilai B minimal 1.")
    .max(5, "Nilai B maksimal 5."),
  affected_students: z
    .number()
    .int("Jumlah siswa terdampak harus bilangan bulat.")
    .min(1, "Jumlah siswa terdampak minimal 1.")
    .optional(),
  existing_wait_months: z
    .number()
    .int("Lama tunggu harus bilangan bulat.")
    .min(0, "Lama tunggu tidak boleh negatif.")
    .max(240, "Lama tunggu maksimal 240 bulan.")
    .optional(),
  verification_tier: verificationTierSchema.optional(),
  checklist_progress_json: z.array(checklistProgressItemSchema).default([]),
  officer_notes: z.string().trim().max(2000).nullable().optional(),
  /** @deprecated Ignored by the API; role is derived from the authorized request. */
  changed_by_role: z.string().trim().min(1).max(64).optional(),
});

export const completionPhotoUrlSchema = z.object({
  index: z.number().int().min(0).max(4),
  url: z
    .string()
    .url("URL foto pasca-perbaikan tidak valid.")
    .refine((value) => /^https?:\/\//i.test(value), {
      message: "URL foto pasca-perbaikan harus menggunakan protokol http atau https.",
    }),
  size_kb: z.number().int().min(1).max(300),
});

export const updateReportStatusSchema = z.object({
  status: z.enum(["budgeted", "in_progress", "completed"]),
  note: z.string().trim().max(2000).nullable().optional(),
  /** @deprecated Ignored by the API; role is derived from the authorized request. */
  changed_by_role: z.string().trim().min(1).max(64).default("admin_dinas"),
  completion_photos_json: z.array(completionPhotoUrlSchema).max(5).optional(),
});

export const updateWeightsSchema = z
  .object({
    w_damage: z.number(),
    w_safety: z.number(),
    w_students: z.number(),
    w_waiting: z.number(),
    // Weight governance (Poin 8): every weight change must carry a substantive audit reason
    reason: z
      .string({
        required_error: `Alasan perubahan bobot wajib diisi (minimal ${WEIGHT_CHANGE_REASON_MIN_LENGTH} karakter) untuk jejak audit.`,
        invalid_type_error: "Alasan perubahan bobot harus berupa teks.",
      })
      .trim()
      .min(
        WEIGHT_CHANGE_REASON_MIN_LENGTH,
        `Alasan perubahan bobot minimal ${WEIGHT_CHANGE_REASON_MIN_LENGTH} karakter agar dapat diaudit.`
      )
      .max(500, "Alasan perubahan bobot maksimal 500 karakter."),
    updated_by: z.string().trim().min(1).max(64).default("admin_dinas"),
    /** @deprecated Ignored by the API; role is derived from the authorized request. */
    changed_by_role: z.string().trim().min(1).max(64).default("admin_dinas"),
  })
  .superRefine((data, ctx) => {
    const check = validateWeights(data);
    if (!check.valid) {
      for (const message of check.errors) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message,
        });
      }
    }
  });

export const aiDetectionSchema = z.object({
  photo_index: z.number().int(),
  label: z.string().trim().min(1),
  box_2d: z.tuple([
    z.number().int().min(0).max(1000),
    z.number().int().min(0).max(1000),
    z.number().int().min(0).max(1000),
    z.number().int().min(0).max(1000),
  ]),
  point_2d: z.tuple([
    z.number().int().min(0).max(1000),
    z.number().int().min(0).max(1000),
  ]),
  severity_point: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  hazard_note: z.string().trim().min(1),
});

export const aiPrivacyCheckSchema = z.object({
  contains_identifiable_person: z.literal(true),
  flagged_photo_indices: z.array(z.number().int()).default([]),
  privacy_rejection_reason: z.string().default(""),
});

const lenientBool = z.boolean().optional().catch(undefined);
const lenientIndices = z.array(z.number().int()).catch([]).default([]);
const lenientText = z.string().nullable().optional().catch(undefined);

/**
 * Dual-Gate pre-check (Gate A privacy/anti-human + Gate B facility relevance).
 * Lenient on purpose: evaluated BEFORE the strict triage schema so even partial
 * provider payloads reject safely (fail-closed for privacy/relevance).
 */
export const aiDualGateCheckSchema = z.object({
  contains_identifiable_person: lenientBool,
  contains_human_subject_only: lenientBool,
  human_subject_detected: lenientBool,
  is_valid_school_facility_damage: lenientBool,
  matches_reported_category: lenientBool,
  flagged_photo_indices: lenientIndices,
  invalid_photo_indices: lenientIndices,
  privacy_rejection_reason: lenientText,
  rejection_reason: lenientText,
});

export type AiDualGateCheckPayload = z.infer<typeof aiDualGateCheckSchema>;

export const aiAnalysisDetailSchema = z.object({
  visual_observation: z.string().trim().default(""),
  k_rationale: z.string().trim().default(""),
  safety_risk_b: z.string().trim().default(""),
  interim_mitigation: z.string().trim().default(""),
  visual_limitations: z.string().trim().default(""),
});

export const aiTriageResponseSchema = z.object({
  contains_identifiable_person: z.boolean(),
  contains_human_subject_only: z.boolean().default(false),
  is_valid_school_facility_damage: z.boolean().default(true),
  matches_reported_category: z.boolean().default(true),
  flagged_photo_indices: z.array(z.number().int()).default([]),
  invalid_photo_indices: z.array(z.number().int()).default([]),
  privacy_rejection_reason: z.string().nullable().default(""),
  rejection_reason: z.string().nullable().default(null),
  severity_label: z.enum(["Ringan", "Sedang", "Berat"]),
  recommended_k: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  recommended_b: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  confidence_score: z.number().min(0).max(1),
  hazard_summary: z.string().trim().min(1),
  analysis_detail: aiAnalysisDetailSchema.nullable().optional().catch(undefined),
  damage_detections: z.array(aiDetectionSchema).max(8).default([]),
  inspection_checklist: z.array(z.string().trim().min(1)).min(1).max(5),
});

export type AiTriageResponsePayload = z.infer<typeof aiTriageResponseSchema>;

/** Completion (post-repair) photo AI check payload (PATCH /api/reports/[id]/status). */
export const aiCompletionCheckResponseSchema = z.object({
  contains_identifiable_person: z.boolean(),
  contains_human_subject_only: z.boolean().default(false),
  human_subject_detected: z.boolean().default(false),
  is_valid_school_facility_repair: z.boolean(),
  matches_reported_category: z.boolean().default(true),
  flagged_photo_indices: z.array(z.number().int()).default([]),
  rejection_reason: z.string().nullable().default(null),
  completion_summary: z.string().trim().default(""),
});

export type AiCompletionCheckResponsePayload = z.infer<
  typeof aiCompletionCheckResponseSchema
>;

export const reportsFilterQuerySchema = z.object({
  category: damageCategorySchema.optional(),
  status: reportStatusSchema.optional(),
  school_id: uuidSchema.optional(),
  fast_track: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  manual_review: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  needs_field_verification: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  is_remote_3t: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

// ---------------------------------------------------------------------------
// Frontend Form Schemas (shared with ReportForm, VerificationDrawer, Dinas UI)
// ---------------------------------------------------------------------------

export const reportPhotoSchema = z.object({
  index: z.number().int().min(0).max(4),
  url: z.string().min(1),
  size_kb: z.number().int().min(1).max(300),
  shot_type: photoShotTypeSchema,
  original_size_kb: z.number().int().positive().optional(),
  has_blur_applied: z.boolean().optional(),
});

export const createReportSchema = z.object({
  school_id: z.string().min(1, "Pilih sekolah dari direktori."),
  category: damageCategorySchema,
  damage_scope: damageScopeSchema,
  description: z
    .string()
    .trim()
    .min(15, "Deskripsi kondisi minimal 15 karakter agar jelas untuk tim verifikasi."),
  affected_students: z
    .number()
    .int()
    .min(1, "Jumlah siswa terdampak langsung minimal 1 siswa."),
  existing_wait_months: z
    .number()
    .int()
    .min(0, "Lama tunggu tidak boleh negatif.")
    .max(240, "Lama tunggu maksimal 240 bulan."),
  photos: z
    .array(reportPhotoSchema)
    .min(1, "Minimal unggah 1 foto bukti kerusakan (Foto #1 Wide Shot).")
    .max(5, "Maksimal 5 foto per laporan."),
  privacy_attested: z.literal(true, {
    errorMap: () => ({
      message:
        "Pelapor wajib mencentang pernyataan keabsahan data dan privasi wajah siswa.",
    }),
  }),
  reported_lat: z.number().min(-90).max(90).nullable(),
  reported_lng: z.number().min(-180).max(180).nullable(),
});

export const updateSchoolSchema = z.object({
  student_count: z
    .number()
    .int("Jumlah siswa harus bilangan bulat.")
    .min(1, "Jumlah siswa minimal 1.")
    .max(5000, "Jumlah siswa melebihi batas wajar SD."),
  latitude: z
    .number()
    .min(-90, "Latitude minimal -90.")
    .max(90, "Latitude maksimal 90."),
  longitude: z
    .number()
    .min(-180, "Longitude minimal -180.")
    .max(180, "Longitude maksimal 180."),
  is_remote_3t: z.boolean(),
});

export const statusTransitionSchema = z.object({
  to_status: reportStatusSchema,
  note: z.string().trim().max(2000).nullable().optional(),
  completion_photos: z
    .array(
      z.object({
        index: z.number().int().min(0).max(4),
        url: z.string().min(1),
        size_kb: z.number().int().min(1).max(300),
      })
    )
    .max(5)
    .optional(),
});
