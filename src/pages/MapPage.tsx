import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Undo2,
  Trash2,
  Save,
  Play,
  Download,
  Upload,
  Loader2,
  Crosshair,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Search,
  X,
  LocateFixed,
  RefreshCw,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import { MapCanvas } from '../components/map/MapCanvas';
import { DistanceIcon, MapFoldIcon, RoutePinIcon } from '../components/ui/SportIcons';
import { useMapStore } from '../store/useMapStore';
import { useDataStore } from '../store/useDataStore';
import { useAuthStore } from '../store/useAuthStore';
import { formatDistance, formatDuration, formatPace } from '../lib/geo/distance';
import {
  defaultPaceForActivity,
  estimateRouteCheckpoints,
} from '../lib/geo/routeInsights';
import { downloadTextFile, exportRouteToGpx, parseGpx } from '../lib/geo/gpx';
import { searchPlaces, type GeocodeResult } from '../lib/routing/geocode';
import {
  ALLEY_MODE_INFO,
  CHECKPOINT_CATEGORY_LABELS,
} from '../lib/labels';
import type { AlleyMode, CheckpointCategory, SavedRoute } from '../types/domain';

const ALLEY_KEYS: AlleyMode[] = ['prefer_alleys', 'balanced', 'avoid_alleys'];
const CP_KEYS: CheckpointCategory[] = ['start', 'checkpoint', 'water', 'interval', 'finish'];

type GeoStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

const LAST_CENTER_KEY = 'mymaps_last_map_center_v1';

