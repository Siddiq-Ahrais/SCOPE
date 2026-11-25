import { describe, expect, it } from "vitest";
import {
  buildRankExplainability,
  calculatePriorityScore,
  calculateTotalWaitingMonths,
  computeAiOfficerAgreed,
  computeWeightRankShiftPreview,
  DEFAULT_WEIGHTS,
  evaluateReportScoring,
  getAllowedNextStatuses,
  isAllowedStatusTransition,
  mapStudentsToScoreD,
  mapWaitMonthsToScoreT,
  partitionPublicReports,
  sortInternalTriageReports,
  sortOfficialRankedReports,
  UI_WEIGHT_CHANGE_REASON_MIN_LENGTH,
  validateWeights,
  type RankableReport,
} from "@/lib/scoring";
import { SEED_REPORTS } from "@/lib/mock-data";

describe("SCOPE Deterministic Priority Engine (PRD v2.0)", () => {
  describe("Rubric Mapping (D and T)", () => {
    it("maps affected_students to D scale 1-5 accurately at all boundaries", () => {
      expect(mapStudentsToScoreD(1)).toBe(1);
      expect(mapStudentsToScoreD(29)).toBe(1);
      expect(mapStudentsToScoreD(30)).toBe(2);
      expect(mapStudentsToScoreD(60)).toBe(2);
      expect(mapStudentsToScoreD(61)).toBe(3);
      expect(mapStudentsToScoreD(100)).toBe(3);
      expect(mapStudentsToScoreD(101)).toBe(4);
      expect(mapStudentsToScoreD(150)).toBe(4);
      expect(mapStudentsToScoreD(151)).toBe(5);
      expect(mapStudentsToScoreD(400)).toBe(5);
    });

    it("maps total_waiting_months to T scale 1-5 accurately at all boundaries", () => {
      expect(mapWaitMonthsToScoreT(0)).toBe(1);
      expect(mapWaitMonthsToScoreT(2)).toBe(1);
      expect(mapWaitMonthsToScoreT(3)).toBe(2);
      expect(mapWaitMonthsToScoreT(6)).toBe(2);
      expect(mapWaitMonthsToScoreT(7)).toBe(3);
      expect(mapWaitMonthsToScoreT(12)).toBe(3);
      expect(mapWaitMonthsToScoreT(13)).toBe(4);
      expect(mapWaitMonthsToScoreT(24)).toBe(4);
      expect(mapWaitMonthsToScoreT(25)).toBe(5);
    });

    it("adds elapsed months since created_at to existing_wait_months", () => {
      const now = new Date("2026-11-22T00:00:00Z");
      const created60DaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
      expect(calculateTotalWaitingMonths(4, created60DaysAgo, now)).toBe(6);
      expect(calculateTotalWaitingMonths(14, new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000), now)).toBe(14);
    });
  });

  describe("Priority Score & Anti-Bias Proofs", () => {
    it("matches the proposal benchmark case: K=5, B=5, D=4 (120 siswa), T=4 (14 bln) => 4.70", () => {
      const d = mapStudentsToScoreD(120);
      const t = mapWaitMonthsToScoreT(14);
      expect(d).toBe(4);
      expect(t).toBe(4);
      expect(calculatePriorityScore({ k: 5, b: 5, d, t, weights: DEFAULT_WEIGHTS })).toBe(4.7);
    });

    it("proves small remote 3T school with severe damage beats large urban school with mild damage", () => {
      const largeSchoolMildNew = calculatePriorityScore({
        k: 1,
        b: 1,
        d: mapStudentsToScoreD(400),
        t: mapWaitMonthsToScoreT(0),
      });
      const largeSchoolMildOld = calculatePriorityScore({
        k: 1,
        b: 1,
        d: mapStudentsToScoreD(400),
        t: mapWaitMonthsToScoreT(30),
      });
      const smallSchoolSevere = calculatePriorityScore({
        k: 5,
        b: 4,
        d: mapStudentsToScoreD(25),
        t: mapWaitMonthsToScoreT(0),
      });
      const smallSchoolEmergency = calculatePriorityScore({
        k: 5,
        b: 5,
        d: mapStudentsToScoreD(25),
        t: mapWaitMonthsToScoreT(0),
      });

      expect(largeSchoolMildNew).toBe(1.6);
      expect(largeSchoolMildOld).toBe(2.2);
      expect(smallSchoolSevere).toBe(3.45);
      expect(smallSchoolEmergency).toBe(3.8);
      expect(smallSchoolSevere).toBeGreaterThan(largeSchoolMildOld);
      expect(smallSchoolEmergency).toBeGreaterThan(largeSchoolMildOld);
    });
  });

  describe("Weight Governance Guardrails (PRD v2.0 FR-04)", () => {
    it("accepts default weights and valid adjusted weights", () => {
      expect(validateWeights(DEFAULT_WEIGHTS).valid).toBe(true);
      expect(
        validateWeights({
          w_damage: 0.3,
          w_safety: 0.4,
          w_students: 0.2,
          w_waiting: 0.1,
        }).valid
      ).toBe(true);
      expect(
        validateWeights({
          w_damage: 0.3,
          w_safety: 0.3,
          w_students: 0.25,
          w_waiting: 0.15,
        }).valid
      ).toBe(true);
    });

    it("rejects weights that violate physical/safety dominance, bounds, or sum=1.00", () => {
      // K + B < 0.60
      expect(
        validateWeights({
          w_damage: 0.25,
          w_safety: 0.25,
          w_students: 0.25,
          w_waiting: 0.25,
        }).valid
      ).toBe(false);

      // w_students > 0.25
      expect(
        validateWeights({
          w_damage: 0.35,
          w_safety: 0.3,
          w_students: 0.3,
          w_waiting: 0.05,
        }).valid
      ).toBe(false);

      // w_damage < 0.25
      expect(
        validateWeights({
          w_damage: 0.2,
          w_safety: 0.5,
          w_students: 0.15,
          w_waiting: 0.15,
        }).valid
      ).toBe(false);

      // sum != 1.00
      expect(
        validateWeights({
          w_damage: 0.35,
          w_safety: 0.35,
          w_students: 0.15,
          w_waiting: 0.2,
        }).valid
      ).toBe(false);
    });
  });

  describe("AI-Officer Agreement Rule (|final_k - ai_recommended_k| <= 1)", () => {
    it("evaluates exact match and intermediate officer overrides accurately", () => {
      expect(computeAiOfficerAgreed(5, 5)).toBe(true);
      expect(computeAiOfficerAgreed(4, 5)).toBe(true); // |4-5| = 1 <= 1
      expect(computeAiOfficerAgreed(2, 3)).toBe(true); // |2-3| = 1 <= 1
      expect(computeAiOfficerAgreed(1, 3)).toBe(false); // |1-3| = 2 > 1
      expect(computeAiOfficerAgreed(5, 1)).toBe(false); // |5-1| = 4 > 1
      expect(computeAiOfficerAgreed(3, null)).toBeNull();
      expect(computeAiOfficerAgreed(null, 3)).toBeNull();
    });
  });

  describe("Fast-Track Sub-Ranking & Verified vs Submitted Separation", () => {
    it("pins verified B=5 to top and sub-ranks Fast-Track by score, K, students, wait, created_at", () => {
      const items: Array<RankableReport & { id: string }> = [
        {
          id: "non-ft-high-score",
          status: "verified",
          is_safety_fast_track: false,
          priority_score: 4.5,
          final_k: 5,
          final_b: 4,
          affected_students: 200,
          total_waiting_months: 25,
          created_at: "2026-10-01T00:00:00Z",
        },
        {
          id: "ft-small-school",
          status: "verified",
          is_safety_fast_track: true,
          priority_score: 3.8,
          final_k: 5,
          final_b: 5,
          affected_students: 28,
          total_waiting_months: 1,
          created_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "ft-benchmark",
          status: "verified",
          is_safety_fast_track: true,
          priority_score: 4.7,
          final_k: 5,
          final_b: 5,
          affected_students: 120,
          total_waiting_months: 14,
          created_at: "2026-11-12T00:00:00Z",
        },
        {
          id: "ft-tie-older",
          status: "verified",
          is_safety_fast_track: true,
          priority_score: 3.8,
          final_k: 5,
          final_b: 5,
          affected_students: 28,
          total_waiting_months: 1,
          created_at: "2026-11-05T00:00:00Z",
        },
      ];

      const sorted = sortOfficialRankedReports(items);
      expect(sorted.map((x) => x.id)).toEqual([
        "ft-benchmark",
        "ft-tie-older",
        "ft-small-school",
        "non-ft-high-score",
      ]);
    });

    it("separates verified_ranked from pending_verification strictly for public view", () => {
      const submittedEmergency = evaluateReportScoring({
        status: "submitted",
        affected_students: 120,
        existing_wait_months: 10,
        created_at: "2026-11-20T00:00:00Z",
        ai_recommended_k: 5,
        ai_recommended_b: 5,
      });

      expect(submittedEmergency.is_safety_fast_track).toBe(false);
      expect(submittedEmergency.is_suspected_emergency).toBe(true);

      const reports: Array<RankableReport & { id: string }> = [
        {
          id: "pending-1",
          status: "submitted",
          is_safety_fast_track: submittedEmergency.is_safety_fast_track,
          is_suspected_emergency: submittedEmergency.is_suspected_emergency,
          priority_score: submittedEmergency.priority_score,
          final_k: null,
          final_b: null,
          effective_k: submittedEmergency.effective_k,
          effective_b: submittedEmergency.effective_b,
          affected_students: 120,
          total_waiting_months: 10,
          created_at: "2026-11-20T00:00:00Z",
        },
        {
          id: "verified-1",
          status: "verified",
          is_safety_fast_track: false,
          priority_score: 2.85,
          final_k: 3,
          final_b: 3,
          effective_k: 3,
          effective_b: 3,
          affected_students: 80,
          total_waiting_months: 5,
          created_at: "2026-11-18T00:00:00Z",
        },
      ];

      const partitioned = partitionPublicReports(reports);
      expect(partitioned.verified_ranked.map((r) => r.id)).toEqual(["verified-1"]);
      expect(partitioned.pending_verification.map((r) => r.id)).toEqual(["pending-1"]);

      // In internal Admin triage, suspected emergency rises above non-fast-track reports
      const internalOrder = sortInternalTriageReports(reports);
      expect(internalOrder.map((r) => r.id)).toEqual(["pending-1", "verified-1"]);
    });

    it("generates deterministic Indonesian explainability cards", () => {
      const card = buildRankExplainability({
        rank: 1,
        status: "verified",
        priority_score: 4.7,
        is_safety_fast_track: true,
        category: "atap",
        effective_k: 5,
        effective_b: 5,
        affected_students: 120,
        total_waiting_months: 14,
      });
      expect(card).toContain("Peringkat #1 (Skor 4,70/5,00 — Darurat Keselamatan)");
      expect(card).toContain("120 siswa");
      expect(card).toContain("14 bulan");

      const pendingCard = buildRankExplainability({
        rank: null,
        status: "submitted",
        priority_score: 3.4,
        is_safety_fast_track: false,
        is_suspected_emergency: true,
        category: "kelistrikan",
        effective_k: 3,
        effective_b: 5,
        affected_students: 64,
        total_waiting_months: 0,
      });
      expect(pendingCard).toContain("Menunggu Verifikasi");
      expect(pendingCard).toContain("Dugaan Darurat");
    });

    it("enforces sequential report lifecycle transitions (anti-gaming state machine)", () => {
      expect(isAllowedStatusTransition("submitted", "verified")).toBe(true);
      expect(isAllowedStatusTransition("verified", "budgeted")).toBe(true);
      expect(isAllowedStatusTransition("budgeted", "in_progress")).toBe(true);
      expect(isAllowedStatusTransition("in_progress", "completed")).toBe(true);

      // Disallowed jumps and regressions
      expect(isAllowedStatusTransition("verified", "completed")).toBe(false);
      expect(isAllowedStatusTransition("verified", "in_progress")).toBe(false);
      expect(isAllowedStatusTransition("budgeted", "completed")).toBe(false);
      expect(isAllowedStatusTransition("in_progress", "budgeted")).toBe(false);
      expect(getAllowedNextStatuses("completed")).toEqual([]);
    });

    it("computes deterministic Rank-Shift Impact Preview when adjusting priority weights", () => {
      expect(UI_WEIGHT_CHANGE_REASON_MIN_LENGTH).toBeGreaterThanOrEqual(15);

      const now = new Date("2026-11-25T00:00:00Z");
      const noChange = computeWeightRankShiftPreview(
        SEED_REPORTS,
        DEFAULT_WEIGHTS,
        DEFAULT_WEIGHTS,
        now
      );
      // Only officially ranked reports (4 verified/in_progress/completed out of 5 seed reports)
      expect(noChange).toHaveLength(4);
      expect(noChange.every((item) => item.rank_delta === 0 && item.score_delta === 0)).toBe(true);
      expect(noChange[0].report_id).toBe("rep-001"); // Fast-Track pinned at #1

      // Shift weight toward students (0.25) and waiting (0.15) within guardrails (K+B=60%)
      const shifted = computeWeightRankShiftPreview(
        SEED_REPORTS,
        DEFAULT_WEIGHTS,
        { w_damage: 0.3, w_safety: 0.3, w_students: 0.25, w_waiting: 0.15 },
        now
      );
      expect(shifted).toHaveLength(4);
      // Fast-Track rep-001 remains pinned at #1 regardless of linear weights
      expect(shifted[0].report_id).toBe("rep-001");
      expect(shifted[0].is_safety_fast_track).toBe(true);

      // rep-004 (D=3, T=3) vs rep-002 (K=5, B=4, D=1, T=1) score shifts deterministically
      const rep002 = shifted.find((i) => i.report_id === "rep-002");
      const rep004 = shifted.find((i) => i.report_id === "rep-004");
      expect(rep002).toBeDefined();
      expect(rep004).toBeDefined();
      expect(rep002!.new_score).toBe(3.1); // 0.3*5 + 0.3*4 + 0.25*1 + 0.15*1 = 3.10
      expect(rep002!.score_delta).toBeLessThan(0);
      expect(rep004!.new_score).toBe(3.0); // 0.3*3 + 0.3*3 + 0.25*3 + 0.15*3 = 3.00
    });
  });
});
