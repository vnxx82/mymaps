import type { AlleyMode, LatLng, RouteManeuver } from '../../types/domain';

export interface RouteSegmentResult {
  coordinates: [number, number][]; // [lng, lat]
  distanceM: number;
  maneuvers: RouteManeuver[];
  provider: 'valhalla' | 'osrm';
}

/**
 * Decode Google / Valhalla encoded polyline (precision 6 untuk Valhalla).
 * Mengembalikan array koordinat [lng, lat].
 */
export function decodePolyline(encoded: string, precision = 6): [number, number][] {
  const factor = Math.pow(10, precision);
  const coords: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    coords.push([lng / factor, lat / factor]);
  }
  return coords;
}

export function getValhallaPedestrianCosting(alleyMode: AlleyMode) {
  switch (alleyMode) {
    case 'prefer_alleys':
      return {
        walking_speed: 6.5,
        alley_factor: 0.7, // Memprioritaskan gang sempit / jalan kecil
        walkway_factor: 0.7, // Memprioritaskan jalan setapak / trotoar
        sidewalk_factor: 0.85,
        driveway_factor: 1.3,
        use_living_streets: 1.0,
        use_tracks: 0.8,
        use_hills: 0.5,
      };
    case 'avoid_alleys':
      return {
        walking_speed: 6.5,
        alley_factor: 4.0,
        walkway_factor: 0.9,
        sidewalk_factor: 0.8,
        driveway_factor: 2.5,
        use_living_streets: 0.5,
        use_tracks: 0.2,
        use_hills: 0.5,
      };
    case 'balanced':
    default:
      return {
        walking_speed: 6.5,
        alley_factor: 1.0, // Netral terhadap gang sempit (default Valhalla 2.0)
        walkway_factor: 0.8,
        sidewalk_factor: 0.9,
        driveway_factor: 1.6,
        use_living_streets: 0.9,
        use_tracks: 0.5,
        use_hills: 0.5,
      };
  }
}

function mapValhallaManeuverType(typeCode: number): RouteManeuver['type'] {
  if (typeCode >= 1 && typeCode <= 3) return 'start';
  if (typeCode >= 4 && typeCode <= 6) return 'arrive';
  if (typeCode === 9 || typeCode === 10) return 'slight_right';
  if (typeCode === 11 || typeCode === 12) return 'right';
  if (typeCode === 13 || typeCode === 14) return 'uturn';
  if (typeCode === 15 || typeCode === 16) return 'left';
  if (typeCode === 17) return 'slight_left';
  return 'straight';
}
