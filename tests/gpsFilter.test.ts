import { describe, expect, it } from 'vitest';
import { filterGpsPoint } from '../src/lib/geo/gpsFilter';

describe('gpsFilter', () => {
  it('rejects low accuracy fixes above threshold', () => {
    const res = filterGpsPoint(null, {
      lat: -6.1965,
      lng: 106.8286,
      accuracy: 45,
      timestamp: 1000,
    });
    expect(res.accepted).toBe(false);
    expect(res.reason).toBe('low_accuracy');
  });

  it('accepts valid initial point', () => {
    const res = filterGpsPoint(null, {
      lat: -6.1965,
      lng: 106.8286,
      accuracy: 8,
      timestamp: 1000,
    });
    expect(res.accepted).toBe(true);
    expect(res.point?.cumulativeDistanceM).toBe(0);
  });

  it('rejects impossible speed spikes in narrow alleys', () => {
    const first = filterGpsPoint(null, {
      lat: -6.1965,
      lng: 106.8286,
      accuracy: 8,
      timestamp: 1000,
    }).point!;

    const spike = filterGpsPoint(first, {
      lat: -6.1995, // ~330m jump in 1 second!
      lng: 106.8286,
      accuracy: 10,
      timestamp: 2000,
    });
    expect(spike.accepted).toBe(false);
    expect(spike.reason).toBe('speed_spike');
  });

  it('filters stationary drift below minMoveM', () => {
    const first = filterGpsPoint(null, {
      lat: -6.1965,
      lng: 106.8286,
      accuracy: 6,
      timestamp: 1000,
    }).point!;

    const drift = filterGpsPoint(first, {
      lat: -6.196505, // ~0.55 m
      lng: 106.8286,
      accuracy: 6,
      timestamp: 5000,
    });
    expect(drift.accepted).toBe(false);
    expect(drift.reason).toBe('stationary_noise');
  });

  it('accepts realistic movement and applies smoothing', () => {
    const first = filterGpsPoint(null, {
      lat: -6.1965,
      lng: 106.8286,
      accuracy: 8,
      timestamp: 1000,
    }).point!;

    const next = filterGpsPoint(first, {
      lat: -6.19665, // ~16.6 m
      lng: 106.8286,
      accuracy: 8,
      timestamp: 6000,
    });
    expect(next.accepted).toBe(true);
    expect(next.deltaM).toBeGreaterThan(8);
    expect(next.point!.cumulativeDistanceM).toBeCloseTo(next.deltaM, 4);
  });
});
