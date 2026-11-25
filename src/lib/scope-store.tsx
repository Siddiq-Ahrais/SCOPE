"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  PUBLIC_PHOTO_REDACTION_MESSAGES,
  getPublicPhotoRedaction,
  isAiQuarantined,
  parseAiAnalysisDetail,
} from "./ai-analysis";
import { evaluateSchoolProximity } from "./geo";
import { dataUrlToUploadFile } from "./image-utils";
import { SEED_REPORTS, SEED_SCHOOLS, SEED_WEIGHT_HISTORY } from "./mock-data";
import {
  DEFAULT_PRIORITY_WEIGHTS,
  UI_WEIGHT_CHANGE_REASON_MIN_LENGTH,
  computeKpiSummary,
  getAllowedNextStatuses,
  isAiOfficerAgreed,
  isAllowedStatusTransition,
  recalculateReportScores,
  validateWeightGuardrails,
} from "./scoring";
import { patchSchoolSchema, verifyReportSchema } from "./validators";
import type {
  ChecklistProgressItem,
  CompletionPhoto,
  DamageCategory,
  DamageScope,
  KpiSummary,
  PriorityWeights,
  PublicAuditFeedback,
  PublicFeedbackIssueType,
  PublicFeedbackRelation,
  PublicReportItem,
  Report,
  ReportPhoto,
  ReportStatus,
  ReportWithSchool,
  RoleType,
  School,
  ScopeSession,
  StatusHistoryEntry,
  VerificationTier,
  WeightHistoryEntry,
} from "./types";

const STORAGE_KEY = "scope_frontend_state_v3";
const SESSION_STORAGE_KEY = "scope_session_v1";
const FEEDBACK_STORAGE_KEY = "scope_public_feedback_v1";

export type DataSourceMode = "api" | "demo";

const VALID_ROLES = new Set<RoleType>([
  "kepala_sekolah",
  "korwil_3t",
  "admin_dinas",
  "publik",
]);

export const DEFAULT_SESSION: ScopeSession = {
  authenticated: false,
  role: "publik",
  displayName: "Masyarakat / Tamu",
  schoolId: null,
  district: null,
  adminToken: null,
  isDemoSession: false,
  loggedInAt: null,
};

interface PersistedState {
  role: RoleType;
  schools: School[];
  reports: Report[];
  weights: PriorityWeights;
  weightHistory: WeightHistoryEntry[];
}

