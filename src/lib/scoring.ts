import type {
  DamageCategory,
  PriorityWeights,
  ReportStatus,
} from "@/lib/types";

export const DEFAULT_WEIGHTS: Readonly<
  Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">
> = Object.freeze({
  w_damage: 0.35,
  w_safety: 0.35,
  w_students: 0.15,
  w_waiting: 0.15,
});

export const WEIGHT_GUARDRAILS = Object.freeze({
  minDamage: 0.25,
  minSafety: 0.25,
  minPhysicalAndSafetySum: 0.6,
  minStudents: 0.05,
  maxStudents: 0.25,
  minWaiting: 0.05,
  maxWaiting: 0.25,
});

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
 */
export function calculatePriorityScore(params: {
  k: number;
  b: number;
  d: number;
  t: number;
  weights?: Pick<PriorityWeights, "w_damage" | "w_safety" | "w_students" | "w_waiting">;
}): number {
  const weights = params.weights ?? DEFAULT_WEIGHTS;
  const raw =
    weights.w_damage * params.k +
    weights.w_safety * params.b +
    weights.w_students * params.d +
    weights.w_waiting * params.t;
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

export interface RankableReport {
  status: ReportStatus;
  is_safety_fast_track: boolean;
  is_suspected_emergency?: boolean;
  priority_score: number;
  final_k: number | null;
  final_b: number | null;
  effective_k?: number;
  effective_b?: number;
  affected_students: number;
  total_waiting_months: number;
  created_at: string;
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
  b: RankableReport
): number {
  if (a.is_safety_fast_track !== b.is_safety_fast_track) {
    return a.is_safety_fast_track ? -1 : 1;
  }
  if (b.priority_score !== a.priority_score) {
    return b.priority_score - a.priority_score;
  }
  const aK = a.final_k ?? a.effective_k ?? 1;
  const bK = b.final_k ?? b.effective_k ?? 1;
  if (bK !== aK) {
    return bK - aK;
  }
  if (b.affected_students !== a.affected_students) {
    return b.affected_students - a.affected_students;
  }
  if (b.total_waiting_months !== a.total_waiting_months) {
    return b.total_waiting_months - a.total_waiting_months;
  }
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

export function sortOfficialRankedReports<T extends RankableReport>(reports: T[]): T[] {
  return [...reports].sort(compareOfficialRankedReports);
}

/**
 * Internal Admin Dinas Triage Comparator:
 * Prioritizes verified Fast-Track (B=5) first, then suspected emergencies (submitted with AI B=5),
 * then priority_score DESC, effective_b DESC, effective_k DESC, affected_students DESC,
 * total_waiting_months DESC, created_at ASC.
 */
export function compareInternalTriageReports(
  a: RankableReport,
  b: RankableReport
): number {
  const aTier = a.is_safety_fast_track ? 2 : a.is_suspected_emergency ? 1 : 0;
  const bTier = b.is_safety_fast_track ? 2 : b.is_suspected_emergency ? 1 : 0;
  if (bTier !== aTier) {
    return bTier - aTier;
  }
  if (b.priority_score !== a.priority_score) {
    return b.priority_score - a.priority_score;
  }
  const aB = a.effective_b ?? a.final_b ?? 1;
  const bB = b.effective_b ?? b.final_b ?? 1;
  if (bB !== aB) {
    return bB - aB;
  }
  const aK = a.effective_k ?? a.final_k ?? 1;
  const bK = b.effective_k ?? b.final_k ?? 1;
  if (bK !== aK) {
    return bK - aK;
  }
  if (b.affected_students !== a.affected_students) {
    return b.affected_students - a.affected_students;
  }
  if (b.total_waiting_months !== a.total_waiting_months) {
    return b.total_waiting_months - a.total_waiting_months;
  }
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

export function sortInternalTriageReports<T extends RankableReport>(reports: T[]): T[] {
  return [...reports].sort(compareInternalTriageReports);
}

/**
 * Splits reports into strictly separated Public views (PRD v2.0 FR-04 & FR-06):
 * - verified_ranked: official ranked reports (verified, budgeted, in_progress, completed)
 * - pending_verification: submitted reports shown transparently WITHOUT official rank
 */
export function partitionPublicReports<T extends RankableReport>(reports: T[]): {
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
    verified_ranked: sortOfficialRankedReports(verified),
    pending_verification: pending.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
  };
}

const CATEGORY_LABELS: Record<DamageCategory, string> = {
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
}): string {
  const scoreFormatted = formatIndonesianDecimal(params.priority_score);
  const categoryText = CATEGORY_LABELS[params.category];
  const kText = DAMAGE_K_LABELS[params.effective_k] ?? "ringan";
  const bText = SAFETY_B_LABELS[params.effective_b] ?? "risiko keselamatan minimal";
  const waitText =
    params.total_waiting_months > 0
      ? `telah menunggu ${params.total_waiting_months} bulan`
      : "baru dilaporkan (< 1 bulan)";

  if (!isOfficialRankedStatus(params.status)) {
    const emergencySuffix = params.is_suspected_emergency
      ? " — Dugaan Darurat (Prioritas Survei)"
      : "";
    return `Menunggu Verifikasi (Estimasi Awal ${scoreFormatted}/5,00${emergencySuffix}): Indikasi kerusakan ${categoryText} ${kText} dengan ${bText}, berdampak pada ${params.affected_students} siswa, ${waitText}.`;
  }

  const rankPrefix = params.rank !== null ? `Peringkat #${params.rank}` : "Terverifikasi";
  const fastTrackSuffix = params.is_safety_fast_track ? " — Darurat Keselamatan" : "";

  return `${rankPrefix} (Skor ${scoreFormatted}/5,00${fastTrackSuffix}): Kerusakan ${categoryText} ${kText} dengan ${bText}, berdampak pada ${params.affected_students} siswa, ${waitText}.`;
}
