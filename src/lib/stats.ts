import type { WorkoutSession } from '../types/domain';

export interface SessionSummary {
  totalSessions: number;
  totalDistanceM: number;
  totalDurationS: number;
  avgPaceSecPerKm: number | null;
  totalElevationM: number;
  totalCalories: number;
  avgHeartRateBpm: number | null;
  longestDistanceM: number;
  fastestRunPaceSecPerKm: number | null;
  activeDays: number;
}

/** Filter sesi berdasarkan tahun kalender lokal (bukan tahun UTC). */
export function getSessionsForYear(sessions: WorkoutSession[], year: number): WorkoutSession[] {
  return sessions.filter((session) => {
    const date = new Date(session.startedAt);
    return !Number.isNaN(date.getTime()) && date.getFullYear() === year;
  });
}

export function summarizeSessions(sessions: WorkoutSession[]): SessionSummary {
  let totalDistanceM = 0;
  let totalDurationS = 0;
  let totalElevationM = 0;
  let totalCalories = 0;
  let longestDistanceM = 0;
  let fastestRunPaceSecPerKm: number | null = null;
  let hrWeightedSum = 0;
  let hrWeightS = 0;
  const activeDayKeys = new Set<string>();

  for (const s of sessions) {
    totalDistanceM += s.distanceM;
    totalDurationS += s.movingDurationS;
    totalElevationM += s.elevationGainM ?? 0;
    totalCalories += s.caloriesEst;
    if (!s.isSimulated) {
      longestDistanceM = Math.max(longestDistanceM, s.distanceM);

      if (s.activityType === 'run' && s.distanceM >= 1000 && s.avgPaceSecPerKm) {
        if (fastestRunPaceSecPerKm === null || s.avgPaceSecPerKm < fastestRunPaceSecPerKm) {
          fastestRunPaceSecPerKm = s.avgPaceSecPerKm;
        }
      }

      if (s.avgHeartRateBpm && s.movingDurationS > 0) {
        hrWeightedSum += s.avgHeartRateBpm * s.movingDurationS;
        hrWeightS += s.movingDurationS;
      }
    }

    const d = new Date(s.startedAt);
    if (!Number.isNaN(d.getTime())) {
      activeDayKeys.add(toLocalDateKey(d));
    }
  }

  return {
    totalSessions: sessions.length,
    totalDistanceM,
    totalDurationS,
    avgPaceSecPerKm: totalDistanceM > 0 ? totalDurationS / (totalDistanceM / 1000) : null,
    totalElevationM,
    totalCalories,
    avgHeartRateBpm: hrWeightS > 0 ? Math.round(hrWeightedSum / hrWeightS) : null,
    longestDistanceM,
    fastestRunPaceSecPerKm,
    activeDays: activeDayKeys.size,
  };
}

/**
 * Akumulasi tahunan berjalan. Karena selalu memfilter tahun kalender saat ini,
 * statistik otomatis kembali nol pada 1 Januari tahun berikutnya.
 */
export function getYearlySummary(sessions: WorkoutSession[], year: number): SessionSummary {
  return summarizeSessions(getSessionsForYear(sessions, year));
}

/** Kunci tanggal kalender lokal YYYY-MM-DD (menghindari pergeseran tanggal UTC). */
export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Hitung streak hari beruntun berdasarkan tanggal kalender lokal. */
export function calculateStreakDays(
  sessions: WorkoutSession[],
  referenceDate: Date = new Date()
): number {
  const daySet = new Set<string>();
  for (const s of sessions) {
    const dt = new Date(s.startedAt);
    if (!Number.isNaN(dt.getTime())) {
      daySet.add(toLocalDateKey(dt));
    }
  }
  let streak = 0;
  const cursor = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  for (let i = 0; i < 365; i++) {
    const key = toLocalDateKey(cursor);
    if (daySet.has(key)) {
      streak++;
    } else if (i > 0) {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getTimeGreeting(hour: number): string {
  if (hour >= 4 && hour < 11) return 'Selamat pagi';
  if (hour >= 11 && hour < 15) return 'Selamat siang';
  if (hour >= 15 && hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function formatStartTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function formatStartDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
