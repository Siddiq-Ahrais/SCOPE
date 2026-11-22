import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PRIORITY_WEIGHTS,
  calculatePriorityScore,
  isAiOfficerAgreed,
  mapStudentsToScoreD,
  mapWaitMonthsToScoreT,
  sortVerifiedReports,
  validateWeightGuardrails,
} from "../scoring.ts";
import { calculateHaversineMeters, evaluateSchoolProximity } from "../geo.ts";
import { SEED_REPORTS } from "../mock-data.ts";

describe("SCOPE Deterministic Scoring Engine (PRD v2.0)", () => {
  it("menghitung benchmark proposal: K=5, B=5, D=4 (120 siswa), T=4 (14 bln) => 4.70", () => {
    const d = mapStudentsToScoreD(120);
    const t = mapWaitMonthsToScoreT(14);
    assert.equal(d, 4);
    assert.equal(t, 4);
    const score = calculatePriorityScore(5, 5, d, t, DEFAULT_PRIORITY_WEIGHTS);
    assert.equal(score, 4.7);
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
    assert.equal(bigSchoolMinor, 1.6);
    assert.equal(smallSchoolSevere, 3.45);
    assert.ok(smallSchoolSevere > bigSchoolMinor);
  });

  it("menegakkan weight guardrails (K+B >= 60%, D & T 5-25%, total 100%)", () => {
    assert.equal(validateWeightGuardrails(DEFAULT_PRIORITY_WEIGHTS).valid, true);
    const invalidBias = validateWeightGuardrails({
      w_damage: 0.2,
      w_safety: 0.3,
      w_students: 0.3,
      w_waiting: 0.2,
    });
    assert.equal(invalidBias.valid, false);
    assert.ok(invalidBias.errors.length >= 2);
  });

  it("menghitung ai_officer_agreed dengan aturan |final_k - ai_recommended_k| <= 1", () => {
    assert.equal(isAiOfficerAgreed(4, 3), true);
    assert.equal(isAiOfficerAgreed(4, 5), true);
    assert.equal(isAiOfficerAgreed(5, 3), false);
    assert.equal(isAiOfficerAgreed(3, null), null);
  });

  it("memisahkan laporan submitted dari antrean resmi dan mengurutkan Fast-Track lebih dulu", () => {
    const ranked = sortVerifiedReports(SEED_REPORTS);
    assert.ok(ranked.every((r) => r.status !== "submitted"));
    assert.equal(ranked[0].id, "rep-001");
    assert.equal(ranked[0].is_safety_fast_track, true);
  });
});

describe("SCOPE Haversine Geo Guardrail", () => {
  it("menandai lokasi <= 500m sebagai terverifikasi dan > 500m perlu verifikasi lapangan", () => {
    const near = evaluateSchoolProximity(-6.8246, 107.1414, -6.8245, 107.1412);
    assert.equal(near.location_verified, true);
    assert.equal(near.needs_field_verification, false);
    assert.ok((near.distance_from_school_m ?? 999) <= 500);

    const far = evaluateSchoolProximity(-7.309, 107.405, -7.3198, 107.4021);
    assert.equal(far.location_verified, false);
    assert.equal(far.needs_field_verification, true);
    assert.ok(calculateHaversineMeters(-7.309, 107.405, -7.3198, 107.4021) > 500);
  });
});
