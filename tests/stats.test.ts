import { describe, expect, it } from 'vitest';
import {
  calculateStreakDays,
  formatStartTime,
  getSessionsForYear,
  getTimeGreeting,
  getYearlySummary,
  summarizeSessions,
} from '../src/lib/stats';
import type { WorkoutSession } from '../src/types/domain';

function makeSession(overrides: Partial<WorkoutSession> & Pick<WorkoutSession, 'id' | 'startedAt'>): WorkoutSession {
  return {
    userId: 'u-1',
    title: overrides.id,
    activityType: 'run',
    endedAt: overrides.startedAt,
    movingDurationS: 1800,
    elapsedDurationS: 1800,
    distanceM: 5000,
    avgPaceSecPerKm: 360,
    caloriesEst: 300,
    splits: [],
    track: [],
    checkpointLogs: [],
    notes: '',
    isManual: false,
    createdAt: overrides.startedAt,
    ...overrides,
  };
}

describe('statistik tahunan otomatis reset', () => {
  const y2025 = makeSession({
    id: 's-2025',
    startedAt: new Date(2025, 11, 31, 23, 30).toISOString(),
    distanceM: 8000,
    movingDurationS: 3000,
    avgPaceSecPerKm: 375,
    elevationGainM: 90,
    caloriesEst: 500,
    avgHeartRateBpm: 150,
  });
  const y2026a = makeSession({
    id: 's-2026-a',
    startedAt: new Date(2026, 0, 1, 0, 15).toISOString(),
    distanceM: 10000,
    movingDurationS: 3600,
    avgPaceSecPerKm: 360,
    elevationGainM: 60,
    caloriesEst: 650,
    avgHeartRateBpm: 160,
    activityType: 'run',
  });
  const y2026b = makeSession({
    id: 's-2026-b',
    startedAt: new Date(2026, 5, 10, 7, 0).toISOString(),
    activityType: 'walk',
    distanceM: 4000,
    movingDurationS: 2400,
    avgPaceSecPerKm: 600,
    elevationGainM: 20,
    caloriesEst: 180,
    avgHeartRateBpm: null,
  });
  const sessions = [y2025, y2026a, y2026b];

  it('memfilter sesi berdasarkan tahun kalender lokal', () => {
    expect(getSessionsForYear(sessions, 2025).map((s) => s.id)).toEqual(['s-2025']);
    expect(getSessionsForYear(sessions, 2026).map((s) => s.id)).toEqual(['s-2026-a', 's-2026-b']);
  });

  it('total tahun berganti otomatis: tahun 2027 kosong tanpa menghapus data', () => {
    const sum2026 = getYearlySummary(sessions, 2026);
    expect(sum2026.totalSessions).toBe(2);
    expect(sum2026.totalDistanceM).toBe(14000);
    expect(sum2026.totalDurationS).toBe(6000);
    expect(sum2026.totalElevationM).toBe(80);
    expect(sum2026.totalCalories).toBe(830);
    expect(sum2026.activeDays).toBe(2);
    // Pace rata-rata tertimbang jarak: 6000 dtk / 14 km
    expect(sum2026.avgPaceSecPerKm).toBeCloseTo(6000 / 14, 5);
    // Pace lari terbaik hanya dari sesi lari >= 1 km
    expect(sum2026.fastestRunPaceSecPerKm).toBe(360);
    expect(sum2026.longestDistanceM).toBe(10000);
    // HR rata-rata tertimbang durasi: hanya sesi yang punya HR
    expect(sum2026.avgHeartRateBpm).toBe(160);

    const sum2027 = getYearlySummary(sessions, 2027);
    expect(sum2027).toMatchObject({
      totalSessions: 0,
      totalDistanceM: 0,
      totalDurationS: 0,
      avgPaceSecPerKm: null,
      totalElevationM: 0,
      totalCalories: 0,
      avgHeartRateBpm: null,
      longestDistanceM: 0,
      fastestRunPaceSecPerKm: null,
      activeDays: 0,
    });
    // Data sesi lama tetap ada
    expect(sessions).toHaveLength(3);
  });

  it('summarizeSessions menangani daftar kosong dan data HR tertimbang', () => {
    expect(summarizeSessions([]).totalSessions).toBe(0);
    expect(summarizeSessions([]).avgPaceSecPerKm).toBeNull();

    const weighted = summarizeSessions([
      makeSession({ id: 'a', startedAt: new Date(2026, 1, 1).toISOString(), movingDurationS: 1000, avgHeartRateBpm: 140 }),
      makeSession({ id: 'b', startedAt: new Date(2026, 1, 2).toISOString(), movingDurationS: 3000, avgHeartRateBpm: 160 }),
    ]);
    // (140*1000 + 160*3000) / 4000 = 155
    expect(weighted.avgHeartRateBpm).toBe(155);
  });

  it('sapaan waktu & format waktu mulai', () => {
    expect(getTimeGreeting(6)).toBe('Selamat pagi');
    expect(getTimeGreeting(12)).toBe('Selamat siang');
    expect(getTimeGreeting(16)).toBe('Selamat sore');
    expect(getTimeGreeting(21)).toBe('Selamat malam');
    expect(getTimeGreeting(2)).toBe('Selamat malam');
    expect(formatStartTime('bukan-tanggal')).toBe('--:--');
    expect(formatStartTime(new Date(2026, 0, 2, 5, 7).toISOString())).toMatch(/05[.:]07/);
  });

  it('menghitung streak memakai tanggal lokal (bukan UTC)', () => {
    const ref = new Date(2026, 11, 27, 10, 0);
    const list = [
      // Pagi hari 00:30 waktu lokal (bisa jadi hari sebelumnya di UTC)
      makeSession({ id: 'd0', startedAt: new Date(2026, 11, 27, 0, 30).toISOString() }),
      makeSession({ id: 'd1', startedAt: new Date(2026, 11, 26, 5, 30).toISOString() }),
      makeSession({ id: 'd2', startedAt: new Date(2026, 11, 25, 22, 0).toISOString() }),
      // Lompat 1 hari (24 Des tidak ada)
      makeSession({ id: 'd4', startedAt: new Date(2026, 11, 23, 7, 0).toISOString() }),
    ];
    expect(calculateStreakDays(list, ref)).toBe(3);
  });

  it('mengecualikan sesi simulasi dari rekor pribadi dan HR rata-rata', () => {
    const real = makeSession({
      id: 'real-1',
      startedAt: new Date(2026, 5, 1, 6, 0).toISOString(),
      distanceM: 5000,
      avgPaceSecPerKm: 400,
      avgHeartRateBpm: 150,
      isSimulated: false,
    });
    const sim = makeSession({
      id: 'sim-1',
      startedAt: new Date(2026, 5, 2, 6, 0).toISOString(),
      distanceM: 12000,
      avgPaceSecPerKm: 240,
      avgHeartRateBpm: 190,
      isSimulated: true,
    });
    const sum = summarizeSessions([real, sim]);
    expect(sum.longestDistanceM).toBe(5000);
    expect(sum.fastestRunPaceSecPerKm).toBe(400);
    expect(sum.avgHeartRateBpm).toBe(150);
  });
});
