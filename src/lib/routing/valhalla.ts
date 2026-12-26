import type { AlleyMode, LatLng, RouteManeuver } from '../../types/domain';
import {
  decodePolyline,
  getValhallaPedestrianCosting,
  type RouteSegmentResult,
} from './types';

const DEFAULT_VALHALLA_URL =
  (import.meta.env.VITE_VALHALLA_URL as string | undefined)?.replace(/\/$/, '') ||
  'https://valhalla1.openstreetmap.de';

function mapManeuverType(typeCode: number): RouteManeuver['type'] {
  if (typeCode >= 1 && typeCode <= 3) return 'start';
  if (typeCode >= 4 && typeCode <= 6) return 'arrive';
  if (typeCode === 9 || typeCode === 10) return 'slight_right';
  if (typeCode === 11) return 'right';
  if (typeCode === 12 || typeCode === 13) return 'uturn';
  if (typeCode === 14 || typeCode === 15) return 'left';
  if (typeCode === 16 || typeCode === 17) return 'slight_left';
  return 'straight';
}

function translateInstructionFallback(raw: string, type: RouteManeuver['type'], street?: string): string {
  const target = street ? ` ke ${street}` : '';
  if (type === 'start') return `Mulai berjalan${street ? ` di ${street}` : ''}`;
  if (type === 'arrive') return 'Anda telah tiba di tujuan';
  if (type === 'left') return `Belok kiri${target}`;
  if (type === 'right') return `Belok kanan${target}`;
  if (type === 'slight_left') return `Agak ke kiri${target}`;
  if (type === 'slight_right') return `Agak ke kanan${target}`;
  if (type === 'uturn') return 'Putar balik';
  return raw || `Lurus terus${street ? ` di ${street}` : ''}`;
}

export async function fetchValhallaRoute(
  from: LatLng,
  to: LatLng,
  alleyMode: AlleyMode,
  signal?: AbortSignal
): Promise<RouteSegmentResult> {
  const payload = {
    locations: [
      { lat: from.lat, lon: from.lng, radius: 15 },
      { lat: to.lat, lon: to.lng, radius: 15 },
    ],
    costing: 'pedestrian',
    costing_options: {
      pedestrian: getValhallaPedestrianCosting(alleyMode),
    },
    directions_options: {
      units: 'kilometers',
      language: 'id-ID',
    },
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  if (signal) {
    signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(`${DEFAULT_VALHALLA_URL}/route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Valhalla HTTP ${res.status}`);
    }
    const data = await res.json();
    const leg = data?.trip?.legs?.[0];
    if (!leg?.shape) {
      throw new Error('Respons Valhalla tidak memuat geometri rute.');
    }
    const coordinates = decodePolyline(leg.shape, 6);
    const distanceM = Number(leg.summary?.length ?? 0) * 1000;
    const maneuvers: RouteManeuver[] = (leg.maneuvers || []).map(
      (m: {
        begin_shape_index: number;
        instruction: string;
        length: number;
        street_names?: string[];
        type: number;
      }, idx: number) => {
        const shapePt = coordinates[Math.min(m.begin_shape_index ?? 0, coordinates.length - 1)] || [
          from.lng,
          from.lat,
        ];
        const streetName = m.street_names?.[0];
        const mType = mapManeuverType(m.type);
        const instruction =
          m.instruction && /[a-zA-Z]/.test(m.instruction)
            ? m.instruction
            : translateInstructionFallback('', mType, streetName);
        return {
          index: idx,
          lng: shapePt[0],
          lat: shapePt[1],
          instruction,
          distanceM: Number(m.length ?? 0) * 1000,
          streetName,
          type: mType,
        };
      }
    );

    return {
      coordinates,
      distanceM,
      maneuvers,
      provider: 'valhalla',
    };
  } finally {
    clearTimeout(timeout);
  }
}
