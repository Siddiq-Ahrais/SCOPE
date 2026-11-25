import type {
  DamageCategory,
  DamageScope,
  KpiSummary,
  PriorityWeights,
  Report,
  ReportStatus,
  School,
} from "@/lib/types";

export const DEFAULT_WEIGHTS: Readonly<
  Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">
> = Object.freeze({
  w_damage: 0.35,
  w_safety: 0.35,
  w_students: 0.15,
  w_waiting: 0.15,
});

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  id: 1,
  w_damage: 0.35,
  w_safety: 0.35,
  w_students: 0.15,
  w_waiting: 0.15,
  updated_by: "Sistem Default (PRD v2.0)",
  updated_at: "2026-11-01T00:00:00.000Z",
};

export const CATEGORY_LABELS: Record<DamageCategory, string> = {
  atap: "Atap & Rangka Bangunan",
  sanitasi: "Sanitasi & Air Bersih",
  kelistrikan: "Instalasi Kelistrikan",
};

export const SCOPE_LABELS: Record<DamageScope, string> = {
  ruang_tertentu: "Ruang Kelas / Ruangan Tertentu",
  fasilitas_bersama: "Fasilitas Bersama (Toilet / Koridor / Panel)",
  seluruh_sekolah: "Seluruh Area Sekolah",
};

export const STATUS_ORDER: ReportStatus[] = [
  "submitted",
  "verified",
  "budgeted",
  "in_progress",
  "completed",
];

export const STATUS_LABELS: Record<ReportStatus, string> = {
  submitted: "Terkirim",
  verified: "Terverifikasi",
  budgeted: "Dianggarkan",
  in_progress: "Dalam Perbaikan",
  completed: "Selesai",
};

export const K_SCALE_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "1 — Ringan (≤ 30%)",
  2: "2 — Ringan–Sedang (Override Petugas)",
  3: "3 — Sedang (> 30–45%)",
  4: "4 — Sedang–Berat (Override Petugas)",
  5: "5 — Berat (> 45%)",
};

export const B_SCALE_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "1 — Mengganggu kenyamanan, tanpa bahaya cedera",
  2: "2 — Mengganggu KBM saat hujan/lembap",
  3: "3 — Mengganggu kesehatan / fungsi dasar",
  4: "4 — Risiko tinggi kecelakaan dalam waktu dekat",
  5: "5 — Kritis mengancam jiwa (Fast-Track)",
};

export const WEIGHT_GUARDRAILS = Object.freeze({
  minDamage: 0.25,
  minSafety: 0.25,
  minPhysicalAndSafetySum: 0.6,
  minStudents: 0.05,
  maxStudents: 0.25,
  minWaiting: 0.05,
  maxWaiting: 0.25,
});

/** Weight governance (Poin 8): minimum audit-reason length for PUT /api/weights. */
export const WEIGHT_CHANGE_REASON_MIN_LENGTH = 10;

/** Substantive policy reason minimum length enforced in the Dinas Weight Governance UI. */
export const UI_WEIGHT_CHANGE_REASON_MIN_LENGTH = 15;

/**
 * Anti-gaming report lifecycle state machine (Poin 6). Each report may only move
 * forward exactly one stage; `submitted -> verified` happens via PATCH /verify only.
 */
export const ALLOWED_STATUS_TRANSITIONS: Readonly<
  Record<ReportStatus, readonly ReportStatus[]>
> = Object.freeze({
  submitted: ["verified"],
  verified: ["budgeted"],
  budgeted: ["in_progress"],
  in_progress: ["completed"],
  completed: [],
});

export function getAllowedNextStatuses(from: ReportStatus): readonly ReportStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[from] ?? [];
}

export function isAllowedStatusTransition(from: ReportStatus, to: ReportStatus): boolean {
  return getAllowedNextStatuses(from).includes(to);
}

export const OFFICIAL_RANKED_STATUSES: ReadonlySet<ReportStatus> = new Set([
  "verified",
  "budgeted",
  "in_progress",
  "completed",
]);

