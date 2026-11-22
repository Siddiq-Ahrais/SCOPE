"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { evaluateSchoolProximity } from "./geo";
import { dataUrlToUploadFile } from "./image-utils";
import { SEED_REPORTS, SEED_SCHOOLS, SEED_WEIGHT_HISTORY } from "./mock-data";
import {
  DEFAULT_PRIORITY_WEIGHTS,
  isAiOfficerAgreed,
  recalculateReportScores,
  validateWeightGuardrails,
} from "./scoring";
import type {
  ChecklistProgressItem,
  CompletionPhoto,
  DamageCategory,
  DamageDetection,
  DamageScope,
  PriorityWeights,
  PublicReportItem,
  Report,
  ReportPhoto,
  ReportStatus,
  ReportWithSchool,
  RoleType,
  School,
  StatusHistoryEntry,
  VerificationTier,
  WeightHistoryEntry,
} from "./types";

const STORAGE_KEY = "scope_frontend_state_v2";

export type DataSourceMode = "api" | "demo";

interface PersistedState {
  role: RoleType;
  schools: School[];
  reports: Report[];
  weights: PriorityWeights;
  weightHistory: WeightHistoryEntry[];
}

export interface SubmitReportInput {
  school_id: string;
  category: DamageCategory;
  damage_scope: DamageScope;
  description: string;
  affected_students: number;
  existing_wait_months: number;
  photos: ReportPhoto[];
  reported_lat: number | null;
  reported_lng: number | null;
}

export interface VerifyReportInput {
  final_k: 1 | 2 | 3 | 4 | 5;
  final_b: 1 | 2 | 3 | 4 | 5;
  affected_students: number;
  existing_wait_months: number;
  verification_tier: VerificationTier;
  checklist_progress_json: boolean[];
  officer_notes: string;
}

export interface TransitionStatusInput {
  to_status: ReportStatus;
  note: string;
  completion_photos?: CompletionPhoto[];
}

export interface UpdateSchoolInput {
  student_count: number;
  latitude: number;
  longitude: number;
  is_remote_3t: boolean;
}

