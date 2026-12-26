import type { KmSplit, LatLng, TrackPoint } from '../../types/domain';

const WGS84_A = 6378137.0; // semi-major axis (m)
const WGS84_F = 1 / 298.257223563; // flattening
const WGS84_B = (1 - WGS84_F) * WGS84_A; // semi-minor axis (m)

const toRad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Menghitung jarak akurat menggunakan Haversine (fallback jika Vincenty gagal konvergen).
 */
export function haversineDistanceM(a: LatLng, b: LatLng): number {
  const R = 6371008.8; // mean earth radius (m)
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Menghitung jarak geodesik presisi tinggi di ellipsoid WGS84 (Rumus Vincenty Inverse).
 * Cocok untuk pengukuran jarak lapangan (akurasi hingga sub-milimeter pada jarak pendek-menengah).
 */
export function vincentyDistanceM(a: LatLng, b: LatLng): number {
  if (Math.abs(a.lat - b.lat) < 1e-12 && Math.abs(a.lng - b.lng) < 1e-12) {
    return 0;
  }

  const L = toRad(b.lng - a.lng);
  const U1 = Math.atan((1 - WGS84_F) * Math.tan(toRad(a.lat)));
  const U2 = Math.atan((1 - WGS84_F) * Math.tan(toRad(b.lat)));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);

  let lambda = L;
  let lambdaP = 0;
  let iterLimit = 100;
  let sinSigma = 0;
  let cosSigma = 0;
  let sigma = 0;
  let sinAlpha = 0;
  let cosSqAlpha = 0;
  let cos2SigmaM = 0;

  while (iterLimit-- > 0) {
    const sinLambda = Math.sin(lambda);
    const cosLambda = Math.cos(lambda);
    sinSigma = Math.sqrt(
      Math.pow(cosU2 * sinLambda, 2) +
        Math.pow(cosU1 * sinU2 - sinU1 * cosU2 * cosLambda, 2)
    );
    if (sinSigma === 0) return 0;

    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cosSqAlpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cosSqAlpha === 0 ? 0 : cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha;

    const C = (WGS84_F / 16) * cosSqAlpha * (4 + WGS84_F * (4 - 3 * cosSqAlpha));
    lambdaP = lambda;
    lambda =
      L +
      (1 - C) *
        WGS84_F *
        sinAlpha *
        (sigma +
          C *
            sinSigma *
            (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));

    if (Math.abs(lambda - lambdaP) <= 1e-12) break;
  }

  if (iterLimit <= 0) {
    return haversineDistanceM(a, b);
  }

  const uSq = (cosSqAlpha * (WGS84_A * WGS84_A - WGS84_B * WGS84_B)) / (WGS84_B * WGS84_B);
  const A =
    1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma =
    B *
    sinSigma *
    (cos2SigmaM +
      (B / 4) *
        (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) -
          (B / 6) *
            cos2SigmaM *
            (-3 + 4 * sinSigma * sinSigma) *
            (-3 + 4 * cos2SigmaM * cos2SigmaM)));

  return WGS84_B * A * (sigma - deltaSigma);
}

/** Total jarak dari array koordinat [lng, lat] */
export function calculateCoordinatesDistanceM(coords: [number, number][]): number {
  if (coords.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += vincentyDistanceM(
      { lat: coords[i - 1][1], lng: coords[i - 1][0] },
      { lat: coords[i][1], lng: coords[i][0] }
    );
  }
  return total;
}

/** Hitung bearing awal (0-360 derajat) dari titik a ke b */
export function calculateBearingDeg(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * Menghitung split per kilometer (atau interval custom) dari track [lng, lat, timestampMs, cumulativeDistM]
 */
export function calculateSplits(
  track: TrackPoint[],
  intervalM = 1000
): KmSplit[] {
  if (track.length < 2) return [];
  const splits: KmSplit[] = [];
  let nextMarkM = intervalM;
  let prevMarkTime = track[0][2];
  let prevMarkDist = 0;
  let kmIndex = 1;

  for (let i = 1; i < track.length; i++) {
    const [, , ts, distM] = track[i];
    const [prevLng, prevLat, prevTs, prevDist] = track[i - 1];
    void prevLng;
    void prevLat;

    while (distM >= nextMarkM) {
      const segDist = distM - prevDist;
      const ratio = segDist > 0 ? (nextMarkM - prevDist) / segDist : 1;
      const markTs = prevTs + ratio * (ts - prevTs);
      const durationS = Math.max(1, (markTs - prevMarkTime) / 1000);
      splits.push({
        km: kmIndex,
        distanceM: intervalM,
        durationS,
        paceSecPerKm: durationS / (intervalM / 1000),
      });
      prevMarkTime = markTs;
      prevMarkDist = nextMarkM;
      nextMarkM += intervalM;
      kmIndex++;
    }
  }

  const last = track[track.length - 1];
  const remainingDist = last[3] - prevMarkDist;
  if (remainingDist >= 50) {
    const remainingDurationS = Math.max(1, (last[2] - prevMarkTime) / 1000);
    splits.push({
      km: kmIndex,
      distanceM: remainingDist,
      durationS: remainingDurationS,
      paceSecPerKm: remainingDurationS / (remainingDist / 1000),
    });
  }

  return splits;
}

export function formatDistance(meters: number, showUnit = true): string {
  if (!Number.isFinite(meters) || meters < 0) return showUnit ? '0,00 km' : '0,00';
  if (meters < 1000) {
    const rounded = Math.round(meters);
    return showUnit ? `${rounded} m` : `${rounded}`;
  }
  const km = (meters / 1000).toFixed(2).replace('.', ',');
  return showUnit ? `${km} km` : km;
}

export function formatDistanceKm(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0,00';
  return (meters / 1000).toFixed(2).replace('.', ',');
}

export function formatPace(secPerKm: number | null | undefined): string {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) {
    return '--:--';
  }
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm % 60);
  if (secs === 60) {
    return `${mins + 1}:00`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function estimateCalories(
  distanceM: number,
  activityType: 'run' | 'walk',
  weightKg = 68
): number {
  const km = Math.max(0, distanceM / 1000);
  const safeWeight = Number.isFinite(weightKg) && weightKg > 0 ? weightKg : 68;
  // Estimasi kasar: lari ±1,0 kkal/kg/km, jalan kaki ±0,7 kkal/kg/km
  const kcalPerKgPerKm = activityType === 'run' ? 1.0 : 0.7;
  return Math.round(km * safeWeight * kcalPerKgPerKm);
}

/** Format kenaikan elevasi, mis. "+42 m" */
export function formatElevation(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters)) return '--';
  const rounded = Math.round(meters);
  return `${rounded > 0 ? '+' : ''}${rounded} m`;
}