export interface WeightValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates priority weight configuration against PRD v2.0 FR-04 governance guardrails:
 * - w_damage >= 0.25
 * - w_safety >= 0.25
 * - w_damage + w_safety >= 0.60
 * - 0.05 <= w_students <= 0.25
 * - 0.05 <= w_waiting <= 0.25
 * - sum == 1.00 (within rounding precision of 2 decimal places)
 */
export function validateWeights(
  weights: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">
): WeightValidationResult {
  const errors: string[] = [];
  const { w_damage, w_safety, w_students, w_waiting } = weights;

  const allFinite = [w_damage, w_safety, w_students, w_waiting].every(
    (v) => typeof v === "number" && Number.isFinite(v)
  );
  if (!allFinite) {
    return { valid: false, errors: ["Seluruh bobot harus berupa angka yang valid."] };
  }

  const dInt = Math.round(w_damage * 100);
  const sInt = Math.round(w_safety * 100);
  const stInt = Math.round(w_students * 100);
  const wInt = Math.round(w_waiting * 100);

  if (dInt < 25) {
    errors.push("Bobot Tingkat Kerusakan (w_damage) minimal 0,25 (25%).");
  }
  if (sInt < 25) {
    errors.push("Bobot Risiko Keselamatan (w_safety) minimal 0,25 (25%).");
  }
  if (dInt + sInt < 60) {
    errors.push("Jumlah bobot Fisik + Keselamatan (w_damage + w_safety) minimal 0,60 (60%).");
  }
  if (stInt < 5 || stInt > 25) {
    errors.push("Bobot Dampak Siswa (w_students) harus di antara 0,05 (5%) hingga 0,25 (25%).");
  }
  if (wInt < 5 || wInt > 25) {
    errors.push("Bobot Lama Tunggu (w_waiting) harus di antara 0,05 (5%) hingga 0,25 (25%).");
  }
  if (dInt + sInt + stInt + wInt !== 100) {
    errors.push("Total seluruh bobot (w1 + w2 + w3 + w4) wajib tepat 1,00 (100%).");
  }

  return { valid: errors.length === 0, errors };
}

/** Alias used by Frontend components & tests. */
export const validateWeightGuardrails = validateWeights;

/**
 * Deterministic rubric mapping for D (Dampak Siswa Terdampak Langsung):
 * < 30 => 1 | 30-60 => 2 | 61-100 => 3 | 101-150 => 4 | > 150 => 5
 */
export function mapStudentsToScoreD(affectedStudents: number): 1 | 2 | 3 | 4 | 5 {
  if (!Number.isFinite(affectedStudents) || affectedStudents < 30) return 1;
  if (affectedStudents <= 60) return 2;
  if (affectedStudents <= 100) return 3;
  if (affectedStudents <= 150) return 4;
  return 5;
}

/**
 * Computes total waiting months = existing_wait_months + full elapsed months since created_at.
 * Uses 30-day month approximation deterministically so historical pilot reports and newly
 * reported incidents stay consistent on rubric T.
 */
export function calculateTotalWaitingMonths(
  existingWaitMonths: number,
  createdAt: Date | string,
  now: Date = new Date()
): number {
  const baseMonths = Math.max(0, Math.floor(existingWaitMonths || 0));
  const createdTime =
    createdAt instanceof Date ? createdAt.getTime() : new Date(createdAt).getTime();

  if (Number.isNaN(createdTime)) {
    return baseMonths;
  }

  const diffMs = Math.max(0, now.getTime() - createdTime);
  const elapsedMonths = Math.floor(diffMs / (30 * 24 * 60 * 60 * 1000));
  return baseMonths + elapsedMonths;
}

/**
 * Deterministic rubric mapping for T (Lama Tunggu):
 * < 3 bln => 1 | 3-6 bln => 2 | 7-12 bln => 3 | 13-24 bln => 4 | > 24 bln => 5
 */
export function mapWaitMonthsToScoreT(totalWaitingMonths: number): 1 | 2 | 3 | 4 | 5 {
  if (!Number.isFinite(totalWaitingMonths) || totalWaitingMonths < 3) return 1;
  if (totalWaitingMonths <= 6) return 2;
  if (totalWaitingMonths <= 12) return 3;
  if (totalWaitingMonths <= 24) return 4;
  return 5;
}