interface ScopeContextValue extends PersistedState {
  hydrated: boolean;
  dataSource: DataSourceMode;
  setRole: (role: RoleType) => void;
  submitReport: (
    input: SubmitReportInput
  ) => Promise<
    | { ok: true; report: Report }
    | { ok: false; statusCode: number; error: string }
  >;
  verifyReport: (
    reportId: string,
    input: VerifyReportInput
  ) => Promise<{ ok: true; report: Report } | { ok: false; error: string }>;
  transitionReportStatus: (
    reportId: string,
    input: TransitionStatusInput
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  updateWeights: (
    next: Pick<
      PriorityWeights,
      "w_damage" | "w_safety" | "w_students" | "w_waiting"
    >,
    reason: string
  ) => Promise<{ ok: true } | { ok: false; errors: string[] }>;
  resetWeightsToDefault: () => Promise<void>;
  updateSchool: (
    schoolId: string,
    input: UpdateSchoolInput
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  resetDemoData: () => void;
}

const ScopeContext = createContext<ScopeContextValue | null>(null);

function buildInitialState(): PersistedState {
  return {
    role: "publik",
    schools: SEED_SCHOOLS,
    reports: SEED_REPORTS,
    weights: DEFAULT_PRIORITY_WEIGHTS,
    weightHistory: SEED_WEIGHT_HISTORY,
  };
}

function toBooleanChecklist(
  checklistItems: string[],
  rawProgress: unknown
): boolean[] {
  if (!Array.isArray(rawProgress)) {
    return checklistItems.map(() => false);
  }
  if (rawProgress.every((v) => typeof v === "boolean")) {
    return checklistItems.map((_, idx) => Boolean(rawProgress[idx]));
  }
  const items = rawProgress as ChecklistProgressItem[];
  return checklistItems.map((label, idx) => {
    const matched = items.find((entry) => entry.item === label);
    if (matched) return Boolean(matched.checked);
    return Boolean(items[idx]?.checked);
  });
}

function normalizeBackendReportToUiReport(
  raw: ReportWithSchool,
  fallbackHistory: StatusHistoryEntry[] = []
): Report {
  return {
    id: raw.id,
    report_code: raw.report_code,
    school_id: raw.school_id,
    category: raw.category,
    damage_scope: raw.damage_scope,
    description: raw.description,
    affected_students: raw.affected_students,
    existing_wait_months: raw.existing_wait_months,
    photos_json: raw.photos_json,
    completion_photos_json: raw.completion_photos_json,
    privacy_attested_at: raw.privacy_attested_at,
    reported_lat: raw.reported_lat,
    reported_lng: raw.reported_lng,
    distance_from_school_m: raw.distance_from_school_m,
    location_verified: raw.location_verified,
    needs_field_verification: raw.needs_field_verification,
    verification_tier: raw.verification_tier,
    ai_status: raw.ai_status,
    ai_model_used: raw.ai_model_used,
    ai_severity: raw.ai_severity,
    ai_recommended_k: raw.ai_recommended_k,
    ai_recommended_b: raw.ai_recommended_b,
    ai_confidence: raw.ai_confidence,
    ai_hazard_summary: raw.ai_hazard_summary,
    ai_detections_json: raw.ai_detections_json,
    ai_checklist_json: raw.ai_checklist_json,
    ai_needs_manual_review: raw.ai_needs_manual_review,
    final_k: raw.final_k,
    final_b: raw.final_b,
    score_d: raw.score_d,
    score_t: raw.score_t,
    priority_score: raw.priority_score,
    is_safety_fast_track: raw.is_safety_fast_track,
    ai_officer_agreed: raw.ai_officer_agreed,
    checklist_progress_json: toBooleanChecklist(
      raw.ai_checklist_json ?? [],
      raw.checklist_progress_json
    ),
    officer_notes: raw.officer_notes,
    status: raw.status,
    created_at: raw.created_at,
    verified_at: raw.verified_at,
    updated_at: raw.updated_at,
    status_history:
      Array.isArray(raw.status_history) && raw.status_history.length > 0
        ? raw.status_history
        : fallbackHistory,
  };
}

function createPreviewAiTriage(
  category: DamageCategory,
  description: string,
  photos: ReportPhoto[]
): {
  ai_severity: "Ringan" | "Sedang" | "Berat";
  ai_recommended_k: 1 | 3 | 5;
  ai_recommended_b: 1 | 2 | 3 | 4 | 5;
  ai_confidence: number;
  ai_hazard_summary: string;
  ai_detections_json: DamageDetection[];
  ai_checklist_json: string[];
} {
  const lower = description.toLowerCase();
  const isCriticalHint =
    lower.includes("roboh") ||
    lower.includes("ambruk") ||
    lower.includes("kabel") ||
    lower.includes("korslet") ||
    lower.includes("jebol") ||
    lower.includes("parah");

  const recommendedK: 1 | 3 | 5 = isCriticalHint ? 5 : 3;
  const recommendedB: 1 | 2 | 3 | 4 | 5 = isCriticalHint
    ? 5
    : category === "kelistrikan"
      ? 4
      : 3;

  const targetPhotoIdx = photos.length > 1 ? 1 : 0;

  const labelByCategory: Record<DamageCategory, string> = {
    atap: "Indikasi kerusakan rangka/plafon atap",
    sanitasi: "Indikasi kebocoran saluran & sanitasi",
    kelistrikan: "Indikasi panel/kabel berisiko korsleting",
  };

  const checklistByCategory: Record<DamageCategory, string[]> = {
    atap: [
      "Periksa kondisi kuda-kuda kayu/baja ringan di area plafon terdampak.",
      "Pastikan tidak ada bagian penutup atap yang berpotensi jatuh saat angin kencang.",
      "Dokumentasikan ukuran bentangan atap rusak untuk kebutuhan RAB.",
    ],
    sanitasi: [
      "Cek kebocoran pipa air bersih dan saluran pembuangan toilet.",
      "Pastikan lantai tidak licin dan air bersih masih mengalir aman.",
    ],
    kelistrikan: [
      "Matikan sakelar/MCB area terdampak sebelum melakukan pemeriksaan fisik dekat.",
      "Periksa isolasi kabel dan jauhkan titik sambungan dari sumber air/kelembapan.",
    ],
  };

  return {
    ai_severity: recommendedK === 5 ? "Berat" : "Sedang",
    ai_recommended_k: recommendedK,
    ai_recommended_b: recommendedB,
    ai_confidence: 0.82,
    ai_hazard_summary: `Simulasi pra-triase mode demo (${category}): terdeteksi indikasi awal kerusakan ${recommendedK === 5 ? "berat" : "sedang"} pada foto unggahan; wajib diverifikasi petugas lapangan.`,
    ai_detections_json: [
      {
        photo_index: targetPhotoIdx,
        label: labelByCategory[category],
        box_2d: [240, 260, 660, 740],
        point_2d: [450, 500],
        severity_point: recommendedB,
        hazard_note:
          "Area penandaan simulasi lokal (aktifkan SUPABASE_URL & GEMINI_API_KEY untuk inferensi live).",
      },
    ],
    ai_checklist_json: checklistByCategory[category],
  };
}

export function ScopeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(buildInitialState);
  const [hydrated, setHydrated] = useState(false);
  const [dataSource, setDataSource] = useState<DataSourceMode>("demo");

  const hydrateFromBackend = useCallback(async (): Promise<boolean> => {
    try {
      const [schoolsRes, reportsRes, publicRes, weightsRes] = await Promise.all([
        fetch("/api/schools", { cache: "no-store" }),
        fetch("/api/reports", {
          cache: "no-store",
          headers: { "X-Scope-Role": "admin_dinas" },
        }),
        fetch("/api/public/reports", { cache: "no-store" }),
        fetch("/api/weights", { cache: "no-store" }),
      ]);

      if (!schoolsRes.ok || !reportsRes.ok || !weightsRes.ok) {
        return false;
      }

      const [schoolsBody, reportsBody, weightsBody] = await Promise.all([
        schoolsRes.json() as Promise<{ schools?: School[] }>,
        reportsRes.json() as Promise<{ reports?: ReportWithSchool[] }>,
        weightsRes.json() as Promise<{
          weights?: PriorityWeights;
          history?: WeightHistoryEntry[];
        }>,
      ]);

      const historyByReportId = new Map<string, StatusHistoryEntry[]>();
      if (publicRes.ok) {
        const publicBody = (await publicRes.json()) as {
          verified_ranked?: PublicReportItem[];
          pending_verification?: PublicReportItem[];
        };
        for (const item of [
          ...(publicBody.verified_ranked ?? []),
          ...(publicBody.pending_verification ?? []),
        ]) {
          if (Array.isArray(item.status_history)) {
            historyByReportId.set(item.id, item.status_history);
          }
        }
      }

      const schools = Array.isArray(schoolsBody.schools)
        ? schoolsBody.schools
        : [];
      const weights: PriorityWeights = weightsBody.weights ?? DEFAULT_PRIORITY_WEIGHTS;
      const weightHistory = Array.isArray(weightsBody.history)
        ? weightsBody.history
        : [];
      const reports = (reportsBody.reports ?? []).map((r) =>
        normalizeBackendReportToUiReport(r, historyByReportId.get(r.id) ?? [])
      );

      setState((prev) => ({
        ...prev,
        schools,
        reports,
        weights,
        weightHistory,
      }));
      setDataSource("api");
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        if (
          Array.isArray(parsed.schools) &&
          Array.isArray(parsed.reports) &&
          parsed.weights
        ) {
          setState({
            role: parsed.role ?? "publik",
            schools: parsed.schools,
            reports: parsed.reports,
            weights: parsed.weights,
            weightHistory: Array.isArray(parsed.weightHistory)
              ? parsed.weightHistory
              : SEED_WEIGHT_HISTORY,
          });
        }
      }
    } catch {
      // Abaikan localStorage corrupt dan gunakan data seed awal
    }

    void hydrateFromBackend().finally(() => {
      if (active) setHydrated(true);
    });

    return () => {
      active = false;
    };
  }, [hydrateFromBackend]);

