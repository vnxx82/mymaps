import type {
  AlleyMode,
  RouteManeuver,
  RouteWaypoint,
  RoutingMode,
} from '../../types/domain';
import { db } from '../db';
import { calculateCoordinatesDistanceM, vincentyDistanceM } from '../geo/distance';
import { fetchOsrmFootRoute } from './osrm';
import { fetchValhallaRoute } from './valhalla';

function makeCacheKey(a: RouteWaypoint, b: RouteWaypoint, alleyMode: AlleyMode): string {
  return `${alleyMode}:${a.lat.toFixed(5)},${a.lng.toFixed(5)}->${b.lat.toFixed(5)},${b.lng.toFixed(5)}`;
}

export interface ComputedRouteResult {
  coordinates: [number, number][];
  totalDistanceM: number;
  maneuvers: RouteManeuver[];
  routingMode: RoutingMode;
  warnings: string[];
}

/**
 * Menghitung rute gabungan (hybrid) dari daftar waypoint:
 * - Segmen 'manual' ditarik garis lurus (akurat Vincenty)
 * - Segmen 'snap' mencoba cache -> Valhalla (gang sempit) -> OSRM Foot -> fallback manual
 */
export async function computeHybridRoute(
  waypoints: RouteWaypoint[],
  alleyMode: AlleyMode
): Promise<ComputedRouteResult> {
  if (waypoints.length === 0) {
    return { coordinates: [], totalDistanceM: 0, maneuvers: [], routingMode: 'manual', warnings: [] };
  }
  if (waypoints.length === 1) {
    return {
      coordinates: [[waypoints[0].lng, waypoints[0].lat]],
      totalDistanceM: 0,
      maneuvers: [],
      routingMode: 'manual',
      warnings: [],
    };
  }

  const allCoords: [number, number][] = [];
  const allManeuvers: RouteManeuver[] = [];
  const usedProviders = new Set<'valhalla' | 'osrm' | 'manual'>();
  const warnings: string[] = [];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];

    if (b.segmentMode === 'manual') {
      usedProviders.add('manual');
      if (allCoords.length === 0) allCoords.push([a.lng, a.lat]);
      allCoords.push([b.lng, b.lat]);
      allManeuvers.push({
        index: allManeuvers.length,
        lat: a.lat,
        lng: a.lng,
        instruction: 'Lanjutkan lewat segmen manual',
        distanceM: vincentyDistanceM(a, b),
        type: i === 0 ? 'start' : 'straight',
      });
      continue;
    }

    const cacheKey = makeCacheKey(a, b, alleyMode);
    let segCoords: [number, number][] | null = null;
    let segManeuvers: RouteManeuver[] = [];

    try {
      const cached = await db.routeCache.get(cacheKey);
      if (cached && cached.coordinates.length >= 2) {
        segCoords = cached.coordinates;
        segManeuvers = cached.maneuvers;
        usedProviders.add(cached.provider);
      }
    } catch {
      // Abaikan error cache
    }

    if (!segCoords) {
      try {
        const res = await fetchValhallaRoute(a, b, alleyMode);
        segCoords = res.coordinates;
        segManeuvers = res.maneuvers;
        usedProviders.add('valhalla');
        await db.routeCache.put({
          cacheKey,
          coordinates: res.coordinates,
          distanceM: res.distanceM,
          maneuvers: res.maneuvers,
          provider: 'valhalla',
          createdAt: new Date().toISOString(),
        }).catch(() => {});
      } catch {
        try {
          const res = await fetchOsrmFootRoute(a, b);
          segCoords = res.coordinates;
          segManeuvers = res.maneuvers;
          usedProviders.add('osrm');
          warnings.push('Valhalla tidak merespons, beralih ke OSRM Foot.');
          await db.routeCache.put({
            cacheKey,
            coordinates: res.coordinates,
            distanceM: res.distanceM,
            maneuvers: res.maneuvers,
            provider: 'osrm',
            createdAt: new Date().toISOString(),
          }).catch(() => {});
        } catch {
          usedProviders.add('manual');
          warnings.push('Server rute sedang sibuk/offline. Segmen memakai garis manual sementara.');
          segCoords = [
            [a.lng, a.lat],
            [b.lng, b.lat],
          ];
          segManeuvers = [
            {
              index: allManeuvers.length,
              lat: a.lat,
              lng: a.lng,
              instruction: 'Lurus menuju titik berikutnya (mode offline)',
              distanceM: vincentyDistanceM(a, b),
              type: i === 0 ? 'start' : 'straight',
            },
          ];
        }
      }
    }

    if (allCoords.length === 0) {
      allCoords.push(...segCoords);
    } else {
      allCoords.push(...segCoords.slice(1));
    }

    for (const m of segManeuvers) {
      allManeuvers.push({
        ...m,
        index: allManeuvers.length,
      });
    }
  }

  let routingMode: RoutingMode = 'manual';
  if (usedProviders.size > 1) {
    routingMode = 'hybrid';
  } else if (usedProviders.has('valhalla')) {
    routingMode = 'valhalla';
  } else if (usedProviders.has('osrm')) {
    routingMode = 'osrm';
  }

  const totalDistanceM = calculateCoordinatesDistanceM(allCoords);
  return {
    coordinates: allCoords,
    totalDistanceM,
    maneuvers: allManeuvers,
    routingMode,
    warnings: Array.from(new Set(warnings)),
  };
}
