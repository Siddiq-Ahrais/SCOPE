import { describe, expect, it } from "vitest";
import { STATUS_ORDER } from "@/lib/scoring";
import { STATUS_DOT_COLORS, clampNumber, formatScoreId } from "@/lib/utils";

describe("SCOPE UI Utility Helpers (Stage 2/3)", () => {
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
});
