import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Download,
  Trash2,
  HeartPulse,
  Clock,
  Play,
  Pause,
  Share2,
} from 'lucide-react';
import { RecapShareModal } from './RecapShareModal';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import type { Checkpoint, RecapTemplateId, WorkoutSession } from '../../types/domain';
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
} from '../../lib/geo/distance';
import {
  RECAP_TEMPLATES,
  getRecapTemplate,
  loadRecapTemplatePreference,
  saveRecapTemplatePreference,
  type RecapMetricKey,
} from '../../lib/recap';
import { RPE_SCALE_LABELS, formatPaceTickFromMin } from '../../lib/labels';
import { downloadTextFile, exportSessionToGpx } from '../../lib/geo/gpx';
import { useAuthStore } from '../../store/useAuthStore';
import { MapSkeleton } from '../ui/Skeleton';
import {
  CaloriesIcon,
  CheckpointFlagIcon,
  DistanceIcon,
  ElevationIcon,
  PaceIcon,
  RunnerIcon,
  StopwatchIcon,
  WalkerIcon,
} from '../ui/SportIcons';

// Lazy load MapCanvas agar maplibre-gl tidak ikut membebani initial bundle
const MapCanvas = lazy(() =>
  import('../map/MapCanvas').then((m) => ({ default: m.MapCanvas }))
);

interface SessionDetailModalProps {
  session: WorkoutSession | null;
  /** Checkpoint rute terkait (dari menu Peta) agar peta replay menampilkan posisi checkpoint. */
  checkpoints?: Checkpoint[];
  onClose: () => void;
  onDelete?: (id: string) => void;
}

const FEELING_LABELS: Record<string, string> = {
  great: 'Luar biasa',
  good: 'Bagus',
  ok: 'Cukup',
  tired: 'Lelah',
};

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const REPLAY_TICK_MS = 120;
const REPLAY_TARGET_STEPS = 80;

