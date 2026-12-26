import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, X, Trash2 } from 'lucide-react';
import { RunnerIcon, StreakIcon } from '../components/ui/SportIcons';
import { FeedCardSkeleton, SummaryCardSkeleton } from '../components/ui/Skeleton';
import { useAuthStore } from '../store/useAuthStore';
import { useDataStore } from '../store/useDataStore';
import {
  formatDistance,
  formatDuration,
  formatPace,
} from '../lib/geo/distance';
import { calculateStreakDays, toLocalDateKey } from '../lib/stats';
import { WORKOUT_TYPE_LABELS } from '../lib/recommendations';
import { ActivityCard } from '../components/progress/ActivityCard';
import { SessionDetailModal } from '../components/progress/SessionDetailModal';
import { RecapShareModal } from '../components/progress/RecapShareModal';
import type { WorkoutSession } from '../types/domain';

const WEEKDAY_INITIALS = ['S', 'S', 'R', 'K', 'J', 'S', 'M'];

export function HomePage() {
  const user = useAuthStore((s) => s.user);
  const { routes, programs, sessions, loading, deleteSession, clearDemoData } = useDataStore();
  const navigate = useNavigate();
  const [selectedSession, setSelectedSession] = useState<WorkoutSession | null>(null);
  const [recapSession, setRecapSession] = useState<WorkoutSession | null>(null);
  const [guideDismissed, setGuideDismissed] = useState(() =>
    typeof localStorage !== 'undefined' ? localStorage.getItem('mymaps_hide_guide') === '1' : false
  );

  const hasDemoData = useMemo(
    () =>
      routes.some((r) => r.id.startsWith('demo-')) ||
      sessions.some((s) => s.id.startsWith('demo-')),
    [routes, sessions]
  );

  const dismissGuide = () => {
    setGuideDismissed(true);
    try {
      localStorage.setItem('mymaps_hide_guide', '1');
    } catch {
      // Abaikan penyimpanan browser yang diblokir
    }
  };

  const activeProgram = programs.find((p) => p.isActive) || programs[0] || null;
  const nextDay = activeProgram?.days.find((d) => !d.completedSessionId) || null;
  const nextDayRoute = nextDay?.linkedRouteId
    ? routes.find((r) => r.id === nextDay.linkedRouteId) || null
    : null;

  const selectedSessionRoute = selectedSession?.routeId
    ? routes.find((r) => r.id === selectedSession.routeId) || null
    : null;

  const streakDays = useMemo(() => calculateStreakDays(sessions), [sessions]);

  // Kalender 7 hari minggu ini (Senin–Minggu)
  const weekCalendar = useMemo(() => {
    const activeKeys = new Set(
      sessions.map((s) => toLocalDateKey(new Date(s.startedAt)))
    );
    const today = new Date();
    const todayKey = toLocalDateKey(today);
    const jsDay = today.getDay(); // 0=Sun .. 6=Sat
    const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diffToMon);

    return WEEKDAY_INITIALS.map((label, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const key = toLocalDateKey(d);
      return {
        label,
        dateNum: d.getDate(),
        key,
        isToday: key === todayKey,
        active: activeKeys.has(key),
      };
    });
  }, [sessions]);

  const weeklyStats = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 86400000;
    const recent = sessions.filter((s) => new Date(s.startedAt).getTime() >= sevenDaysAgo);
    const totalM = recent.reduce((acc, s) => acc + s.distanceM, 0);
    return { count: recent.length, totalM };
  }, [sessions]);

  const targetM = (user?.weeklyTargetKm ?? 15) * 1000;
  const weeklyPct = Math.min(100, Math.round((weeklyStats.totalM / Math.max(1, targetM)) * 100));
  const todayLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="max-w-3xl mx-auto px-4 py-5 pb-8 space-y-4">
      {/* Salam singkat */}
      <div className="space-y-0.5 px-0.5">
        <p className="text-xs text-muted">{todayLabel}</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          Halo, {user?.displayName || 'Pelari'}
        </h1>
      </div>

      {/* 1. Ringkasan Beruntun & Target Mingguan */}
      {loading && sessions.length === 0 ? (
        <SummaryCardSkeleton />
      ) : (
        <section className="surface-card rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold tracking-tight text-ink">
              Beruntun Anda
            </h2>
            <button
              type="button"
              onClick={() => navigate('/you')}
              className="btn-press inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-hairline text-xs font-semibold text-ink hover:bg-subtle cursor-pointer tabular-nums"
            >
              {formatDistance(weeklyStats.totalM)} / {user?.weeklyTargetKm ?? 15} km
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex flex-col items-center justify-center shrink-0 min-w-[58px] pr-3 border-r border-hairline">
              <div className="flex items-center justify-center w-9 h-9 rounded-full bg-accent-soft text-accent">
                <StreakIcon className="w-5 h-5" filled />
              </div>
              <span className="text-xs font-extrabold tabular-nums text-ink mt-1 leading-none">
                {streakDays} hari
              </span>
            </div>

            <div className="flex-1 grid grid-cols-7 gap-1 text-center">
              {weekCalendar.map((day) => (
                <div key={day.key} className="flex flex-col items-center gap-1.5">
                  <span
                    className={`text-[10px] font-semibold ${
                      day.isToday ? 'text-ink' : 'text-muted'
                    }`}
                  >
                    {day.label}
                  </span>
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold tabular-nums transition ${
                      day.active
                        ? 'bg-accent text-white'
                        : day.isToday
                        ? 'border-2 border-accent text-ink'
                        : 'text-muted'
                    }`}
                  >
                    {day.dateNum}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              role="progressbar"
              aria-label="Progres target mingguan"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={weeklyPct}
              className="flex-1 h-1.5 rounded-full bg-subtle overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${weeklyPct}%` }}
              />
            </div>
            <span className="text-[11px] font-bold tabular-nums text-accent-safe shrink-0">
              {weeklyPct}%
            </span>
          </div>
        </section>
      )}

      {/* 2. Panduan cepat 3 langkah (bisa ditutup) */}
      {!guideDismissed && (
        <section className="surface-card rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-ink">Mulai Cepat</h2>
              <p className="text-[11px] text-muted">
                Tiga langkah singkat sebelum mulai lari.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissGuide}
              aria-label="Tutup panduan"
              className="p-1.5 -mr-1 -mt-1 rounded-lg text-muted hover:bg-subtle cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
            {(
              [
                ['/map', '1', 'Ukur Rute', 'Cari lokasi di Peta, lalu ketuk jalur atau garis manual.'],
                ['/map', '2', 'Pasang Checkpoint', 'Tandai Start, Pos Air, dan Finish + radius deteksi.'],
                ['/record', '3', 'Rekam / Simulasi', 'Pakai GPS langsung di HP atau coba simulasi dari PC.'],
              ] as const
            ).map(([to, num, title, desc]) => (
              <button
                key={num}
                type="button"
                onClick={() => navigate(to)}
                className="text-left p-3 rounded-xl hover:bg-subtle transition cursor-pointer flex items-start gap-2.5"
              >
                <span className="w-5 h-5 mt-0.5 rounded-full bg-accent-soft text-accent-safe text-[10px] font-extrabold flex items-center justify-center shrink-0">
                  {num}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-ink">{title}</span>
                  <span className="block text-[11px] text-muted mt-0.5 leading-relaxed">
                    {desc}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 3. Banner Data Contoh */}
      {hasDemoData && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
          <span>Aktivitas berlabel <strong>Contoh</strong> adalah data pratinjau.</span>
          <button
            type="button"
            onClick={() => {
              if (user && confirm('Hapus semua rute & sesi contoh? Data buatanmu sendiri tetap aman.')) {
                clearDemoData(user.id);
              }
            }}
            className="inline-flex items-center gap-1 font-bold underline underline-offset-2 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus Data Contoh
          </button>
        </div>
      )}

      {/* 4. Sesi Program Berikutnya */}
      {activeProgram && nextDay && (
        <section className="rounded-2xl p-4 bg-hero-flat text-white flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wider truncate">
              {activeProgram.title} • Minggu {nextDay.weekNumber}
            </div>
            <h2 className="text-base font-extrabold tracking-tight truncate">{nextDay.title}</h2>
            <p className="text-xs text-slate-300 tabular-nums truncate">
              {WORKOUT_TYPE_LABELS[nextDay.workoutType]} • {formatDistance(nextDay.targetDistanceM)}
              {nextDay.targetPaceSecPerKm ? ` • ${formatPace(nextDay.targetPaceSecPerKm)} /km` : ''}
              {nextDayRoute ? ` • ${nextDayRoute.title}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              navigate('/record', {
                state: {
                  activityType: nextDay.workoutType === 'walk' ? 'walk' : 'run',
                  routeId: nextDay.linkedRouteId || undefined,
                  programLink: {
                    programId: activeProgram.id,
                    programDayId: nextDay.id,
                    title: nextDay.title,
                    targetDistanceM: nextDay.targetDistanceM,
                    targetPaceSecPerKm: nextDay.targetPaceSecPerKm,
                  },
                },
              })
            }
            className="btn-press shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Jalankan
          </button>
        </section>
      )}

      {/* 5. Feed Aktivitas */}
      {loading && sessions.length === 0 ? (
        <div className="space-y-3">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      ) : sessions.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center space-y-2.5">
          <RunnerIcon className="w-9 h-9 mx-auto text-accent" />
          <p className="font-bold text-sm">Belum ada catatan aktivitas</p>
          <p className="text-xs text-muted max-w-xs mx-auto">
            Tekan tab <strong>Rekam</strong> di bawah untuk mulai lari/jalan, atau coba simulasi rute.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between pt-1 px-0.5">
            <h2 className="text-sm font-extrabold text-ink">Aktivitas Terbaru</h2>
            <span className="text-xs text-muted tabular-nums">
              {sessions.length > 10 ? `10 terbaru dari ${sessions.length}` : `${sessions.length} catatan`}
            </span>
          </div>
          {sessions.slice(0, 10).map((s) => (
            <ActivityCard
              key={s.id}
              session={s}
              linkedRoute={routes.find((r) => r.id === s.routeId)}
              onOpen={() => setSelectedSession(s)}
              onRecap={() => setRecapSession(s)}
            />
          ))}
        </div>
      )}

      <SessionDetailModal
        session={selectedSession}
        checkpoints={selectedSessionRoute?.checkpoints}
        onClose={() => setSelectedSession(null)}
        onDelete={(id) => deleteSession(id, Boolean(user?.isLocalDemo))}
      />

      <RecapShareModal
        session={recapSession}
        routeTitle={routes.find((r) => r.id === recapSession?.routeId)?.title}
        checkpoints={routes.find((r) => r.id === recapSession?.routeId)?.checkpoints}
        onClose={() => setRecapSession(null)}
      />
    </div>
  );
}
