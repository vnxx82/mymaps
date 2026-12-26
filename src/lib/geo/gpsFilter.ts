import type { FilteredTrackPoint, RawGpsPoint } from '../../types/domain';
import { vincentyDistanceM } from './distance';

export interface GpsFilterConfig {
  /** Tolak titik dengan akurasi lebih buruk dari nilai ini (meter) */
  maxAccuracyM: number;
  /** Tolak lompatan posisi dengan kecepatan implikatif > nilai ini (m/detik) */
  maxSpeedMps: number;
  /** Abaikan pergeseran sangat kecil saat diam (meter) */
  minMoveM: number;
}

export const DEFAULT_GPS_FILTER_CONFIG: GpsFilterConfig = {
  maxAccuracyM: 25,
  maxSpeedMps: 12, // ~43 km/jam
  minMoveM: 2.5,
};

export interface FilterResult {
  accepted: boolean;
  point?: FilteredTrackPoint;
  deltaM: number;
  reason?: 'low_accuracy' | 'speed_spike' | 'stationary_noise';
}

/**
 * Filter multipath drift & GPS noise agar pengukuran di gang sempit tetap akurat.
 */
export function filterGpsPoint(
  prev: FilteredTrackPoint | null,
  raw: RawGpsPoint,
  config: GpsFilterConfig = DEFAULT_GPS_FILTER_CONFIG
): FilterResult {
  if (!Number.isFinite(raw.accuracy) || raw.accuracy > config.maxAccuracyM) {
    return { accepted: false, deltaM: 0, reason: 'low_accuracy' };
  }

  if (!prev) {
    return {
      accepted: true,
      deltaM: 0,
      point: {
        ...raw,
        smoothedLat: raw.lat,
        smoothedLng: raw.lng,
        cumulativeDistanceM: 0,
      },
    };
  }

  const dtS = Math.max((raw.timestamp - prev.timestamp) / 1000, 0.25);
  const rawDistM = vincentyDistanceM(
    { lat: prev.smoothedLat, lng: prev.smoothedLng },
    { lat: raw.lat, lng: raw.lng }
  );

  if (rawDistM / dtS > config.maxSpeedMps) {
    return { accepted: false, deltaM: 0, reason: 'speed_spike' };
  }

  if (rawDistM < config.minMoveM) {
    return { accepted: false, deltaM: 0, reason: 'stationary_noise' };
  }

  // Adaptive EMA smoothing: makin akurat sinyal GPS, makin besar bobot ke titik baru
  const alpha = Math.min(0.88, Math.max(0.35, 10 / Math.max(raw.accuracy, 5)));
  const smoothedLat = prev.smoothedLat + alpha * (raw.lat - prev.smoothedLat);
  const smoothedLng = prev.smoothedLng + alpha * (raw.lng - prev.smoothedLng);

  const deltaM = vincentyDistanceM(
    { lat: prev.smoothedLat, lng: prev.smoothedLng },
    { lat: smoothedLat, lng: smoothedLng }
  );

  return {
    accepted: true,
    deltaM,
    point: {
      ...raw,
      smoothedLat,
      smoothedLng,
      cumulativeDistanceM: prev.cumulativeDistanceM + deltaM,
    },
  };
}
