import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  Download,
  X,
  Trash2,
  HeartPulse,
  Share2,
} from 'lucide-react';
import {
  CaloriesIcon,
  CheckpointFlagIcon,
  ElevationIcon,
  RunnerIcon,
  StreakIcon,
  TrophyIcon,
  WalkerIcon,
} from '../components/ui/SportIcons';
import { FeedCardSkeleton, SummaryCardSkeleton } from '../components/ui/Skeleton';
import { useAuthStore } from '../store/useAuthStore';
import { useDataStore } from '../store/useDataStore';
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
} from '../lib/geo/distance';
import { calculateStreakDays, toLocalDateKey } from '../lib/stats';
import { downloadTextFile, exportSessionToGpx } from '../lib/geo/gpx';
import { WORKOUT_TYPE_LABELS } from '../lib/recommendations';
import { MiniRouteMap } from '../components/map/MiniRouteMap';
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
    localStorage.setItem('mymaps_hide_guide', '1');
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

  // Kalender 7 hari minggu ini (Senin–Minggu) ala strip "Beruntun Anda" Strava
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

  return (
    <div className="max-w-3xl mx-auto pb-6 space-y-2.5">
      {/* 1. Strip "Beruntun Anda" (ala screenshot Strava) */}
      {loading && sessions.length === 0 ? (
        <div className="px-4 pt-3">
          <SummaryCardSkeleton />
        </div>
      ) : (
        <section className="bg-card border-b border-hairline px-4 py-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-extrabold tracking-tight text-ink">
              Beruntun Anda
            </h1>
            <button
              type="button"
              onClick={() => navigate('/you')}
              className="btn-press inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-hairline text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
            >
              {formatDistance(weeklyStats.totalM)} / {user?.weeklyTargetKm ?? 15} km
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Kolom jumlah streak */}
            <div className="flex flex-col items-center justify-center shrink-0 min-w-[54px] pr-2 border-r border-hairline">
              <div className="relative flex items-center justify-center w-9 h-9 rounded-full bg-accent-soft text-accent">
                <StreakIcon className="w-5 h-5" filled />
              </div>
              <span className="text-xs font-extrabold tabular-nums text-ink mt-1 leading-none">
                {streakDays} hari
              </span>
            </div>

            {/* 7 hari (Senin – Minggu) */}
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

          {/* Progress target mingguan sangat ringkas */}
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
        <section className="mx-3 sm:mx-4 surface-card rounded-2xl p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-ink">Mulai Cepat (3 Langkah)</h2>
              <p className="text-[11px] text-muted">
                Tutup kartu ini kapan saja setelah kamu terbiasa.
              </p>
            </div>
            <button
              onClick={dismissGuide}
              aria-label="Tutup panduan"
              className="p-1 rounded-lg text-muted hover:bg-subtle cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <button
              onClick={() => navigate('/map')}
              className="text-left p-3 rounded-xl bg-subtle border border-hairline hover-border-accent cursor-pointer"
            >
              <div className="font-bold text-ink">1. Ukur Rute Gang</div>
              <p className="text-[11px] text-muted mt-0.5">
                Cari lokasi di <strong>Peta</strong> lalu ketuk jalur atau garis manual.
              </p>
            </button>
            <button
              onClick={() => navigate('/map')}
              className="text-left p-3 rounded-xl bg-subtle border border-hairline hover-border-accent cursor-pointer"
            >
              <div className="font-bold text-ink">2. Pasang Checkpoint</div>
              <p className="text-[11px] text-muted mt-0.5">
                Tandai <em>Start</em>, <em>Pos Air</em>, dan <em>Finish</em> + radius deteksi.
              </p>
            </button>
            <button
              onClick={() => navigate('/record')}
              className="text-left p-3 rounded-xl bg-subtle border border-hairline hover-border-accent cursor-pointer"
            >
              <div className="font-bold text-ink">3. Rekam / Simulasi</div>
              <p className="text-[11px] text-muted mt-0.5">
                Pakai GPS langsung di HP atau coba simulasi dari PC.
              </p>
            </button>
          </div>
        </section>
      )}

      {/* 3. Banner Data Contoh (jujur & bisa dibersihkan 1 klik) */}
      {hasDemoData && (
        <div className="mx-3 sm:mx-4 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
          <span>
            Aktivitas berlabel <strong>Contoh</strong> adalah data awal pratinjau.
          </span>
          <button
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

      {/* 4. Kartu Ringkas Sesi Program Berikutnya */}
      {activeProgram && nextDay && (
        <section className="mx-3 sm:mx-4 rounded-2xl p-4 bg-hero-flat text-white border border-slate-800 flex items-center justify-between gap-3">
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

      {/* 5. Feed Aktivitas Full-Width ala Strava */}
      {loading && sessions.length === 0 ? (
        <div className="px-3 sm:px-4 space-y-3">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      ) : sessions.length === 0 ? (
        <div className="mx-3 sm:mx-4 surface-card rounded-2xl p-8 text-center space-y-2.5">
          <RunnerIcon className="w-9 h-9 mx-auto text-accent" />
          <p className="font-bold text-sm">Belum ada catatan aktivitas</p>
          <p className="text-xs text-muted">
            Tekan tab <strong>Rekam</strong> di bawah untuk mulai lari/jalan atau coba simulasi rute.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sessions.slice(0, 10).map((s) => {
            const linkedRoute = routes.find((r) => r.id === s.routeId);
            const coords: [number, number][] = s.track.map(([lng, lat]) => [lng, lat]);
            return (
              <article
                key={s.id}
                role="button"
                tabIndex={0}
                aria-label={`Buka detail aktivitas ${s.title}`}
                onClick={() => setSelectedSession(s)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedSession(s);
                  }
                }}
                className="bg-card border-y sm:border border-hairline sm:mx-4 sm:rounded-2xl pt-4 pb-2 space-y-3 cursor-pointer hover-border-accent transition"
              >
                {/* Header User + Lokasi/Rute */}
                <div className="px-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-hero-flat dark:bg-slate-200 text-white dark:text-slate-900 flex items-center justify-center font-extrabold text-sm shrink-0">
                      {(user?.displayName || 'M').slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-ink truncate">
                        {user?.displayName || 'Pelari'}
                      </div>
                      <div className="text-[11px] text-muted flex items-center gap-1 flex-wrap">
                        <span>
                          {new Date(s.startedAt).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          {s.activityType === 'run' ? (
                            <RunnerIcon className="w-3.5 h-3.5" filled />
                          ) : (
                            <WalkerIcon className="w-3.5 h-3.5" filled />
                          )}
                          {linkedRoute ? linkedRoute.title : s.activityType === 'run' ? 'Lari' : 'Jalan Kaki'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {s.id.startsWith('demo-') && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                        Contoh
                      </span>
                    )}
                    {s.isSimulated && (
                      <span className="px-1.5 py-0.5 rounded bg-subtle border border-hairline text-muted text-[10px] font-semibold">
                        Simulasi
                      </span>
                    )}
                  </div>
                </div>

                {/* Judul Aktivitas */}
                <div className="px-4 space-y-1">
                  <h3 className="text-lg font-extrabold tracking-tight text-ink leading-snug">
                    {s.title}
                  </h3>
                  {s.notes && (
                    <p className="text-xs text-muted line-clamp-2 leading-relaxed">{s.notes}</p>
                  )}
                </div>

                {/* 3 Metrik Utama Sejajar (clean Strava style) */}
                <div className="px-4 grid grid-cols-3 gap-3 tabular-nums">
                  <div>
                    <div className="text-[11px] text-muted">Jarak</div>
                    <div className="text-xl font-extrabold text-ink leading-tight">
                      {formatDistance(s.distanceM)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted">Pace</div>
                    <div className="text-xl font-extrabold text-ink leading-tight">
                      {formatPace(s.avgPaceSecPerKm)}
                      <span className="text-[11px] font-medium text-muted"> /km</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted">Waktu</div>
                    <div className="text-xl font-extrabold text-ink leading-tight">
                      {formatDuration(s.movingDurationS)}
                    </div>
                  </div>
                </div>

                {/* Strip pencapaian / checkpoint ala kartu medali Strava */}
                {s.checkpointLogs.length > 0 && (
                  <div className="mx-4 px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline flex items-center gap-2.5 text-xs">
                    <span className="w-7 h-7 rounded-full bg-accent-soft text-accent flex items-center justify-center shrink-0">
                      <CheckpointFlagIcon className="w-4 h-4" filled />
                    </span>
                    <span className="font-bold text-ink">
                      {s.checkpointLogs.length} Checkpoint terlewati!
                    </span>
                  </div>
                )}

                {/* Peta jalan asli full-bleed ala referensi Strava (1002589158–159) */}
                {coords.length >= 2 && (
                  <MiniRouteMap
                    coordinates={coords}
                    checkpoints={linkedRoute?.checkpoints}
                    badgeText={
                      linkedRoute
                        ? `${linkedRoute.title}${linkedRoute.checkpoints.length > 0 ? ` • ${linkedRoute.checkpoints.length} CP` : ''}`
                        : s.checkpointLogs.length > 0
                        ? `${s.checkpointLogs.length} Checkpoint`
                        : 'Rute GPS'
                    }
                    className="h-52 sm:h-56 w-full rounded-none sm:mx-4 sm:w-[calc(100%-2rem)] sm:rounded-xl border-y sm:border border-hairline"
                  />
                )}

                {/* Baris metrik sekunder */}
                <div className="px-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <CaloriesIcon className="w-3.5 h-3.5" />
                    {s.caloriesEst} kkal
                  </span>
                  {s.elevationGainM != null && s.elevationGainM > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <ElevationIcon className="w-3.5 h-3.5" />
                      {formatElevation(s.elevationGainM)}
                    </span>
                  )}
                  {s.avgHeartRateBpm != null && (
                    <span className="inline-flex items-center gap-1">
                      <HeartPulse className="w-3.5 h-3.5" />
                      {s.avgHeartRateBpm} bpm
                    </span>
                  )}
                  {s.rpeRating ? (
                    <span className="inline-flex items-center gap-1">
                      <TrophyIcon className="w-3.5 h-3.5" />
                      Usaha {s.rpeRating}/5
                    </span>
                  ) : null}
                </div>

                {/* Baris aksi 3 kolom ala Strava */}
                <div className="px-2 pt-2 border-t border-hairline grid grid-cols-3 text-xs font-semibold text-muted">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSession(s);
                    }}
                    className="py-2 rounded-xl inline-flex items-center justify-center gap-1.5 hover:bg-subtle hover:text-ink transition cursor-pointer"
                  >
                    Detail
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRecapSession(s);
                    }}
                    className="py-2 rounded-xl inline-flex items-center justify-center gap-1.5 hover:bg-subtle hover:text-accent-safe transition cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Rekap
                  </button>
                  {coords.length >= 2 ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadTextFile(
                          `${s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.gpx`,
                          exportSessionToGpx(s),
                          'application/gpx+xml'
                        );
                      }}
                      className="py-2 rounded-xl inline-flex items-center justify-center gap-1.5 hover:bg-subtle hover:text-accent-safe transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      GPX
                    </button>
                  ) : (
                    <span className="py-2 text-center text-[11px] opacity-60">Manual</span>
                  )}
                </div>
              </article>
            );
          })}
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
