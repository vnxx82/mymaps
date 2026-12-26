import { describe, expect, it } from 'vitest';
import {
  calculateCoordinatesDistanceM,
  calculateSplits,
  formatDistance,
  formatDuration,
  formatPace,
  haversineDistanceM,
  vincentyDistanceM,
} from '../src/lib/geo/distance';

describe('distance engine (WGS84 Vincenty)', () => {
  it('returns 0 for identical points', () => {
    const p = { lat: -6.1965, lng: 106.8286 };
    expect(vincentyDistanceM(p, p)).toBe(0);
  });

  it('matches known distance within tight tolerance (~111 km per deg latitude)', () => {
    const a = { lat: 0, lng: 106.8 };
    const b = { lat: 0.01, lng: 106.8 };
    const d = vincentyDistanceM(a, b);
    // 0.01 deg at equator latitude on WGS84 is ~1105.74 m
    expect(d).toBeGreaterThan(1104);
    expect(d).toBeLessThan(1107);
    expect(Math.abs(d - haversineDistanceM(a, b))).toBeLessThan(10);
  });

  it('sums multi-point route distance accurately', () => {
    const coords: [number, number][] = [
      [106.8286, -6.1965],
      [106.8296, -6.1965],
      [106.8296, -6.1975],
    ];
    const total = calculateCoordinatesDistanceM(coords);
    expect(total).toBeGreaterThan(215);
    expect(total).toBeLessThan(230);
  });

  it('calculates 1 km splits including partial remainder', () => {
    const track: [number, number, number, number][] = [
      [106.8, -6.2, 0, 0],
      [106.805, -6.2, 360000, 1000],
      [106.81, -6.2, 740000, 2000],
      [106.812, -6.2, 920000, 2500],
    ];
    const splits = calculateSplits(track, 1000);
    expect(splits).toHaveLength(3);
    expect(splits[0].km).toBe(1);
    expect(Math.round(splits[0].durationS)).toBe(360);
    expect(splits[1].km).toBe(2);
    expect(Math.round(splits[1].durationS)).toBe(380);
    expect(splits[2].distanceM).toBe(500);
  });

  it('formats distance, duration, and pace in Indonesian style', () => {
    expect(formatDistance(842)).toBe('842 m');
    expect(formatDistance(3250)).toBe('3,25 km');
    expect(formatDuration(3665)).toBe('1:01:05');
    expect(formatDuration(375)).toBe('6:15');
    expect(formatPace(395)).toBe('6:35');
    expect(formatPace(null)).toBe('--:--');
  });
});
