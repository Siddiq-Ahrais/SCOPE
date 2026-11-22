export const LOCATION_RADIUS_METERS = 500;
export const SCHOOL_RADIUS_THRESHOLD_METERS = LOCATION_RADIUS_METERS;
const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates great-circle distance between two WGS-84 coordinates in meters
 * using the Haversine formula (100% deterministic, rounded to nearest meter).
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const radLat1 = toRadians(lat1);
  const radLat2 = toRadians(lat2);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLng / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

/** Alias used by Frontend components & tests. */
export const calculateHaversineMeters = calculateHaversineDistanceMeters;

export function formatDistance(meters: number | null): string {
  if (meters === null || !Number.isFinite(meters)) return "Tidak tersedia";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2).replace(".", ",")} km`;
}

export interface LocationProximityResult {
  distance_from_school_m: number | null;
  location_verified: boolean;
  needs_field_verification: boolean;
  location_label: string;
}

export interface ProximityEvaluation extends LocationProximityResult {
  status_label: string;
}

/**
 * Evaluates reporter GPS proximity against official school NPSN coordinates.
 * Soft guardrail (PRD v2.0 FR-02):
 * - Distance <= 500m => location_verified = true, needs_field_verification = false
 * - Distance > 500m or GPS missing => submission still allowed, flagged with
 *   needs_field_verification = true and neutral label for 3T signal-seeking tolerance.
 */
export function evaluateLocationProximity(
  reportedLat: number | null | undefined,
  reportedLng: number | null | undefined,
  schoolLat: number,
  schoolLng: number
): ProximityEvaluation {
  const hasCoordinates =
    typeof reportedLat === "number" &&
    Number.isFinite(reportedLat) &&
    typeof reportedLng === "number" &&
    Number.isFinite(reportedLng);

  if (!hasCoordinates) {
    const label = "GPS Tidak Tersedia — Perlu Konfirmasi Lapangan/Korwil";
    return {
      distance_from_school_m: null,
      location_verified: false,
      needs_field_verification: true,
      location_label: label,
      status_label: label,
    };
  }

  const distance = calculateHaversineDistanceMeters(
    reportedLat,
    reportedLng,
    schoolLat,
    schoolLng
  );

  if (distance <= LOCATION_RADIUS_METERS) {
    const label = "Lokasi dalam Radius Sekolah";
    return {
      distance_from_school_m: distance,
      location_verified: true,
      needs_field_verification: false,
      location_label: label,
      status_label: `${label} (${formatDistance(distance)})`,
    };
  }

  const formattedDistance =
    distance >= 1000 ? `${(distance / 1000).toFixed(2)} km` : `${distance} m`;
  const label = `Di Luar Radius 500 m (${formattedDistance}) — Perlu Konfirmasi Lapangan/Korwil`;

  return {
    distance_from_school_m: distance,
    location_verified: false,
    needs_field_verification: true,
    location_label: label,
    status_label: label,
  };
}

/** Alias used by Frontend components & tests. */
export const evaluateSchoolProximity = evaluateLocationProximity;
