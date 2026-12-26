import { describe, expect, it } from 'vitest';
import {
  buildCumulativeDistances,
  defaultPaceForActivity,
  estimateRouteCheckpoints,
} from '../src/lib/geo/routeInsights';
import type { Checkpoint } from '../src/types/domain';

// Rute lurus khayalan di sekitar Jakarta dengan panjang total tertentu
const ROUTE: [number, number][] = [
  [106.8286, -6.1965],
  [106.8296, -6.1965],
  [106.8296, -6.1975],
];

function makeCp(
  overrides: Partial<Checkpoint> & Pick<Checkpoint, 'id' | 'seqOrder' | 'category' | 'lng' | 'lat'>
): Checkpoint {
  return {
    label: overrides.id,
    radiusM: 20,
    notes: '',
    ...overrides,
  };
}

describe('estimasi checkpoint dari geometri rute', () => {
  it('menghitung jarak kumulatif bertambah monoton', () => {
    const cumulative = buildCumulativeDistances(ROUTE);
    expect(cumulative).toHaveLength(3);
    expect(cumulative[0]).toBe(0);
    expect(cumulative[1]).toBeGreaterThan(100);
    expect(cumulative[2]).toBeGreaterThan(cumulative[1]);
  });

  it('mengestimasi jarak dan waktu tempuh tiap checkpoint sesuai urutan', () => {
    const start = makeCp({
      id: 'start',
      seqOrder: 1,
      category: 'start',
      lng: ROUTE[0][0],
      lat: ROUTE[0][1],
    });
    const mid = makeCp({
      id: 'mid',
      seqOrder: 2,
      category: 'checkpoint',
      lng: ROUTE[1][0],
      lat: ROUTE[1][1],
    });
    // Finish pada rute loop diletakkan berimpit dengan start
    const finish = makeCp({
      id: 'finish',
      seqOrder: 3,
      category: 'finish',
      lng: ROUTE[0][0],
      lat: ROUTE[0][1],
    });

    const pace = 300; // 5:00 /km
    const est = estimateRouteCheckpoints(ROUTE, [finish, mid, start], pace);

    expect(est.paceSecPerKm).toBe(pace);
    expect(est.totalDistanceM).toBeGreaterThan(200);
    expect(est.checkpoints.map((c) => c.checkpoint.id)).toEqual(['start', 'mid', 'finish']);

    const [s, m, f] = est.checkpoints;
    expect(s.distanceFromStartM).toBe(0);
    expect(s.estimatedArrivalS).toBe(0);

    expect(m.distanceFromStartM).toBeGreaterThan(80);
    expect(m.distanceFromStartM).toBeLessThan(140);
    expect(m.estimatedArrivalS).toBeCloseTo((m.distanceFromStartM / 1000) * pace, 5);
    expect(m.segmentDistanceM).toBeCloseTo(m.distanceFromStartM, 5);

    // Finish loop dihitung di ujung rute, bukan di start
    expect(f.distanceFromStartM).toBeCloseTo(est.totalDistanceM, 5);
    expect(f.estimatedSegmentS).toBeCloseTo(
      ((est.totalDistanceM - m.distanceFromStartM) / 1000) * pace,
      5
    );
    expect(f.estimatedArrivalS).toBeCloseTo((est.totalDistanceM / 1000) * pace, 5);
    expect(est.totalEstimatedDurationS).toBeCloseTo((est.totalDistanceM / 1000) * pace, 5);
  });

  it('memakai pace default aman saat pace tidak valid dan menangani rute kosong', () => {
    expect(defaultPaceForActivity('run')).toBe(400);
    expect(defaultPaceForActivity('walk')).toBe(650);

    const cp = makeCp({
      id: 'cp',
      seqOrder: 1,
      category: 'checkpoint',
      lng: ROUTE[1][0],
      lat: ROUTE[1][1],
    });
    const est = estimateRouteCheckpoints(ROUTE, [cp], -50);
    expect(est.paceSecPerKm).toBe(400);
    expect(est.checkpoints).toHaveLength(1);

    const empty = estimateRouteCheckpoints([[106.8286, -6.1965]], [cp], 360);
    expect(empty.totalDistanceM).toBe(0);
    expect(empty.checkpoints).toEqual([]);
  });
});