/**
 * Calculates Priority Score = (w1*K) + (w2*B) + (w3*D) + (w4*T), rounded to 2 decimals.
 * Supports both Backend object parameter style and Frontend positional parameter style.
 */
export function calculatePriorityScore(params: {
  k: number;
  b: number;
  d: number;
  t: number;
  weights?: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">;
}): number;
export function calculatePriorityScore(
  k: number,
  b: number,
  d: number,
  t: number,
  weights?: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">
): number;
export function calculatePriorityScore(
  first:
    | number
    | {
        k: number;
        b: number;
        d: number;
        t: number;
        weights?: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">;
      },
  bArg?: number,
  dArg?: number,
  tArg?: number,
  weightsArg?: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">
): number {
  const k = typeof first === "number" ? first : first.k;
  const b = typeof first === "number" ? (bArg ?? 1) : first.b;
  const d = typeof first === "number" ? (dArg ?? 1) : first.d;
  const t = typeof first === "number" ? (tArg ?? 1) : first.t;
  const weights =
    (typeof first === "number" ? weightsArg : first.weights) ?? DEFAULT_WEIGHTS;

  const raw =
    weights.w_damage * k +
    weights.w_safety * b +
    weights.w_students * d +
    weights.w_waiting * t;
  return Number(raw.toFixed(2));
}

/**
 * Deterministic AI-Officer Agreement rule (PRD v2.0 Section 1.5 & FR-05):
 * |final_k - ai_recommended_k| <= 1
 */
export function computeAiOfficerAgreed(
  finalK: number | null | undefined,
  aiRecommendedK: number | null | undefined
): boolean | null {
  if (
    typeof finalK !== "number" ||
    typeof aiRecommendedK !== "number" ||
    !Number.isFinite(finalK) ||
    !Number.isFinite(aiRecommendedK)
  ) {
    return null;
  }
  return Math.abs(finalK - aiRecommendedK) <= 1;
}

/** Alias used by Frontend components & tests. */
export const isAiOfficerAgreed = computeAiOfficerAgreed;

export function isOfficialRankedStatus(status: ReportStatus): boolean {
  return OFFICIAL_RANKED_STATUSES.has(status);
}

/**
 * Official Safety Fast-Track applies ONLY when the report has passed verification
 * (status !== 'submitted') AND officer confirmed final_b === 5.
 */
export function isOfficialSafetyFastTrack(
  status: ReportStatus,
  finalB: number | null | undefined
): boolean {
  return isOfficialRankedStatus(status) && finalB === 5;
}

/**
 * Internal triage warning for unverified reports where AI predicts B === 5.
 */
export function isSuspectedEmergency(
  status: ReportStatus,
  aiRecommendedB: number | null | undefined
): boolean {
  return status === "submitted" && aiRecommendedB === 5;
}

export interface EvaluatedReportScore {
  effective_k: number;
  effective_b: number;
  score_d: 1 | 2 | 3 | 4 | 5;
  score_t: 1 | 2 | 3 | 4 | 5;
  total_waiting_months: number;
  priority_score: number;
  is_safety_fast_track: boolean;
  is_suspected_emergency: boolean;
}

export function evaluateReportScoring(params: {
  status: ReportStatus;
  affected_students: number;
  existing_wait_months: number;
  created_at: Date | string;
  final_k?: number | null;
  final_b?: number | null;
  ai_recommended_k?: number | null;
  ai_recommended_b?: number | null;
  weights?: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">;
  now?: Date;
}): EvaluatedReportScore {
  const effective_k = params.final_k ?? params.ai_recommended_k ?? 1;
  const effective_b = params.final_b ?? params.ai_recommended_b ?? 1;
  const score_d = mapStudentsToScoreD(params.affected_students);
  const total_waiting_months = calculateTotalWaitingMonths(
    params.existing_wait_months,
    params.created_at,
    params.now
  );
  const score_t = mapWaitMonthsToScoreT(total_waiting_months);
  const priority_score = calculatePriorityScore({
    k: effective_k,
    b: effective_b,
    d: score_d,
    t: score_t,
    weights: params.weights,
  });

  return {
    effective_k,
    effective_b,
    score_d,
    score_t,
    total_waiting_months,
    priority_score,
    is_safety_fast_track: isOfficialSafetyFastTrack(params.status, params.final_b),
    is_suspected_emergency: isSuspectedEmergency(params.status, params.ai_recommended_b),
  };
}

