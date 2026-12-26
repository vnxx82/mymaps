import type { RouteManeuver } from '../types/domain';

export const MANEUVER_APPROACH_DISTANCE_M = 150;
export const MANEUVER_IMMEDIATE_DISTANCE_M = 35;

export type ManeuverCueStage = 'approach' | 'now';

export interface ManeuverCue {
  maneuverIndex: number;
  stage: ManeuverCueStage;
  text: string;
}

/** Jarak yang enak diucapkan oleh TTS, mis. "80 meter" atau "1 kilometer". */
export function formatSpokenDistance(distanceM: number): string {
  if (!Number.isFinite(distanceM) || distanceM <= 0) return 'beberapa meter';
  const rounded =
    distanceM >= 1000
      ? Math.round(distanceM / 100) * 100
      : distanceM >= 100
      ? Math.round(distanceM / 50) * 50
      : Math.max(10, Math.round(distanceM / 10) * 10);

  if (rounded >= 1000) {
    const km = Math.round((rounded / 1000) * 10) / 10;
    return `${String(km).replace('.', ',')} kilometer`;
  }
  return `${rounded} meter`;
}

function turnAction(type: RouteManeuver['type']): string | null {
  switch (type) {
    case 'left':
      return 'belok kiri';
    case 'right':
      return 'belok kanan';
    case 'slight_left':
      return 'agak ke kiri';
    case 'slight_right':
      return 'agak ke kanan';
    case 'uturn':
      return 'putar balik';
    case 'straight':
      return 'lurus terus';
    default:
      return null;
  }
}

/**
 * Kalimat suara arah Bahasa Indonesia.
 * Contoh: "Sejauh 80 meter, belok kanan ke Jalan Melati."
 */
export function buildManeuverAnnouncement(
  maneuver: RouteManeuver,
  distanceM: number,
  immediate = false
): string | null {
  if (maneuver.type === 'start') return null;
  const street = maneuver.streetName?.trim();
  const action = turnAction(maneuver.type);

  if (maneuver.type === 'arrive') {
    if (immediate) return 'Kamu telah tiba di tujuan.';
    return `Sejauh ${formatSpokenDistance(distanceM)} lagi, kamu akan tiba di tujuan.`;
  }

  if (!action) return null;
  const destination = street && maneuver.type !== 'straight' && maneuver.type !== 'uturn'
    ? ` ke ${street}`
    : '';

  if (immediate) {
    return `Sekarang, ${action}${destination}.`;
  }
  return `Sejauh ${formatSpokenDistance(distanceM)}, ${action}${destination}.`;
}

/**
 * Menentukan apakah rute perlu diumumkan saat mendekati maneuver (<= 150 m)
 * dan tepat sebelum maneuver (<= 35 m). Setiap tahap hanya diumumkan sekali per maneuver.
 */
export function nextManeuverCue(params: {
  maneuver: RouteManeuver | null;
  distanceM: number;
  maneuverIndex: number;
  lastAnnouncedIndex: number;
  lastAnnouncedStage: ManeuverCueStage | null;
}): ManeuverCue | null {
  const { maneuver, distanceM, maneuverIndex } = params;
  if (!maneuver || maneuver.type === 'start') return null;
  if (!Number.isFinite(distanceM) || distanceM < 0) return null;

  const sameManeuver = params.lastAnnouncedIndex === maneuverIndex;
  const lastStage = sameManeuver ? params.lastAnnouncedStage : null;

  if (distanceM <= MANEUVER_IMMEDIATE_DISTANCE_M) {
    if (lastStage === 'now') return null;
    const text = buildManeuverAnnouncement(maneuver, distanceM, true);
    return text ? { maneuverIndex, stage: 'now', text } : null;
  }

  if (distanceM <= MANEUVER_APPROACH_DISTANCE_M) {
    if (lastStage === 'approach' || lastStage === 'now') return null;
    const text = buildManeuverAnnouncement(maneuver, distanceM, false);
    return text ? { maneuverIndex, stage: 'approach', text } : null;
  }

  return null;
}
