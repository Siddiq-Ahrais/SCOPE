import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRIORITY_WEIGHTS,
  calculatePriorityScore,
  computeKpiSummary,
  isAiOfficerAgreed,
  mapStudentsToScoreD,
  mapWaitMonthsToScoreT,
  sortVerifiedReports,
  validateWeightGuardrails,
} from "../scoring";
import { calculateHaversineMeters, evaluateSchoolProximity } from "../geo";
import { SEED_REPORTS, SEED_SCHOOLS } from "../mock-data";
import { formatActorRoleLabel } from "../utils";

describe("SCOPE Frontend Scoring Engine Compatibility (PRD v2.0)", () => {
  it("menghitung benchmark proposal: K=5, B=5, D=4 (120 siswa), T=4 (14 bln) => 4.70", () => {
    const d = mapStudentsToScoreD(120);
    const t = mapWaitMonthsToScoreT(14);
    expect(d).toBe(4);
    expect(t).toBe(4);
    const score = calculatePriorityScore(5, 5, d, t, DEFAULT_PRIORITY_WEIGHTS);
    expect(score).toBe(4.7);
  });

  it("membuktikan anti-bias ukuran sekolah: SD besar rusak ringan kalah dari SD kecil rusak berat", () => {
    const bigSchoolMinor = calculatePriorityScore(
      1,
      1,
      mapStudentsToScoreD(400),
      mapWaitMonthsToScoreT(1),
      DEFAULT_PRIORITY_WEIGHTS
    );
    const smallSchoolSevere = calculatePriorityScore(
      5,
      4,
      mapStudentsToScoreD(25),
      mapWaitMonthsToScoreT(1),
      DEFAULT_PRIORITY_WEIGHTS
    );
    expect(bigSchoolMinor).toBe(1.6);
    expect(smallSchoolSevere).toBe(3.45);
    expect(smallSchoolSevere).toBeGreaterThan(bigSchoolMinor);
  });

  it("menegakkan weight guardrails (K+B >= 60%, D & T 5-25%, total 100%)", () => {
    expect(validateWeightGuardrails(DEFAULT_PRIORITY_WEIGHTS).valid).toBe(true);
    const invalidBias = validateWeightGuardrails({
      w_damage: 0.2,
      w_safety: 0.3,
      w_students: 0.3,
      w_waiting: 0.2,
    });
    expect(invalidBias.valid).toBe(false);
    expect(invalidBias.errors.length).toBeGreaterThanOrEqual(2);
  });

  it("menghitung ai_officer_agreed dengan aturan |final_k - ai_recommended_k| <= 1", () => {
    expect(isAiOfficerAgreed(4, 3)).toBe(true);
    expect(isAiOfficerAgreed(4, 5)).toBe(true);
    expect(isAiOfficerAgreed(5, 3)).toBe(false);
    expect(isAiOfficerAgreed(3, null)).toBeNull();
  });

  it("memisahkan laporan submitted dari antrean resmi dan mengurutkan Fast-Track lebih dulu", () => {
    const ranked = sortVerifiedReports(SEED_REPORTS);
    expect(ranked.every((r) => r.status !== "submitted")).toBe(true);
    expect(ranked[0].id).toBe("rep-001");
    expect(ranked[0].is_safety_fast_track).toBe(true);
  });

  it("menyelaraskan computeKpiSummary dengan kontrak GET /api/kpi dan memformat label peran DB", () => {
    const kpi = computeKpiSummary(SEED_REPORTS, SEED_SCHOOLS);
    expect(kpi.total_reports).toBe(5);
    expect(kpi.verified_count).toBe(4);
    expect(kpi.fast_track_count).toBe(1);
    expect(kpi.ai_officer_agreement_rate).toBe(100);
    // 4 dari 5 laporan memiliki >= 2 foto (wide_shot + damage_detail)
    expect(kpi.completeness_rate).toBe(80);

    expect(formatActorRoleLabel("kepala_sekolah")).toBe("Kepala Sekolah");
    expect(formatActorRoleLabel("admin_dinas")).toBe("Admin Dinas");
    expect(formatActorRoleLabel("korwil_3t")).toBe("Korwil 3T");
    expect(formatActorRoleLabel("system_seed")).toBe("Sistem Default");
  });
});

describe("SCOPE Frontend Haversine Geo Guardrail Compatibility", () => {
  it("menandai lokasi <= 500m sebagai terverifikasi dan > 500m perlu verifikasi lapangan", () => {
    const near = evaluateSchoolProximity(-6.8246, 107.1414, -6.8245, 107.1412);
    expect(near.location_verified).toBe(true);
    expect(near.needs_field_verification).toBe(false);
    expect(near.distance_from_school_m ?? 999).toBeLessThanOrEqual(500);

    const far = evaluateSchoolProximity(-7.309, 107.405, -7.3198, 107.4021);
    expect(far.location_verified).toBe(false);
    expect(far.needs_field_verification).toBe(true);
    expect(calculateHaversineMeters(-7.309, 107.405, -7.3198, 107.4021)).toBeGreaterThan(500);
  });
});