/**
 * Recalculates derived deterministic fields on a Frontend Report object.
 */
export function recalculateReportScores(
  report: Report,
  weights: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">,
  now: Date = new Date()
): Report {
  const scored = evaluateReportScoring({
    status: report.status,
    affected_students: report.affected_students,
    existing_wait_months: report.existing_wait_months,
    created_at: report.created_at,
    final_k: report.final_k,
    final_b: report.final_b,
    ai_recommended_k: report.ai_recommended_k,
    ai_recommended_b: report.ai_recommended_b,
    weights,
    now,
  });

  const aiOfficerAgreed =
    report.final_k !== null
      ? computeAiOfficerAgreed(report.final_k, report.ai_recommended_k)
      : report.ai_officer_agreed;

  return {
    ...report,
    score_d: scored.score_d,
    score_t: scored.score_t,
    priority_score: scored.priority_score,
    is_safety_fast_track: scored.is_safety_fast_track,
    ai_officer_agreed: aiOfficerAgreed,
  };
}

export interface RankableReport {
  status: ReportStatus;
  is_safety_fast_track: boolean;
  is_suspected_emergency?: boolean;
  priority_score: number;
  final_k: number | null;
  final_b: number | null;
  ai_recommended_k?: number | null;
  ai_recommended_b?: number | null;
  effective_k?: number;
  effective_b?: number;
  affected_students: number;
  existing_wait_months?: number;
  total_waiting_months?: number;
  created_at: string;
}

function resolveWaitingMonths(report: RankableReport, now: Date): number {
  if (typeof report.total_waiting_months === "number") {
    return report.total_waiting_months;
  }
  return calculateTotalWaitingMonths(
    report.existing_wait_months ?? 0,
    report.created_at,
    now
  );
}

/**
 * Official Public / Verified Ranking Comparator (PRD v2.0 FR-04):
 * 1. is_safety_fast_track DESC (B=5 verified pinned to top)
 * 2. priority_score DESC (sub-ranks within Fast-Track and non-Fast-Track)
 * 3. final_k DESC
 * 4. affected_students DESC
 * 5. total_waiting_months DESC
 * 6. created_at ASC (FIFO tie-breaker)
 */
