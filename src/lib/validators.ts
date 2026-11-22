import { z } from "zod";
import { validateWeightGuardrails } from "./scoring";

export const reportPhotoSchema = z.object({
  index: z.number().int().min(0).max(4),
  url: z.string().min(1),
  size_kb: z.number().int().min(1).max(300),
  shot_type: z.enum(["wide_shot", "damage_detail"]),
  original_size_kb: z.number().int().positive().optional(),
  has_blur_applied: z.boolean().optional(),
});

export const createReportSchema = z.object({
  school_id: z.string().min(1, "Pilih sekolah dari direktori."),
  category: z.enum(["atap", "sanitasi", "kelistrikan"]),
  damage_scope: z.enum([
    "ruang_tertentu",
    "fasilitas_bersama",
    "seluruh_sekolah",
  ]),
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

export const verifyReportSchema = z.object({
  final_k: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  final_b: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  affected_students: z.number().int().min(1),
  existing_wait_months: z.number().int().min(0).max(240),
  verification_tier: z.enum(["dinas_kabupaten", "korwil_3t"]),
  checklist_progress_json: z.array(z.boolean()),
  officer_notes: z.string().trim().max(1000).optional(),
});

export const updateWeightsSchema = z
  .object({
    w_damage: z.number().min(0.25).max(0.9),
    w_safety: z.number().min(0.25).max(0.9),
    w_students: z.number().min(0.05).max(0.25),
    w_waiting: z.number().min(0.05).max(0.25),
    reason: z.string().trim().max(300).optional(),
  })
  .superRefine((data, ctx) => {
    const check = validateWeightGuardrails(data);
    if (!check.valid) {
      check.errors.forEach((msg) => {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: msg });
      });
    }
  });

export const updateSchoolSchema = z.object({
  student_count: z.number().int().min(1).max(3000),
  latitude: z.number().min(-11).max(6),
  longitude: z.number().min(95).max(141),
  is_remote_3t: z.boolean(),
});

export const statusTransitionSchema = z.object({
  to_status: z.enum([
    "submitted",
    "verified",
    "budgeted",
    "in_progress",
    "completed",
  ]),
  note: z.string().trim().max(500).optional(),
  completion_photos: z
    .array(
      z.object({
        index: z.number().int().min(0).max(4),
        url: z.string().min(1),
        size_kb: z.number().int().min(1).max(300),
      })
    )
    .optional(),
});
