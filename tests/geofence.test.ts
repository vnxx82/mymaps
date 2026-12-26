import { describe, expect, it } from 'vitest';
import {
  checkCheckpointArrival,
  computeOffRouteStatus,
  findNextManeuver,
} from '../src/lib/geo/geofence';
import type { Checkpoint, RouteManeuver } from '../src/types/domain';

describe('geofence & navigation helpers', () => {
  const cp: Checkpoint = {
    id: 'cp-1',
    seqOrder: 1,
    label: 'Pos Gang',
    category: 'checkpoint',
    lat: -6.1965,
    lng: 106.8286,
    radiusM: 20,
    notes: '',
  };

  it('detects arrival inside radius and rejects outside', () => {
    expect(checkCheckpointArrival({ lat: -6.19655, lng: 106.8286 }, cp).arrived).toBe(true);
    expect(checkCheckpointArrival({ lat: -6.1972, lng: 106.8286 }, cp).arrived).toBe(false);
  });

  it('detects off-route status accurately', () => {
    const route: [number, number][] = [
      [106.828, -6.1965],
      [106.831, -6.1965],
    ];
    const onRoute = computeOffRouteStatus({ lat: -6.19655, lng: 106.8295 }, route, 35);
    expect(onRoute.isOffRoute).toBe(false);

    const offRoute = computeOffRouteStatus({ lat: -6.1975, lng: 106.8295 }, route, 35);
    expect(offRoute.isOffRoute).toBe(true);
    expect(offRoute.distanceM).toBeGreaterThan(100);
  });

  it('advances maneuver hint when passing close to a turn', () => {
    const maneuvers: RouteManeuver[] = [
      { index: 0, lat: -6.1965, lng: 106.8286, instruction: 'Start', distanceM: 0, type: 'start' },
      { index: 1, lat: -6.1975, lng: 106.8286, instruction: 'Belok kanan', distanceM: 110, type: 'right' },
    ];
    const next = findNextManeuver({ lat: -6.1965, lng: 106.8286 }, maneuvers, 0);
    expect(next.index).toBe(1);
    expect(next.maneuver?.instruction).toBe('Belok kanan');
  });
});