export function compareOfficialRankedReports(
  a: RankableReport,
  b: RankableReport,
  now: Date = new Date()
): number {
  if (a.is_safety_fast_track !== b.is_safety_fast_track) {
    return a.is_safety_fast_track ? -1 : 1;
  }
  if (b.priority_score !== a.priority_score) {
    return b.priority_score - a.priority_score;
  }
  const aK = a.final_k ?? a.effective_k ?? a.ai_recommended_k ?? 1;
  const bK = b.final_k ?? b.effective_k ?? b.ai_recommended_k ?? 1;
  if (bK !== aK) {
    return bK - aK;
  }
  if (b.affected_students !== a.affected_students) {
    return b.affected_students - a.affected_students;
  }
  const waitA = resolveWaitingMonths(a, now);
  const waitB = resolveWaitingMonths(b, now);
  if (waitB !== waitA) {
    return waitB - waitA;
  }
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

export function sortOfficialRankedReports<T extends RankableReport>(
  reports: T[],
  now: Date = new Date()
): T[] {
  return [...reports].sort((a, b) => compareOfficialRankedReports(a, b, now));
}

/**
 * Filters to verified/budgeted/in_progress/completed reports only and ranks them
 * officially (used by Frontend Public & Dashboard views).
 */
export function sortVerifiedReports<T extends RankableReport>(
  reports: T[],
  now: Date = new Date()
): T[] {
  return sortOfficialRankedReports(
    reports.filter((r) => isOfficialRankedStatus(r.status)),
    now
  );
}

/**
 * Internal Admin Dinas Triage Comparator:
 * Prioritizes verified Fast-Track (B=5) first, then suspected emergencies (submitted with AI B=5),
 * then priority_score DESC, effective_b DESC, effective_k DESC, affected_students DESC,
 * total_waiting_months DESC, created_at ASC.
 */
export function compareInternalTriageReports(
  a: RankableReport,
  b: RankableReport,
  now: Date = new Date()
): number {
  const aSuspected =
    a.is_suspected_emergency ?? isSuspectedEmergency(a.status, a.ai_recommended_b);
  const bSuspected =
    b.is_suspected_emergency ?? isSuspectedEmergency(b.status, b.ai_recommended_b);

  const aTier = a.is_safety_fast_track ? 2 : aSuspected ? 1 : 0;
  const bTier = b.is_safety_fast_track ? 2 : bSuspected ? 1 : 0;
  if (bTier !== aTier) {
    return bTier - aTier;
  }
  if (b.priority_score !== a.priority_score) {
    return b.priority_score - a.priority_score;
  }
  const aB = a.effective_b ?? a.final_b ?? a.ai_recommended_b ?? 1;
  const bB = b.effective_b ?? b.final_b ?? b.ai_recommended_b ?? 1;
  if (bB !== aB) {
    return bB - aB;
  }
  const aK = a.effective_k ?? a.final_k ?? a.ai_recommended_k ?? 1;
  const bK = b.effective_k ?? b.final_k ?? b.ai_recommended_k ?? 1;
  if (bK !== aK) {
    return bK - aK;
  }
  if (b.affected_students !== a.affected_students) {
    return b.affected_students - a.affected_students;
  }
  const waitA = resolveWaitingMonths(a, now);
  const waitB = resolveWaitingMonths(b, now);
  if (waitB !== waitA) {
    return waitB - waitA;
  }
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

export function sortInternalTriageReports<T extends RankableReport>(
  reports: T[],
  now: Date = new Date()
): T[] {
  return [...reports].sort((a, b) => compareInternalTriageReports(a, b, now));
}

/**
 * Splits reports into strictly separated Public views (PRD v2.0 FR-04 & FR-06):
 * - verified_ranked: official ranked reports (verified, budgeted, in_progress, completed)
 * - pending_verification: submitted reports shown transparently WITHOUT official rank
 */
export function partitionPublicReports<T extends RankableReport>(
  reports: T[],
  now: Date = new Date()
): {
  verified_ranked: T[];
  pending_verification: T[];
} {
  const verified: T[] = [];
  const pending: T[] = [];

  for (const report of reports) {
    if (isOfficialRankedStatus(report.status)) {
      verified.push(report);
    } else {
      pending.push(report);
    }
  }

  return {
    verified_ranked: sortOfficialRankedReports(verified, now),
    pending_verification: pending.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
  };
}

const CATEGORY_SHORT_LABELS: Record<DamageCategory, string> = {
  atap: "atap",
  sanitasi: "sanitasi",
  kelistrikan: "instalasi kelistrikan",
};

const DAMAGE_K_LABELS: Record<number, string> = {
  1: "ringan",
  2: "ringan–sedang",
  3: "sedang",
  4: "sedang–berat",
  5: "berat",
};

const SAFETY_B_LABELS: Record<number, string> = {
  1: "risiko keselamatan minimal",
  2: "gangguan KBM saat hujan/lembap",
  3: "gangguan kesehatan dan fungsi dasar",
  4: "risiko tinggi kecelakaan dalam waktu dekat",
  5: "risiko kritis mengancam jiwa",
};

function formatIndonesianDecimal(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

/**
 * Deterministic Bahasa Indonesia Rank Explainability Card template (Rp 0, zero hallucination).
 */
export function buildRankExplainability(params: {
  rank: number | null;
  status: ReportStatus;
  priority_score: number;
  is_safety_fast_track: boolean;
  is_suspected_emergency?: boolean;
  category: DamageCategory;
  effective_k: number;
  effective_b: number;
  affected_students: number;
  total_waiting_months: number;
  school_name?: string;
}): string {
  const scoreFormatted = formatIndonesianDecimal(params.priority_score);
  const categoryText = CATEGORY_SHORT_LABELS[params.category];
  const kText = DAMAGE_K_LABELS[params.effective_k] ?? "ringan";
  const bText = SAFETY_B_LABELS[params.effective_b] ?? "risiko keselamatan minimal";
  const schoolSuffix = params.school_name ? ` pada ${params.school_name}` : "";
  const waitText =
    params.total_waiting_months > 0
      ? `telah menunggu ${params.total_waiting_months} bulan`
      : "baru dilaporkan (< 1 bulan)";

  if (!isOfficialRankedStatus(params.status)) {
    const emergencySuffix = params.is_suspected_emergency
      ? " — Dugaan Darurat (Prioritas Survei)"
      : "";
    return `Menunggu Verifikasi (Estimasi Awal ${scoreFormatted}/5,00${emergencySuffix}): Indikasi kerusakan ${categoryText} ${kText}${schoolSuffix} dengan ${bText}, berdampak pada ${params.affected_students} siswa, ${waitText}.`;
  }

  const rankPrefix = params.rank !== null ? `Peringkat #${params.rank}` : "Terverifikasi";
  const fastTrackSuffix = params.is_safety_fast_track ? " — Darurat Keselamatan" : "";

  return `${rankPrefix} (Skor ${scoreFormatted}/5,00${fastTrackSuffix}): Kerusakan ${categoryText} ${kText}${schoolSuffix} dengan ${bText}, berdampak pada ${params.affected_students} siswa, ${waitText}.`;
}

/**
 * Frontend helper wrapper for Rank Explainability Cards.
 */
export function generateRankExplainability(
  report: Report,
  school: School | undefined,
  rank: number | null,
  now: Date = new Date()
): string {
  const effectiveK = report.final_k ?? report.ai_recommended_k ?? 1;
  const effectiveB = report.final_b ?? report.ai_recommended_b ?? 1;
  const totalWait = calculateTotalWaitingMonths(
    report.existing_wait_months,
    report.created_at,
    now
  );

  return buildRankExplainability({
    rank,
    status: report.status,
    priority_score: report.priority_score,
    is_safety_fast_track: report.is_safety_fast_track,
    is_suspected_emergency: isSuspectedEmergency(
      report.status,
      report.ai_recommended_b
    ),
    category: report.category,
    effective_k: effectiveK,
    effective_b: effectiveB,
    affected_students: report.affected_students,
    total_waiting_months: totalWait,
    school_name: school?.name,
  });
}

/**
 * Deterministic client-side KPI aggregation mirroring GET /api/kpi (PRD v2.0 Section 1.5).
 */
export function computeKpiSummary(
  reports: Report[],
  schools: School[]
): KpiSummary {
  const schoolMap = new Map(schools.map((s) => [s.id, s]));

  const verifiedWithTimestamps = reports.filter(
    (r) => r.verified_at !== null && r.status !== "submitted"
  );

  const calcHours = (r: Report): number => {
    if (!r.verified_at) return 0;
    const diff =
      new Date(r.verified_at).getTime() - new Date(r.created_at).getTime();
    return Math.max(0, diff / (1000 * 60 * 60));
  };

  const avgHours = (items: Report[]): number | null => {
    if (items.length === 0) return null;
    const total = items.reduce((acc, item) => acc + calcHours(item), 0);
    return Math.round((total / items.length) * 10) / 10;
  };

  const normalVerified = verifiedWithTimestamps.filter(
    (r) => !schoolMap.get(r.school_id)?.is_remote_3t
  );
  const remoteVerified = verifiedWithTimestamps.filter(
    (r) => schoolMap.get(r.school_id)?.is_remote_3t === true
  );

  const verifiedWithAi = reports.filter((r) => {
    if (r.status === "submitted") return false;
    const agreed =
      r.ai_officer_agreed !== null
        ? r.ai_officer_agreed
        : computeAiOfficerAgreed(r.final_k, r.ai_recommended_k);
    return agreed !== null;
  });
  const aiAgreedCount = verifiedWithAi.filter((r) => {
    const agreed =
      r.ai_officer_agreed !== null
        ? r.ai_officer_agreed
        : computeAiOfficerAgreed(r.final_k, r.ai_recommended_k);
    return agreed === true;
  }).length;

  const completeReports = reports.filter((r) => {
    const hasWide = r.photos_json.some(
      (p) => p.index === 0 && p.shot_type === "wide_shot"
    );
    const hasDetail = r.photos_json.some(
      (p) => p.shot_type === "damage_detail"
    );
    const hasValidMultiPhoto =
      r.photos_json.length >= 2 && hasWide && hasDetail;
    const hasMinFields =
      r.description.trim().length >= 15 &&
      r.affected_students >= 1 &&
      Boolean(r.privacy_attested_at);
    const hasCoords = r.reported_lat !== null && r.reported_lng !== null;
    return hasValidMultiPhoto && hasMinFields && hasCoords;
  });

  return {
    avg_lead_time_hours: avgHours(verifiedWithTimestamps),
    avg_lead_time_normal_hours: avgHours(normalVerified),
    avg_lead_time_3t_hours: avgHours(remoteVerified),
    ai_officer_agreement_rate:
      verifiedWithAi.length > 0
        ? Math.round((aiAgreedCount / verifiedWithAi.length) * 100)
        : null,
    ai_agreed_count: aiAgreedCount,
    verified_with_ai_count: verifiedWithAi.length,
    completeness_rate:
      reports.length > 0
        ? Math.round((completeReports.length / reports.length) * 100)
        : 100,
    total_reports: reports.length,
    verified_count: reports.filter((r) => r.status !== "submitted").length,
    fast_track_count: reports.filter((r) => r.is_safety_fast_track).length,
  };
}

export interface RankShiftPreviewItem {
  report_id: string;
  report_code: string;
  school_id: string;
  old_rank: number;
  new_rank: number;
  /** Positive = moved UP in queue (e.g., #3 -> #1 = +2); Negative = moved DOWN. */
  rank_delta: number;
  old_score: number;
  new_score: number;
  score_delta: number;
  is_safety_fast_track: boolean;
}

/**
 * Computes a deterministic before-vs-after rank-shift preview across all officially
 * ranked reports (verified, budgeted, in_progress, completed) before applying new weights.
 */
export function computeWeightRankShiftPreview(
  reports: Report[],
  currentWeights: Pick<
    PriorityWeights,
    "w_damage" | "w_safety" | "w_students" | "w_waiting"
  >,
  proposedWeights: Pick<
    PriorityWeights,
    "w_damage" | "w_safety" | "w_students" | "w_waiting"
  >,
  now: Date = new Date()
): RankShiftPreviewItem[] {
  const officialReports = reports.filter((r) =>
    isOfficialRankedStatus(r.status)
  );
  if (officialReports.length === 0) return [];

  const oldRanked = sortOfficialRankedReports(
    officialReports.map((r) => recalculateReportScores(r, currentWeights, now)),
    now
  );
  const newRanked = sortOfficialRankedReports(
    officialReports.map((r) =>
      recalculateReportScores(r, proposedWeights, now)
    ),
    now
  );

  const oldById = new Map(
    oldRanked.map((report, index) => [
      report.id,
      { rank: index + 1, score: report.priority_score },
    ])
  );

  return newRanked.map((report, index) => {
    const newRank = index + 1;
    const prev = oldById.get(report.id) ?? {
      rank: newRank,
      score: report.priority_score,
    };
    return {
      report_id: report.id,
      report_code: report.report_code,
      school_id: report.school_id,
      old_rank: prev.rank,
      new_rank: newRank,
      rank_delta: prev.rank - newRank,
      old_score: prev.score,
      new_score: report.priority_score,
      score_delta: Number((report.priority_score - prev.score).toFixed(2)),
      is_safety_fast_track: report.is_safety_fast_track,
    };
  });
}
