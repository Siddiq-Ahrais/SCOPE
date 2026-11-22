import type {
  DamageCategory,
  DamageScope,
  KpiSummary,
  PriorityWeights,
  Report,
  ReportStatus,
  School,
} from "./types";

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

export function mapStudentsToScoreD(
  affectedStudents: number
): 1 | 2 | 3 | 4 | 5 {
  if (affectedStudents < 30) return 1;
  if (affectedStudents <= 60) return 2;
  if (affectedStudents <= 100) return 3;
  if (affectedStudents <= 150) return 4;
  return 5;
}

export function mapWaitMonthsToScoreT(
  totalWaitingMonths: number
): 1 | 2 | 3 | 4 | 5 {
  if (totalWaitingMonths < 3) return 1;
  if (totalWaitingMonths <= 6) return 2;
  if (totalWaitingMonths <= 12) return 3;
  if (totalWaitingMonths <= 24) return 4;
  return 5;
}

export function calculateTotalWaitingMonths(
  existingWaitMonths: number,
  createdAtIso: string,
  now: Date = new Date()
): number {
  const created = new Date(createdAtIso);
  if (Number.isNaN(created.getTime())) return Math.max(0, existingWaitMonths);
  const diffMs = Math.max(0, now.getTime() - created.getTime());
  const elapsedMonths = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 30.4375));
  return Math.max(0, existingWaitMonths) + elapsedMonths;
}

export function validateWeightGuardrails(
  weights: Pick<
    PriorityWeights,
    "w_damage" | "w_safety" | "w_students" | "w_waiting"
  >
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const dPct = Math.round(weights.w_damage * 100);
  const bPct = Math.round(weights.w_safety * 100);
  const sPct = Math.round(weights.w_students * 100);
  const tPct = Math.round(weights.w_waiting * 100);
  const sumPct = dPct + bPct + sPct + tPct;

  if (dPct < 25) {
    errors.push("Bobot Tingkat Kerusakan (w₁ / K) minimal 25%.");
  }
  if (bPct < 25) {
    errors.push("Bobot Risiko Keselamatan (w₂ / B) minimal 25%.");
  }
  if (dPct + bPct < 60) {
    errors.push("Kombinasi bobot fisik & keselamatan (w₁ + w₂) minimal 60%.");
  }
  if (sPct < 5 || sPct > 25) {
    errors.push("Bobot Dampak Siswa (w₃ / D) harus berada antara 5%–25%.");
  }
  if (tPct < 5 || tPct > 25) {
    errors.push("Bobot Lama Tunggu (w₄ / T) harus berada antara 5%–25%.");
  }
  if (sumPct !== 100) {
    errors.push(`Total seluruh bobot harus tepat 100% (saat ini ${sumPct}%).`);
  }

  return { valid: errors.length === 0, errors };
}

export function calculatePriorityScore(
  k: number,
  b: number,
  d: number,
  t: number,
  weights: Pick<
    PriorityWeights,
    "w_damage" | "w_safety" | "w_students" | "w_waiting"
  >
): number {
  const raw =
    weights.w_damage * k +
    weights.w_safety * b +
    weights.w_students * d +
    weights.w_waiting * t;
  return Math.round(raw * 100) / 100;
}

export function isAiOfficerAgreed(
  finalK: number,
  aiRecommendedK: number | null
): boolean | null {
  if (aiRecommendedK === null) return null;
  return Math.abs(finalK - aiRecommendedK) <= 1;
}

export function recalculateReportScores(
  report: Report,
  weights: PriorityWeights,
  now: Date = new Date()
): Report {
  const effectiveK = report.final_k ?? report.ai_recommended_k ?? 1;
  const effectiveB = report.final_b ?? report.ai_recommended_b ?? 1;
  const totalWaitMonths = calculateTotalWaitingMonths(
    report.existing_wait_months,
    report.created_at,
    now
  );
  const scoreD = mapStudentsToScoreD(report.affected_students);
  const scoreT = mapWaitMonthsToScoreT(totalWaitMonths);
  const priorityScore = calculatePriorityScore(
    effectiveK,
    effectiveB,
    scoreD,
    scoreT,
    weights
  );
  const isOfficialVerified = report.status !== "submitted";
  const isSafetyFastTrack = isOfficialVerified && report.final_b === 5;
  const aiOfficerAgreed =
    report.final_k !== null
      ? isAiOfficerAgreed(report.final_k, report.ai_recommended_k)
      : null;

  return {
    ...report,
    score_d: scoreD,
    score_t: scoreT,
    priority_score: priorityScore,
    is_safety_fast_track: isSafetyFastTrack,
    ai_officer_agreed: aiOfficerAgreed,
  };
}

/**
 * Pengurutan resmi (PRD v2.0 FR-04):
 * 1. Hanya status terverifikasi ke atas (verified, budgeted, in_progress, completed)
 * 2. is_safety_fast_track DESC
 * 3. priority_score DESC
 * 4. final_k DESC -> affected_students DESC -> total_waiting_months DESC -> created_at ASC
 */
