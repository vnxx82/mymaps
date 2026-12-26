import { describe, expect, it } from 'vitest';
import { exportRouteToGpx, parseGpx } from '../src/lib/geo/gpx';
import { decodePolyline } from '../src/lib/routing/types';
import type { SavedRoute } from '../src/types/domain';

describe('GPX export/import round-trip & Valhalla polyline decoder', () => {
  it('exports and parses back route coordinates and checkpoints', () => {
    const route: SavedRoute = {
      id: 'r-1',
      userId: 'u-1',
      title: 'Rute Gang Melati',
      description: 'Tes round-trip',
      activityType: 'run',
      routingMode: 'hybrid',
      alleyMode: 'prefer_alleys',
      totalDistanceM: 320,
      waypoints: [],
      coordinates: [
        [106.8286, -6.1965],
        [106.8296, -6.1965],
        [106.8296, -6.1975],
      ],
      maneuvers: [],
      checkpoints: [
        {
          id: 'cp-1',
          seqOrder: 1,
          label: 'Start Gang',
          category: 'start',
          lat: -6.1965,
          lng: 106.8286,
          radiusM: 20,
          notes: 'Posisi aman',
        },
      ],
      isShared: false,
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
    };

    const gpx = exportRouteToGpx(route);
    expect(gpx).toContain('<gpx version="1.1"');
    expect(gpx).toContain('Start Gang');

    const parsed = parseGpx(gpx);
    expect(parsed.title).toBe('Rute Gang Melati');
    expect(parsed.coordinates).toHaveLength(3);
    expect(parsed.checkpoints).toHaveLength(1);
    expect(parsed.checkpoints[0].label).toBe('Start Gang');
    expect(parsed.totalDistanceM).toBeGreaterThan(215);
  });

  it('decodes precision-5 polyline accurately', () => {
    // "_p~iF~ps|U_ulLnnqC_mqNvxq`@" -> [[ -120.2, 38.5 ], [ -120.95, 40.7 ], [ -126.453, 43.252 ]]
    const decoded = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5);
    expect(decoded).toHaveLength(3);
    expect(decoded[0][1]).toBeCloseTo(38.5, 4);
    expect(decoded[0][0]).toBeCloseTo(-120.2, 4);
    expect(decoded[2][1]).toBeCloseTo(43.252, 4);
  });
});
