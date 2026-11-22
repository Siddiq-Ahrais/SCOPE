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
import { SEED_REPORTS, SEED_SCHOOLS, SEED_WEIGHT_HISTORY } from "./mock-data";
import {
  DEFAULT_PRIORITY_WEIGHTS,
  isAiOfficerAgreed,
  recalculateReportScores,
  validateWeightGuardrails,
} from "./scoring";
import type {
  CompletionPhoto,
  DamageCategory,
  DamageDetection,
  DamageScope,
  PriorityWeights,
  Report,
  ReportPhoto,
  ReportStatus,
  RoleType,
  School,
  VerificationTier,
  WeightHistoryEntry,
} from "./types";

const STORAGE_KEY = "scope_frontend_state_v2";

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
  setRole: (role: RoleType) => void;
  submitReport: (
    input: SubmitReportInput
  ) => { ok: true; report: Report } | { ok: false; statusCode: number; error: string };
  verifyReport: (
    reportId: string,
    input: VerifyReportInput
  ) => { ok: true; report: Report } | { ok: false; error: string };
  transitionReportStatus: (
    reportId: string,
    input: TransitionStatusInput
  ) => { ok: true } | { ok: false; error: string };
  updateWeights: (
    next: Pick<
      PriorityWeights,
      "w_damage" | "w_safety" | "w_students" | "w_waiting"
    >,
    reason: string
  ) => { ok: true } | { ok: false; errors: string[] };
  resetWeightsToDefault: () => void;
  updateSchool: (
    schoolId: string,
    input: UpdateSchoolInput
  ) => { ok: true } | { ok: false; error: string };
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
    ai_hazard_summary: `Simulasi pra-triase frontend (${category}): terdeteksi indikasi awal kerusakan ${recommendedK === 5 ? "berat" : "sedang"} pada foto unggahan; wajib diverifikasi petugas lapangan.`,
    ai_detections_json: [
      {
        photo_index: targetPhotoIdx,
        label: labelByCategory[category],
        box_2d: [240, 260, 660, 740],
        point_2d: [450, 500],
        severity_point: recommendedB,
        hazard_note:
          "Area penandaan simulasi awal frontend sebelum terhubung ke endpoint Gemini 3.x.",
      },
    ],
    ai_checklist_json: checklistByCategory[category],
  };
}

export function ScopeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(buildInitialState);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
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
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Abaikan quota localStorage penuh bila terlalu banyak foto lokal
    }
  }, [state, hydrated]);

  const setRole = useCallback((role: RoleType) => {
    setState((prev) => ({ ...prev, role }));
  }, []);

  const submitReport = useCallback(
    (input: SubmitReportInput) => {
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

      // Guardrail Anti-Spam / Anti-"Gacha" AI (PRD v2.0 FR-02 & 7.2)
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
    [state.schools, state.reports, state.weights]
  );

  const verifyReport = useCallback(
    (reportId: string, input: VerifyReportInput) => {
      const target = state.reports.find((r) => r.id === reportId);
      if (!target) {
        return { ok: false as const, error: "Laporan tidak ditemukan." };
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
    [state.reports, state.schools, state.weights]
  );

  const transitionReportStatus = useCallback(
    (reportId: string, input: TransitionStatusInput) => {
      const target = state.reports.find((r) => r.id === reportId);
      if (!target) {
        return { ok: false as const, error: "Laporan tidak ditemukan." };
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
    [state.reports, state.weights]
  );

  const updateWeights = useCallback(
    (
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
    []
  );

  const resetWeightsToDefault = useCallback(() => {
    const nowIso = new Date().toISOString();
    const defaultWeights: PriorityWeights = {
      ...DEFAULT_PRIORITY_WEIGHTS,
      updated_by: "Admin Dinas",
      updated_at: nowIso,
    };
    const entry: WeightHistoryEntry = {
      id: `wh-${Date.now()}`,
      weight_config_id: 1,
      w_damage: 0.35,
      w_safety: 0.35,
      w_students: 0.15,
      w_waiting: 0.15,
      changed_by_role: "Admin Dinas",
      reason: "Dikembalikan ke bobot default (35/35/15/15).",
      created_at: nowIso,
    };

    setState((prev) => ({
      ...prev,
      weights: defaultWeights,
      weightHistory: [entry, ...prev.weightHistory],
      reports: prev.reports.map((r) =>
        recalculateReportScores(r, defaultWeights)
      ),
    }));
  }, []);

  const updateSchool = useCallback(
    (schoolId: string, input: UpdateSchoolInput) => {
      const target = state.schools.find((s) => s.id === schoolId);
      if (!target) {
        return { ok: false as const, error: "Sekolah tidak ditemukan." };
      }
      if (input.student_count < 1 || input.student_count > 3000) {
        return {
          ok: false as const,
          error: "Jumlah siswa harus antara 1 sampai 3000.",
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
    [state.schools]
  );

  const resetDemoData = useCallback(() => {
    const fresh = buildInitialState();
    setState(fresh);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<ScopeContextValue>(
    () => ({
      ...state,
      hydrated,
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
