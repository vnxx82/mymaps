import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Play,
  Pause,
  Square,
  Volume2,
  VolumeX,
  Compass,
  Navigation,
  AlertTriangle,
  CheckCircle2,
  X,
  PlayCircle,
  Signal,
  HeartPulse,
  Bluetooth,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  CheckpointFlagIcon,
  DistanceIcon,
  ElevationIcon,
  PaceIcon,
  RunnerIcon,
  StopwatchIcon,
  WalkerIcon,
} from '../components/ui/SportIcons';
import { MapCanvas } from '../components/map/MapCanvas';
import {
  clearTrackingDraft,
  readTrackingDraft,
  useTrackingStore,
  type TrackingDraft,
} from '../store/useTrackingStore';
import { speakId, vibratePattern } from '../lib/speech';
import { useDataStore } from '../store/useDataStore';
import { useAuthStore } from '../store/useAuthStore';
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
} from '../lib/geo/distance';
import {
  defaultPaceForActivity,
  estimateRouteCheckpoints,
} from '../lib/geo/routeInsights';
import { isHeartRateSupported } from '../lib/heartRate';
import { formatStartDateTime, formatStartTime } from '../lib/stats';
import { CHECKPOINT_CATEGORY_LABELS, RPE_SCALE_LABELS, describeGpsAccuracy } from '../lib/labels';
import type { ActivityType, FeelingRating, RawGpsPoint, SavedRoute } from '../types/domain';

type GpsLockStatus = 'searching' | 'weak' | 'connected' | 'denied' | 'unavailable';

interface RecordLocationState {
  routeId?: string;
  inlineRoute?: SavedRoute;
  activityType?: ActivityType;
  programLink?: {
    programId: string;
    programDayId: string;
    title: string;
    targetDistanceM: number;
    targetPaceSecPerKm?: number | null;
  };
}

