import type { LatLng, RouteManeuver } from '../../types/domain';
import type { RouteSegmentResult } from './types';

const DEFAULT_OSRM_FOOT_URL =
  (import.meta.env.VITE_OSRM_FOOT_URL as string | undefined)?.replace(/\/$/, '') ||
  'https://routing.openstreetmap.de/routed-foot';

function mapOsrmManeuver(modifier?: string, type?: string): RouteManeuver['type'] {
  if (type === 'depart') return 'start';
  if (type === 'arrive') return 'arrive';
  if (!modifier) return 'straight';
  if (modifier.includes('uturn')) return 'uturn';
  if (modifier.includes('slight left')) return 'slight_left';
  if (modifier.includes('slight right')) return 'slight_right';
  if (modifier.includes('left')) return 'left';
  if (modifier.includes('right')) return 'right';
  return 'straight';
}

function buildOsrmInstruction(type: RouteManeuver['type'], name?: string): string {
  const street = name ? ` ke ${name}` : '';
  switch (type) {
    case 'start':
      return `Mulai${name ? ` di ${name}` : ''}`;
    case 'arrive':
      return 'Tiba di tujuan';
    case 'left':
      return `Belok kiri${street}`;
    case 'right':
      return `Belok kanan${street}`;
    case 'slight_left':
      return `Agak ke kiri${street}`;
    case 'slight_right':
      return `Agak ke kanan${street}`;
    case 'uturn':
      return 'Putar balik';
    default:
      return `Lurus terus${name ? ` di ${name}` : ''}`;
  }
}

export async function fetchOsrmFootRoute(
  from: LatLng,
  to: LatLng,
  signal?: AbortSignal
): Promise<RouteSegmentResult> {
  const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
  const url = `${DEFAULT_OSRM_FOOT_URL}/route/v1/walking/${coords}?overview=full&geometries=geojson&steps=true`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  if (signal) {
    signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) {
      throw new Error('OSRM tidak mengembalikan rute.');
    }

    const coordinates = route.geometry.coordinates as [number, number][];
    const steps = route.legs?.[0]?.steps || [];
    const maneuvers: RouteManeuver[] = steps.map(
      (
        s: {
          distance: number;
          name?: string;
          maneuver?: { location: [number, number]; type?: string; modifier?: string };
        },
        idx: number
      ) => {
        const mType = mapOsrmManeuver(s.maneuver?.modifier, s.maneuver?.type);
        const loc = s.maneuver?.location || coordinates[0];
        return {
          index: idx,
          lng: loc[0],
          lat: loc[1],
          instruction: buildOsrmInstruction(mType, s.name),
          distanceM: Number(s.distance ?? 0),
          streetName: s.name || undefined,
          type: mType,
        };
      }
    );

    return {
      coordinates,
      distanceM: Number(route.distance ?? 0),
      maneuvers,
      provider: 'osrm',
    };
  } finally {
    clearTimeout(timeout);
  }
}