export function sortVerifiedReports(
  reports: Report[],
  now: Date = new Date()
): Report[] {
  return reports
    .filter((r) => r.status !== "submitted")
    .sort((a, b) => {
      if (a.is_safety_fast_track !== b.is_safety_fast_track) {
        return a.is_safety_fast_track ? -1 : 1;
      }
      if (a.priority_score !== b.priority_score) {
        return b.priority_score - a.priority_score;
      }
      const kA = a.final_k ?? 0;
      const kB = b.final_k ?? 0;
      if (kA !== kB) return kB - kA;

      if (a.affected_students !== b.affected_students) {
        return b.affected_students - a.affected_students;
      }

      const waitA = calculateTotalWaitingMonths(
        a.existing_wait_months,
        a.created_at,
        now
      );
      const waitB = calculateTotalWaitingMonths(
        b.existing_wait_months,
        b.created_at,
        now
      );
      if (waitA !== waitB) return waitB - waitA;

      return (
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    });
}

/**
 * Pengurutan antrean triage internal Dasbor Dinas (mencakup submitted & verified+).
 */
export function sortInternalTriageReports(
  reports: Report[],
  now: Date = new Date()
): Report[] {
  return [...reports].sort((a, b) => {
    const aSuspectedFast =
      a.is_safety_fast_track ||
      (a.status === "submitted" && a.ai_recommended_b === 5);
    const bSuspectedFast =
      b.is_safety_fast_track ||
      (b.status === "submitted" && b.ai_recommended_b === 5);

    if (a.is_safety_fast_track !== b.is_safety_fast_track) {
      return a.is_safety_fast_track ? -1 : 1;
    }
    if (aSuspectedFast !== bSuspectedFast) {
      return aSuspectedFast ? -1 : 1;
    }
    if (a.priority_score !== b.priority_score) {
      return b.priority_score - a.priority_score;
    }
    const effKB = b.final_k ?? b.ai_recommended_k ?? 0;
    const effKA = a.final_k ?? a.ai_recommended_k ?? 0;
    if (effKA !== effKB) return effKB - effKA;

    const waitA = calculateTotalWaitingMonths(
      a.existing_wait_months,
      a.created_at,
      now
    );
    const waitB = calculateTotalWaitingMonths(
      b.existing_wait_months,
      b.created_at,
      now
    );
    if (waitA !== waitB) return waitB - waitA;

    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });
}

function describeCategoryShort(category: DamageCategory): string {
  switch (category) {
    case "atap":
      return "atap";
    case "sanitasi":
      return "sanitasi";
    case "kelistrikan":
      return "instalasi kelistrikan";
  }
}

function describeDamageLevel(k: number): string {
  if (k >= 5) return "berat";
  if (k === 4) return "sedang–berat";
  if (k === 3) return "sedang";
  if (k === 2) return "ringan–sedang";
  return "ringan";
}

function describeSafetyRisk(b: number): string {
  if (b >= 5) return "risiko bahaya kritis mengancam keselamatan";
  if (b === 4) return "risiko tinggi kecelakaan dalam waktu dekat";
  if (b === 3) return "gangguan kesehatan atau fungsi dasar sekolah";
  if (b === 2) return "gangguan KBM saat hujan atau lembap";
  return "gangguan kenyamanan tanpa risiko cedera";
}

/**
 * Template deterministik Bahasa Indonesia untuk Kartu Penjelasan Peringkat (Rp 0).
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
  const formattedScore = report.priority_score.toFixed(2).replace(".", ",");
  const fastTrackText = report.is_safety_fast_track
    ? " — Darurat Keselamatan"
    : "";
  const rankPrefix =
    rank !== null
      ? `Peringkat #${rank} (Skor ${formattedScore}/5,00${fastTrackText})`
      : `Estimasi Awal (Skor ${formattedScore}/5,00 — Menunggu Verifikasi)`;
  const schoolText = school ? ` pada ${school.name}` : "";

  return `${rankPrefix}: Kerusakan ${describeCategoryShort(report.category)} ${describeDamageLevel(effectiveK)}${schoolText} dengan ${describeSafetyRisk(effectiveB)}, berdampak langsung pada ${report.affected_students} siswa, telah menunggu ${totalWait} bulan.`;
}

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

  const verifiedWithAi = reports.filter(
    (r) => r.status !== "submitted" && r.ai_officer_agreed !== null
  );
  const aiAgreedCount = verifiedWithAi.filter(
    (r) => r.ai_officer_agreed === true
  ).length;

  const completeReports = reports.filter((r) => {
    const hasWide = r.photos_json.some((p) => p.shot_type === "wide_shot");
    const hasMinFields =
      r.description.trim().length >= 15 &&
      r.affected_students >= 1 &&
      r.photos_json.length >= 1 &&
      Boolean(r.privacy_attested_at);
    const hasCoords = r.reported_lat !== null && r.reported_lng !== null;
    return hasWide && hasMinFields && hasCoords;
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