  useEffect(() => {
    if (!hydrated || dataSource === "api") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Abaikan quota localStorage penuh bila terlalu banyak foto lokal
    }
  }, [state, hydrated, dataSource]);

  const setRole = useCallback((role: RoleType) => {
    setState((prev) => ({ ...prev, role }));
  }, []);

  const submitReport = useCallback(
    async (input: SubmitReportInput) => {
      if (dataSource === "api") {
        try {
          const formData = new FormData();
          formData.append("school_id", input.school_id);
          formData.append("category", input.category);
          formData.append("damage_scope", input.damage_scope);
          formData.append("description", input.description.trim());
          formData.append("affected_students", String(input.affected_students));
          formData.append(
            "existing_wait_months",
            String(input.existing_wait_months)
          );
          if (input.reported_lat !== null) {
            formData.append("reported_lat", String(input.reported_lat));
          }
          if (input.reported_lng !== null) {
            formData.append("reported_lng", String(input.reported_lng));
          }
          formData.append("privacy_attested", "true");
          formData.append(
            "shot_types",
            JSON.stringify(input.photos.map((p) => p.shot_type))
          );

          for (let i = 0; i < input.photos.length; i += 1) {
            const photo = input.photos[i];
            const file = await dataUrlToUploadFile(
              photo.url,
              `report-photo-${i + 1}`
            );
            formData.append("photos", file);
          }

          const res = await fetch("/api/reports", {
            method: "POST",
            headers: { "X-Scope-Role": "kepala_sekolah" },
            body: formData,
          });
          const body = (await res.json()) as {
            report?: ReportWithSchool;
            error?: string;
            flagged_photo_indices?: number[];
          };

          if (!res.ok || !body.report) {
            const photoHint =
              Array.isArray(body.flagged_photo_indices) &&
              body.flagged_photo_indices.length > 0
                ? ` (Foto #${body.flagged_photo_indices.map((i) => i + 1).join(", #")})`
                : "";
            return {
              ok: false as const,
              statusCode: res.status,
              error: `${body.error ?? "Gagal mengirim laporan ke server."}${photoHint}`,
            };
          }

          const normalized = normalizeBackendReportToUiReport(body.report);
          setState((prev) => ({
            ...prev,
            reports: [normalized, ...prev.reports],
          }));
          return { ok: true as const, report: normalized };
        } catch (err) {
          return {
            ok: false as const,
            statusCode: 500,
            error:
              err instanceof Error
                ? err.message
                : "Gagal menghubungi server pelaporan.",
          };
        }
      }

      // Demo / offline local fallback mode
      const school = state.schools.find((s) => s.id === input.school_id);
      if (!school) {
        return {
          ok: false as const,
          statusCode: 400,
          error: "Sekolah tidak ditemukan di direktori.",
        };
      }
      if (
        input.affected_students < 1 ||
        input.affected_students > school.student_count
      ) {
        return {
          ok: false as const,
          statusCode: 400,
          error: `Jumlah siswa terdampak harus antara 1 sampai ${school.student_count} (total siswa ${school.name}).`,
        };
      }

      const duplicateActive = state.reports.find(
        (r) =>
          r.school_id === input.school_id &&
          r.category === input.category &&
          (r.status === "submitted" || r.status === "verified")
      );
      if (duplicateActive) {
        return {
          ok: false as const,
          statusCode: 409,
          error: `HTTP 409 Conflict: ${school.name} sudah memiliki laporan aktif kategori ini (${duplicateActive.report_code} — status "${duplicateActive.status}"). Tunggu proses sebelumnya selesai.`,
        };
      }

      const nowIso = new Date().toISOString();
      const proximity = evaluateSchoolProximity(
        input.reported_lat,
        input.reported_lng,
        school.latitude,
        school.longitude
      );
      const previewAi = createPreviewAiTriage(
        input.category,
        input.description,
        input.photos
      );

      const nextNum = state.reports.length + 1;
      const reportId = `rep-${Date.now()}`;
      const reportCode = `SCP-2026-${String(nextNum).padStart(3, "0")}`;

      const rawReport: Report = {
        id: reportId,
        report_code: reportCode,
        school_id: school.id,
        category: input.category,
        damage_scope: input.damage_scope,
        description: input.description.trim(),
        affected_students: input.affected_students,
        existing_wait_months: input.existing_wait_months,
        photos_json: input.photos,
        completion_photos_json: [],
        privacy_attested_at: nowIso,
        reported_lat: input.reported_lat,
        reported_lng: input.reported_lng,
        distance_from_school_m: proximity.distance_from_school_m,
        location_verified: proximity.location_verified,
        needs_field_verification: proximity.needs_field_verification,
        verification_tier: null,
        ai_status: "completed",
        ai_model_used: "frontend-preview-stub",
        ai_severity: previewAi.ai_severity,
        ai_recommended_k: previewAi.ai_recommended_k,
        ai_recommended_b: previewAi.ai_recommended_b,
        ai_confidence: previewAi.ai_confidence,
        ai_hazard_summary: previewAi.ai_hazard_summary,
        ai_detections_json: previewAi.ai_detections_json,
        ai_checklist_json: previewAi.ai_checklist_json,
        ai_needs_manual_review: previewAi.ai_confidence < 0.7,
        final_k: null,
        final_b: null,
        score_d: 1,
        score_t: 1,
        priority_score: 1,
        is_safety_fast_track: false,
        ai_officer_agreed: null,
        checklist_progress_json: previewAi.ai_checklist_json.map(() => false),
        officer_notes: null,
        status: "submitted",
        created_at: nowIso,
        verified_at: null,
        updated_at: nowIso,
        status_history: [
          {
            id: `sh-${Date.now()}`,
            report_id: reportId,
            from_status: null,
            to_status: "submitted",
            changed_by_role: "Kepala Sekolah",
            note: `Laporan multi-foto (${input.photos.length} foto) dikirim. ${proximity.status_label}.`,
            created_at: nowIso,
          },
        ],
      };

      const computedReport = recalculateReportScores(rawReport, state.weights);
      setState((prev) => ({
        ...prev,
        reports: [computedReport, ...prev.reports],
      }));

      return { ok: true as const, report: computedReport };
    },
    [dataSource, state.schools, state.reports, state.weights]
  );

  const verifyReport = useCallback(
    async (reportId: string, input: VerifyReportInput) => {
      const target = state.reports.find((r) => r.id === reportId);
      if (!target) {
        return { ok: false as const, error: "Laporan tidak ditemukan." };
      }

      if (dataSource === "api") {
        try {
          const checklistItems: ChecklistProgressItem[] =
            target.ai_checklist_json.map((item, idx) => ({
              item,
              checked: Boolean(input.checklist_progress_json[idx]),
            }));

          const res = await fetch(`/api/reports/${reportId}/verify`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "X-Scope-Role": "admin_dinas",
            },
            body: JSON.stringify({
              final_k: input.final_k,
              final_b: input.final_b,
              affected_students: input.affected_students,
              existing_wait_months: input.existing_wait_months,
              verification_tier: input.verification_tier,
              checklist_progress_json: checklistItems,
              officer_notes: input.officer_notes.trim() || null,
            }),
          });
          const body = (await res.json()) as {
            report?: ReportWithSchool;
            error?: string;
          };

          if (!res.ok || !body.report) {
            return {
              ok: false as const,
              error: body.error ?? "Gagal menyimpan verifikasi ke server.",
            };
          }

          const normalized = normalizeBackendReportToUiReport(
            body.report,
            target.status_history
          );
          setState((prev) => ({
            ...prev,
            reports: prev.reports.map((r) =>
              r.id === reportId ? normalized : r
            ),
          }));
          return { ok: true as const, report: normalized };
        } catch (err) {
          return {
            ok: false as const,
            error:
              err instanceof Error
                ? err.message
                : "Gagal menghubungi server verifikasi.",
          };
        }
      }

      const school = state.schools.find((s) => s.id === target.school_id);
      if (school && input.affected_students > school.student_count) {
        return {
          ok: false as const,
          error: `Siswa terdampak tidak boleh melebihi total siswa sekolah (${school.student_count}).`,
        };
      }

      const nowIso = new Date().toISOString();
      const agreed = isAiOfficerAgreed(input.final_k, target.ai_recommended_k);
      const tierLabel =
        input.verification_tier === "korwil_3t"
          ? "Korwil 3T (Lapis 1)"
          : "Verifikator Dinas";

      const nextStatus: ReportStatus =
        target.status === "submitted" ? "verified" : target.status;

      const updatedRaw: Report = {
        ...target,
        final_k: input.final_k,
        final_b: input.final_b,
        affected_students: input.affected_students,
        existing_wait_months: input.existing_wait_months,
        verification_tier: input.verification_tier,
        checklist_progress_json: input.checklist_progress_json,
        officer_notes: input.officer_notes.trim() || null,
        ai_officer_agreed: agreed,
        status: nextStatus,
        verified_at: target.verified_at ?? nowIso,
        updated_at: nowIso,
        status_history: [
          ...target.status_history,
          {
            id: `sh-${Date.now()}`,
            report_id: target.id,
            from_status: target.status,
            to_status: nextStatus,
            changed_by_role: tierLabel,
            note: `Verifikasi/koreksi disimpan (K=${input.final_k}, B=${input.final_b}, Siswa=${input.affected_students}, Tunggu=${input.existing_wait_months} bln).`,
            created_at: nowIso,
          },
        ],
      };

      const computed = recalculateReportScores(updatedRaw, state.weights);
      setState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === reportId ? computed : r)),
      }));
      return { ok: true as const, report: computed };
    },
    [dataSource, state.reports, state.schools, state.weights]
  );

  const transitionReportStatus = useCallback(
    async (reportId: string, input: TransitionStatusInput) => {
      const target = state.reports.find((r) => r.id === reportId);
      if (!target) {
        return { ok: false as const, error: "Laporan tidak ditemukan." };
      }

      if (dataSource === "api") {
        try {
          const newDataPhotos = (input.completion_photos ?? []).filter((p) =>
            p.url.startsWith("data:")
          );
          let res: Response;

          if (newDataPhotos.length > 0) {
            const fd = new FormData();
            fd.append("status", input.to_status);
            if (input.note.trim()) fd.append("note", input.note.trim());
            fd.append("changed_by_role", "admin_dinas");
            for (let i = 0; i < newDataPhotos.length; i += 1) {
              const file = await dataUrlToUploadFile(
                newDataPhotos[i].url,
                `completion-${i + 1}`
              );
              fd.append("completion_photos", file);
            }
            res = await fetch(`/api/reports/${reportId}/status`, {
              method: "PATCH",
              headers: { "X-Scope-Role": "admin_dinas" },
              body: fd,
            });
          } else {
            res = await fetch(`/api/reports/${reportId}/status`, {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                "X-Scope-Role": "admin_dinas",
              },
              body: JSON.stringify({
                status: input.to_status,
                note: input.note.trim() || null,
                changed_by_role: "admin_dinas",
                completion_photos_json:
                  input.completion_photos && input.completion_photos.length > 0
                    ? input.completion_photos
                    : undefined,
              }),
            });
          }

          const body = (await res.json()) as {
            report?: ReportWithSchool;
            error?: string;
          };
          if (!res.ok || !body.report) {
            return {
              ok: false as const,
              error: body.error ?? "Gagal memperbarui status laporan.",
            };
          }

          const normalized = normalizeBackendReportToUiReport(
            body.report,
            target.status_history
          );
          setState((prev) => ({
            ...prev,
            reports: prev.reports.map((r) =>
              r.id === reportId ? normalized : r
            ),
          }));
          return { ok: true as const };
        } catch (err) {
          return {
            ok: false as const,
            error:
              err instanceof Error
                ? err.message
                : "Gagal menghubungi server pembaruan status.",
          };
        }
      }

      if (target.final_k === null || target.final_b === null) {
        return {
          ok: false as const,
          error:
            "Laporan harus diverifikasi terlebih dahulu (tetapkan nilai final K dan B).",
        };
      }
      if (
        input.to_status === "completed" &&
        (!input.completion_photos || input.completion_photos.length === 0) &&
        target.completion_photos_json.length === 0
      ) {
        return {
          ok: false as const,
          error:
            "Transisi ke status Selesai wajib menyertakan minimal 1 foto bukti pasca-perbaikan.",
        };
      }

      const nowIso = new Date().toISOString();
      const updatedRaw: Report = {
        ...target,
        status: input.to_status,
        completion_photos_json:
          input.completion_photos && input.completion_photos.length > 0
            ? input.completion_photos
            : target.completion_photos_json,
        updated_at: nowIso,
        status_history: [
          ...target.status_history,
          {
            id: `sh-${Date.now()}`,
            report_id: target.id,
            from_status: target.status,
            to_status: input.to_status,
            changed_by_role: "Admin Dinas",
            note: input.note.trim() || `Status diubah ke ${input.to_status}.`,
            created_at: nowIso,
          },
        ],
      };

      const computed = recalculateReportScores(updatedRaw, state.weights);
      setState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === reportId ? computed : r)),
      }));

      return { ok: true as const };
    },
    [dataSource, state.reports, state.weights]
  );

  const updateWeights = useCallback(
    async (
      next: Pick<
        PriorityWeights,
        "w_damage" | "w_safety" | "w_students" | "w_waiting"
      >,
      reason: string
    ) => {
      const check = validateWeightGuardrails(next);
      if (!check.valid) {
        return { ok: false as const, errors: check.errors };
      }

      if (dataSource === "api") {
        try {
          const res = await fetch("/api/weights", {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              "X-Scope-Role": "admin_dinas",
            },
            body: JSON.stringify({
              ...next,
              reason:
                reason.trim() ||
                "Penyesuaian bobot prioritas melalui Dasbor Dinas.",
              updated_by: "Admin Dinas",
              changed_by_role: "admin_dinas",
            }),
          });
          const body = (await res.json()) as {
            weights?: PriorityWeights;
            history_entry?: WeightHistoryEntry;
            error?: string;
          };
          if (!res.ok || !body.weights) {
            return {
              ok: false as const,
              errors: [body.error ?? "Gagal memperbarui bobot di server."],
            };
          }

          const updatedWeights = body.weights;
          setState((prev) => ({
            ...prev,
            weights: updatedWeights,
            weightHistory: body.history_entry
              ? [body.history_entry, ...prev.weightHistory]
              : prev.weightHistory,
            reports: prev.reports.map((r) =>
              recalculateReportScores(r, updatedWeights)
            ),
          }));
          return { ok: true as const };
        } catch (err) {
          return {
            ok: false as const,
            errors: [
              err instanceof Error
                ? err.message
                : "Gagal menghubungi server konfigurasi bobot.",
            ],
          };
        }
      }

      const nowIso = new Date().toISOString();
      const nextWeights: PriorityWeights = {
        id: 1,
        w_damage: Math.round(next.w_damage * 100) / 100,
        w_safety: Math.round(next.w_safety * 100) / 100,
        w_students: Math.round(next.w_students * 100) / 100,
        w_waiting: Math.round(next.w_waiting * 100) / 100,
        updated_by: "Admin Dinas",
        updated_at: nowIso,
      };

      const historyEntry: WeightHistoryEntry = {
        id: `wh-${Date.now()}`,
        weight_config_id: 1,
        w_damage: nextWeights.w_damage,
        w_safety: nextWeights.w_safety,
        w_students: nextWeights.w_students,
        w_waiting: nextWeights.w_waiting,
        changed_by_role: "Admin Dinas",
        reason:
          reason.trim() || "Penyesuaian bobot prioritas melalui Dasbor Dinas.",
        created_at: nowIso,
      };

      setState((prev) => ({
        ...prev,
        weights: nextWeights,
        weightHistory: [historyEntry, ...prev.weightHistory],
        reports: prev.reports.map((r) =>
          recalculateReportScores(r, nextWeights)
        ),
      }));

      return { ok: true as const };
    },
    [dataSource]
  );

  const resetWeightsToDefault = useCallback(async () => {
    await updateWeights(
      {
        w_damage: 0.35,
        w_safety: 0.35,
        w_students: 0.15,
        w_waiting: 0.15,
      },
      "Dikembalikan ke bobot default (35/35/15/15)."
    );
  }, [updateWeights]);

  const updateSchool = useCallback(
    async (schoolId: string, input: UpdateSchoolInput) => {
      if (dataSource === "api") {
        try {
          const res = await fetch(`/api/schools/${schoolId}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "X-Scope-Role": "admin_dinas",
            },
            body: JSON.stringify({
              student_count: input.student_count,
              student_count_source: "input_manual",
              latitude: input.latitude,
              longitude: input.longitude,
              is_remote_3t: input.is_remote_3t,
            }),
          });
          const body = (await res.json()) as {
            school?: School;
            error?: string;
          };
          if (!res.ok || !body.school) {
            return {
              ok: false as const,
              error: body.error ?? "Gagal memperbarui profil sekolah.",
            };
          }
          const updatedSchool = body.school;
          setState((prev) => ({
            ...prev,
            schools: prev.schools.map((s) =>
              s.id === schoolId ? updatedSchool : s
            ),
          }));
          return { ok: true as const };
        } catch (err) {
          return {
            ok: false as const,
            error:
              err instanceof Error
                ? err.message
                : "Gagal menghubungi server pembaruan sekolah.",
          };
        }
      }

      const target = state.schools.find((s) => s.id === schoolId);
      if (!target) {
        return { ok: false as const, error: "Sekolah tidak ditemukan." };
      }
      if (input.student_count < 1 || input.student_count > 5000) {
        return {
          ok: false as const,
          error: "Jumlah siswa harus antara 1 sampai 5000.",
        };
      }

      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        schools: prev.schools.map((s) =>
          s.id === schoolId
            ? {
                ...s,
                student_count: input.student_count,
                student_count_source: "input_manual",
                latitude: input.latitude,
                longitude: input.longitude,
                is_remote_3t: input.is_remote_3t,
                updated_at: nowIso,
              }
            : s
        ),
      }));
      return { ok: true as const };
    },
    [dataSource, state.schools]
  );

  const resetDemoData = useCallback(() => {
    if (dataSource === "api") {
      void hydrateFromBackend();
      return;
    }
    const fresh = buildInitialState();
    setState(fresh);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, [dataSource, hydrateFromBackend]);

  const value = useMemo<ScopeContextValue>(
    () => ({
      ...state,
      hydrated,
      dataSource,
      setRole,
      submitReport,
      verifyReport,
      transitionReportStatus,
      updateWeights,
      resetWeightsToDefault,
      updateSchool,
      resetDemoData,
    }),
    [
      state,
      hydrated,
      dataSource,
      setRole,
      submitReport,
      verifyReport,
      transitionReportStatus,
      updateWeights,
      resetWeightsToDefault,
      updateSchool,
      resetDemoData,
    ]
  );

  return (
    <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>
  );
}

export function useScopeStore(): ScopeContextValue {
  const ctx = useContext(ScopeContext);
  if (!ctx) {
    throw new Error("useScopeStore harus digunakan di dalam ScopeProvider.");
  }
  return ctx;
}
