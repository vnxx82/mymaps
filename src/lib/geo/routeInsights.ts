import type { Checkpoint } from '../../types/domain';
import { vincentyDistanceM } from './distance';

const EARTH_RADIUS_M = 6371008.8;
const toRad = (deg: number) => (deg * Math.PI) / 180;

export interface CheckpointEstimate {
  checkpoint: Checkpoint;
  /** Perkiraan jarak dari titik start rute mengikuti garis rute (meter) */
  distanceFromStartM: number;
  /** Perkiraan jarak dari checkpoint sebelumnya (meter) */
  segmentDistanceM: number;
  /** Perkiraan waktu tiba sejak start (detik) */
  estimatedArrivalS: number;
  /** Perkiraan waktu tempuh dari checkpoint sebelumnya (detik) */
  estimatedSegmentS: number;
}

export interface RouteCheckpointEstimate {
  totalDistanceM: number;
  paceSecPerKm: number;
  totalEstimatedDurationS: number;
  checkpoints: CheckpointEstimate[];
}

/** Jarak kumulatif tiap titik rute [lng, lat] memakai Vincenty. */
export function buildCumulativeDistances(coords: [number, number][]): number[] {
  const cumulative: number[] = [0];
  for (let i = 1; i < coords.length; i++) {
    const d = vincentyDistanceM(
      { lat: coords[i - 1][1], lng: coords[i - 1][0] },
      { lat: coords[i][1], lng: coords[i][0] }
    );
    cumulative.push(cumulative[i - 1] + d);
  }
  return cumulative;
}

/**
 * Mencari posisi proyeksi terdekat sebuah titik terhadap polyline rute,
 * lalu mengembalikan jarak sepanjang rute dari titik awal (meter).
 */
export function projectAlongRoute(
  point: { lat: number; lng: number },
  coords: [number, number][],
  cumulative: number[]
): number {
  if (coords.length === 0) return 0;
  if (coords.length === 1) return 0;

  let bestDistSq = Infinity;
  let bestAlong = 0;
  const latRef = toRad(point.lat);
  const kx = Math.cos(latRef) * EARTH_RADIUS_M;

  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1];
    const b = coords[i];
    const ax = toRad(a[0] - point.lng) * kx;
    const ay = toRad(a[1] - point.lat) * EARTH_RADIUS_M;
    const bx = toRad(b[0] - point.lng) * kx;
    const by = toRad(b[1] - point.lat) * EARTH_RADIUS_M;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const len = Math.sqrt(lenSq);
    const t = lenSq > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / lenSq)) : 0;
    const px = ax + t * dx;
    const py = ay + t * dy;
    const distSq = px * px + py * py;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      const segmentLength = cumulative[i] - cumulative[i - 1];
      bestAlong = cumulative[i - 1] + t * (Number.isFinite(len) && segmentLength > 0 ? segmentLength : 0);
    }
  }

  return bestAlong;
}

/**
 * Estimasi jarak & waktu tempuh per checkpoint berdasarkan geometri rute.
 * - Untuk rute loop, checkpoint Finish yang berimpit dengan Start dihitung di ujung rute.
 * - Waktu tempuh memakai pace konstan (detik per km).
 */
export function estimateRouteCheckpoints(
  coordinates: [number, number][],
  checkpoints: Checkpoint[],
  paceSecPerKm: number
): RouteCheckpointEstimate {
  const safePace = Number.isFinite(paceSecPerKm) && paceSecPerKm > 0 ? paceSecPerKm : 400;
  if (coordinates.length < 2) {
    return {
      totalDistanceM: 0,
      paceSecPerKm: safePace,
      totalEstimatedDurationS: 0,
      checkpoints: [],
    };
  }

  const cumulative = buildCumulativeDistances(coordinates);
  const totalDistanceM = cumulative[cumulative.length - 1];
  const ordered = [...checkpoints].sort((a, b) => a.seqOrder - b.seqOrder);
  let previousAlong = 0;

  const estimates = ordered.map((checkpoint) => {
    let along = projectAlongRoute(checkpoint, coordinates, cumulative);
    const nearStart = along <= Math.max(15, checkpoint.radiusM);

    // Rute loop: Finish sering diletakkan tepat di titik Start.
    if (checkpoint.category === 'finish' && nearStart && totalDistanceM > checkpoint.radiusM * 2) {
      along = totalDistanceM;
    } else if (checkpoint.category === 'start' && nearStart) {
      along = 0;
    }

    along = Math.min(totalDistanceM, Math.max(0, along));
    const segmentDistanceM = Math.max(0, along - previousAlong);
    const estimatedArrivalS = (along / 1000) * safePace;
    const estimatedSegmentS = (segmentDistanceM / 1000) * safePace;
    previousAlong = Math.max(previousAlong, along);

    return {
      checkpoint,
      distanceFromStartM: along,
      segmentDistanceM,
      estimatedArrivalS,
      estimatedSegmentS,
    };
  });

  return {
    totalDistanceM,
    paceSecPerKm: safePace,
    totalEstimatedDurationS: (totalDistanceM / 1000) * safePace,
    checkpoints: estimates,
  };
}

/** Pace default estimasi berdasarkan jenis aktivitas (detik/km). */
export function defaultPaceForActivity(activityType: 'run' | 'walk'): number {
  return activityType === 'run' ? 400 : 650;
}