export function SessionDetailModal({
  session,
  checkpoints,
  onClose,
  onDelete,
}: SessionDetailModalProps) {
  const isDark = useAuthStore((s) => s.user?.theme === 'dark');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isOpen = Boolean(session);

  // Template rekap terpilih (disimpan di localStorage agar bertahan antar sesi)
  const [templateId, setTemplateId] = useState<RecapTemplateId>(() =>
    loadRecapTemplatePreference()
  );
  const [shareOpen, setShareOpen] = useState(false);
  const shareOpenRef = useRef(shareOpen);
  shareOpenRef.current = shareOpen;
  const template = getRecapTemplate(templateId);
  const handleSelectTemplate = (id: RecapTemplateId) => {
    setTemplateId(id);
    saveRecapTemplatePreference(id);
  };

  // Replay peta
  const [replayIndex, setReplayIndex] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);
  const track = session?.track ?? [];
  const lastTrackIndex = Math.max(0, track.length - 1);
  const safeIndex = Math.min(replayIndex, lastTrackIndex);

  // Reset replay setiap kali sesi yang dibuka berganti
  useEffect(() => {
    setReplayIndex(0);
    setReplaying(false);
    setShareOpen(false);
    setFitTrigger((n) => n + 1);
  }, [session?.id]);

  // Timer replay: maju bertahap hingga titik terakhir
  useEffect(() => {
    if (!replaying || lastTrackIndex < 1) return;
    const step = Math.max(1, Math.ceil((lastTrackIndex + 1) / REPLAY_TARGET_STEPS));
    const timer = window.setInterval(() => {
      setReplayIndex((prev) => Math.min(lastTrackIndex, prev + step));
    }, REPLAY_TICK_MS);
    return () => window.clearInterval(timer);
  }, [replaying, lastTrackIndex]);

  // Berhenti otomatis saat mencapai akhir track
  useEffect(() => {
    if (replaying && safeIndex >= lastTrackIndex) {
      setReplaying(false);
    }
  }, [replaying, safeIndex, lastTrackIndex]);

  // Jangan lanjut memutar bila sesi ditutup
  useEffect(() => {
    if (!isOpen) setReplaying(false);
  }, [isOpen]);

  const toggleReplay = () => {
    if (lastTrackIndex < 1) return;
    if (replaying) {
      setReplaying(false);
      return;
    }
    if (safeIndex >= lastTrackIndex) setReplayIndex(0);
    setReplaying(true);
  };

  const fullTrackCoords: [number, number][] = useMemo(
    () => track.map(([lng, lat]) => [lng, lat] as [number, number]),
    [track]
  );
  const replayCoords: [number, number][] = useMemo(
    () => fullTrackCoords.slice(0, safeIndex + 1),
    [fullTrackCoords, safeIndex]
  );
  const currentTrackPoint = track.length > 0 ? track[safeIndex] : null;
  const replayCurrentPosition = currentTrackPoint
    ? { lat: currentTrackPoint[1], lng: currentTrackPoint[0] }
    : null;
  const replayElapsedS =
    track.length > 0 && currentTrackPoint
      ? Math.max(0, (currentTrackPoint[2] - track[0][2]) / 1000)
      : 0;
  const replayDistanceM = currentTrackPoint ? currentTrackPoint[3] : 0;

  // Definisi seluruh metrik rekap
  const metricDefs = useMemo<Record<RecapMetricKey, { label: string; icon: React.ReactNode; value: string; hint?: string }>>(() => {
    if (!session) {
      return {
        distance: { label: 'Jarak', icon: null, value: '--' },
        duration: { label: 'Waktu Tempuh', icon: null, value: '--' },
        pace: { label: 'Pace', icon: null, value: '--' },
        elevation: { label: 'Elevasi', icon: null, value: '--' },
        startTime: { label: 'Waktu Mulai', icon: null, value: '--' },
        heartRate: { label: 'Heart Rate', icon: null, value: '--' },
      };
    }
    const startDate = new Date(session.startedAt);
    const startDateLabel = Number.isNaN(startDate.getTime())
      ? undefined
      : startDate.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
    const startTimeLabel = Number.isNaN(startDate.getTime())
      ? '--:--'
      : startDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    return {
      distance: {
        label: 'Jarak',
        icon: <DistanceIcon className="w-4 h-4 text-accent" />,
        value: formatDistance(session.distanceM),
      },
      duration: {
        label: 'Waktu Tempuh',
        icon: <StopwatchIcon className="w-4 h-4 text-accent" />,
        value: formatDuration(session.movingDurationS),
      },
      pace: {
        label: 'Pace',
        icon: <PaceIcon className="w-4 h-4 text-accent" />,
        value: `${formatPace(session.avgPaceSecPerKm)} /km`,
      },
      elevation: {
        label: 'Elevasi',
        icon: <ElevationIcon className="w-4 h-4 text-accent" />,
        value: formatElevation(session.elevationGainM),
        hint: session.elevationGainM != null ? 'total kenaikan' : 'tidak tercatat',
      },
      startTime: {
        label: 'Waktu Mulai',
        icon: <Clock className="w-4 h-4 text-accent" />,
        value: startTimeLabel,
        hint: startDateLabel,
      },
      heartRate: {
        label: 'Heart Rate',
        icon: <HeartPulse className="w-4 h-4 text-accent" />,
        value: session.avgHeartRateBpm ? `${session.avgHeartRateBpm} bpm` : '--',
        hint: session.avgHeartRateBpm
          ? session.maxHeartRateBpm
            ? `rata-rata • maks ${session.maxHeartRateBpm} bpm`
            : 'rata-rata'
          : 'tidak tercatat',
      },
    };
  }, [session]);

  // Aksesibilitas dialog: fokus awal, Esc untuk menutup, focus trap, kunci scroll latar
  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      // Saat galeri rekap terbuka di atas modal ini, serahkan fokus & Esc ke galeri.
      if (shareOpenRef.current) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) {
        e.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 40);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  const metricKeys = template.metrics;
  const metricGridClass =
    metricKeys.length === 1
      ? 'grid-cols-1'
      : metricKeys.length === 2
      ? 'grid-cols-2'
      : metricKeys.length === 3
      ? 'grid-cols-3'
      : 'grid-cols-2 sm:grid-cols-3';
  const largeMetrics = metricKeys.length > 0 && metricKeys.length <= 3;
  const showExtras = template.id === 'complete';

  return (
    <>
      <AnimatePresence>
      {session && (
        <motion.div
          key="session-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
        >
          <motion.div
            ref={dialogRef}
            key={session.id}
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-detail-title"
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl bg-card border border-hairline shadow-2xl focus:outline-none"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-card/95 backdrop-blur-sm border-b border-hairline">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-safe uppercase tracking-wide">
                  <span className="inline-flex w-5 h-5 items-center justify-center rounded-full bg-accent-soft">
                    {session.activityType === 'run' ? (
                      <RunnerIcon className="w-3 h-3" filled />
                    ) : (
                      <WalkerIcon className="w-3 h-3" filled />
                    )}
                  </span>
                  {session.activityType === 'run' ? 'Lari' : 'Jalan Kaki'}
                  {session.isManual ? ' • Manual' : ''}
                </p>
                <h2 id="session-detail-title" className="text-lg font-bold text-ink truncate">
                  {session.title}
                </h2>
                <p className="text-xs text-muted">
                  {new Date(session.startedAt).toLocaleString('id-ID', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
              <button
                ref={closeButtonRef}
                onClick={onClose}
                className="btn-press w-10 h-10 shrink-0 rounded-full flex items-center justify-center hover:bg-subtle cursor-pointer"
                aria-label="Tutup detail aktivitas"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Pemilih Template Rekap */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <h3 id="recap-template-label" className="text-xs font-bold text-ink">
                    Tampilan Detail
                  </h3>
                  <span className="text-[11px] text-muted">{template.description}</span>
                </div>
                <div
                  role="group"
                  aria-labelledby="recap-template-label"
                  className="flex flex-wrap gap-1.5"
                >
                  {RECAP_TEMPLATES.map((t) => {
                    const active = t.id === templateId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectTemplate(t.id)}
                        className={`btn-press px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                          active
                            ? 'bg-accent text-white border-accent'
                            : 'bg-subtle border-hairline text-muted hover:text-ink'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Peta Replay (hanya untuk template yang memuat peta) */}
              {template.hasMap &&
                (session.track.length >= 2 ? (
                  <div className="rounded-2xl overflow-hidden border border-hairline bg-subtle">
                    <div className="h-56 sm:h-64 relative">
                      <Suspense fallback={<MapSkeleton />}>
                        <MapCanvas
                          center={[session.track[0][0], session.track[0][1]]}
                          styleKey={isDark ? 'dark' : 'liberty'}
                          mapStyleKey={isDark ? 'dark' : 'liberty'}
                          trackCoordinates={replayCoords}
                          fitCoordinates={fullTrackCoords}
                          checkpoints={checkpoints}
                          currentPosition={replayCurrentPosition}
                          followUser={replaying}
                          fitBoundsTrigger={fitTrigger}
                        />
                      </Suspense>
                    </div>
                    {/* Kontrol replay: putar/jeda + scrubber + waktu & jarak saat ini */}
                    <div className="flex items-center gap-3 px-3 py-2.5 bg-card border-t border-hairline">
                      <button
                        type="button"
                        onClick={toggleReplay}
                        aria-label={replaying ? 'Jeda replay perjalanan' : 'Putar replay perjalanan'}
                        className="btn-press shrink-0 w-9 h-9 rounded-full bg-accent text-white flex items-center justify-center cursor-pointer"
                      >
                        {replaying ? (
                          <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={lastTrackIndex}
                        step={1}
                        value={safeIndex}
                        onChange={(e) => {
                          setReplaying(false);
                          setReplayIndex(Number(e.target.value));
                        }}
                        aria-label="Geser posisi replay perjalanan"
                        aria-valuetext={`${formatDuration(replayElapsedS)}, ${formatDistance(
                          replayDistanceM
                        )}`}
                        className="flex-1 accent-accent cursor-pointer"
                      />
                      <div className="text-right tabular-nums shrink-0 min-w-[72px]">
                        <div className="text-[11px] font-bold text-ink">
                          {formatDuration(replayElapsedS)}
                        </div>
                        <div className="text-[10px] text-muted">
                          {formatDistance(replayDistanceM)}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-28 rounded-2xl border border-dashed border-hairline bg-subtle flex items-center justify-center text-xs text-muted px-4 text-center">
                    Sesi ini tidak memiliki data rute GPS untuk peta replay.
                  </div>
                ))}

              {/* Metrik sesuai template (0–6 informasi) */}
              {metricKeys.length > 0 && (
                <div className={`grid gap-3 ${metricGridClass}`}>
                  {metricKeys.map((key) => {
                    const def = metricDefs[key];
                    return (
                      <StatTile
                        key={key}
                        icon={def.icon}
                        label={def.label}
                        value={def.value}
                        hint={def.hint}
                        large={largeMetrics}
                      />
                    );
                  })}
                </div>
              )}

              {/* Bagian detail tambahan hanya untuk template "Lengkap" */}
              {showExtras && session.plannedDistanceM ? (
                <div className="px-4 py-3 rounded-xl bg-accent-soft border border-accent-soft text-xs text-accent-safe flex items-center justify-between gap-3">
                  <span>Perbandingan Jarak Rencana vs Aktual</span>
                  <span className="font-bold tabular-nums">
                    {formatDistance(session.plannedDistanceM)} → {formatDistance(session.distanceM)}
                  </span>
                </div>
              ) : null}

              {showExtras && session.splits.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold mb-3 flex items-center gap-1.5">
                    <PaceIcon className="w-4 h-4 text-accent" />
                    Split per Kilometer
                  </h3>
                  <div className="h-44 w-full bg-subtle rounded-xl p-3 border border-hairline" aria-label="Grafik batang pace per kilometer">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={session.splits.map((sp) => ({
                          label: `KM ${sp.km}`,
                          paceMin: Number((sp.paceSecPerKm / 60).toFixed(2)),
                          paceLabel: formatPace(sp.paceSecPerKm),
                        }))}
                      >
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                          width={42}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => formatPaceTickFromMin(Number(v))}
                        />
                        <Tooltip
                          formatter={(_v, _n, item) => [
                            `${item?.payload?.paceLabel ?? '-'} /km`,
                            'Pace',
                          ]}
                          cursor={{ fill: 'var(--bg-subtle)' }}
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid var(--border-color)',
                            backgroundColor: 'var(--bg-card)',
                            fontSize: '12px',
                          }}
                          labelStyle={{ color: 'var(--text-muted)' }}
                          itemStyle={{ color: 'var(--text-primary)' }}
                        />
                        <Bar dataKey="paceMin" fill="var(--color-accent)" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  {/* Bar horizontal "Pemisahan KM" ala template berbagi Strava */}
                  <div className="mt-3 rounded-xl bg-hero-flat text-white p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold tracking-tight">Pemisahan KM</span>
                      <span className="text-[10px] font-mono text-slate-400">MYMAPS</span>
                    </div>
                    {(() => {
                      const maxPace = Math.max(
                        ...session.splits.map((s) => s.paceSecPerKm),
                        1
                      );
                      return (
                        <div className="space-y-1.5">
                          {session.splits.map((sp) => {
                            const widthPct = Math.max(
                              18,
                              Math.round((sp.paceSecPerKm / maxPace) * 100)
                            );
                            return (
                              <div
                                key={`bar-${sp.km}`}
                                className="flex items-center gap-2.5 text-[11px] tabular-nums"
                              >
                                <span className="w-8 text-slate-400 shrink-0">
                                  {sp.distanceM < 950
                                    ? (sp.distanceM / 1000).toFixed(1).replace('.', ',')
                                    : sp.km}
                                </span>
                                <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-accent"
                                    style={{ width: `${widthPct}%` }}
                                  />
                                </div>
                                <span className="w-11 text-right font-bold shrink-0">
                                  {formatPace(sp.paceSecPerKm)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Struk ringkasan titik-titik ala template berbagi Strava */}
                  <div className="mt-3 rounded-xl bg-subtle border border-hairline p-4 space-y-1.5 text-xs tabular-nums">
                    <div className="font-black text-sm tracking-tight text-ink mb-2">
                      My<span className="text-accent">Maps</span>
                    </div>
                    <ReceiptRow label="Jarak" value={formatDistance(session.distanceM)} />
                    <ReceiptRow label="Pace" value={`${formatPace(session.avgPaceSecPerKm)} /km`} />
                    <ReceiptRow label="Waktu" value={formatDuration(session.movingDurationS)} />
                    <ReceiptRow label="Kenaikan Elev." value={formatElevation(session.elevationGainM)} />
                    <ReceiptRow label="Kalori" value={`${session.caloriesEst} kkal`} />
                    {session.avgHeartRateBpm != null && (
                      <ReceiptRow label="Rata-rata HR" value={`${session.avgHeartRateBpm} bpm`} />
                    )}
                  </div>
                </div>
              )}

              {showExtras && session.checkpointLogs.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold mb-2 flex items-center gap-1.5">
                    <CheckpointFlagIcon className="w-4 h-4 text-accent" filled />
                    Catatan Checkpoint
                  </h3>
                  <div className="space-y-2">
                    {session.checkpointLogs.map((log, i) => (
                      <div
                        key={`${log.checkpointId}-${i}`}
                        className="px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-semibold text-ink">{log.label}</div>
                          <div className="text-muted">
                            {log.method === 'auto_geofence' ? 'Otomatis (Geofence)' : 'Check-in Manual'}
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="font-bold text-accent-safe">
                            {formatDuration(log.elapsedS)}
                          </div>
                          <div className="text-muted">+{formatDistance(log.splitDistanceM)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showExtras && (
                <div className="rounded-xl p-4 bg-subtle border border-hairline space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {session.feeling && (
                      <span className="px-2.5 py-1 rounded-full bg-accent-soft text-accent-safe font-medium">
                        Perasaan: {FEELING_LABELS[session.feeling] || session.feeling}
                      </span>
                    )}
                    {session.rpeRating && (
                      <span className="px-2.5 py-1 rounded-full bg-card border border-hairline text-ink font-medium">
                        Kelelahan: {session.rpeRating}/5 ({RPE_SCALE_LABELS[session.rpeRating] || ''})
                      </span>
                    )}
                    {session.splits.length === 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-card border border-hairline text-ink font-medium inline-flex items-center gap-1">
                        <CaloriesIcon className="w-3 h-3" />
                        {session.caloriesEst} kkal
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-ink">
                    {session.notes || 'Tidak ada catatan tambahan untuk sesi ini.'}
                  </p>
                </div>
              )}

              {/* Aksi */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="btn-press flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-accent text-white text-xs font-bold cursor-pointer"
                >
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  Bagikan Rekap
                </button>
                {session.track.length >= 2 && (
                  <button
                    onClick={() => {
                      const gpx = exportSessionToGpx(session);
                      const safeName = session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                      downloadTextFile(`${safeName}.gpx`, gpx, 'application/gpx+xml');
                    }}
                    className="btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-hairline bg-subtle text-ink text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    GPX
                  </button>
                )}
                {onDelete && (
                  <button
                    onClick={() => {
                      if (confirm('Hapus catatan sesi latihan ini?')) {
                        onDelete(session.id);
                        onClose();
                      }
                    }}
                    className="btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
      {shareOpen && session && (
        <RecapShareModal
          session={session}
          checkpoints={checkpoints}
          onClose={() => setShareOpen(false)}
        />
      )}
    </>
  );
}

function StatTile({
  icon,
  label,
  value,
  hint,
  large = false,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  large?: boolean;
}) {
  return (
    <div className={`rounded-xl bg-subtle border border-hairline ${large ? 'p-4' : 'p-3'}`}>
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted mb-1">
        {icon}
        <span>{label}</span>
      </div>
      <div
        className={`font-extrabold tabular-nums text-ink leading-tight ${
          large ? 'text-2xl sm:text-3xl' : 'text-lg'
        }`}
      >
        {value}
      </div>
      {hint && <div className="text-[11px] text-muted mt-1">{hint}</div>}
    </div>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-muted shrink-0">{label}</span>
      <span className="flex-1 border-b border-dotted border-slate-300 dark:border-slate-700" />
      <span className="font-bold text-ink shrink-0">{value}</span>
    </div>
  );
}
