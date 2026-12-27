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
  ChevronDown,
  ChevronUp,
  Layers,
} from 'lucide-react';
import {
  CheckpointFlagIcon,
  DistanceIcon,
  ElevationIcon,
  PaceIcon,
  RoutePinIcon,
  RunnerIcon,
  StopwatchIcon,
  WalkerIcon,
} from '../components/ui/SportIcons';
import { Switch } from '../components/ui/Switch';
import { MapCanvas, type MapStyleKey } from '../components/map/MapCanvas';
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
  formatDistanceKm,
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

const SHEET_BG = '#141412';
const MAP_STYLES: MapStyleKey[] = ['liberty', 'bright', 'dark'];

export function RecordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state || {}) as RecordLocationState;

  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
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

  // Peta & panel opsi (referensi: sheet gelap dengan opsi lipat)
  const [mapStyle, setMapStyle] = useState<MapStyleKey>(() =>
    user?.theme === 'dark' ? 'dark' : 'liberty'
  );
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const routeSelectRef = useRef<HTMLSelectElement | null>(null);
  const sheetDragRef = useRef<{ start: number; moved: boolean } | null>(null);
  const sheetTouchZoneRef = useRef<HTMLDivElement | null>(null);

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
    setSheetExpanded(false);
    setRouteOpen(false);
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
        <div className="max-w-lg mx-auto surface-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-accent-safe">
                {tracking.mode === 'simulation' ? 'Simulasi Selesai' : 'Sesi Selesai'}
              </span>
              <h1 className="text-2xl font-extrabold">Simpan Aktivitas</h1>
              {startedIso && (
                <p className="text-[11px] text-muted">
                  Mulai {formatStartDateTime(startedIso)}
                </p>
              )}
              {tracking.mode === 'simulation' && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Sesi simulasi berlabel <strong>Simulasi</strong> dan tidak dihitung ke rekor pribadi / HR asli.
                </p>
              )}
            </div>
            <CheckCircle2 className="w-7 h-7 text-emerald-500 shrink-0" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-3 gap-3 tabular-nums">
            <div>
              <div className="text-[11px] text-muted">Jarak</div>
              <div className="text-xl font-extrabold text-ink">
                {formatDistance(tracking.distanceM)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted">Pace</div>
              <div className="text-xl font-extrabold text-ink">
                {formatPace(avgPace)}
                <span className="text-[11px] font-medium text-muted"> /km</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted">Waktu</div>
              <div className="text-xl font-extrabold text-ink">
                {formatDuration(tracking.movingS)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted tabular-nums">
            <span>
              Elevasi <strong className="text-ink">{formatElevation(tracking.elevationGainM)}</strong>
            </span>
            <span>
              HR{' '}
              <strong className="text-ink">
                {avgHr != null ? `${avgHr} bpm` : '--'}
              </strong>
              {maxHr != null && <span className="text-muted"> (maks {maxHr})</span>}
            </span>
            <span>
              Mulai{' '}
              <strong className="text-ink">
                {startedIso ? formatStartTime(startedIso) : '--:--'}
              </strong>
            </span>
            <span>
              Checkpoint{' '}
              <strong className="text-ink">
                {tracking.checkpointLogs.length} / {tracking.targetRoute?.checkpoints.length ?? 0}
              </strong>
            </span>
          </div>

          <div className="space-y-3 pt-4 border-t border-hairline">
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
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm"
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
                className="mt-1 w-full px-3.5 py-2 rounded-xl bg-subtle border border-hairline text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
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
              className="btn-press py-3 rounded-full bg-accent text-white text-xs font-bold cursor-pointer"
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
      ? 'text-emerald-600'
      : tracking.status === 'idle' && (gpsLockStatus === 'denied' || gpsLockStatus === 'unavailable')
      ? 'text-rose-600'
      : gpsInfo.tone === 'good'
      ? 'text-emerald-600'
      : gpsInfo.tone === 'fair'
      ? 'text-amber-600'
      : gpsInfo.tone === 'poor'
      ? 'text-rose-600'
      : 'text-slate-500';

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

  const idleStatus =
    gpsLockStatus === 'connected'
      ? {
          text: 'GPS terhubung',
          tone: 'text-emerald-400',
          sub: gpsFix ? `Akurasi ±${Math.round(gpsFix.accuracy)} m (batas ≤${maxAccuracyM} m)` : '',
        }
      : gpsLockStatus === 'weak'
      ? {
          text: 'Sinyal GPS lemah',
          tone: 'text-amber-400',
          sub: `Menunggu akurasi ≤${maxAccuracyM} m di area terbuka`,
        }
      : gpsLockStatus === 'denied'
      ? {
          text: 'Izin GPS ditolak',
          tone: 'text-rose-400',
          sub: gpsLockError || 'Aktifkan GPS di pengaturan browser.',
        }
      : gpsLockStatus === 'unavailable'
      ? {
          text: 'GPS belum tersedia',
          tone: 'text-rose-400',
          sub: gpsLockError || 'Pindah ke area terbuka.',
        }
      : {
          text: 'Mencari sinyal GPS...',
          tone: 'text-rose-400',
          sub: 'Pastikan lokasi HP aktif & di luar ruangan',
        };

  const routeSummary = resolvedRoute
    ? `${resolvedRoute.title} • ${resolvedRoute.checkpoints.length} checkpoint`
    : 'Tanpa rute (latihan bebas)';

  const handleClose = () => {
    if (tracking.status === 'recording' || tracking.status === 'paused') {
      const ok = confirm(
        'Sesi latihan masih berjalan. Tutup layar navigasi? (Rekaman tetap bisa dilanjutkan lewat tombol LIVE di atas.)'
      );
      if (!ok) return;
    }
    navigate(-1);
  };

  const cycleMapStyle = () => {
    setMapStyle(MAP_STYLES[(MAP_STYLES.indexOf(mapStyle) + 1) % MAP_STYLES.length]);
  };

  const handleAddRoute = () => {
    if (routes.length === 0 && !state.inlineRoute) {
      navigate('/map');
      return;
    }
    setSheetExpanded(true);
    setRouteOpen(true);
    window.setTimeout(() => routeSelectRef.current?.focus(), 80);
  };

  const hrSensorActive = tracking.heartRateSource === 'sensor';
  const showHrControl = hrSupported || hrSensorActive || tracking.heartRateSource === 'simulation';
  const hrStatusText = tracking.heartRateConnecting
    ? 'Menghubungkan sensor...'
    : hrSensorActive
    ? `${tracking.heartRateDeviceName || 'Sensor'} terhubung`
    : tracking.heartRateSource === 'simulation'
    ? 'Mode simulasi memakai HR simulasi'
    : hrSupported
    ? 'Belum terhubung'
    : 'Web Bluetooth tidak didukung browser ini';

  const hrControl = !showHrControl ? null : (
    <div className="space-y-2">
      <div className="flex items-center gap-3.5">
        <HeartPulse
          className={`w-6 h-6 shrink-0 ${
            tracking.heartRateBpm != null ? 'text-rose-400' : 'text-white'
          }`}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold text-white truncate">Sensor Heart Rate</div>
          <div className="text-sm text-white/55 truncate">{hrStatusText}</div>
        </div>
        {hrSensorActive ? (
          <button
            type="button"
            onClick={() => tracking.disconnectHeartRate()}
            className="btn-press shrink-0 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-white text-xs font-semibold cursor-pointer"
          >
            Putuskan
          </button>
        ) : (
          <button
            type="button"
            onClick={() => tracking.connectHeartRate()}
            disabled={tracking.heartRateConnecting || !hrSupported}
            className="btn-press shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-white text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
          className="px-3.5 py-2 rounded-xl bg-amber-400/15 border border-amber-400/25 text-xs text-amber-200"
        >
          {tracking.heartRateError}
        </p>
      )}
    </div>
  );

  const mapStyleButton = (
    <button
      type="button"
      onClick={cycleMapStyle}
      title="Ganti gaya peta"
      aria-label="Ganti gaya peta"
      className="btn-press w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center cursor-pointer"
    >
      <Layers className="w-5 h-5" aria-hidden="true" />
    </button>
  );

  return (
    <div className="relative h-[100dvh] overflow-hidden bg-hero-flat">
      {/* Peta Fullscreen */}
      <div className="absolute inset-0">
        <MapCanvas
          center={
            activeRoute?.coordinates[0] ||
            (gpsFix ? [gpsFix.lng, gpsFix.lat] : [106.8295, -6.1975])
          }
          zoom={17}
          styleKey={mapStyle}
          mapStyleKey={mapStyle}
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
      </div>

      {/* Overlay atas: kembali, status GPS, kartu program/rute, banner arah */}
      <div className="absolute top-3 inset-x-3 z-20 pt-safe space-y-2 pointer-events-none">
        <div className="flex items-start justify-between gap-2">
          <button
            onClick={handleClose}
            className="btn-press pointer-events-auto w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center cursor-pointer"
            aria-label="Kembali"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <div className="px-3 py-1.5 rounded-full bg-white text-slate-900 shadow-lg text-xs font-semibold flex items-center gap-1.5 min-w-0">
              {tracking.status === 'idle' && gpsLockStatus === 'searching' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-accent motion-reduce:animate-none shrink-0" aria-hidden="true" />
              ) : (
                <Signal className={`w-3.5 h-3.5 shrink-0 ${accuracyColor}`} aria-hidden="true" />
              )}
              <span className="tabular-nums truncate max-w-[46vw] sm:max-w-none">{topGpsLabel}</span>
            </div>

            {tracking.status !== 'idle' && (
              <>
                <button
                  onClick={() => tracking.toggleVoice()}
                  aria-pressed={tracking.voiceEnabled}
                  className={`btn-press pointer-events-auto w-10 h-10 rounded-full shadow-lg flex items-center justify-center cursor-pointer ${
                    tracking.voiceEnabled
                      ? 'bg-accent text-white'
                      : 'bg-white text-slate-900'
                  }`}
                  aria-label={tracking.voiceEnabled ? 'Matikan suara panduan' : 'Nyalakan suara panduan'}
                >
                  {tracking.voiceEnabled ? (
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  onClick={() => setHeadingUp((v) => !v)}
                  aria-pressed={headingUp}
                  className={`btn-press pointer-events-auto w-10 h-10 rounded-full shadow-lg flex items-center justify-center cursor-pointer ${
                    headingUp
                      ? 'bg-accent text-white'
                      : 'bg-white text-slate-900'
                  }`}
                  aria-label="Mode arah hadap atas"
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {(state.programLink || activeRoute) && (
          <div className="flex justify-center">
            <div className="max-w-xs rounded-2xl bg-white text-slate-900 shadow-lg px-4 py-2.5 text-center pointer-events-auto">
              <div className="text-sm font-bold truncate">
                {state.programLink ? state.programLink.title : activeRoute?.title}
              </div>
              <div className="text-xs text-slate-600 tabular-nums truncate">
                {state.programLink
                  ? `Program • Target ${formatDistance(state.programLink.targetDistanceM)}${
                      state.programLink.targetPaceSecPerKm
                        ? ` • ${formatPace(state.programLink.targetPaceSecPerKm)} /km`
                        : ''
                    }`
                  : `Rute • ${formatDistance(activeRoute?.totalDistanceM ?? 0)} • ${
                      activeRoute?.checkpoints.length ?? 0
                    } checkpoint`}
              </div>
            </div>
          </div>
        )}

        {/* Turn-by-turn banner saat aktif */}
        {tracking.status !== 'idle' && (tracking.isOffRoute || tracking.nextManeuver) && (
          <div className="space-y-2 pointer-events-auto">
            {tracking.isOffRoute ? (
              <div className="px-4 py-3 rounded-2xl bg-rose-600 text-white shadow-xl flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="text-xs sm:text-sm font-bold">
                  Keluar jalur sejauh {Math.round(tracking.offRouteDistM)} m — kembali ke garis biru
                </div>
              </div>
            ) : tracking.nextManeuver ? (
              <div className="px-4 py-3 rounded-2xl bg-accent text-white shadow-xl flex items-center gap-3">
                <Navigation className="w-5 h-5 shrink-0" aria-hidden="true" />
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
      </div>

      {/* Overlay bawah: pesan, kartu statistik, dan sheet kontrol gelap */}
      <div className="absolute inset-x-0 bottom-0 z-30 text-white">
        {tracking.gpsError && (
          <div
            role="alert"
            className="mx-4 mb-2 px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-semibold shadow-lg"
          >
            {tracking.gpsError}
          </div>
        )}
        {tracking.statusBanner && (
          <div
            role="status"
            className="mx-auto mb-2 w-fit max-w-[90vw] px-4 py-1.5 rounded-full bg-slate-900/95 text-white text-xs font-semibold shadow-lg text-center"
          >
            {tracking.statusBanner}
          </div>
        )}

        {tracking.status === 'idle' ? (
          <>
            {!sheetExpanded && <div className="px-4 mb-3 flex justify-end">{mapStyleButton}</div>}

            {/* Banner Pemulihan Draft Sesi jika tab tertutup paksa */}
            {savedDraft && (
              <div className="mx-3.5 mb-3 p-3.5 rounded-2xl bg-amber-50 border border-amber-300 shadow-xl space-y-2 text-xs text-amber-950">
                <div className="font-bold">Ditemukan sesi sebelumnya yang belum disimpan</div>
                <div className="text-[11px] text-amber-800 tabular-nums">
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
                    className="py-1.5 rounded-full border border-amber-400 text-amber-900 font-semibold cursor-pointer"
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

            {/* Kartu status GPS + 3 angka utama */}
            {!sheetExpanded && (
              <div
                className="mx-3.5 mb-3.5 rounded-[28px] shadow-2xl px-5 py-4 space-y-3"
                style={{ backgroundColor: SHEET_BG }}
              >
                <div role="status" aria-live="polite" className="text-center">
                  <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${idleStatus.tone}`}>
                    {gpsLockStatus === 'searching' && (
                      <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    )}
                    {idleStatus.text}
                  </div>
                  {idleStatus.sub && (
                    <div className="mt-0.5 text-[11px] text-white/50 leading-snug">{idleStatus.sub}</div>
                  )}
                </div>

                <div className="grid grid-cols-[1fr_1.3fr_1fr] gap-2 pt-1">
                  <IdleStat label="Waktu" value={formatDuration(0)} />
                  <IdleStat
                    label="Rata2 split (/km)"
                    value={formatPace(0)}
                  />
                  <IdleStat label="Jarak (km)" value={formatDistanceKm(0)} />
                </div>

                {gpsLockStatus === 'weak' && gpsFix && (
                  <button
                    type="button"
                    onClick={() => start('gps', true)}
                    className="btn-press w-full py-2 rounded-full border border-amber-400/40 bg-amber-400/15 text-amber-200 font-semibold text-xs cursor-pointer"
                  >
                    Tetap mulai dengan sinyal lemah (±{Math.round(gpsFix.accuracy)} m)
                  </button>
                )}
                {(gpsLockStatus === 'denied' || gpsLockStatus === 'unavailable') && (
                  <button
                    type="button"
                    onClick={() => setGpsRetrySeq((n) => n + 1)}
                    className="btn-press w-full py-2 rounded-full border border-white/15 bg-white/10 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    Coba Lagi
                  </button>
                )}
              </div>
            )}

            {/* Dock kontrol utama */}
            <div
              data-lenis-prevent
              className="rounded-t-[28px] shadow-2xl max-h-[78dvh] overflow-y-auto overscroll-contain pb-safe-lg"
              style={{ backgroundColor: SHEET_BG }}
            >
              <button
                type="button"
                onTouchStart={(e) => {
                  const t = e.currentTarget;
                  sheetDragRef.current = { start: e.touches[0].clientY, moved: false };
                }}
                onTouchMove={(e) => {
                  const d = sheetDragRef.current;
                  if (!d) return;
                  const dy = e.touches[0].clientY - d.start;
                  if (Math.abs(dy) > 8) d.moved = true;
                  if (sheetExpanded && dy > 0) {
                    e.preventDefault();
                  }
                }}
                onTouchEnd={(e) => {
                  const d = sheetDragRef.current;
                  if (!d) return;
                  sheetDragRef.current = null;
                  if (d.moved) return;
                  setSheetExpanded((v) => !v);
                }}
                onMouseDown={(e) => {
                  sheetDragRef.current = { start: e.clientY, moved: false };
                  const node = e.currentTarget;
                  const onMove = (ev: MouseEvent) => {
                    const d = sheetDragRef.current;
                    if (!d) return;
                    const dy = ev.clientY - d.start;
                    if (Math.abs(dy) > 8) d.moved = true;
                    if (sheetExpanded && dy > 0) {
                      ev.preventDefault();
                    }
                  };
                  const onUp = (ev: MouseEvent) => {
                    const d = sheetDragRef.current;
                    if (!d) return;
                    sheetDragRef.current = null;
                    document.removeEventListener('mousemove', onMove);
                    document.removeEventListener('mouseup', onUp);
                    if (d.moved) return;
                    setSheetExpanded((v) => !v);
                  };
                  document.addEventListener('mousemove', onMove);
                  document.addEventListener('mouseup', onUp);
                }}
                aria-expanded={sheetExpanded}
                aria-controls="record-options"
                className="w-full pt-2.5 pb-1 flex flex-col items-center gap-0.5 cursor-grab active:cursor-grabbing"
              >
                <div
                ref={sheetTouchZoneRef}
                className="mx-auto h-1 w-10 rounded-full bg-white/30 touch-none"
                aria-hidden="true"
              />
                {sheetExpanded ? (
                  <ChevronDown className="w-4 h-4 text-white/45" aria-hidden="true" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-white/45" aria-hidden="true" />
                )}
                <span className="sr-only">
                  {sheetExpanded ? 'Sembunyikan opsi' : 'Tampilkan opsi'}
                </span>
              </button>

              <div className="grid grid-cols-3 items-center px-5 pt-1 pb-3">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedActivity((a) => (a === 'run' ? 'walk' : 'run'))
                  }
                  aria-label={`Jenis olahraga: ${
                    selectedActivity === 'run' ? 'Lari' : 'Jalan Kaki'
                  }. Ketuk untuk ganti.`}
                  className="flex flex-col items-center gap-1.5 py-1 rounded-2xl cursor-pointer hover:bg-white/[0.05] transition"
                >
                  <span className="w-12 h-12 flex items-center justify-center text-accent" aria-hidden="true">
                    {selectedActivity === 'run' ? (
                      <RunnerIcon className="w-8 h-8" filled />
                    ) : (
                      <WalkerIcon className="w-8 h-8" filled />
                    )}
                  </span>
                  <span className="text-sm font-medium text-white">
                    {selectedActivity === 'run' ? 'Berlari' : 'Jalan Kaki'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => start('gps')}
                  disabled={!gpsReady}
                  aria-disabled={!gpsReady}
                  aria-label={gpsReady ? 'Mulai aktivitas' : `Belum bisa mulai: ${idleStatus.text}`}
                  className={`mx-auto w-16 h-16 rounded-full flex items-center justify-center transition ${
                    gpsReady
                      ? 'bg-accent text-white hover:bg-[var(--accent-hover)] active:scale-95 cursor-pointer'
                      : 'bg-white/15 text-white/60 cursor-not-allowed'
                  }`}
                >
                  {gpsLockStatus === 'searching' ? (
                    <Loader2 className="w-6 h-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Play className="w-7 h-7 fill-current ml-0.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleAddRoute}
                  aria-label="Tambah atau pilih rute"
                  className="flex flex-col items-center gap-1.5 py-1 rounded-2xl cursor-pointer hover:bg-white/[0.05] transition"
                >
                  <span className="w-12 h-12 flex items-center justify-center text-white" aria-hidden="true">
                    <RoutePinIcon className="w-7 h-7" />
                  </span>
                  <span className="text-sm font-medium text-white text-center leading-tight">
                    Tambah Rute
                  </span>
                </button>
              </div>

              {sheetExpanded && (
                <div id="record-options" className="border-t border-white/10 pt-1">
                  <OptionButton
                    icon={<RoutePinIcon className="w-6 h-6" />}
                    title="Rute & Checkpoint"
                    subtitle={routeSummary}
                    onClick={() => setRouteOpen((v) => !v)}
                    ariaExpanded={routeOpen}
                    trailing={
                      routeOpen ? (
                        <ChevronUp className="w-5 h-5 text-white/45" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-white/45" aria-hidden="true" />
                      )
                    }
                  />

                  {routeOpen && (
                    <div id="record-route-panel" className="px-5 pb-3 space-y-3">
                      <div>
                        <label
                          htmlFor="record-route"
                          className="block text-[11px] font-semibold text-white/55 mb-1"
                        >
                          Pilih rute untuk sesi ini
                        </label>
                        <select
                          id="record-route"
                          ref={routeSelectRef}
                          value={selectedRouteId}
                          onChange={(e) => setSelectedRouteId(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white [&>option]:text-slate-900 [&>option]:bg-white"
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

                      {resolvedRoute && resolvedRoute.checkpoints.length > 0 && (
                        <details className="rounded-2xl bg-white/[0.06] border border-white/10 overflow-hidden">
                          <summary className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                              <CheckpointFlagIcon className="w-3.5 h-3.5 text-accent" filled />
                              Checkpoint rute ({resolvedRoute.checkpoints.length})
                            </span>
                            <span className="text-[11px] font-semibold text-white/55 tabular-nums">
                              {plannedCheckpointEstimate
                                ? `Est. ${formatDuration(plannedCheckpointEstimate.totalEstimatedDurationS)}`
                                : 'Lihat'}
                            </span>
                          </summary>
                          <ol
                            data-lenis-prevent
                            className="px-3.5 max-h-40 overflow-y-auto overscroll-contain divide-y divide-white/10 border-t border-white/10"
                          >
                            {plannedCheckpointEstimate
                              ? plannedCheckpointEstimate.checkpoints.map((est, idx) => (
                                  <li
                                    key={est.checkpoint.id}
                                    className="flex items-center justify-between gap-2 text-[11px] py-2"
                                  >
                                    <span className="min-w-0 truncate font-semibold text-white">
                                      {idx + 1}. {est.checkpoint.label}
                                      <span className="ml-1 font-normal text-white/50">
                                        ({CHECKPOINT_CATEGORY_LABELS[est.checkpoint.category]})
                                      </span>
                                    </span>
                                    <span className="shrink-0 tabular-nums text-white">
                                      {formatDistance(est.distanceFromStartM)}
                                      <span className="text-white/50">
                                        {' '}
                                        • {formatDuration(est.estimatedArrivalS)}
                                      </span>
                                    </span>
                                  </li>
                                ))
                              : resolvedRoute.checkpoints.map((cp, idx) => (
                                  <li
                                    key={cp.id}
                                    className="flex items-center justify-between gap-2 text-[11px] py-2"
                                  >
                                    <span className="truncate font-semibold text-white">
                                      {idx + 1}. {cp.label}
                                    </span>
                                    <span className="shrink-0 text-white/50">
                                      {CHECKPOINT_CATEGORY_LABELS[cp.category]}
                                    </span>
                                  </li>
                                ))}
                          </ol>
                          <p className="px-3.5 py-2.5 text-[10px] text-white/45 border-t border-white/10">
                            Checkpoint otomatis terdeteksi saat kamu melewatinya; suara arah aktif selama sesi.
                          </p>
                        </details>
                      )}
                    </div>
                  )}

                  {hrControl && <div className="px-5 py-3">{hrControl}</div>}

                  {user && (
                    <>
                      <ToggleOption
                        icon={<Volume2 className="w-6 h-6" />}
                        title="Panduan suara"
                        subtitle="Arahan belokan & checkpoint"
                        checked={user.voiceEnabled ?? true}
                        onChange={(next) => updateProfile({ voiceEnabled: next })}
                      />
                      <ToggleOption
                        icon={<Pause className="w-6 h-6" />}
                        title="Jeda otomatis"
                        subtitle="Hitung berhenti saat kamu diam"
                        checked={user.autoPause ?? true}
                        onChange={(next) => updateProfile({ autoPause: next })}
                      />
                    </>
                  )}

                  <OptionButton
                    icon={<PlayCircle className="w-6 h-6" />}
                    title="Coba simulasi"
                    subtitle={
                      resolvedRoute
                        ? `Tanpa GPS • ${resolvedRoute.title}`
                        : 'Tanpa GPS • rute contoh Jakarta Pusat'
                    }
                    onClick={() => start('simulation')}
                  />
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="px-4 mb-3 flex justify-end">{mapStyleButton}</div>

            <div
              data-lenis-prevent
              className="rounded-t-[28px] shadow-2xl px-5 pt-3 pb-safe-lg space-y-4 max-h-[72dvh] overflow-y-auto overscroll-contain"
              style={{ backgroundColor: SHEET_BG }}
            >
              <div className="mx-auto h-1 w-10 rounded-full bg-white/30" aria-hidden="true" />

              {tracking.isAutoPaused && (
                <div className="px-3.5 py-2 rounded-xl bg-amber-400/15 border border-amber-400/25 text-center text-[11px] font-semibold text-amber-200">
                  Auto-pause aktif — timer akan lanjut otomatis saat kamu bergerak lagi.
                </div>
              )}

              {/* 4 Metrik Besar: Waktu, Jarak, Pace, Heart Rate */}
              <div className="grid grid-cols-4 gap-2 text-center">
                <div>
                  <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                    <StopwatchIcon className="w-3.5 h-3.5" />
                    Waktu
                  </div>
                  <div className="text-xl sm:text-3xl font-extrabold tabular-nums text-white">
                    {formatDuration(tracking.movingS)}
                  </div>
                </div>
                <div>
                  <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                    <DistanceIcon className="w-3.5 h-3.5" />
                    Jarak
                  </div>
                  <div className="text-xl sm:text-3xl font-extrabold tabular-nums text-[#4da8ff]">
                    {formatDistance(tracking.distanceM)}
                  </div>
                </div>
                <div>
                  <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                    <PaceIcon className="w-3.5 h-3.5" />
                    Pace
                  </div>
                  <div className="text-xl sm:text-3xl font-extrabold tabular-nums text-white">
                    {formatPace(tracking.currentPaceSecPerKm)}
                  </div>
                </div>
                <div>
                  <div className="inline-flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                    <HeartPulse className="w-3.5 h-3.5" />
                    HR
                  </div>
                  <div
                    className={`text-xl sm:text-3xl font-extrabold tabular-nums ${
                      tracking.heartRateBpm != null ? 'text-rose-400' : 'text-white/45'
                    }`}
                  >
                    {tracking.heartRateBpm ?? '--'}
                  </div>
                </div>
              </div>

              {/* Elevasi & progres checkpoint */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-white/55 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <ElevationIcon className="w-3.5 h-3.5" />
                  Elevasi{' '}
                  <strong className="text-white">{formatElevation(tracking.elevationGainM)}</strong>
                  {tracking.currentAltitudeM != null && (
                    <span>({Math.round(tracking.currentAltitudeM)} m dpl)</span>
                  )}
                </span>
                <span>
                  Checkpoint{' '}
                  <strong className="text-white">
                    {passedIds.length}/{activeRoute?.checkpoints.length ?? 0}
                  </strong>
                </span>
                {tracking.heartRateSource !== 'none' && (
                  <span>
                    HR:{' '}
                    <strong className="text-white">
                      {tracking.heartRateSource === 'sensor' ? 'Sensor BLE' : 'Simulasi'}
                    </strong>
                  </span>
                )}
              </div>

              {hrControl}

              {/* Next Checkpoint + Manual Check-in */}
              {nextCheckpoint && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-accent/20 border border-accent/40">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckpointFlagIcon className="w-4 h-4 text-[#4da8ff] shrink-0" filled />
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-bold text-[#7cc0ff]">
                        Checkpoint Berikutnya ({passedIds.length + 1}/{activeRoute?.checkpoints.length})
                      </div>
                      <div className="text-sm font-bold truncate text-white">
                        {nextCheckpoint.label}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => tracking.manualCheckInCheckpoint(nextCheckpoint)}
                    className="btn-press shrink-0 px-3.5 py-1.5 rounded-full bg-accent text-white text-xs font-bold cursor-pointer"
                  >
                    Check-in
                  </button>
                </div>
              )}

              {/* Tombol Besar Pause / Resume & Stop */}
              <div className="flex items-center justify-center gap-6 pt-1">
                {tracking.status === 'recording' ? (
                  <button
                    onClick={() => tracking.pauseSession()}
                    className="w-16 h-16 rounded-full bg-accent text-white shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition motion-reduce:transition-none motion-reduce:active:scale-100"
                    aria-label="Jeda"
                  >
                    <Pause className="w-7 h-7 fill-current" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    onClick={() => tracking.resumeSession()}
                    className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition motion-reduce:transition-none motion-reduce:active:scale-100"
                    aria-label="Lanjutkan"
                  >
                    <Play className="w-7 h-7 fill-current ml-0.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  onClick={() => {
                    if (confirm('Akhiri sesi latihan sekarang dan buka ringkasan?')) {
                      tracking.stopAndPrepareSummary();
                    }
                  }}
                  className="w-16 h-16 rounded-full bg-rose-500 hover:bg-rose-600 text-white shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition motion-reduce:transition-none motion-reduce:active:scale-100"
                  aria-label="Selesai"
                >
                  <Square className="w-6 h-6 fill-current" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function IdleStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 text-left">
      <div className="text-2xl font-extrabold tabular-nums leading-tight text-white">{value}</div>
      <div className="mt-1 text-[11px] text-white/55 leading-tight">{label}</div>
    </div>
  );
}

function OptionButton({
  icon,
  title,
  subtitle,
  onClick,
  trailing,
  ariaExpanded,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
  trailing?: React.ReactNode;
  ariaExpanded?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={ariaExpanded}
      className="w-full px-5 py-3 flex items-center gap-4 text-left hover:bg-white/[0.05] transition cursor-pointer"
    >
      <span className="text-white shrink-0" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-white truncate">{title}</span>
        <span className="block text-sm text-white/55 truncate">{subtitle}</span>
      </span>
      {trailing}
    </button>
  );
}

function ToggleOption({
  icon,
  title,
  subtitle,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="px-5 py-3 flex items-center gap-4">
      <span className="text-white shrink-0" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-white">{title}</span>
        <span className="block text-sm text-white/55">{subtitle}</span>
      </span>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}
