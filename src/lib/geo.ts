export const SCHOOL_RADIUS_THRESHOLD_METERS = 500;

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Menghitung jarak Haversine antara dua koordinat GPS dalam satuan meter (bulat).
 */
export function calculateHaversineMeters(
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
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(radLat1) *
      Math.cos(radLat2) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export interface ProximityEvaluation {
  distance_from_school_m: number | null;
  location_verified: boolean;
  needs_field_verification: boolean;
  status_label: string;
}

/**
 * Soft guardrail lokasi: <= 500m terverifikasi, > 500m atau GPS gagal tetap
 * diizinkan terkirim dengan flag konfirmasi lapangan/Korwil.
 */
export function evaluateSchoolProximity(
  reportedLat: number | null,
  reportedLng: number | null,
  schoolLat: number,
  schoolLng: number
): ProximityEvaluation {
  if (
    reportedLat === null ||
    reportedLng === null ||
    Number.isNaN(reportedLat) ||
    Number.isNaN(reportedLng)
  ) {
    return {
      distance_from_school_m: null,
      location_verified: false,
      needs_field_verification: true,
      status_label: "GPS tidak tersedia — Perlu Konfirmasi Lapangan/Korwil",
    };
  }

  const distance = calculateHaversineMeters(
    reportedLat,
    reportedLng,
    schoolLat,
    schoolLng
  );
  const withinRadius = distance <= SCHOOL_RADIUS_THRESHOLD_METERS;

  return {
    distance_from_school_m: distance,
    location_verified: withinRadius,
    needs_field_verification: !withinRadius,
    status_label: withinRadius
      ? `Lokasi dalam Radius Sekolah (${formatDistance(distance)})`
      : `Di Luar Radius 500 m (${formatDistance(distance)}) — Perlu Konfirmasi Lapangan/Korwil`,
  };
}

export function formatDistance(meters: number | null): string {
  if (meters === null) return "Tidak tersedia";
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(2).replace(".", ",")} km`;
}
