import nearestPointOnLine from '@turf/nearest-point-on-line';
import { lineString, point } from '@turf/helpers';
import type { Checkpoint, LatLng, RouteManeuver } from '../../types/domain';
import { vincentyDistanceM } from './distance';

export function checkCheckpointArrival(
  position: LatLng,
  checkpoint: Checkpoint
): { arrived: boolean; distanceM: number } {
  const distanceM = vincentyDistanceM(position, {
    lat: checkpoint.lat,
    lng: checkpoint.lng,
  });
  return {
    arrived: distanceM <= checkpoint.radiusM,
    distanceM,
  };
}

export function computeOffRouteStatus(
  position: LatLng,
  routeCoords: [number, number][],
  thresholdM = 35
): { isOffRoute: boolean; distanceM: number } {
  if (routeCoords.length < 2) {
    return { isOffRoute: false, distanceM: 0 };
  }
  const line = lineString(routeCoords);
  const pt = point([position.lng, position.lat]);
  const nearest = nearestPointOnLine(line, pt, { units: 'meters' });
  const distanceM = nearest.properties.dist ?? 0;
  return {
    isOffRoute: distanceM > thresholdM,
    distanceM,
  };
}

export function findNextManeuver(
  position: LatLng,
  maneuvers: RouteManeuver[],
  passedIndex: number
): { maneuver: RouteManeuver | null; distanceM: number; index: number } {
  if (maneuvers.length === 0) {
    return { maneuver: null, distanceM: 0, index: passedIndex };
  }

  let currentIdx = Math.max(0, Math.min(passedIndex, maneuvers.length - 1));
  while (currentIdx < maneuvers.length - 1) {
    const m = maneuvers[currentIdx];
    const d = vincentyDistanceM(position, { lat: m.lat, lng: m.lng });
    if (d <= 22) {
      currentIdx++;
    } else {
      break;
    }
  }

  const target = maneuvers[currentIdx];
  const distanceM = vincentyDistanceM(position, { lat: target.lat, lng: target.lng });
  return { maneuver: target, distanceM, index: currentIdx };
}