export interface LoginSessionInput {
  role: RoleType;
  displayName?: string;
  schoolId?: string | null;
  district?: string | null;
  adminToken?: string | null;
  isDemoSession?: boolean;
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

export type SubmitReportResult =
  | { ok: true; report: Report }
  | {
      ok: false;
      statusCode: number;
      error: string;
      code?: string;
      outcome?: string;
      flaggedPhotoIndices?: number[];
      matchesReportedCategory?: boolean | null;
      existingReportCode?: string;
      existingStatus?: string;
    };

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

export type TransitionStatusResult =
  | { ok: true }
  | {
      ok: false;
      error: string;
      statusCode?: number;
      code?: string;
      flaggedPhotoIndices?: number[];
    };

export interface UpdateSchoolInput {
  student_count: number;
  latitude: number;
  longitude: number;
  is_remote_3t: boolean;
}

export interface SubmitPublicFeedbackInput {
  report_id: string;
  report_code: string;
  reporter_name: string;
  reporter_relation: PublicFeedbackRelation;
  issue_type: PublicFeedbackIssueType;
  comment: string;
}

interface ServerKpiResponse {
  verification_lead_time?: {
    overall_avg_hours?: number | null;
    normal_avg_hours?: number | null;
    remote_3t_avg_hours?: number | null;
    verified_count?: number;
  };
  ai_officer_agreement?: {
    rate_percent?: number | null;
    agreed_count?: number;
    evaluated_count?: number;
  };
  report_completeness?: {
    rate_percent?: number | null;
    total_count?: number;
  };
  breakdown?: {
    total_reports?: number;
    fast_track_count?: number;
  };
}

interface ScopeContextValue extends PersistedState {
  hydrated: boolean;
  dataSource: DataSourceMode;
  session: ScopeSession;
  publicFeedbacks: PublicAuditFeedback[];
  kpi: KpiSummary;
  schoolMap: ReadonlyMap<string, School>;
  pendingCount: number;
  setRole: (role: RoleType) => void;
  loginSession: (input: LoginSessionInput) => void;
  logoutSession: () => void;
  submitPublicAuditFeedback: (
    input: SubmitPublicFeedbackInput
  ) => PublicAuditFeedback;
  submitReport: (input: SubmitReportInput) => Promise<SubmitReportResult>;
  verifyReport: (
    reportId: string,
    input: VerifyReportInput
  ) => Promise<{ ok: true; report: Report } | { ok: false; error: string }>;
  retriageReport: (
    reportId: string
  ) => Promise<{ ok: true; report: Report } | { ok: false; error: string }>;
  transitionReportStatus: (
    reportId: string,
    input: TransitionStatusInput
  ) => Promise<TransitionStatusResult>;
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

function buildAuthHeaders(
  session: ScopeSession,
  fallbackRole: RoleType,
  extra?: Record<string, string>
): Record<string, string> {
  const effectiveRole: RoleType = session.authenticated
    ? session.role
    : fallbackRole;
  const headers: Record<string, string> = {
    "X-Scope-Role": effectiveRole,
    ...(extra ?? {}),
  };
  if (session.adminToken && session.adminToken.trim().length > 0) {
    headers["X-Admin-Token"] = session.adminToken.trim();
  }
  return headers;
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
  const redaction = getPublicPhotoRedaction(raw);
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
    ai_analysis_detail:
      raw.ai_analysis_detail ?? parseAiAnalysisDetail(raw.ai_hazard_summary),
    ai_quarantined: raw.ai_quarantined ?? isAiQuarantined(raw),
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
    photos_redacted: redaction !== null,
    photos_redaction_reason: redaction,
    photos_redaction_message: redaction
      ? PUBLIC_PHOTO_REDACTION_MESSAGES[redaction]
      : null,
  };
}

function normalizePublicReportToUiReport(item: PublicReportItem): Report {
  const aiStatus =
    item.photos_redaction_reason === "ai_fallback_unscreened" ||
    item.photos_redaction_reason === "ai_quarantine"
      ? "fallback_manual"
      : "completed";
  return {
    id: item.id,
    report_code: item.report_code,
    school_id: item.school.id,
    category: item.category,
    damage_scope: item.damage_scope,
    description: item.description,
    affected_students: item.affected_students,
    existing_wait_months: Math.max(0, item.total_waiting_months),
    photos_json: item.photos_json,
    completion_photos_json: item.completion_photos_json,
    privacy_attested_at: item.created_at,
    reported_lat: item.location_verified ? item.school.latitude : null,
    reported_lng: item.location_verified ? item.school.longitude : null,
    distance_from_school_m: item.distance_from_school_m,
    location_verified: item.location_verified,
    needs_field_verification: item.needs_field_verification,
    verification_tier: item.verification_tier,
    ai_status: aiStatus,
    ai_model_used: null,
    ai_severity: item.ai_severity,
    ai_recommended_k:
      item.ai_severity === "Berat"
        ? 5
        : item.ai_severity === "Sedang"
          ? 3
          : item.ai_severity === "Ringan"
            ? 1
            : null,
    ai_recommended_b: item.is_safety_fast_track ? 5 : null,
    ai_confidence: null,
    ai_hazard_summary: item.ai_hazard_summary,
    ai_analysis_detail:
      item.ai_analysis_detail ?? parseAiAnalysisDetail(item.ai_hazard_summary),
    ai_quarantined: item.photos_redaction_reason === "ai_quarantine",
    ai_detections_json: item.ai_detections_json,
    ai_checklist_json: [],
    ai_needs_manual_review: aiStatus === "fallback_manual",
    final_k: item.final_k as 1 | 2 | 3 | 4 | 5 | null,
    final_b: item.final_b as 1 | 2 | 3 | 4 | 5 | null,
    score_d: item.score_d as 1 | 2 | 3 | 4 | 5,
    score_t: item.score_t as 1 | 2 | 3 | 4 | 5,
    priority_score: item.priority_score,
    is_safety_fast_track: item.is_safety_fast_track,
    ai_officer_agreed: null,
    checklist_progress_json: [],
    officer_notes: null,
    status: item.status,
    created_at: item.created_at,
    verified_at: item.verified_at,
    updated_at: item.updated_at,
    status_history: item.status_history ?? [],
    photos_redacted: Boolean(item.photos_redacted),
    photos_redaction_reason: item.photos_redaction_reason ?? null,
    photos_redaction_message: item.photos_redaction_message ?? null,
  };
}

function mapServerKpiPayload(
  raw: ServerKpiResponse,
  fallback: KpiSummary
): KpiSummary {
  const lead = raw.verification_lead_time;
  const agree = raw.ai_officer_agreement;
  const comp = raw.report_completeness;
  const brk = raw.breakdown;

  return {
    avg_lead_time_hours:
      lead?.overall_avg_hours !== undefined
        ? lead.overall_avg_hours
        : fallback.avg_lead_time_hours,
    avg_lead_time_normal_hours:
      lead?.normal_avg_hours !== undefined
        ? lead.normal_avg_hours
        : fallback.avg_lead_time_normal_hours,
    avg_lead_time_3t_hours:
      lead?.remote_3t_avg_hours !== undefined
        ? lead.remote_3t_avg_hours
        : fallback.avg_lead_time_3t_hours,
    ai_officer_agreement_rate:
      agree?.rate_percent !== undefined && agree.rate_percent !== null
        ? Math.round(agree.rate_percent)
        : fallback.ai_officer_agreement_rate,
    ai_agreed_count: agree?.agreed_count ?? fallback.ai_agreed_count,
    verified_with_ai_count:
      agree?.evaluated_count ?? fallback.verified_with_ai_count,
    completeness_rate:
      comp?.rate_percent !== undefined && comp.rate_percent !== null
        ? Math.round(comp.rate_percent)
        : fallback.completeness_rate,
    total_reports:
      brk?.total_reports ?? comp?.total_count ?? fallback.total_reports,
    verified_count: lead?.verified_count ?? fallback.verified_count,
    fast_track_count: brk?.fast_track_count ?? fallback.fast_track_count,
  };
}

/**
 * Honest local demo triage fallback (Task 7):
 * NEVER fabricates a fake 82% confidence score or fake bounding box on arbitrary/human images.
 * Marks the report honestly as `fallback_manual` (unscreened by cloud VLM) so it enters
 * manual officer inspection and keeps photos hidden from public view until verified.
 */
function createHonestDemoAiTriage(category: DamageCategory): {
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
} {
  const checklistByCategory: Record<DamageCategory, string[]> = {
    atap: [
      "Periksa kondisi kuda-kuda kayu/baja ringan, gording, dan reng di area plafon terdampak.",
      "Pastikan tidak ada bagian penutup atap atau plafon yang berpotensi jatuh saat hujan/angin.",
      "Verifikasi privasi wajah & kecocokan fisik foto bukti secara manual sebelum tampil publik.",
    ],
    sanitasi: [
      "Cek kebocoran pipa air bersih, kondisi kloset, dan kelancaran saluran pembuangan toilet.",
      "Evaluasi dampak genangan/higiene terhadap keselamatan dan kenyamanan belajar siswa.",
      "Verifikasi privasi wajah & kecocokan fisik foto bukti secara manual sebelum tampil publik.",
    ],
    kelistrikan: [
      "Pastikan pemutusan aliran listrik utama sebelum memeriksa panel MCB dan jalur kabel.",
      "Periksa potensi paparan air, isolasi kabel terkelupas, serta kelayakan stop kontak.",
      "Verifikasi privasi wajah & kecocokan fisik foto bukti secara manual sebelum tampil publik.",
    ],
  };

  return {
    ai_status: "fallback_manual",
    ai_model_used: null,
    ai_severity: null,
    ai_recommended_k: null,
    ai_recommended_b: null,
    ai_confidence: null,
    ai_hazard_summary:
      "Mode simulasi lokal tidak menjalankan pemindaian VLM cloud sehingga tidak menampilkan estimasi skor atau kotak deteksi otomatis. Laporan masuk antrean Telaah Manual petugas, dan foto disembunyikan dari Papan Publik sampai diverifikasi petugas (aktifkan SUPABASE_URL & GEMINI_API_KEY untuk penyaringan Dual-Gate VLM live).",
    ai_detections_json: [],
    ai_checklist_json: checklistByCategory[category],
    ai_needs_manual_review: true,
  };
}

function readStoredSession(): ScopeSession {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return DEFAULT_SESSION;
    const parsed = JSON.parse(raw) as Partial<ScopeSession>;
    const role =
      parsed.role && VALID_ROLES.has(parsed.role) ? parsed.role : "publik";
    const authenticated = Boolean(parsed.authenticated) && role !== "publik";
    return {
      authenticated,
      role,
      displayName:
        typeof parsed.displayName === "string" && parsed.displayName.trim()
          ? parsed.displayName.trim()
          : DEFAULT_SESSION.displayName,
      schoolId: typeof parsed.schoolId === "string" ? parsed.schoolId : null,
      district: typeof parsed.district === "string" ? parsed.district : null,
      adminToken:
        typeof parsed.adminToken === "string" ? parsed.adminToken : null,
      isDemoSession: Boolean(parsed.isDemoSession),
      loggedInAt:
        typeof parsed.loggedInAt === "string" ? parsed.loggedInAt : null,
    };
  } catch {
    return DEFAULT_SESSION;
  }
}

