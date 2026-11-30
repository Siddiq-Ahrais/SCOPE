import { afterEach, describe, expect, it, vi } from "vitest";
import { parseAiAnalysisDetail } from "@/lib/ai-analysis";
import { dataUrlToUploadFile } from "@/lib/image-utils";
import { SEED_REPORTS } from "@/lib/mock-data";
import { STATUS_ORDER } from "@/lib/scoring";
import type { RoleType } from "@/lib/types";
import {
  STATUS_DOT_COLORS,
  clampNumber,
  escapeCsvCell,
  formatActorRoleLabel,
  formatScoreId,
} from "@/lib/utils";

describe("SCOPE UI Utility Helpers & Seed Commentary Integrity", () => {
  it("clampNumber membatasi nilai pada rentang [min, max]", () => {
    expect(clampNumber(50, 2, 98)).toBe(50);
    expect(clampNumber(-10, 0, 100)).toBe(0);
    expect(clampNumber(125, 0, 100)).toBe(100);
    expect(clampNumber(2, 2, 98)).toBe(2);
    expect(clampNumber(98, 2, 98)).toBe(98);
  });

  it("STATUS_DOT_COLORS memetakan seluruh 5 status perbaikan dengan warna semantik valid", () => {
    for (const status of STATUS_ORDER) {
      expect(STATUS_DOT_COLORS[status]).toMatch(/^bg-\[#[0-9a-f]{6}\]$/i);
    }
    expect(STATUS_DOT_COLORS.submitted).toBe("bg-[#8f510d]");
    expect(STATUS_DOT_COLORS.verified).toBe("bg-[#134e4a]");
    expect(STATUS_DOT_COLORS.budgeted).toBe("bg-[#3b428a]");
    expect(STATUS_DOT_COLORS.in_progress).toBe("bg-[#1d4d7c]");
    expect(STATUS_DOT_COLORS.completed).toBe("bg-[#1b603b]");
  });

  it("formatScoreId mempertahankan format desimal koma Indonesia", () => {
    expect(formatScoreId(3.45, 2)).toBe("3,45");
    expect(formatScoreId(1, 2)).toBe("1,00");
    expect(formatScoreId(14.5, 1)).toBe("14,5");
  });

  it("formatActorRoleLabel mencakup seluruh 4 peran RBAC frontend & backend", () => {
    const allRoles: RoleType[] = [
      "kepala_sekolah",
      "korwil_3t",
      "admin_dinas",
      "publik",
    ];
    for (const role of allRoles) {
      expect(formatActorRoleLabel(role).length).toBeGreaterThan(0);
    }
    expect(formatActorRoleLabel("kepala_sekolah")).toBe("Kepala Sekolah");
    expect(formatActorRoleLabel("korwil_3t")).toBe("Korwil 3T");
    expect(formatActorRoleLabel("admin_dinas")).toBe("Admin Dinas");
    expect(formatActorRoleLabel("publik")).toBe("Publik");
  });

  it("escapeCsvCell melindungi tanda koma, kutip ganda, newline, dan formula injection", () => {
    expect(escapeCsvCell("SDN Budiasih")).toBe("SDN Budiasih");
    expect(escapeCsvCell("Atap, Plafon")).toBe('"Atap, Plafon"');
    expect(escapeCsvCell('Catatan "Darurat"')).toBe('"Catatan ""Darurat"""');
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+123")).toBe("'+123");
    expect(escapeCsvCell(null)).toBe("");
  });

  it("seluruh SEED_REPORTS memuat telaah teknis AI 5 bagian lengkap dan checklist konsisten", () => {
    expect(SEED_REPORTS.length).toBe(5);
    for (const report of SEED_REPORTS) {
      const detail = parseAiAnalysisDetail(report.ai_hazard_summary);
      expect(detail).not.toBeNull();
      expect(detail!.visual_observation.length).toBeGreaterThan(20);
      expect(detail!.k_rationale.length).toBeGreaterThan(20);
      expect(detail!.safety_risk_b.length).toBeGreaterThan(20);
      expect(detail!.interim_mitigation.length).toBeGreaterThan(20);
      expect(detail!.visual_limitations.length).toBeGreaterThan(20);
      expect(report.ai_checklist_json.length).toBeGreaterThanOrEqual(3);
      expect(report.checklist_progress_json.length).toBe(
        report.ai_checklist_json.length
      );
    }
  });
});

describe("dataUrlToUploadFile (CSP connect-src regression)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("mendekode data:image/jpeg;base64 secara langsung tanpa memanggil fetch()", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const base64 = Buffer.from(jpegHeader).toString("base64");
    const file = await dataUrlToUploadFile(
      `data:image/jpeg;base64,${base64}`,
      "report-photo-1"
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(file.name).toBe("report-photo-1.jpg");
    expect(file.type).toBe("image/jpeg");
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xff, 0xd8, 0xff]);
  });
});