function readSavedMapCenter(): [number, number] | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LAST_CENTER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as [number, number];
    if (Array.isArray(parsed) && parsed.length === 2 && Number.isFinite(parsed[0]) && Number.isFinite(parsed[1])) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function MapPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const { routes, saveRoute, deleteRoute } = useDataStore();
  const mapStore = useMapStore();

  const [tab, setTab] = useState<'measure' | 'saved'>('measure');
  const [panelOpen, setPanelOpen] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [userAccuracyM, setUserAccuracyM] = useState<number | null>(null);
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [followMe, setFollowMe] = useState(false);
  const [geoActive, setGeoActive] = useState(false);
  const [geoRetrySeq, setGeoRetrySeq] = useState(0);
  const [estimatedPace, setEstimatedPace] = useState(() =>
    defaultPaceForActivity(mapStore.activityType)
  );
  const [toast, setToast] = useState<string | null>(null);
  const [expandedCpId, setExpandedCpId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const followMeRef = useRef(false);
  followMeRef.current = followMe;

  // Search state (bisa dibuka otomatis dari ikon Search di header lewat ?search=1)
  const [searchOpen, setSearchOpen] = useState(() => searchParams.get('search') === '1');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (searchParams.get('search') === '1') {
      setSearchOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const savedCenter = useMemo(() => readSavedMapCenter(), []);

  const [localMapStyle, setLocalMapStyle] = useState<'liberty' | 'bright' | 'dark'>(
    user?.theme === 'dark' ? 'dark' : user?.mapStyle || 'liberty'
  );
  const prevThemeRef = useRef(user?.theme);
  useEffect(() => {
    if (prevThemeRef.current === user?.theme) return;
    prevThemeRef.current = user?.theme;
    setLocalMapStyle(user?.theme === 'dark' ? 'dark' : user?.mapStyle || 'liberty');
  }, [user?.theme, user?.mapStyle]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const cycleMapStyle = () => {
    const order: ('liberty' | 'bright' | 'dark')[] = ['liberty', 'bright', 'dark'];
    const next = order[(order.indexOf(localMapStyle) + 1) % order.length];
    setLocalMapStyle(next);
    showToast(
      next === 'liberty' ? 'Peta: Detail Jalan' : next === 'bright' ? 'Peta: Terang' : 'Peta: Gelap'
    );
  };

  useEffect(() => {
    if (!saveModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSaveModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveModalOpen]);

  // Lokasi real-time hanya aktif setelah pengguna menekan tombol Lokasi.
  useEffect(() => {
    if (!geoActive) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('unavailable');
      setGeoError('Browser ini tidak mendukung GPS.');
      return;
    }
    setGeoStatus('requesting');
    setGeoError(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setUserAccuracyM(Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null);
        setGeoStatus('active');
        setGeoError(null);
      },
      (err) => {
        if (err.code === 1) {
          setGeoStatus('denied');
          setGeoError('Izin lokasi ditolak. Aktifkan di pengaturan browser lalu tekan Coba Lagi.');
          setFollowMe(false);
        } else {
          setGeoStatus('unavailable');
          setGeoError('Sinyal GPS belum tersedia. Pindah ke area terbuka lalu tekan Coba Lagi.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [geoActive, geoRetrySeq]);

  useEffect(() => {
    setEstimatedPace(defaultPaceForActivity(mapStore.activityType));
  }, [mapStore.activityType]);

  const checkpointEstimate = useMemo(
    () =>
      estimateRouteCheckpoints(
        mapStore.coordinates,
        mapStore.checkpoints,
        estimatedPace
      ),
    [mapStore.coordinates, mapStore.checkpoints, estimatedPace]
  );

  // Map lookup untuk menggabungkan daftar checkpoint + estimasi menjadi 1 timeline rapi
  const estimateByCpId = useMemo(() => {
    const map = new Map<string, (typeof checkpointEstimate.checkpoints)[number]>();
    for (const est of checkpointEstimate.checkpoints) {
      map.set(est.checkpoint.id, est);
    }
    return map;
  }, [checkpointEstimate]);

  useEffect(() => {
    if (!searchOpen || searchQuery.trim().length < 3) {
      setSearchResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchPlaces(searchQuery, controller.signal);
        setSearchResults(res);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, searchOpen]);

  const handleSelectPlace = (place: GeocodeResult) => {
    setFlyToTarget({ lat: place.lat, lng: place.lng, zoom: 17, seq: Date.now() });
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
    showToast(`Peta dipindah ke ${place.shortName}`);
  };

  const handleMapClick = async (lat: number, lng: number) => {
    if (tab !== 'measure') return;
    if (searchOpen) {
      setSearchOpen(false);
      return;
    }
    if (mapStore.tapMode === 'checkpoint') {
      const cat = mapStore.defaultCheckpointCategory;
      const num = mapStore.checkpoints.length + 1;
      mapStore.addCheckpoint({
        label:
          cat === 'start'
            ? 'Start'
            : cat === 'finish'
            ? 'Finish'
            : cat === 'water'
            ? `Pos Air ${num}`
            : cat === 'interval'
            ? `Interval ${num}`
            : `Checkpoint ${num}`,
        category: cat,
        lat,
        lng,
        radiusM: user?.checkpointRadiusM ?? 20,
        notes: '',
      });
      showToast('Checkpoint ditambahkan');
    } else {
      await mapStore.addWaypoint(lat, lng);
    }
  };

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('unavailable');
      setGeoError('Browser ini tidak mendukung GPS.');
      return;
    }
    if (!geoActive) {
      setGeoActive(true);
      setFollowMe(true);
      showToast('Mengaktifkan lokasi GPS...');
      return;
    }
    if (geoStatus === 'denied' || geoStatus === 'unavailable') {
      setFollowMe(true);
      setGeoRetrySeq((n) => n + 1);
      return;
    }
    setFollowMe(true);
    if (userPos) {
      setFlyToTarget({ lat: userPos.lat, lng: userPos.lng, zoom: 17, seq: Date.now() });
      showToast('Mengikuti lokasi kamu');
    }
  };

  const handleMapDrag = () => {
    if (!followMeRef.current) return;
    setFollowMe(false);
  };

  const buildCurrentRouteRecord = (idOverride?: string): SavedRoute => {
    const now = new Date().toISOString();
    return {
      id: idOverride || mapStore.activeRouteId || crypto.randomUUID(),
      userId: user?.id || 'local-user',
      title: mapStore.title.trim() || `Rute ${formatDistance(mapStore.totalDistanceM)}`,
      description: mapStore.description.trim(),
      activityType: mapStore.activityType,
      routingMode: mapStore.routingMode,
      alleyMode: mapStore.alleyMode,
      totalDistanceM: mapStore.totalDistanceM,
      waypoints: mapStore.waypoints,
      coordinates: mapStore.coordinates,
      maneuvers: mapStore.maneuvers,
      checkpoints: mapStore.checkpoints,
      isShared: false,
      createdAt: now,
      updatedAt: now,
    };
  };

  const handleSaveRoute = async (andUseInProgram = false) => {
    if (!user) return;
    if (mapStore.coordinates.length < 2) {
      showToast('Ketuk minimal 2 titik di peta dulu');
      return;
    }
    const record = buildCurrentRouteRecord();
    await saveRoute(record, Boolean(user.isLocalDemo));
    mapStore.loadRouteIntoBuilder(record);
    setSaveModalOpen(false);
    if (andUseInProgram) {
      navigate(`/programs?tab=builder&routeId=${encodeURIComponent(record.id)}`);
    } else {
      showToast('Rute & checkpoint tersimpan!');
    }
  };

  const handleStartLiveWithCurrent = () => {
    if (mapStore.coordinates.length < 2) {
      navigate('/record');
      return;
    }
    const tempRoute = buildCurrentRouteRecord(mapStore.activeRouteId || `temp-${Date.now()}`);
    navigate('/record', { state: { inlineRoute: tempRoute, activityType: tempRoute.activityType } });
  };

  const handleImportGpx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    try {
      const text = await file.text();
      const parsed = parseGpx(text);
      if (parsed.coordinates.length < 2) {
        showToast('File GPX tidak memuat cukup koordinat.');
        return;
      }
      const now = new Date().toISOString();
      const imported: SavedRoute = {
        id: crypto.randomUUID(),
        userId: user.id,
        title: parsed.title,
        description: `Diimpor dari ${file.name}`,
        activityType: 'run',
        routingMode: 'manual',
        alleyMode: 'prefer_alleys',
        totalDistanceM: parsed.totalDistanceM,
        waypoints: [],
        coordinates: parsed.coordinates,
        maneuvers: [],
        checkpoints: parsed.checkpoints,
        isShared: false,
        createdAt: now,
        updatedAt: now,
      };
      await saveRoute(imported, Boolean(user.isLocalDemo));
      mapStore.loadRouteIntoBuilder(imported);
      setTab('measure');
      setFitTrigger((n) => n + 1);
      showToast(`Rute "${parsed.title}" diimpor`);
    } catch {
      showToast('Gagal membaca file GPX.');
    } finally {
      e.target.value = '';
    }
  };

  const estDurationS = checkpointEstimate.totalEstimatedDurationS;

  return (
    <div className="relative h-[calc(100vh-7.5rem)] min-h-[540px] flex flex-col overflow-hidden">
      {/* Top Bar Simpel: hanya Switcher + Tombol Cari */}
      <div className="absolute top-3 inset-x-3 z-20 space-y-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="flex-1 inline-flex items-center p-1 rounded-full bg-card/95 shadow-lg border border-hairline backdrop-blur-sm">
            <button
              onClick={() => setTab('measure')}
              aria-pressed={tab === 'measure'}
              className={`btn-press flex-1 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                tab === 'measure' ? 'bg-accent text-white' : 'text-muted hover:text-ink'
              }`}
            >
              Buat Rute
            </button>
            <button
              onClick={() => setTab('saved')}
              aria-pressed={tab === 'saved'}
              className={`btn-press flex-1 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                tab === 'saved' ? 'bg-accent text-white' : 'text-muted hover:text-ink'
              }`}
            >
              Rute Saya ({routes.length})
            </button>
          </div>

          <button
            onClick={() => setSearchOpen((v) => !v)}
            title="Cari alamat atau lokasi"
            aria-label={searchOpen ? 'Tutup pencarian' : 'Cari alamat'}
            aria-expanded={searchOpen}
            className="btn-press w-10 h-10 rounded-full bg-card/95 shadow-lg border border-hairline flex items-center justify-center text-ink cursor-pointer shrink-0"
          >
            {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>
        </div>

        {/* Kolom Pencarian (hanya muncul saat ikon Cari ditekan) */}
        {searchOpen && (
          <div className="pointer-events-auto bg-card border border-hairline rounded-2xl shadow-xl p-2 space-y-1.5">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-subtle">
              <Search className="w-4 h-4 text-muted shrink-0" />
              <input
                autoFocus
                type="search"
                aria-label="Cari jalan, taman, atau kota"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari jalan, taman, atau kota..."
                className="flex-1 bg-transparent text-sm focus:outline-none text-ink"
              />
              {searching && <Loader2 className="w-4 h-4 animate-spin text-muted motion-reduce:animate-none" aria-hidden="true" />}
            </div>
            {searchResults.length > 0 && (
              <div data-lenis-prevent className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-48 overflow-y-auto">
                {searchResults.map((item) => (
                  <button
                    key={item.placeId}
                    onClick={() => handleSelectPlace(item)}
                    className="w-full text-left px-3 py-2 hover:bg-subtle rounded-lg cursor-pointer"
                  >
                    <div className="text-xs font-bold text-ink">{item.shortName}</div>
                    <div className="text-[11px] text-muted truncate">{item.displayName}</div>
                  </button>
                ))}
              </div>
            )}
            {searchQuery.trim().length >= 3 && !searching && searchResults.length === 0 && (
              <p className="text-[11px] text-muted px-3 py-1.5">Lokasi tidak ditemukan.</p>
            )}
          </div>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="absolute top-16 left-1/2 -translate-x-1/2 z-30 max-w-[90vw] text-center px-4 py-2 rounded-full bg-slate-900/92 text-white text-xs font-semibold shadow-lg pointer-events-none"
        >
          {toast}
        </div>
      )}

      {/* Map Canvas */}
      <div className="flex-1 relative">
        <MapCanvas
          center={
            mapStore.coordinates[0] ||
            (userPos ? [userPos.lng, userPos.lat] : savedCenter || [106.8295, -6.1975])
          }
          styleKey={localMapStyle}
          routeCoordinates={mapStore.coordinates}
          waypoints={mapStore.waypoints}
          checkpoints={mapStore.checkpoints}
          currentPosition={userPos}
          onMapClick={handleMapClick}
          onCheckpointDragEnd={
            tab === 'measure'
              ? (id, lat, lng) => {
                  mapStore.updateCheckpoint(id, { lat, lng });
                  showToast('Posisi checkpoint diperbarui');
                }
              : undefined
          }
          onViewCenterChange={(lng, lat) => {
            try {
              localStorage.setItem(LAST_CENTER_KEY, JSON.stringify([lng, lat]));
            } catch {
              // ignore storage errors
            }
          }}
          onUserInteract={handleMapDrag}
          fitBoundsTrigger={fitTrigger}
          flyToTarget={flyToTarget}
          followUser={followMe}
        />

        {/* Banner error GPS bila ada */}
        {(geoStatus === 'denied' || geoStatus === 'unavailable') && geoError && (
          <div className="absolute top-16 inset-x-3 z-20 flex justify-center">
            <div
              role="alert"
              className="max-w-md flex items-center gap-2 px-3 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/95 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100 shadow-lg text-[11px]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="flex-1">{geoError}</span>
              <button
                type="button"
                onClick={() => {
                  setFollowMe(true);
                  setGeoRetrySeq((n) => n + 1);
                }}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Ulangi
              </button>
            </div>
          </div>
        )}

        {/* Status titik lokasi (kecil & tenang di kiri bawah) */}
        {geoStatus === 'active' && userPos && (
          <div className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-card/95 shadow-md border border-hairline text-[11px] font-semibold text-ink">
            <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Lokasi aktif {userAccuracyM != null ? `• ±${Math.round(userAccuracyM)} m` : ''}
          </div>
        )}

        {/* Hanya 2 tombol peta mengambang di kanan bawah: Gaya Peta & Lokasi GPS */}
        <div className="absolute bottom-3 right-3 z-20 flex flex-col gap-2">
          <button
            type="button"
            onClick={cycleMapStyle}
            title="Ganti gaya peta"
            aria-label="Ganti gaya peta"
            className="btn-press w-10 h-10 rounded-full bg-card/95 shadow-lg border border-hairline flex items-center justify-center text-ink cursor-pointer"
          >
            <Layers className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleLocateMe}
            title={followMe ? 'Mengikuti lokasi saya' : 'Pindahkan ke lokasi saya'}
            aria-label="Pindahkan peta ke lokasi saya"
            aria-pressed={followMe}
            className={`btn-press relative w-10 h-10 rounded-full shadow-lg border flex items-center justify-center cursor-pointer ${
              followMe
                ? 'bg-accent text-white border-accent'
                : 'bg-card/95 border-hairline text-ink'
            }`}
          >
            {geoStatus === 'requesting' && !userPos ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : followMe ? (
              <LocateFixed className="w-4 h-4" />
            ) : (
              <Crosshair className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Bottom Sheet Rapi & Sederhana */}
      {tab === 'measure' ? (
        <div className="relative z-20 bg-card border-t border-hairline rounded-t-3xl shadow-2xl">
          {/* Header 3 angka tenang + toggle buka/tutup */}
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-expanded={panelOpen}
            className="w-full px-5 py-3 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-5 tabular-nums">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Jarak
                </div>
                <div className="text-xl font-extrabold text-accent-safe leading-tight">
                  {formatDistance(mapStore.totalDistanceM)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Est. Waktu
                </div>
                <div className="text-base font-extrabold text-ink leading-tight">
                  {formatDuration(estDurationS)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Checkpoint
                </div>
                <div className="text-base font-extrabold text-ink leading-tight">
                  {mapStore.checkpoints.length}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-muted">
              {mapStore.computing && <Loader2 className="w-4 h-4 animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" />}
              {panelOpen ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
            </div>
          </button>

          {panelOpen && (
            <div
              data-lenis-prevent
              className="px-4 pb-4 space-y-3 max-h-[46vh] overflow-y-auto overscroll-contain"
            >
              {/* Status bila sedang mengedit rute tersimpan */}
              {mapStore.activeRouteId && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-accent-soft text-[11px] text-accent-safe">
                  <span className="truncate">
                    Edit: <strong>{mapStore.title || 'Rute'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => mapStore.clearBuilder()}
                    className="font-bold underline shrink-0 cursor-pointer"
                  >
                    Rute Baru
                  </button>
                </div>
              )}

              {/* 1 Segmented Control Saja: Tambah Jalur vs Tambah Checkpoint */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-subtle border border-hairline">
                <button
                  type="button"
                  onClick={() => mapStore.setMeta({ tapMode: 'waypoint' })}
                  aria-pressed={mapStore.tapMode === 'waypoint'}
                  className={`py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    mapStore.tapMode === 'waypoint'
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <DistanceIcon className="w-4 h-4" />
                  Tambah Jalur
                </button>
                <button
                  type="button"
                  onClick={() => mapStore.setMeta({ tapMode: 'checkpoint' })}
                  aria-pressed={mapStore.tapMode === 'checkpoint'}
                  className={`py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    mapStore.tapMode === 'checkpoint'
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <RoutePinIcon className="w-4 h-4" />
                  Tambah Checkpoint
                </button>
              </div>

              {/* 1 kalimat petunjuk singkat */}
              <p className="text-[11px] text-muted text-center">
                {mapStore.tapMode === 'checkpoint'
                  ? 'Ketuk peta untuk menandai pos cek. Jarak & estimasi waktu dihitung otomatis.'
                  : mapStore.segmentMode === 'manual'
                  ? 'Ketuk peta untuk menarik garis lurus manual (gang buntu / jalur baru).'
                  : 'Ketuk peta untuk menambah titik rute mengikuti jalan & gang.'}
              </p>

              {/* Pilihan cepat kategori checkpoint hanya muncul saat mode Checkpoint */}
              {mapStore.tapMode === 'checkpoint' && (
                <div className="flex flex-wrap justify-center gap-1.5">
                  {CP_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => mapStore.setMeta({ defaultCheckpointCategory: key })}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                        mapStore.defaultCheckpointCategory === key
                          ? 'bg-accent-soft border-accent text-accent-safe'
                          : 'border-hairline text-muted'
                      }`}
                    >
                      {CHECKPOINT_CATEGORY_LABELS[key]}
                    </button>
                  ))}
                </div>
              )}

              {/* Baris link ringkas + toggle Opsi Lanjutan */}
              <div className="flex items-center justify-between text-[11px] px-1">
                <div className="flex items-center gap-3 text-muted font-semibold">
                  <button
                    type="button"
                    onClick={mapStore.undoWaypoint}
                    disabled={mapStore.waypoints.length === 0}
                    className="inline-flex items-center gap-1 hover:text-ink disabled:opacity-40 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={mapStore.closeLoop}
                    disabled={mapStore.waypoints.length < 2}
                    className="hover:text-ink disabled:opacity-40 cursor-pointer"
                  >
                    Tutup Loop
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Hapus semua titik rute dan checkpoint yang sedang dibuat?')) {
                        mapStore.clearBuilder();
                        showToast('Rute dibersihkan');
                      }
                    }}
                    disabled={mapStore.waypoints.length === 0 && mapStore.checkpoints.length === 0}
                    className="hover:text-rose-500 disabled:opacity-40 cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="inline-flex items-center gap-1 font-semibold text-accent-safe cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  Opsi jalur
                </button>
              </div>

              {/* Opsi Lanjutan (tersembunyi agar tampilan utama tetap lega) */}
              {showAdvanced && (
                <div className="p-3 rounded-2xl bg-subtle border border-hairline space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => mapStore.setMeta({ segmentMode: 'snap', tapMode: 'waypoint' })}
                      className={`py-1.5 rounded-xl font-semibold border cursor-pointer ${
                        mapStore.segmentMode === 'snap'
                          ? 'bg-accent text-white border-accent'
                          : 'bg-card border-hairline text-muted'
                      }`}
                    >
                      Ikuti Jalan/Gang
                    </button>
                    <button
                      type="button"
                      onClick={() => mapStore.setMeta({ segmentMode: 'manual', tapMode: 'waypoint' })}
                      className={`py-1.5 rounded-xl font-semibold border cursor-pointer ${
                        mapStore.segmentMode === 'manual'
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                          : 'bg-card border-hairline text-muted'
                      }`}
                    >
                      Garis Manual
                    </button>
                  </div>
                  {mapStore.segmentMode === 'snap' && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {ALLEY_KEYS.map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => mapStore.setAlleyMode(key)}
                          className={`py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            mapStore.alleyMode === key
                              ? 'is-selected-soft'
                              : 'bg-card border-hairline text-muted'
                          }`}
                        >
                          {ALLEY_MODE_INFO[key].label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {mapStore.warnings.length > 0 && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{mapStore.warnings[0]}</span>
                </div>
              )}

              {/* Daftar Checkpoint & Estimasi (Digabung jadi 1 timeline rapi!) */}
              {mapStore.checkpoints.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-xs font-extrabold text-ink">
                      Checkpoint & Estimasi
                    </span>
                    <span className="text-[11px] font-bold text-accent-safe tabular-nums">
                      Pace {formatPace(estimatedPace)} /km
                    </span>
                  </div>

                  {mapStore.coordinates.length >= 2 && (
                    <input
                      aria-label="Atur pace estimasi"
                      type="range"
                      min={240}
                      max={840}
                      step={5}
                      value={Math.min(840, Math.max(240, estimatedPace))}
                      onChange={(e) => setEstimatedPace(Number(e.target.value))}
                      className="w-full accent-accent"
                    />
                  )}

                  <ol className="space-y-1.5">
                    {mapStore.checkpoints.map((cp, idx) => {
                      const est = estimateByCpId.get(cp.id);
                      const expanded = expandedCpId === cp.id;
                      return (
                        <li
                          key={cp.id}
                          className="rounded-xl bg-subtle border border-hairline overflow-hidden"
                        >
                          <div className="flex items-center gap-2.5 px-3 py-2 text-xs">
                            <span className="w-5 h-5 rounded-full bg-hero-flat dark:bg-slate-200 text-white dark:text-slate-900 text-[10px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => setExpandedCpId(expanded ? null : cp.id)}
                              className="flex-1 text-left min-w-0 cursor-pointer"
                            >
                              <div className="font-bold text-ink truncate">{cp.label}</div>
                              <div className="text-[10px] text-muted tabular-nums">
                                {est
                                  ? `${formatDistance(est.distanceFromStartM)} • Tiba ~${formatDuration(est.estimatedArrivalS)}`
                                  : CHECKPOINT_CATEGORY_LABELS[cp.category]}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedCpId(expanded ? null : cp.id)}
                              aria-label={`Ubah ${cp.label}`}
                              className="p-1 text-muted hover:text-ink cursor-pointer"
                            >
                              {expanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => mapStore.removeCheckpoint(cp.id)}
                              aria-label={`Hapus ${cp.label}`}
                              className="p-1 text-muted hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {expanded && (
                            <div className="px-3 pb-3 pt-2 border-t border-hairline bg-card space-y-2 text-[11px]">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-semibold text-muted mb-0.5">
                                    Nama
                                  </label>
                                  <input
                                    value={cp.label}
                                    onChange={(e) =>
                                      mapStore.updateCheckpoint(cp.id, { label: e.target.value })
                                    }
                                    className="w-full px-2 py-1 rounded-lg bg-subtle border border-hairline font-semibold"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-muted mb-0.5">
                                    Jenis
                                  </label>
                                  <select
                                    value={cp.category}
                                    onChange={(e) =>
                                      mapStore.updateCheckpoint(cp.id, {
                                        category: e.target.value as CheckpointCategory,
                                      })
                                    }
                                    className="w-full px-2 py-1 rounded-lg bg-subtle border border-hairline"
                                  >
                                    {CP_KEYS.map((k) => (
                                      <option key={k} value={k}>
                                        {CHECKPOINT_CATEGORY_LABELS[k]}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold text-muted mb-0.5">
                                  Radius Deteksi ({cp.radiusM} m)
                                </label>
                                <input
                                  type="range"
                                  min={10}
                                  max={50}
                                  value={cp.radiusM}
                                  onChange={(e) =>
                                    mapStore.updateCheckpoint(cp.id, {
                                      radiusM: Number(e.target.value),
                                    })
                                  }
                                  className="w-full accent-accent"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold text-muted mb-0.5">
                                  Catatan Jalur
                                </label>
                                <input
                                  value={cp.notes}
                                  onChange={(e) =>
                                    mapStore.updateCheckpoint(cp.id, { notes: e.target.value })
                                  }
                                  placeholder="Mis. gang sempit / pos air / portal tutup malam"
                                  className="w-full px-2 py-1 rounded-lg bg-subtle border border-hairline"
                                />
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}

              {/* 2 Aksi Utama yang Jelas */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSaveModalOpen(true)}
                  disabled={mapStore.coordinates.length < 2}
                  className="btn-press inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full border border-hairline bg-subtle text-ink font-bold text-xs cursor-pointer disabled:opacity-40"
                >
                  <Save className="w-4 h-4" />
                  Simpan Rute
                </button>
                <button
                  type="button"
                  onClick={handleStartLiveWithCurrent}
                  className="btn-press inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-accent text-white font-bold text-xs cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Mulai Latihan
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          data-lenis-prevent
          className="relative z-20 bg-card border-t border-hairline rounded-t-3xl shadow-2xl p-4 space-y-3 max-h-[52vh] overflow-y-auto overscroll-contain"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold">Rute Tersimpan</h2>
              <p className="text-[11px] text-muted">
                Pilih rute untuk latihan atau tautkan ke jadwal Program.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".gpx,application/gpx+xml"
                className="hidden"
                onChange={handleImportGpx}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-press shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-subtle border border-hairline text-ink text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Impor GPX
              </button>
            </div>
          </div>

          {routes.length === 0 ? (
            <p className="text-xs text-muted text-center py-6">
              Belum ada rute tersimpan. Buat di tab <strong>Buat Rute</strong> atau impor file GPX.
            </p>
          ) : (
            routes.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-2xl bg-subtle border border-hairline space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-ink truncate">{r.title}</span>
                      {r.id.startsWith('demo-') && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                          Contoh
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted tabular-nums">
                      {formatDistance(r.totalDistanceM)} • {r.checkpoints.length} checkpoint
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        mapStore.loadRouteIntoBuilder(r);
                        setTab('measure');
                        setFitTrigger((n) => n + 1);
                      }}
                      className="p-2 rounded-lg text-muted hover:bg-card hover:text-ink cursor-pointer"
                      title="Edit di Peta"
                      aria-label={`Edit rute ${r.title} di peta`}
                    >
                      <MapFoldIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `${r.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.gpx`,
                          exportRouteToGpx(r),
                          'application/gpx+xml'
                        )
                      }
                      className="p-2 rounded-lg text-muted hover:bg-card hover:text-ink cursor-pointer"
                      title="Ekspor GPX"
                      aria-label={`Ekspor rute ${r.title} ke GPX`}
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Hapus rute "${r.title}"?`)) {
                          deleteRoute(r.id, Boolean(user?.isLocalDemo));
                        }
                      }}
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="Hapus rute"
                      aria-label={`Hapus rute ${r.title}`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/programs?tab=builder&routeId=${encodeURIComponent(r.id)}`)}
                    className="btn-press py-2 rounded-full bg-card border border-hairline text-ink text-xs font-bold cursor-pointer"
                  >
                    Pakai di Program
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate('/record', { state: { routeId: r.id, activityType: r.activityType } })
                    }
                    className="btn-press py-2 rounded-full bg-accent text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Mulai
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Simpan Rute */}
      {saveModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSaveModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-route-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-card border border-hairline p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="save-route-title" className="text-lg font-extrabold">
                Simpan Rute
              </h3>
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                aria-label="Tutup simpan rute"
                className="p-2 -mr-2 rounded-lg text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center py-2.5 px-2 rounded-xl bg-subtle border border-hairline tabular-nums">
              <div>
                <div className="text-[10px] font-semibold uppercase text-muted">Jarak</div>
                <div className="text-sm font-extrabold text-accent-safe">
                  {formatDistance(mapStore.totalDistanceM)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-muted">Est. Waktu</div>
                <div className="text-sm font-extrabold text-ink">{formatDuration(estDurationS)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-muted">Checkpoint</div>
                <div className="text-sm font-extrabold text-ink">{mapStore.checkpoints.length}</div>
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="save-route-name" className="text-xs font-semibold text-muted">
                  Nama Rute
                </label>
                <input
                  id="save-route-name"
                  autoFocus
                  value={mapStore.title}
                  onChange={(e) => mapStore.setMeta({ title: e.target.value })}
                  placeholder="Contoh: Loop Gang Pagi"
                  className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm"
                />
              </div>
              <div role="group" aria-label="Jenis aktivitas rute" className="grid grid-cols-2 gap-2">
                {(['run', 'walk'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={mapStore.activityType === t}
                    onClick={() => mapStore.setMeta({ activityType: t })}
                    className={`py-2 rounded-full text-xs font-bold border cursor-pointer ${
                      mapStore.activityType === t
                        ? 'bg-accent text-white border-accent'
                        : 'border-hairline text-muted'
                    }`}
                  >
                    {t === 'run' ? 'Lari / Jogging' : 'Jalan Kaki'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSaveRoute(false)}
                className="btn-press py-2.5 rounded-full border border-hairline bg-subtle text-ink text-xs font-bold cursor-pointer"
              >
                Simpan Saja
              </button>
              <button
                type="button"
                onClick={() => handleSaveRoute(true)}
                className="btn-press py-2.5 rounded-full bg-accent text-white text-xs font-bold cursor-pointer"
              >
                Simpan & Ke Program
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