function readStoredFeedbacks(): PublicAuditFeedback[] {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PublicAuditFeedback[]) : [];
  } catch {
    return [];
  }
}

export function ScopeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(buildInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [session, setSession] = useState<ScopeSession>(DEFAULT_SESSION);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const [publicFeedbacks, setPublicFeedbacks] = useState<PublicAuditFeedback[]>(
    []
  );

  const [hydrated, setHydrated] = useState(false);
  const [dataSource, setDataSource] = useState<DataSourceMode>("demo");
  const [serverKpi, setServerKpi] = useState<KpiSummary | null>(null);

  const fetchServerKpi = useCallback(async (activeSession: ScopeSession) => {
    if (
      !activeSession.authenticated ||
      (activeSession.role !== "admin_dinas" &&
        activeSession.role !== "korwil_3t")
    ) {
      return null;
    }
    try {
      const kpiRes = await fetch("/api/kpi", {
        cache: "no-store",
        headers: buildAuthHeaders(activeSession, activeSession.role),
      });
      if (!kpiRes.ok) return null;
      return (await kpiRes.json()) as ServerKpiResponse;
    } catch {
      return null;
    }
  }, []);

  const hydrateFromBackend = useCallback(
    async (overrideSession?: ScopeSession): Promise<boolean> => {
      const activeSession = overrideSession ?? sessionRef.current;
      const canReadInternalReports =
        activeSession.authenticated && activeSession.role !== "publik";

      try {
        const publicHeaders = buildAuthHeaders(activeSession, "publik");
        const [schoolsRes, publicRes, weightsRes] = await Promise.all([
          fetch("/api/schools", { cache: "no-store", headers: publicHeaders }),
          fetch("/api/public/reports", {
            cache: "no-store",
            headers: publicHeaders,
          }),
          fetch("/api/weights", { cache: "no-store", headers: publicHeaders }),
        ]);

        if (!schoolsRes.ok || !weightsRes.ok || !publicRes.ok) {
          return false;
        }

        const [schoolsBody, publicBody, weightsBody] = await Promise.all([
          schoolsRes.json() as Promise<{ schools?: School[] }>,
          publicRes.json() as Promise<{
            verified_ranked?: PublicReportItem[];
            pending_verification?: PublicReportItem[];
          }>,
          weightsRes.json() as Promise<{
            weights?: PriorityWeights;
            history?: WeightHistoryEntry[];
          }>,
        ]);

        const publicItems = [
          ...(publicBody.verified_ranked ?? []),
          ...(publicBody.pending_verification ?? []),
        ];
        const historyByReportId = new Map<string, StatusHistoryEntry[]>();
        for (const item of publicItems) {
          if (Array.isArray(item.status_history)) {
            historyByReportId.set(item.id, item.status_history);
          }
        }

        const schools = Array.isArray(schoolsBody.schools)
          ? schoolsBody.schools
          : [];
        const weights: PriorityWeights =
          weightsBody.weights ?? DEFAULT_PRIORITY_WEIGHTS;
        const weightHistory = Array.isArray(weightsBody.history)
          ? weightsBody.history
          : [];

        let reports: Report[] = publicItems.map(normalizePublicReportToUiReport);
        let kpiRaw: ServerKpiResponse | null = null;

        if (canReadInternalReports) {
          const [reportsRes, fetchedKpi] = await Promise.all([
            fetch("/api/reports", {
              cache: "no-store",
              headers: buildAuthHeaders(activeSession, activeSession.role),
            }),
            fetchServerKpi(activeSession),
          ]);
          kpiRaw = fetchedKpi;

          if (reportsRes.ok) {
            const reportsBody = (await reportsRes.json()) as {
              reports?: ReportWithSchool[];
            };
            if (Array.isArray(reportsBody.reports)) {
              reports = reportsBody.reports.map((r) =>
                normalizeBackendReportToUiReport(
                  r,
                  historyByReportId.get(r.id) ?? []
                )
              );
            }
          }
        }

        setState((prev) => ({
          ...prev,
          schools,
          reports,
          weights,
          weightHistory,
        }));
        if (kpiRaw) {
          setServerKpi(
            mapServerKpiPayload(kpiRaw, computeKpiSummary(reports, schools))
          );
        } else {
          setServerKpi(null);
        }
        setDataSource("api");
        return true;
      } catch {
        return false;
      }
    },
    [fetchServerKpi]
  );

  useEffect(() => {
    let active = true;

    const restoredSession = readStoredSession();
    sessionRef.current = restoredSession;
    setSession(restoredSession);
    setPublicFeedbacks(readStoredFeedbacks());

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
            role: restoredSession.authenticated
              ? restoredSession.role
              : parsed.role && VALID_ROLES.has(parsed.role)
                ? parsed.role
                : "publik",
            schools: parsed.schools,
            reports: parsed.reports,
            weights: parsed.weights,
            weightHistory: Array.isArray(parsed.weightHistory)
              ? parsed.weightHistory
              : SEED_WEIGHT_HISTORY,
          });
        }
      } else if (restoredSession.authenticated) {
        setState((prev) => ({ ...prev, role: restoredSession.role }));
      }
    } catch {
      // Abaikan localStorage corrupt dan gunakan data seed awal
    }

    void hydrateFromBackend(restoredSession).finally(() => {
      if (active) setHydrated(true);
    });

    return () => {
      active = false;
    };
  }, [hydrateFromBackend]);

  useEffect(() => {
    if (!hydrated || dataSource === "api") return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Abaikan quota localStorage penuh bila terlalu banyak foto lokal
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [state, hydrated, dataSource]);

  const setRole = useCallback((role: RoleType) => {
    setState((prev) => ({ ...prev, role }));
  }, []);

  const loginSession = useCallback(
    (input: LoginSessionInput) => {
      const role = VALID_ROLES.has(input.role) ? input.role : "publik";
      const authenticated = role !== "publik";
      const fallbackName: Record<RoleType, string> = {
        kepala_sekolah: "Kepala Sekolah / Operator SD",
        korwil_3t: "Korwil / Pengawas Kecamatan 3T",
        admin_dinas: "Admin Dinas Pendidikan",
        publik: "Masyarakat / Tamu",
      };

      const nextSession: ScopeSession = {
        authenticated,
        role,
        displayName: input.displayName?.trim() || fallbackName[role],
        schoolId:
          role === "kepala_sekolah" ? (input.schoolId ?? null) : null,
        district: role === "korwil_3t" ? (input.district ?? null) : null,
        adminToken:
          role === "admin_dinas" || role === "korwil_3t"
            ? (input.adminToken?.trim() || null)
            : null,
        isDemoSession: Boolean(input.isDemoSession),
        loggedInAt: authenticated ? new Date().toISOString() : null,
      };

      sessionRef.current = nextSession;
      setSession(nextSession);
      setState((prev) => ({ ...prev, role }));

      try {
        window.localStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify(nextSession)
        );
      } catch {
        // ignore storage quota
      }

      if (dataSource === "api") {
        void hydrateFromBackend(nextSession);
      }
    },
    [dataSource, hydrateFromBackend]
  );

  const logoutSession = useCallback(() => {
    sessionRef.current = DEFAULT_SESSION;
    setSession(DEFAULT_SESSION);
    setState((prev) => ({ ...prev, role: "publik" }));
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (dataSource === "api") {
      void hydrateFromBackend(DEFAULT_SESSION);
    }
  }, [dataSource, hydrateFromBackend]);

  const submitPublicAuditFeedback = useCallback(
    (input: SubmitPublicFeedbackInput): PublicAuditFeedback => {
      const entry: PublicAuditFeedback = {
        id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        report_id: input.report_id,
        report_code: input.report_code,
        reporter_name: input.reporter_name.trim() || "Warga / Komite Sekolah",
        reporter_relation: input.reporter_relation,
        issue_type: input.issue_type,
        comment: input.comment.trim(),
        created_at: new Date().toISOString(),
      };

      setPublicFeedbacks((prev) => {
        const next = [entry, ...prev];
        try {
          window.localStorage.setItem(
            FEEDBACK_STORAGE_KEY,
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
        return next;
      });
      return entry;
    },
    []
  );

  const submitReport = useCallback(
    async (input: SubmitReportInput): Promise<SubmitReportResult> => {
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
            headers: buildAuthHeaders(sessionRef.current, "kepala_sekolah"),
            body: formData,
          });
          const body = (await res.json()) as {
            report?: ReportWithSchool;
            error?: string;
            code?: string;
            outcome?: string;
            flagged_photo_indices?: number[];
            duplicate_photo_indices?: number[];
            matches_reported_category?: boolean | null;
            existing_report_code?: string;
            existing_status?: string;
          };

          if (!res.ok || !body.report) {
            const flagged = Array.isArray(body.flagged_photo_indices)
              ? body.flagged_photo_indices
              : Array.isArray(body.duplicate_photo_indices)
                ? body.duplicate_photo_indices
                : undefined;
            const photoHint =
              flagged && flagged.length > 0 && !body.error?.includes("Foto #")
                ? ` (Foto #${flagged.map((i) => i + 1).join(", #")})`
                : "";
            return {
              ok: false,
              statusCode: res.status,
              error: `${body.error ?? "Gagal mengirim laporan ke server."}${photoHint}`,
              code: body.code,
              outcome: body.outcome,
              flaggedPhotoIndices: flagged,
              matchesReportedCategory: body.matches_reported_category ?? null,
              existingReportCode: body.existing_report_code,
              existingStatus: body.existing_status,
            };
          }

          const normalized = normalizeBackendReportToUiReport(body.report);
          setServerKpi(null);
          setState((prev) => ({
            ...prev,
            reports: [normalized, ...prev.reports],
          }));
          return { ok: true, report: normalized };
        } catch (err) {
          return {
            ok: false,
            statusCode: 500,
            error:
              err instanceof Error
                ? err.message
                : "Gagal menghubungi server pelaporan.",
          };
        }
      }

      // Demo / offline local fallback mode
      const current = stateRef.current;
      const school = current.schools.find((s) => s.id === input.school_id);
      if (!school) {
        return {
          ok: false,
          statusCode: 400,
          error: "Sekolah tidak ditemukan di direktori.",
        };
      }
      if (
        input.affected_students < 1 ||
        input.affected_students > school.student_count
      ) {
        return {
          ok: false,
          statusCode: 400,
          code: "AFFECTED_STUDENTS_EXCEEDS_TOTAL",
          error: `Jumlah siswa terdampak harus antara 1 sampai ${school.student_count} (total siswa ${school.name}).`,
        };
      }

      // Client-side duplicate photo guard mirroring server SHA-256 check
      const seenUrls = new Map<string, number>();
      for (let i = 0; i < input.photos.length; i += 1) {
        const url = input.photos[i].url;
        const dupIdx = seenUrls.get(url);
        if (dupIdx !== undefined) {
          return {
            ok: false,
            statusCode: 400,
            code: "DUPLICATE_PHOTO_HASH",
            flaggedPhotoIndices: [dupIdx, i],
            error: `Foto #${i + 1} identik (duplikat) dengan Foto #${dupIdx + 1}. Unggah foto kerusakan dari sudut atau area berbeda.`,
          };
        }
        seenUrls.set(url, i);
      }

      const duplicateActive = current.reports.find(
        (r) =>
          r.school_id === input.school_id &&
          r.category === input.category &&
          (r.status === "submitted" || r.status === "verified")
      );
      if (duplicateActive) {
        return {
          ok: false,
          statusCode: 409,
          code: "DUPLICATE_ACTIVE_REPORT",
          existingReportCode: duplicateActive.report_code,
          existingStatus: duplicateActive.status,
          error: `${school.name} sudah memiliki laporan aktif pada kategori ini (${duplicateActive.report_code} — status "${duplicateActive.status}"). Tunggu proses sebelumnya selesai.`,
        };
      }

      const nowIso = new Date().toISOString();
      const proximity = evaluateSchoolProximity(
        input.reported_lat,
        input.reported_lng,
        school.latitude,
        school.longitude
      );
      const honestDemoAi = createHonestDemoAiTriage(input.category);

      const nextNum = current.reports.length + 1;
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
        ai_status: honestDemoAi.ai_status,
        ai_model_used: honestDemoAi.ai_model_used,
        ai_severity: honestDemoAi.ai_severity,
        ai_recommended_k: honestDemoAi.ai_recommended_k,
        ai_recommended_b: honestDemoAi.ai_recommended_b,
        ai_confidence: honestDemoAi.ai_confidence,
        ai_hazard_summary: honestDemoAi.ai_hazard_summary,
        ai_analysis_detail: null,
        ai_quarantined: false,
        ai_detections_json: honestDemoAi.ai_detections_json,
        ai_checklist_json: honestDemoAi.ai_checklist_json,
        ai_needs_manual_review: honestDemoAi.ai_needs_manual_review,
        final_k: null,
        final_b: null,
        score_d: 1,
        score_t: 1,
        priority_score: 1,
        is_safety_fast_track: false,
        ai_officer_agreed: null,
        checklist_progress_json: honestDemoAi.ai_checklist_json.map(() => false),
        officer_notes: null,
        status: "submitted",
        created_at: nowIso,
        verified_at: null,
        updated_at: nowIso,
        photos_redacted: true,
        photos_redaction_reason: "ai_fallback_unscreened",
        photos_redaction_message:
          PUBLIC_PHOTO_REDACTION_MESSAGES.ai_fallback_unscreened,
        status_history: [
          {
            id: `sh-${Date.now()}`,
            report_id: reportId,
            from_status: null,
            to_status: "submitted",
            changed_by_role:
              sessionRef.current.authenticated &&
              sessionRef.current.role === "admin_dinas"
                ? "admin_dinas"
                : "kepala_sekolah",
            note: `Laporan multi-foto (${input.photos.length} foto) dikirim. ${proximity.status_label}. [Mode simulasi lokal — foto disembunyikan dari publik hingga diverifikasi petugas]`,
            created_at: nowIso,
          },
        ],
      };

      const computedReport = recalculateReportScores(rawReport, current.weights);
      setState((prev) => ({
        ...prev,
        reports: [computedReport, ...prev.reports],
      }));

      return { ok: true, report: computedReport };
    },
    [dataSource]
  );

  const verifyReport = useCallback(
    async (reportId: string, input: VerifyReportInput) => {
      const current = stateRef.current;
      const target = current.reports.find((r) => r.id === reportId);
      if (!target) {
        return { ok: false as const, error: "Laporan tidak ditemukan." };
      }

      const school = current.schools.find((s) => s.id === target.school_id);
      if (school && input.affected_students > school.student_count) {
        return {
          ok: false as const,
          error: `Siswa terdampak tidak boleh melebihi total siswa sekolah (${school.student_count}).`,
        };
      }

      if (input.final_b === 5 && input.officer_notes.trim().length === 0) {
        return {
          ok: false as const,
          error:
            "Penetapan Jalur Darurat Keselamatan (B = 5 / Safety Fast-Track) wajib disertai catatan verifikasi petugas yang menjelaskan dasar bahaya kritis.",
        };
      }

      const checklistItems: ChecklistProgressItem[] =
        target.ai_checklist_json.map((item, idx) => ({
          item,
          checked: Boolean(input.checklist_progress_json[idx]),
        }));

      const roleForTier: RoleType =
        sessionRef.current.authenticated &&
        (sessionRef.current.role === "korwil_3t" ||
          sessionRef.current.role === "admin_dinas")
          ? sessionRef.current.role
          : input.verification_tier === "korwil_3t"
            ? "korwil_3t"
            : "admin_dinas";

      const parsedVerify = verifyReportSchema.safeParse({
        final_k: input.final_k,
        final_b: input.final_b,
        affected_students: input.affected_students,
        existing_wait_months: input.existing_wait_months,
        verification_tier: input.verification_tier,
        checklist_progress_json: checklistItems,
        officer_notes: input.officer_notes.trim() || null,
        changed_by_role: roleForTier,
      });

      if (!parsedVerify.success) {
        return {
          ok: false as const,
          error:
            parsedVerify.error.issues[0]?.message ??
            "Validasi payload verifikasi gagal.",
        };
      }

      if (dataSource === "api") {
        try {
          const res = await fetch(`/api/reports/${reportId}/verify`, {
            method: "PATCH",
            headers: buildAuthHeaders(sessionRef.current, roleForTier, {
              "Content-Type": "application/json",
            }),
            body: JSON.stringify(parsedVerify.data),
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
          setServerKpi(null);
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

      const nowIso = new Date().toISOString();
      const agreed = isAiOfficerAgreed(input.final_k, target.ai_recommended_k);
      const isAnomaly = input.final_b === 5 && input.final_k <= 2;

      const nextStatus: ReportStatus =
        target.status === "submitted" ? "verified" : target.status;

      const baseNote =
        input.officer_notes.trim() ||
        `Verifikasi/koreksi disimpan (K=${input.final_k}, B=${input.final_b}, Siswa=${input.affected_students}, Tunggu=${input.existing_wait_months} bln).`;
      const summaryNote = isAnomaly
        ? `${baseNote} [Catatan Audit: Fast-Track B=5 ditetapkan pada K=${input.final_k}]`
        : baseNote;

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
        photos_redacted: target.ai_quarantined ? true : false,
        photos_redaction_reason: target.ai_quarantined ? "ai_quarantine" : null,
        photos_redaction_message: target.ai_quarantined
          ? PUBLIC_PHOTO_REDACTION_MESSAGES.ai_quarantine
          : null,
        status_history: [
          ...target.status_history,
          {
            id: `sh-${Date.now()}`,
            report_id: target.id,
            from_status: target.status,
            to_status: nextStatus,
            changed_by_role: roleForTier,
            note: summaryNote,
            created_at: nowIso,
          },
        ],
      };

      const computed = recalculateReportScores(
        updatedRaw,
        stateRef.current.weights
      );
      setState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === reportId ? computed : r)),
      }));
      return { ok: true as const, report: computed };
    },
    [dataSource]
  );

  const retriageReport = useCallback(
    async (reportId: string) => {
      const target = stateRef.current.reports.find((r) => r.id === reportId);
      if (!target) {
        return { ok: false as const, error: "Laporan tidak ditemukan." };
      }

      if (dataSource === "api") {
        try {
          const res = await fetch(`/api/reports/${reportId}/retriage`, {
            method: "POST",
            headers: buildAuthHeaders(sessionRef.current, "admin_dinas"),
          });
          const body = (await res.json()) as {
            report?: ReportWithSchool;
            error?: string;
            quarantined?: boolean;
          };

          if (!res.ok || !body.report) {
            if (body.quarantined) {
              void hydrateFromBackend();
            }
            return {
              ok: false as const,
              error: body.error ?? "Gagal menjalankan ulang triase AI.",
            };
          }

          const normalized = normalizeBackendReportToUiReport(
            body.report,
            target.status_history
          );
          setServerKpi(null);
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
                : "Gagal menghubungi layanan triase AI.",
          };
        }
      }

      // Honest local demo mode: never fabricate fake detections on retriage
      return {
        ok: false as const,
        error:
          "Triase ulang VLM tidak tersedia pada Mode Simulasi Lokal (tidak ada koneksi GEMINI_API_KEY). Tetapkan nilai akhir K dan B secara manual setelah memeriksa foto bukti.",
      };
    },
    [dataSource, hydrateFromBackend]
  );

  const transitionReportStatus = useCallback(
    async (
      reportId: string,
      input: TransitionStatusInput
    ): Promise<TransitionStatusResult> => {
      const target = stateRef.current.reports.find((r) => r.id === reportId);
      if (!target) {
        return { ok: false, error: "Laporan tidak ditemukan." };
      }

      if (dataSource === "api") {
        try {
          const allInputPhotos = input.completion_photos ?? [];
          const newDataPhotos = allInputPhotos.filter((p) =>
            p.url.startsWith("data:")
          );
          const existingRemotePhotos = allInputPhotos.filter(
            (p) => !p.url.startsWith("data:")
          );
          let res: Response;

          if (newDataPhotos.length > 0) {
            const fd = new FormData();
            fd.append("status", input.to_status);
            if (input.note.trim()) fd.append("note", input.note.trim());
            if (existingRemotePhotos.length > 0) {
              fd.append(
                "completion_photos_json",
                JSON.stringify(existingRemotePhotos)
              );
            }
            for (let i = 0; i < newDataPhotos.length; i += 1) {
              const file = await dataUrlToUploadFile(
                newDataPhotos[i].url,
                `completion-${i + 1}`
              );
              fd.append("completion_photos", file);
            }
            res = await fetch(`/api/reports/${reportId}/status`, {
              method: "PATCH",
              headers: buildAuthHeaders(sessionRef.current, "admin_dinas"),
              body: fd,
            });
          } else {
            res = await fetch(`/api/reports/${reportId}/status`, {
              method: "PATCH",
              headers: buildAuthHeaders(sessionRef.current, "admin_dinas", {
                "Content-Type": "application/json",
              }),
              body: JSON.stringify({
                status: input.to_status,
                note: input.note.trim() || null,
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
            code?: string;
            flagged_photo_indices?: number[];
          };
          if (!res.ok || !body.report) {
            return {
              ok: false,
              statusCode: res.status,
              code: body.code,
              flaggedPhotoIndices: Array.isArray(body.flagged_photo_indices)
                ? body.flagged_photo_indices
                : undefined,
              error: body.error ?? "Gagal memperbarui status laporan.",
            };
          }

          const normalized = normalizeBackendReportToUiReport(
            body.report,
            target.status_history
          );
          setServerKpi(null);
          setState((prev) => ({
            ...prev,
            reports: prev.reports.map((r) =>
              r.id === reportId ? normalized : r
            ),
          }));
          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Gagal menghubungi server pembaruan status.",
          };
        }
      }

      if (
        sessionRef.current.authenticated &&
        sessionRef.current.role !== "admin_dinas"
      ) {
        return {
          ok: false,
          error:
            "Perubahan status anggaran/perbaikan/selesai hanya dapat dilakukan oleh peran Admin Dinas Kabupaten.",
        };
      }

      if (target.final_k === null || target.final_b === null) {
        return {
          ok: false,
          error:
            "Laporan harus diverifikasi terlebih dahulu (tetapkan nilai final K dan B).",
        };
      }

      if (!isAllowedStatusTransition(target.status, input.to_status)) {
        const allowed = getAllowedNextStatuses(target.status);
        return {
          ok: false,
          error:
            allowed.length === 0
              ? "Laporan sudah berstatus Selesai dan tidak dapat diubah lagi."
              : `Transisi status dari '${target.status}' ke '${input.to_status}' tidak diizinkan. Tahap berikutnya yang sah: ${allowed.join(", ")}.`,
        };
      }

      if (
        input.to_status === "completed" &&
        (!input.completion_photos || input.completion_photos.length === 0) &&
        target.completion_photos_json.length === 0
      ) {
        return {
          ok: false,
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
            changed_by_role: "admin_dinas",
            note: input.note.trim() || `Status diubah ke ${input.to_status}.`,
            created_at: nowIso,
          },
        ],
      };

      const computed = recalculateReportScores(
        updatedRaw,
        stateRef.current.weights
      );
      setState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === reportId ? computed : r)),
      }));

      return { ok: true };
    },
    [dataSource]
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

      const trimmedReason = reason.trim();
      if (trimmedReason.length < UI_WEIGHT_CHANGE_REASON_MIN_LENGTH) {
        return {
          ok: false as const,
          errors: [
            `Alasan kebijakan perubahan bobot wajib diisi minimal ${UI_WEIGHT_CHANGE_REASON_MIN_LENGTH} karakter untuk jejak audit terbuka.`,
          ],
        };
      }

      if (dataSource === "api") {
        try {
          const res = await fetch("/api/weights", {
            method: "PUT",
            headers: buildAuthHeaders(sessionRef.current, "admin_dinas", {
              "Content-Type": "application/json",
            }),
            body: JSON.stringify({
              ...next,
              reason: trimmedReason,
              updated_by: sessionRef.current.displayName || "Admin Dinas",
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

      if (
        sessionRef.current.authenticated &&
        sessionRef.current.role !== "admin_dinas"
      ) {
        return {
          ok: false as const,
          errors: [
            "Hanya peran Admin Dinas Kabupaten yang berwenang mengubah konfigurasi bobot prioritas.",
          ],
        };
      }

      const nowIso = new Date().toISOString();
      const nextWeights: PriorityWeights = {
        id: 1,
        w_damage: Math.round(next.w_damage * 100) / 100,
        w_safety: Math.round(next.w_safety * 100) / 100,
        w_students: Math.round(next.w_students * 100) / 100,
        w_waiting: Math.round(next.w_waiting * 100) / 100,
        updated_by: sessionRef.current.displayName || "Admin Dinas",
        updated_at: nowIso,
      };

      const historyEntry: WeightHistoryEntry = {
        id: `wh-${Date.now()}`,
        weight_config_id: 1,
        w_damage: nextWeights.w_damage,
        w_safety: nextWeights.w_safety,
        w_students: nextWeights.w_students,
        w_waiting: nextWeights.w_waiting,
        changed_by_role: "admin_dinas",
        reason: trimmedReason,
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
      "Mengembalikan bobot prioritas ke konfigurasi standar awal PRD v2.0 (35/35/15/15)."
    );
  }, [updateWeights]);

  const updateSchool = useCallback(
    async (schoolId: string, input: UpdateSchoolInput) => {
      const parsedPatch = patchSchoolSchema.safeParse({
        student_count: input.student_count,
        student_count_source: "input_manual",
        latitude: input.latitude,
        longitude: input.longitude,
        is_remote_3t: input.is_remote_3t,
      });

      if (!parsedPatch.success) {
        return {
          ok: false as const,
          error:
            parsedPatch.error.issues[0]?.message ??
            "Validasi pembaruan sekolah gagal.",
        };
      }

      if (dataSource === "api") {
        try {
          const res = await fetch(`/api/schools/${schoolId}`, {
            method: "PATCH",
            headers: buildAuthHeaders(sessionRef.current, "admin_dinas", {
              "Content-Type": "application/json",
            }),
            body: JSON.stringify(parsedPatch.data),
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
          setServerKpi(null);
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

      if (
        sessionRef.current.authenticated &&
        sessionRef.current.role !== "admin_dinas"
      ) {
        return {
          ok: false as const,
          error:
            "Pemutakhiran direktori profil sekolah hanya dapat dilakukan oleh peran Admin Dinas Kabupaten.",
        };
      }

      const target = stateRef.current.schools.find((s) => s.id === schoolId);
      if (!target) {
        return { ok: false as const, error: "Sekolah tidak ditemukan." };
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
        reports: prev.reports.map((r) => {
          if (r.school_id !== schoolId) return r;
          const proximity = evaluateSchoolProximity(
            r.reported_lat,
            r.reported_lng,
            input.latitude,
            input.longitude
          );
          return {
            ...r,
            distance_from_school_m: proximity.distance_from_school_m,
            location_verified: proximity.location_verified,
            needs_field_verification: proximity.needs_field_verification,
          };
        }),
      }));
      return { ok: true as const };
    },
    [dataSource]
  );

  const resetDemoData = useCallback(() => {
    if (dataSource === "api") {
      void hydrateFromBackend();
      return;
    }
    const fresh = buildInitialState();
    setState((prev) => ({ ...fresh, role: prev.role }));
    setServerKpi(null);
    setPublicFeedbacks([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(FEEDBACK_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, [dataSource, hydrateFromBackend]);

  const schoolMap = useMemo<ReadonlyMap<string, School>>(
    () => new Map(state.schools.map((s) => [s.id, s])),
    [state.schools]
  );

  const pendingCount = useMemo(
    () => state.reports.filter((r) => r.status === "submitted").length,
    [state.reports]
  );

  const kpi = useMemo<KpiSummary>(() => {
    const localKpi = computeKpiSummary(state.reports, state.schools);
    if (
      dataSource === "api" &&
      serverKpi &&
      serverKpi.total_reports === state.reports.length
    ) {
      return serverKpi;
    }
    return localKpi;
  }, [dataSource, serverKpi, state.reports, state.schools]);

  const value = useMemo<ScopeContextValue>(
    () => ({
      ...state,
      hydrated,
      dataSource,
      session,
      publicFeedbacks,
      kpi,
      schoolMap,
      pendingCount,
      setRole,
      loginSession,
      logoutSession,
      submitPublicAuditFeedback,
      submitReport,
      verifyReport,
      retriageReport,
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
      session,
      publicFeedbacks,
      kpi,
      schoolMap,
      pendingCount,
      setRole,
      loginSession,
      logoutSession,
      submitPublicAuditFeedback,
      submitReport,
      verifyReport,
      retriageReport,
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
