import { describe, expect, it } from "vitest";
import {
  calculateHaversineDistanceMeters,
  evaluateLocationProximity,
  LOCATION_RADIUS_METERS,
} from "@/lib/geo";

describe("SCOPE Geo Haversine Soft Guardrail (PRD v2.0 FR-02)", () => {
  const schoolLat = -6.8006;
  const schoolLng = 107.2403;

  it("returns 0 meters for identical coordinates", () => {
    expect(
      calculateHaversineDistanceMeters(schoolLat, schoolLng, schoolLat, schoolLng)
    ).toBe(0);
  });

  it("marks coordinates within 500m as location_verified = true", () => {
    const result = evaluateLocationProximity(
      -6.8002,
      107.2408,
      schoolLat,
      schoolLng
    );
    expect(result.distance_from_school_m).not.toBeNull();
    expect(result.distance_from_school_m!).toBeLessThanOrEqual(LOCATION_RADIUS_METERS);
    expect(result.location_verified).toBe(true);
    expect(result.needs_field_verification).toBe(false);
  });

  it("allows >500m submission with needs_field_verification = true and neutral label", () => {
    const result = evaluateLocationProximity(
      -6.81,
      107.2403,
      schoolLat,
      schoolLng
    );
    expect(result.distance_from_school_m!).toBeGreaterThan(LOCATION_RADIUS_METERS);
    expect(result.location_verified).toBe(false);
    expect(result.needs_field_verification).toBe(true);
    expect(result.location_label).toContain("Di Luar Radius 500 m");
  });

  it("tolerates missing GPS coordinates and sets needs_field_verification = true", () => {
    const result = evaluateLocationProximity(null, null, schoolLat, schoolLng);
    expect(result.distance_from_school_m).toBeNull();
    expect(result.location_verified).toBe(false);
    expect(result.needs_field_verification).toBe(true);
    expect(result.location_label).toContain("GPS Tidak Tersedia");
  });
});