export function RecordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state || {}) as RecordLocationState;

  const user = useAuthStore((s) => s.user);
  const { routes, saveSession, markProgramDayComplete } = useDataStore();
  const tracking = useTrackingStore();

  const [selectedActivity, setSelectedActivity] = useState<ActivityType>(
    state.activityType || 'run'
  );
  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    state.inlineRoute?.id || state.routeId || ''
  );
  const [headingUp, setHeadingUp] = useState(false);
  const hrSupported = isHeartRateSupported();

  // Pencarian sinyal GPS saat idle: wajib "connected" sebelum bisa mulai aktivitas GPS
  const maxAccuracyM = user?.gpsMaxAccuracyM ?? 25;
  const [gpsLockStatus, setGpsLockStatus] = useState<GpsLockStatus>('searching');
  const [gpsFix, setGpsFix] = useState<RawGpsPoint | null>(null);
  const [gpsLockError, setGpsLockError] = useState<string | null>(null);
  const [gpsRetrySeq, setGpsRetrySeq] = useState(0);
  const [savedDraft, setSavedDraft] = useState<TrackingDraft | null>(() =>
    tracking.status === 'idle' ? readTrackingDraft() : null
  );
  const prevGpsLockRef = useRef<GpsLockStatus>('searching');

  // Bunyi/getar singkat saat sinyal GPS baru saja terkunci
  useEffect(() => {
    if (
      tracking.status === 'idle' &&
      gpsLockStatus === 'connected' &&
      prevGpsLockRef.current !== 'connected'
    ) {
      vibratePattern([70, 40, 70], user?.vibrationEnabled ?? true);
      speakId('Sinyal GPS terhubung, siap mulai.', user?.voiceEnabled ?? false);
    }
    prevGpsLockRef.current = gpsLockStatus;
  }, [gpsLockStatus, tracking.status, user?.vibrationEnabled, user?.voiceEnabled]);

  useEffect(() => {
    if (tracking.status !== 'idle') return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsLockStatus('unavailable');
      setGpsLockError('Browser ini tidak mendukung GPS.');
      return;
    }

    setGpsLockStatus('searching');
    setGpsLockError(null);

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const accuracy = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 999;
        const fix: RawGpsPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy,
          timestamp: pos.timestamp || Date.now(),
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          altitude: pos.coords.altitude,
        };
        setGpsFix(fix);
        setGpsLockError(null);
        setGpsLockStatus(accuracy <= maxAccuracyM ? 'connected' : 'weak');
      },
      (err) => {
        setGpsFix(null);
        if (err.code === 1) {
          setGpsLockStatus('denied');
          setGpsLockError('Izin lokasi ditolak. Aktifkan GPS di pengaturan browser.');
        } else {
          setGpsLockStatus('unavailable');
          setGpsLockError('Sinyal GPS belum ditemukan. Pindah ke area terbuka.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [tracking.status, maxAccuracyM, gpsRetrySeq]);

  // Summary form
  const [summaryTitle, setSummaryTitle] = useState(
    state.programLink?.title || ''
  );
  const [rpe, setRpe] = useState(3);
  const [feeling, setFeeling] = useState<FeelingRating>('good');
  const [notes, setNotes] = useState('');

  const resolvedRoute: SavedRoute | null =
    state.inlineRoute && selectedRouteId === state.inlineRoute.id
      ? state.inlineRoute
      : routes.find((r) => r.id === selectedRouteId) || null;

  useEffect(() => {
    if (tracking.statusBanner) {
      const t = setTimeout(() => tracking.dismissBanner(), 3500);
      return () => clearTimeout(t);
    }
  }, [tracking.statusBanner, tracking]);

  const activeRoute = tracking.status === 'idle' ? resolvedRoute : tracking.targetRoute;
  const passedIds = tracking.checkpointLogs.map((l) => l.checkpointId);
  const nextCheckpoint = activeRoute?.checkpoints.find(
    (cp) => !passedIds.includes(cp.id)
  );
  const trackCoords: [number, number][] = tracking.track.map(([lng, lat]) => [lng, lat]);

  // Estimasi checkpoint dari rute Peta yang dipilih/ditautkan program.
  const plannedCheckpointEstimate =
    resolvedRoute && resolvedRoute.coordinates.length >= 2
      ? estimateRouteCheckpoints(
          resolvedRoute.coordinates,
          resolvedRoute.checkpoints,
          state.programLink?.targetPaceSecPerKm ?? defaultPaceForActivity(selectedActivity)
        )
      : null;

  const start = async (mode: 'gps' | 'simulation', allowWeakGps = false) => {
    if (mode === 'gps' && gpsLockStatus !== 'connected' && !(allowWeakGps && gpsLockStatus === 'weak')) {
      return;
    }
    if (savedDraft) {
      clearTrackingDraft();
      setSavedDraft(null);
    }
    await tracking.startSession({
      activityType: selectedActivity,
      route: resolvedRoute,
      programLink: state.programLink || null,
      mode,
      voiceEnabled: user?.voiceEnabled ?? true,
      vibrationEnabled: user?.vibrationEnabled ?? true,
      gpsMaxAccuracyM: allowWeakGps && gpsFix ? Math.max(maxAccuracyM, Math.ceil(gpsFix.accuracy) + 10) : maxAccuracyM,
      autoPause: user?.autoPause ?? true,
      weightKg: user?.weightKg ?? 65,
      initialFix: mode === 'gps' ? gpsFix : null,
    });
  };

  const handleSaveSummary = async () => {
    if (!user) return;
    const payload = tracking.getBuildSessionPayload(user.id, {
      title:
        summaryTitle.trim() ||
        (tracking.targetRoute
          ? `${tracking.activityType === 'run' ? 'Lari' : 'Jalan'} • ${tracking.targetRoute.title}`
          : tracking.activityType === 'run'
          ? 'Lari Bebas'
          : 'Jalan Kaki Bebas'),
      rpeRating: rpe,
      feeling,
      notes,
    });
    await saveSession(payload, Boolean(user.isLocalDemo));
    if (tracking.programLink) {
      await markProgramDayComplete(
        tracking.programLink.programId,
        tracking.programLink.programDayId,
        payload.id,
        Boolean(user.isLocalDemo)
      );
    }
    tracking.resetSession();
    navigate('/');
  };

  // Screen: Simpan ringkasan sesi
  if (tracking.status === 'finished') {
    const avgPace =
      tracking.distanceM > 30
        ? tracking.movingS / (tracking.distanceM / 1000)
        : null;
    const hrValues = tracking.track
      .map((p) => p[5])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
    const avgHr =
      hrValues.length > 0
        ? Math.round(hrValues.reduce((a, b) => a + b, 0) / hrValues.length)
        : null;
    const maxHr = hrValues.length > 0 ? Math.max(...hrValues) : null;
    const startedIso = tracking.startedAtMs
      ? new Date(tracking.startedAtMs).toISOString()
      : null;
    return (
      <div className="min-h-screen bg-canvas p-4 sm:p-6">
        <div className="max-w-lg mx-auto surface-card rounded-3xl p-6 space-y-5 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-accent-safe">
                {tracking.mode === 'simulation' ? 'Simulasi Selesai' : 'Sesi Selesai'}
              </span>
              <h1 className="text-2xl font-extrabold">Simpan Aktivitas</h1>
              {tracking.mode === 'simulation' && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                  Sesi simulasi akan diberi label <strong>Simulasi</strong> dan tidak dihitung ke rekor pribadi / HR asli.
                </p>
              )}
              {startedIso && (
                <p className="text-[11px] text-muted mt-0.5">
                  Mulai {formatStartDateTime(startedIso)}
                </p>
              )}
            </div>
            <CheckCircle2 className="w-8 h-8 text-emerald-500" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-3 gap-3 text-center py-3 rounded-2xl bg-accent-soft border border-accent-soft">
            <div>
              <div className="inline-flex items-center gap-1 text-[11px] text-muted">
                <DistanceIcon className="w-3.5 h-3.5" />
                Jarak
              </div>
              <div className="text-lg font-extrabold tabular-nums">
                {formatDistance(tracking.distanceM)}
              </div>
            </div>
            <div>
              <div className="inline-flex items-center gap-1 text-[11px] text-muted">
                <PaceIcon className="w-3.5 h-3.5" />
                Pace
              </div>
              <div className="text-lg font-extrabold tabular-nums">
                {formatPace(avgPace)}
              </div>
            </div>
            <div>
              <div className="inline-flex items-center gap-1 text-[11px] text-muted">
                <StopwatchIcon className="w-3.5 h-3.5" />
                Waktu Tempuh
              </div>
              <div className="text-lg font-extrabold tabular-nums">
                {formatDuration(tracking.movingS)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-subtle border border-hairline px-2 py-2.5">
              <div className="inline-flex items-center gap-1 text-[10px] text-muted">
                <ElevationIcon className="w-3.5 h-3.5" />
                Elevasi
              </div>
              <div className="text-sm font-extrabold tabular-nums text-ink mt-0.5">
                {formatElevation(tracking.elevationGainM)}
              </div>
            </div>
            <div className="rounded-xl bg-subtle border border-hairline px-2 py-2.5">
              <div className="inline-flex items-center gap-1 text-[10px] text-muted">
                <HeartPulse className="w-3.5 h-3.5" />
                HR Rata-rata
              </div>
              <div className="text-sm font-extrabold tabular-nums text-ink mt-0.5">
                {avgHr != null ? `${avgHr} bpm` : '--'}
                {maxHr != null && (
                  <span className="block text-[10px] font-medium text-muted">maks {maxHr}</span>
                )}
              </div>
            </div>
            <div className="rounded-xl bg-subtle border border-hairline px-2 py-2.5">
              <div className="inline-flex items-center gap-1 text-[10px] text-muted">
                <StopwatchIcon className="w-3.5 h-3.5" />
                Waktu Mulai
              </div>
              <div className="text-sm font-extrabold tabular-nums text-ink mt-0.5">
                {startedIso ? formatStartTime(startedIso) : '--:--'}
              </div>
            </div>
          </div>

          <div className="text-xs text-muted flex justify-between items-center px-1">
            <span className="inline-flex items-center gap-1.5">
              <CheckpointFlagIcon className="w-3.5 h-3.5 text-accent" />
              Checkpoint terlewati:
            </span>
            <strong className="text-ink tabular-nums">
              {tracking.checkpointLogs.length} / {tracking.targetRoute?.checkpoints.length ?? 0}
            </strong>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="summary-title" className="text-xs font-semibold text-muted">Judul Aktivitas</label>
              <input
                id="summary-title"
                value={summaryTitle}
                onChange={(e) => setSummaryTitle(e.target.value)}
                placeholder={
                  tracking.targetRoute?.title
                    ? `Latihan di ${tracking.targetRoute.title}`
                    : 'Lari Pagi MyMaps'
                }
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted">Perasaan</label>
              <div className="grid grid-cols-4 gap-2 mt-1">
                {(
                  [
                    ['great', 'Mantap'],
                    ['good', 'Bagus'],
                    ['ok', 'Cukup'],
                    ['tired', 'Lelah'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={feeling === key}
                    onClick={() => setFeeling(key)}
                    className={`btn-press py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      feeling === key
                        ? 'bg-accent text-white border-accent'
                        : 'border-hairline text-muted hover:text-ink hover-border-accent'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="summary-rpe" className="text-xs font-semibold text-muted">
                Seberapa berat latihannya? ({rpe}/5 — {RPE_SCALE_LABELS[rpe]})
              </label>
              <input
                id="summary-rpe"
                type="range"
                min={1}
                max={5}
                value={rpe}
                onChange={(e) => setRpe(Number(e.target.value))}
                className="w-full accent-accent mt-1"
              />
            </div>

            <div>
              <label htmlFor="summary-notes" className="text-xs font-semibold text-muted">
                Catatan Progress & Kondisi Jalur
              </label>
              <textarea
                id="summary-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mis. gang ke-2 cukup ramai, GPS akurat di dekat tikungan..."
                className="mt-1 w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                if (confirm('Buang sesi latihan ini?')) {
                  tracking.resetSession();
                  navigate('/');
                }
              }}
              className="btn-press py-3 rounded-full border border-hairline text-xs font-semibold text-muted hover:text-rose-500 cursor-pointer"
            >
              Buang
            </button>
            <button
              type="button"
              onClick={() => tracking.resumeFromSummary()}
              className="btn-press py-3 rounded-full border border-hairline bg-subtle text-xs font-bold text-ink cursor-pointer"
            >
              Kembali Lari
            </button>
            <button
              type="button"
              onClick={handleSaveSummary}
              className="btn-press py-3 rounded-full bg-accent text-white text-xs font-bold shadow-md cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </div>
      </div>
    );
  }

  const gpsAccuracyForBadge =
    tracking.status === 'idle' ? gpsFix?.accuracy ?? null : tracking.lastAccuracyM;
  const gpsInfo = describeGpsAccuracy(
    gpsAccuracyForBadge,
    tracking.mode === 'simulation' && tracking.status !== 'idle'
  );
  const accuracyColor =
    tracking.status === 'idle' && gpsLockStatus === 'connected'
      ? 'text-emerald-500'
      : tracking.status === 'idle' && (gpsLockStatus === 'denied' || gpsLockStatus === 'unavailable')
      ? 'text-rose-500'
      : gpsInfo.tone === 'good'
      ? 'text-emerald-500'
      : gpsInfo.tone === 'fair'
      ? 'text-amber-500'
      : gpsInfo.tone === 'poor'
      ? 'text-rose-500'
      : 'text-slate-400';

  const gpsReady = gpsLockStatus === 'connected';
  const topGpsLabel =
    tracking.status !== 'idle'
      ? gpsInfo.label
      : gpsLockStatus === 'connected' && gpsFix
      ? `GPS Terhubung (±${Math.round(gpsFix.accuracy)} m)`
      : gpsLockStatus === 'weak' && gpsFix
      ? `Sinyal lemah (±${Math.round(gpsFix.accuracy)} m)`
      : gpsLockStatus === 'denied'
      ? 'Izin GPS ditolak'
      : gpsLockStatus === 'unavailable'
      ? 'GPS belum tersedia'
      : 'Mencari sinyal GPS...';

  const handleClose = () => {
    if (tracking.status === 'recording' || tracking.status === 'paused') {
      const ok = confirm(
        'Sesi latihan masih berjalan. Tutup layar navigasi? (Rekaman tetap bisa dilanjutkan lewat tombol LIVE di atas.)'
      );
      if (!ok) return;
    }
    navigate(-1);
  };

  const hrSensorActive = tracking.heartRateSource === 'sensor';
  const showHrControl = hrSupported || hrSensorActive || tracking.heartRateSource === 'simulation';
  const hrControl = !showHrControl ? null : (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-subtle border border-hairline">
        <div className="flex items-center gap-2 min-w-0">
          <HeartPulse
            className={`w-4 h-4 shrink-0 ${
              tracking.heartRateBpm != null ? 'text-rose-500' : 'text-muted'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-ink truncate">
              {hrSensorActive
                ? tracking.heartRateDeviceName || 'Sensor Heart Rate'
                : tracking.heartRateSource === 'simulation'
                ? 'Heart Rate Simulasi'
                : 'Sensor Heart Rate (opsional)'}
            </div>
            <div className="text-[10px] text-muted truncate">
              {tracking.heartRateConnecting
                ? 'Menghubungkan sensor...'
                : hrSensorActive
                ? 'Bluetooth aktif — HR ikut tercatat di sesi'
                : tracking.heartRateSource === 'simulation'
                ? 'Mode simulasi memakai HR simulasi'
                : hrSupported
                ? 'Hubungkan strap BLE agar HR real-time tercatat'
                : 'Web Bluetooth tidak didukung browser ini'}
            </div>
          </div>
        </div>
        {hrSensorActive ? (
          <button
            type="button"
            onClick={() => tracking.disconnectHeartRate()}
            className="btn-press shrink-0 px-3 py-1.5 rounded-xl border border-hairline bg-card text-ink text-[11px] font-bold cursor-pointer"
          >
            Putuskan
          </button>
        ) : (
          <button
            type="button"
            onClick={() => tracking.connectHeartRate()}
            disabled={tracking.heartRateConnecting || !hrSupported}
            className="btn-press shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-card border border-hairline text-ink text-[11px] font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {tracking.heartRateConnecting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Bluetooth className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            )}
            {tracking.heartRateConnecting ? 'Menghubungkan' : 'Hubungkan'}
          </button>
        )}
      </div>
      {tracking.heartRateError && (
        <p
          role="alert"
          className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200"
        >
          {tracking.heartRateError}
        </p>
      )}
    </div>
  );

  return (
    <div className="relative h-screen flex flex-col overflow-hidden bg-hero-flat">
      {/* Map Fullscreen */}
      <div className="flex-1 relative">
        <MapCanvas
          center={
            activeRoute?.coordinates[0] ||
            (gpsFix ? [gpsFix.lng, gpsFix.lat] : [106.8295, -6.1975])
          }
          zoom={17}
          styleKey={user?.theme === 'dark' ? 'dark' : 'liberty'}
          routeCoordinates={activeRoute?.coordinates || []}
          trackCoordinates={trackCoords}
          checkpoints={activeRoute?.checkpoints || []}
          passedCheckpointIds={passedIds}
          currentPosition={
            tracking.status === 'idle'
              ? gpsFix
                ? { lat: gpsFix.lat, lng: gpsFix.lng }
                : null
              : tracking.currentPos
          }
          headingDeg={tracking.headingDeg}
          followUser={tracking.status !== 'idle' || (gpsReady && !activeRoute)}
          headingUp={headingUp}
        />

        {/* Top Bar Mengambang */}
        <div className="absolute top-3 inset-x-3 z-20 flex items-start justify-between gap-2 pt-safe">
          <button
            onClick={handleClose}
            className="btn-press w-11 h-11 rounded-full bg-card/95 shadow-lg border border-hairline flex items-center justify-center cursor-pointer"
            aria-label="Kembali"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Status Akurasi GPS & Mode */}
          <div className="flex items-center gap-1.5">
            <div className="px-3 py-1.5 rounded-full bg-card/95 shadow-lg border border-hairline text-xs font-semibold flex items-center gap-1.5">
              {tracking.status === 'idle' && gpsLockStatus === 'searching' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Signal className={`w-3.5 h-3.5 ${accuracyColor}`} aria-hidden="true" />
              )}
              <span className="tabular-nums">{topGpsLabel}</span>
            </div>

            {tracking.status !== 'idle' && (
              <>
                <button
                  onClick={() => tracking.toggleVoice()}
                  aria-pressed={tracking.voiceEnabled}
                  className={`btn-press w-10 h-10 rounded-full bg-card/95 shadow-lg border border-hairline flex items-center justify-center cursor-pointer ${
                    tracking.voiceEnabled ? 'text-accent' : 'text-muted'
                  }`}
                  aria-label={tracking.voiceEnabled ? 'Matikan suara panduan' : 'Nyalakan suara panduan'}
                >
                  {tracking.voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => setHeadingUp((v) => !v)}
                  aria-pressed={headingUp}
                  className={`btn-press w-10 h-10 rounded-full shadow-lg border flex items-center justify-center cursor-pointer ${
                    headingUp
                      ? 'bg-accent text-white border-accent'
                      : 'bg-card/95 text-ink border-hairline'
                  }`}
                  aria-label="Mode arah hadap atas"
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Turn-by-turn banner saat aktif */}
        {tracking.status !== 'idle' && (tracking.isOffRoute || tracking.nextManeuver) && (
          <div className="absolute top-18 inset-x-3 z-20 space-y-2 pt-safe">
            {tracking.isOffRoute ? (
              <div className="px-4 py-3 rounded-2xl bg-rose-600 text-white shadow-xl flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <div className="text-xs sm:text-sm font-bold">
                  Keluar jalur sejauh {Math.round(tracking.offRouteDistM)} m — kembali ke garis biru
                </div>
              </div>
            ) : tracking.nextManeuver ? (
              <div className="px-4 py-3 rounded-2xl bg-accent text-white shadow-xl flex items-center gap-3">
                <Navigation className="w-5 h-5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {tracking.nextManeuver.instruction}
                  </div>
                  <div className="text-xs text-white/80 tabular-nums">
                    Dalam {formatDistance(tracking.nextManeuverDistM)}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Banner event checkpoint / km */}
        {tracking.statusBanner && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full bg-slate-900/90 text-white text-xs font-semibold shadow-xl whitespace-nowrap">
            {tracking.statusBanner}
          </div>
        )}

        {/* GPS error */}
        {tracking.gpsError && (
          <div className="absolute bottom-14 inset-x-4 z-20 p-3 rounded-xl bg-amber-600 text-white text-xs font-medium shadow-lg">
            {tracking.gpsError}
          </div>
        )}
      </div>

      {/* Bottom Sheet Kontrol */}
      <div
        data-lenis-prevent
        className="relative z-30 bg-card border-t border-hairline rounded-t-3xl px-5 pt-4 pb-6 pb-safe shadow-2xl space-y-4 max-h-[70vh] overflow-y-auto overscroll-contain"
      >
        {tracking.status === 'idle' ? (
          <>
            {/* Banner Pemulihan Draft Sesi jika tab tertutup paksa */}
            {savedDraft && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2 text-xs">
                <div className="font-bold text-amber-900 dark:text-amber-200">
                  Ditemukan sesi sebelumnya yang belum disimpan
                </div>
                <div className="text-[11px] text-amber-800 dark:text-amber-300 tabular-nums">
                  {formatDistance(savedDraft.distanceM)} • {formatDuration(savedDraft.movingS)} •{' '}
                  {savedDraft.checkpointLogs.length} checkpoint
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      clearTrackingDraft();
                      setSavedDraft(null);
                    }}
                    className="py-1.5 rounded-full border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold cursor-pointer"
                  >
                    Buang
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      tracking.restoreDraft(savedDraft);
                      setSavedDraft(null);
                    }}
                    className="py-1.5 rounded-full bg-amber-600 text-white font-bold cursor-pointer"
                  >
                    Lanjutkan Sesi
                  </button>
                </div>
              </div>
            )}

            {state.programLink && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-hero-flat text-white text-[11px]">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <CheckpointFlagIcon className="w-3.5 h-3.5 shrink-0" filled />
                  <span className="truncate">
                    Program: <strong>{state.programLink.title}</strong>
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-slate-300">
                  Target {formatDistance(state.programLink.targetDistanceM)}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {(['run', 'walk'] as const).map((t) => {
                const active = selectedActivity === t;
                return (
                  <button
                    key={t}
                    onClick={() => setSelectedActivity(t)}
                    aria-pressed={active}
                    className={`btn-press inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-bold border cursor-pointer ${
                      active
                        ? 'bg-accent text-white border-accent'
                        : 'border-hairline text-muted hover:text-ink hover-border-accent'
                    }`}
                  >
                    {t === 'run' ? (
                      <RunnerIcon className="w-4 h-4" filled={active} />
                    ) : (
                      <WalkerIcon className="w-4 h-4" filled={active} />
                    )}
                    {t === 'run' ? 'Lari / Jogging' : 'Jalan Kaki'}
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="record-route"
                className="block text-[11px] font-semibold text-muted uppercase tracking-wide mb-1"
              >
                Rute & Checkpoint (Opsional)
              </label>
              <select
                id="record-route"
                value={selectedRouteId}
                onChange={(e) => setSelectedRouteId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="">Tanpa Rute (Latihan Bebas)</option>
                {state.inlineRoute && (
                  <option value={state.inlineRoute.id}>
                    [Aktif] {state.inlineRoute.title} ({formatDistance(state.inlineRoute.totalDistanceM)})
                  </option>
                )}
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({formatDistance(r.totalDistanceM)} • {r.checkpoints.length} CP)
                  </option>
                ))}
              </select>
            </div>

            {/* Data checkpoint dari Peta + estimasi jarak & waktu tempuh */}
            {resolvedRoute && resolvedRoute.checkpoints.length > 0 && (
              <div className="rounded-2xl bg-accent-soft border border-accent-soft p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-accent-safe">
                    <CheckpointFlagIcon className="w-3.5 h-3.5" filled />
                    Checkpoint dari Peta ({resolvedRoute.checkpoints.length})
                  </span>
                  {plannedCheckpointEstimate && (
                    <span className="text-[11px] font-bold text-accent-safe tabular-nums">
                      Est. {formatDuration(plannedCheckpointEstimate.totalEstimatedDurationS)}
                    </span>
                  )}
                </div>
                <ol
                  data-lenis-prevent
                  className="space-y-1 max-h-32 overflow-y-auto overscroll-contain pr-1"
                >
                  {plannedCheckpointEstimate
                    ? plannedCheckpointEstimate.checkpoints.map((est, idx) => (
                        <li
                          key={est.checkpoint.id}
                          className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-card/80 border border-hairline"
                        >
                          <span className="min-w-0 truncate font-semibold text-ink">
                            {idx + 1}. {est.checkpoint.label}
                            <span className="ml-1 font-normal text-muted">
                              ({CHECKPOINT_CATEGORY_LABELS[est.checkpoint.category]})
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums text-ink">
                            {formatDistance(est.distanceFromStartM)}
                            <span className="text-muted">
                              {' '}
                              • {formatDuration(est.estimatedArrivalS)}
                            </span>
                          </span>
                        </li>
                      ))
                    : resolvedRoute.checkpoints.map((cp, idx) => (
                        <li
                          key={cp.id}
                          className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-card/80 border border-hairline"
                        >
                          <span className="truncate font-semibold text-ink">
                            {idx + 1}. {cp.label}
                          </span>
                          <span className="shrink-0 text-muted">
                            {CHECKPOINT_CATEGORY_LABELS[cp.category]}
                          </span>
                        </li>
                      ))}
                </ol>
                <p className="text-[10px] text-accent-safe/80">
                  Checkpoint otomatis terdeteksi saat kamu melewatinya; suara arah dan pengingat
                  checkpoint aktif selama sesi.
                </p>
              </div>
            )}

            {hrControl}

            {/* Panel Status Koneksi GPS — wajib terhubung sebelum Mulai Aktivitas */}
            <div
              role="status"
              aria-live="polite"
              className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border text-xs ${
                gpsLockStatus === 'connected'
                  ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                  : gpsLockStatus === 'weak'
                  ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                  : gpsLockStatus === 'denied' || gpsLockStatus === 'unavailable'
                  ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
                  : 'bg-subtle border-hairline text-ink'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {gpsLockStatus === 'searching' ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <Signal className={`w-4 h-4 shrink-0 ${accuracyColor}`} aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="font-bold leading-tight">
                    {gpsLockStatus === 'connected'
                      ? 'GPS Terhubung • Siap Mulai'
                      : gpsLockStatus === 'weak'
                      ? `Sinyal GPS Lemah (±${Math.round(gpsFix?.accuracy ?? 0)} m)`
                      : gpsLockStatus === 'denied'
                      ? 'Izin GPS Ditolak'
                      : gpsLockStatus === 'unavailable'
                      ? 'Sinyal GPS Belum Tersedia'
                      : 'Mencari Sinyal GPS...'}
                  </div>
                  <div className="text-[11px] opacity-85 truncate">
                    {gpsLockStatus === 'connected' && gpsFix
                      ? `Akurasi ±${Math.round(gpsFix.accuracy)} m (batas ≤${maxAccuracyM} m)`
                      : gpsLockStatus === 'weak'
                      ? `Menunggu akurasi ≤${maxAccuracyM} m di area terbuka`
                      : gpsLockError || 'Pastikan lokasi HP aktif & di luar ruangan'}
                  </div>
                </div>
              </div>

              {(gpsLockStatus === 'denied' || gpsLockStatus === 'unavailable') && (
                <button
                  type="button"
                  onClick={() => setGpsRetrySeq((n) => n + 1)}
                  className="btn-press shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-card border border-hairline text-ink text-[11px] font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  Coba Lagi
                </button>
              )}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => start('gps')}
                disabled={!gpsReady}
                aria-disabled={!gpsReady}
                className={`btn-press w-full py-3.5 rounded-full font-bold text-sm flex items-center justify-center gap-2 transition ${
                  gpsReady
                    ? 'bg-accent text-white shadow-md cursor-pointer'
                    : 'bg-subtle border border-hairline text-muted cursor-not-allowed'
                }`}
              >
                {gpsReady ? (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    Mulai Aktivitas
                  </>
                ) : gpsLockStatus === 'searching' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                    Mencari Sinyal GPS...
                  </>
                ) : gpsLockStatus === 'weak' ? (
                  <>
                    <Signal className="w-4 h-4 text-amber-500" />
                    Menunggu Sinyal GPS Kuat...
                  </>
                ) : (
                  <>
                    <Signal className="w-4 h-4 text-rose-500" />
                    GPS Belum Terhubung
                  </>
                )}
              </button>
              {gpsLockStatus === 'weak' && gpsFix && (
                <button
                  type="button"
                  onClick={() => start('gps', true)}
                  className="btn-press w-full py-2 rounded-full border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 font-bold text-xs cursor-pointer"
                >
                  Tetap Mulai dengan Sinyal Lemah (±{Math.round(gpsFix.accuracy)} m)
                </button>
              )}
              <button
                type="button"
                onClick={() => start('simulation')}
                className="btn-press w-full py-2 rounded-full text-muted hover:text-ink font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                {resolvedRoute
                  ? 'Coba Simulasi Rute Terpilih (tanpa GPS)'
                  : 'Coba Simulasi (rute contoh Jakarta Pusat)'}
              </button>
            </div>
          </>
        ) : (
          <>
            {tracking.isAutoPaused && (
              <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-center text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                Auto-pause aktif — timer akan lanjut otomatis saat kamu bergerak lagi.
              </div>
            )}
            {/* 4 Metrik Besar: Waktu, Jarak, Pace, Heart Rate */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div>
                <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <StopwatchIcon className="w-3.5 h-3.5" />
                  Waktu
                </div>
                <div className="text-xl sm:text-3xl font-extrabold tabular-nums text-ink">
                  {formatDuration(tracking.movingS)}
                </div>
              </div>
              <div>
                <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <DistanceIcon className="w-3.5 h-3.5" />
                  Jarak
                </div>
                <div className="text-xl sm:text-3xl font-extrabold tabular-nums text-accent-safe">
                  {formatDistance(tracking.distanceM)}
                </div>
              </div>
              <div>
                <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <PaceIcon className="w-3.5 h-3.5" />
                  Pace
                </div>
                <div className="text-xl sm:text-3xl font-extrabold tabular-nums text-ink">
                  {formatPace(tracking.currentPaceSecPerKm)}
                </div>
              </div>
              <div>
                <div className="inline-flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <HeartPulse className="w-3.5 h-3.5" />
                  HR
                </div>
                <div
                  className={`text-xl sm:text-3xl font-extrabold tabular-nums ${
                    tracking.heartRateBpm != null ? 'text-rose-500' : 'text-muted'
                  }`}
                >
                  {tracking.heartRateBpm ?? '--'}
                </div>
              </div>
            </div>

            {/* Elevasi & progres checkpoint */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted tabular-nums">
              <span className="inline-flex items-center gap-1">
                <ElevationIcon className="w-3.5 h-3.5" />
                Elevasi{' '}
                <strong className="text-ink">{formatElevation(tracking.elevationGainM)}</strong>
                {tracking.currentAltitudeM != null && (
                  <span>({Math.round(tracking.currentAltitudeM)} m dpl)</span>
                )}
              </span>
              <span>
                Checkpoint{' '}
                <strong className="text-ink">
                  {passedIds.length}/{activeRoute?.checkpoints.length ?? 0}
                </strong>
              </span>
              {tracking.heartRateSource !== 'none' && (
                <span>
                  HR:{' '}
                  <strong className="text-ink">
                    {tracking.heartRateSource === 'sensor' ? 'Sensor BLE' : 'Simulasi'}
                  </strong>
                </span>
              )}
            </div>

            {hrControl}

            {/* Next Checkpoint + Manual Check-in */}
            {nextCheckpoint && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-accent-soft border border-accent-soft">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckpointFlagIcon className="w-4 h-4 text-accent-safe shrink-0" filled />
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase font-bold text-accent-safe">
                      Checkpoint Berikutnya ({passedIds.length + 1}/{activeRoute?.checkpoints.length})
                    </div>
                    <div className="text-xs font-bold truncate text-ink">
                      {nextCheckpoint.label}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => tracking.manualCheckInCheckpoint(nextCheckpoint)}
                  className="btn-press shrink-0 px-3 py-1.5 rounded-xl bg-accent text-white text-xs font-bold cursor-pointer"
                >
                  Check-in
                </button>
              </div>
            )}

            {/* Tombol Besar Pause / Resume & Stop */}
            <div className="flex items-center justify-center gap-5 pt-1">
              {tracking.status === 'recording' ? (
                <button
                  onClick={() => tracking.pauseSession()}
                  className="w-16 h-16 rounded-full bg-accent text-white shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition motion-reduce:transition-none motion-reduce:active:scale-100"
                  aria-label="Jeda"
                >
                  <Pause className="w-7 h-7 fill-current" />
                </button>
              ) : (
                <button
                  onClick={() => tracking.resumeSession()}
                  className="w-16 h-16 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition motion-reduce:transition-none motion-reduce:active:scale-100"
                  aria-label="Lanjutkan"
                >
                  <Play className="w-7 h-7 fill-current ml-0.5" />
                </button>
              )}
              <button
                onClick={() => {
                  if (confirm('Akhiri sesi latihan sekarang dan buka ringkasan?')) {
                    tracking.stopAndPrepareSummary();
                  }
                }}
                className="w-16 h-16 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition motion-reduce:transition-none motion-reduce:active:scale-100"
                aria-label="Selesai"
              >
                <Square className="w-6 h-6 fill-current" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
