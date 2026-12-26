import { create } from 'zustand';
import type {
  ActivityType,
  Checkpoint,
  CheckpointLog,
  FilteredTrackPoint,
  RawGpsPoint,
  RouteManeuver,
  SavedRoute,
  TrackPoint,
  WorkoutSession,
} from '../types/domain';
import { calculateSplits, estimateCalories, vincentyDistanceM } from '../lib/geo/distance';
import { updateElevationGain } from '../lib/geo/elevation';
import { filterGpsPoint } from '../lib/geo/gpsFilter';
import {
  checkCheckpointArrival,
  computeOffRouteStatus,
  findNextManeuver,
} from '../lib/geo/geofence';
import { nextManeuverCue, type ManeuverCueStage } from '../lib/navigationVoice';
import { connectHeartRateSensor, type HeartRateConnection } from '../lib/heartRate';
import { speakId, vibratePattern } from '../lib/speech';
import { releaseWakeLock, requestWakeLock } from '../lib/wakeLock';

export type TrackingStatus = 'idle' | 'recording' | 'paused' | 'finished';
export type HeartRateSource = 'none' | 'sensor' | 'simulation';

interface ActiveProgramLink {
  programId: string;
  programDayId: string;
  title: string;
  targetDistanceM: number;
}

function simulateHeartRate(distanceM: number, activityType: ActivityType): number {
  const base = activityType === 'run' ? 140 : 110;
  const drift = Math.min(14, distanceM / 140);
  const wave = Math.sin(distanceM / 130) * 10 + Math.sin(distanceM / 37) * 4;
  return Math.round(Math.min(190, Math.max(68, base + drift + wave)));
}

function simulateAltitudeM(distanceM: number): number {
  return 42 + 9 * Math.sin(distanceM / 220) + 4 * Math.sin(distanceM / 80);
}

const DRAFT_KEY = 'mymaps_tracking_draft_v1';

export interface TrackingDraft {
  status: 'paused' | 'finished';
  mode: 'gps' | 'simulation';
  activityType: ActivityType;
  targetRoute: SavedRoute | null;
  programLink: ActiveProgramLink | null;
  weightKg: number;
  startedAtMs: number;
  elapsedS: number;
  movingS: number;
  distanceM: number;
  lastAccuracyM: number | null;
  headingDeg: number | null;
  currentPos: { lat: number; lng: number } | null;
  lastFilteredPoint: FilteredTrackPoint | null;
  track: TrackPoint[];
  currentAltitudeM: number | null;
  elevationGainM: number;
  altitudeRefM: number | null;
  checkpointLogs: CheckpointLog[];
  lastCpTimeS: number;
  lastCpDistM: number;
  lastAnnouncedKm: number;
  passedManeuverIdx: number;
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  gpsMaxAccuracyM: number;
  autoPause: boolean;
  savedAtMs: number;
}

export function readTrackingDraft(): TrackingDraft | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TrackingDraft;
    if (!parsed || typeof parsed.startedAtMs !== 'number') return null;
    if ((parsed.track?.length ?? 0) === 0 && (parsed.movingS ?? 0) < 5) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearTrackingDraft(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}

function writeTrackingDraft(s: TrackingState, statusOverride?: 'paused' | 'finished'): void {
  if (s.status === 'idle' || !s.startedAtMs) return;
  if (s.track.length === 0 && s.movingS < 5) return;
  try {
    if (typeof localStorage === 'undefined') return;
    const draft: TrackingDraft = {
      status: statusOverride ?? (s.status === 'finished' ? 'finished' : 'paused'),
      mode: s.mode,
      activityType: s.activityType,
      targetRoute: s.targetRoute,
      programLink: s.programLink,
      weightKg: s.weightKg,
      startedAtMs: s.startedAtMs,
      elapsedS: s.elapsedS,
      movingS: s.movingS,
      distanceM: s.distanceM,
      lastAccuracyM: s.lastAccuracyM,
      headingDeg: s.headingDeg,
      currentPos: s.currentPos,
      lastFilteredPoint: s.lastFilteredPoint,
      track: s.track.slice(-5000),
      currentAltitudeM: s.currentAltitudeM,
      elevationGainM: s.elevationGainM,
      altitudeRefM: s.altitudeRefM,
      checkpointLogs: s.checkpointLogs,
      lastCpTimeS: s.lastCpTimeS,
      lastCpDistM: s.lastCpDistM,
      lastAnnouncedKm: s.lastAnnouncedKm,
      passedManeuverIdx: s.passedManeuverIdx,
      voiceEnabled: s.voiceEnabled,
      vibrationEnabled: s.vibrationEnabled,
      gpsMaxAccuracyM: s.gpsMaxAccuracyM,
      autoPause: s.autoPause,
      savedAtMs: Date.now(),
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Abaikan quota error
  }
}

interface TrackingState {
  status: TrackingStatus;
  mode: 'gps' | 'simulation';
  activityType: ActivityType;
  targetRoute: SavedRoute | null;
  programLink: ActiveProgramLink | null;
  weightKg: number;

  startedAtMs: number | null;
  elapsedS: number;
  movingS: number;
  distanceM: number;
  currentPaceSecPerKm: number | null;
  lastAccuracyM: number | null;
  headingDeg: number | null;
  currentPos: { lat: number; lng: number } | null;

  lastFilteredPoint: FilteredTrackPoint | null;
  track: TrackPoint[]; // [lng, lat, ts, distM, altitudeM?, heartRateBpm?]

  // Elevasi
  currentAltitudeM: number | null;
  elevationGainM: number;
  altitudeRefM: number | null;

  // Heart rate real-time
  heartRateBpm: number | null;
  heartRateSource: HeartRateSource;
  heartRateDeviceName: string | null;
  heartRateConnecting: boolean;
  heartRateError: string | null;
  heartRateLastAtMs: number | null;

  checkpointLogs: CheckpointLog[];
  lastCpTimeS: number;
  lastCpDistM: number;
  lastAnnouncedKm: number;

  isOffRoute: boolean;
  offRouteDistM: number;
  nextManeuver: RouteManeuver | null;
  nextManeuverDistM: number;
  passedManeuverIdx: number;
  voiceCueManeuverIndex: number;
  voiceCueStage: ManeuverCueStage | null;

  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  gpsMaxAccuracyM: number;
  autoPause: boolean;
  isAutoPaused: boolean;
  lastMoveAtMs: number | null;
  simulationCompleted: boolean;

  gpsError: string | null;
  statusBanner: string | null;

  startSession: (opts: {
    activityType: ActivityType;
    route?: SavedRoute | null;
    programLink?: ActiveProgramLink | null;
    mode?: 'gps' | 'simulation';
    voiceEnabled?: boolean;
    vibrationEnabled?: boolean;
    gpsMaxAccuracyM?: number;
    autoPause?: boolean;
    weightKg?: number;
    initialFix?: RawGpsPoint | null;
  }) => Promise<void>;
  pauseSession: () => void;
  resumeSession: () => void;
  resumeFromSummary: () => void;
  restoreDraft: (draft: TrackingDraft) => void;
  stopAndPrepareSummary: () => void;
  resetSession: () => void;
  manualCheckInCheckpoint: (cp: Checkpoint) => void;
  toggleVoice: () => void;
  dismissBanner: () => void;
  connectHeartRate: () => Promise<void>;
  disconnectHeartRate: () => void;
  getBuildSessionPayload: (
    userId: string,
    meta: { title: string; rpeRating: number; feeling: 'great' | 'good' | 'ok' | 'tired'; notes: string }
  ) => WorkoutSession;
}

let watchId: number | null = null;
let timerInterval: number | null = null;
let simInterval: number | null = null;
let simProgressM = 0;
let hrConnection: HeartRateConnection | null = null;

function clearAllTimers() {
  if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  if (timerInterval !== null) {
    window.clearInterval(timerInterval);
    timerInterval = null;
  }
  if (simInterval !== null) {
    window.clearInterval(simInterval);
    simInterval = null;
  }
}

function closeHeartRateSensor() {
  if (hrConnection) {
    hrConnection.disconnect();
    hrConnection = null;
  }
}

export const useTrackingStore = create<TrackingState>((set, get) => {
  const ensureTimerRunning = () => {
    if (timerInterval !== null) return;
    timerInterval = window.setInterval(() => {
      const s = get();
      if (s.status === 'recording') {
        if (s.mode === 'simulation' && s.simulationCompleted) {
          return;
        }
        const idleMs = s.lastMoveAtMs ? Date.now() - s.lastMoveAtMs : 0;
        const signalHealthy =
          s.lastAccuracyM !== null && s.lastAccuracyM <= s.gpsMaxAccuracyM;
        const shouldAutoPause =
          s.autoPause &&
          s.mode === 'gps' &&
          signalHealthy &&
          s.track.length >= 2 &&
          idleMs >= 12000;
        const nextElapsed = s.elapsedS + 1;
        if (shouldAutoPause) {
          set({
            elapsedS: nextElapsed,
            isAutoPaused: true,
            statusBanner: s.isAutoPaused ? s.statusBanner : 'Auto-pause: berhenti sementara',
          });
        } else {
          set({ elapsedS: nextElapsed, movingS: s.movingS + 1, isAutoPaused: false });
        }
        if (nextElapsed % 5 === 0) writeTrackingDraft(get());
      } else if (s.status === 'paused') {
        set({ elapsedS: s.elapsedS + 1 });
      }
    }, 1000);
  };

  const ensureGpsWatchRunning = () => {
    if (watchId !== null) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      set({ gpsError: 'Browser ini tidak mendukung Geolocation API.' });
      return;
    }
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        processRawPoint({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp || Date.now(),
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          altitude: pos.coords.altitude,
        });
      },
      (err) => {
        set({
          gpsError:
            err.code === 1
              ? 'Izin lokasi ditolak. Aktifkan izin GPS di browser lalu coba lagi.'
              : 'Sinyal GPS belum tersedia. Pastikan GPS aktif atau coba Mode Simulasi.',
        });
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
  };

  const processRawPoint = (raw: RawGpsPoint) => {
    const state = get();
    if (state.status !== 'recording') return;

    set({ lastAccuracyM: raw.accuracy });

    const res = filterGpsPoint(state.lastFilteredPoint, raw, {
      maxAccuracyM: state.gpsMaxAccuracyM,
      maxSpeedMps: 12,
      minMoveM: state.mode === 'simulation' ? 0.5 : 2.5,
    });

    if (!res.accepted || !res.point) {
      // Jangan memicu auto-pause palsu akibat sinyal GPS buruk di gang sempit
      if (res.reason === 'low_accuracy' && state.isAutoPaused) {
        set({ isAutoPaused: false });
      }
      return;
    }

    const pt = res.point;
    const wasAutoPaused = state.isAutoPaused;
    const pos = { lat: pt.smoothedLat, lng: pt.smoothedLng };

    const elevation = updateElevationGain(state.altitudeRefM, state.elevationGainM, raw.altitude, 1.0);
    const isSimulatedHr = state.mode === 'simulation' && state.heartRateSource !== 'sensor';
    const pointHr = isSimulatedHr
      ? simulateHeartRate(pt.cumulativeDistanceM, state.activityType)
      : state.heartRateBpm;

    const nextTrack: TrackPoint[] = [
      ...state.track,
      [
        pt.smoothedLng,
        pt.smoothedLat,
        pt.timestamp,
        pt.cumulativeDistanceM,
        raw.altitude ?? null,
        pointHr ?? null,
      ],
    ];

    // Hitung pace instan dari 5 titik terakhir (atau sejak awal)
    let currentPace: number | null =
      state.movingS > 10 && pt.cumulativeDistanceM > 30
        ? state.movingS / (pt.cumulativeDistanceM / 1000)
        : null;
    if (nextTrack.length >= 6) {
      const a = nextTrack[nextTrack.length - 6];
      const b = nextTrack[nextTrack.length - 1];
      const dd = b[3] - a[3];
      const dt = (b[2] - a[2]) / 1000;
      if (dd >= 15 && dt >= 3) {
        currentPace = dt / (dd / 1000);
      }
    }

    // Check km audio cue
    const fullKm = Math.floor(pt.cumulativeDistanceM / 1000);
    let lastAnnouncedKm = state.lastAnnouncedKm;
    let statusBanner = state.statusBanner;
    if (fullKm > lastAnnouncedKm) {
      lastAnnouncedKm = fullKm;
      const paceStr = currentPace
        ? `${Math.floor(currentPace / 60)} menit ${Math.round(currentPace % 60)} detik`
        : '';
      speakId(
        `Kilometer ${fullKm} tercapai. ${paceStr ? `Pace ${paceStr} per kilometer.` : ''}`,
        state.voiceEnabled
      );
      vibratePattern([120, 60, 120], state.vibrationEnabled);
      statusBanner = `Kilometer ${fullKm} tercapai!`;
    }

    // Check off-route, maneuver, dan suara arah
    let isOffRoute = false;
    let offRouteDistM = 0;
    let nextManeuver = state.nextManeuver;
    let nextManeuverDistM = state.nextManeuverDistM;
    let passedManeuverIdx = state.passedManeuverIdx;
    let voiceCueManeuverIndex = state.voiceCueManeuverIndex;
    let voiceCueStage = state.voiceCueStage;

    if (state.targetRoute && state.targetRoute.coordinates.length >= 2) {
      const off = computeOffRouteStatus(pos, state.targetRoute.coordinates, 35);
      isOffRoute = off.isOffRoute;
      offRouteDistM = off.distanceM;
      if (off.isOffRoute && !state.isOffRoute) {
        speakId('Peringatan, Anda keluar dari jalur rute.', state.voiceEnabled);
        vibratePattern([200, 100, 200], state.vibrationEnabled);
      }
      const man = findNextManeuver(pos, state.targetRoute.maneuvers, state.passedManeuverIdx);
      nextManeuver = man.maneuver;
      nextManeuverDistM = man.distanceM;
      passedManeuverIdx = man.index;

      const cue = nextManeuverCue({
        maneuver: man.maneuver,
        distanceM: man.distanceM,
        maneuverIndex: man.index,
        lastAnnouncedIndex: state.voiceCueManeuverIndex,
        lastAnnouncedStage: state.voiceCueStage,
      });
      if (cue) {
        voiceCueManeuverIndex = cue.maneuverIndex;
        voiceCueStage = cue.stage;
        speakId(cue.text, state.voiceEnabled);
        vibratePattern([90, 40, 90], state.vibrationEnabled);
      }
    }

    // Check checkpoint geofence arrival
    const cpLogs = [...state.checkpointLogs];
    let lastCpTimeS = state.lastCpTimeS;
    let lastCpDistM = state.lastCpDistM;

    if (state.targetRoute?.checkpoints?.length) {
      for (const cp of state.targetRoute.checkpoints) {
        if (cpLogs.some((l) => l.checkpointId === cp.id)) continue;
        // Skip finish auto-checkin when distance is still tiny on loop route
        if (cp.category === 'finish' && pt.cumulativeDistanceM < 120) continue;
        const arr = checkCheckpointArrival(pos, cp);
        if (arr.arrived) {
          cpLogs.push({
            checkpointId: cp.id,
            label: cp.label,
            category: cp.category,
            arrivedAt: new Date(pt.timestamp).toISOString(),
            elapsedS: state.movingS,
            splitDistanceM: pt.cumulativeDistanceM - lastCpDistM,
            splitDurationS: state.movingS - lastCpTimeS,
            method: 'auto_geofence',
          });
          lastCpTimeS = state.movingS;
          lastCpDistM = pt.cumulativeDistanceM;
          statusBanner = `Tiba di Checkpoint: ${cp.label}`;
          speakId(`Checkpoint ${cp.label} terlewati.`, state.voiceEnabled);
          vibratePattern([180, 80, 180], state.vibrationEnabled);
          break;
        }
      }
    }

    set({
      lastFilteredPoint: pt,
      currentPos: pos,
      headingDeg: raw.heading ?? state.headingDeg,
      track: nextTrack,
      distanceM: pt.cumulativeDistanceM,
      currentPaceSecPerKm: currentPace,
      currentAltitudeM: raw.altitude ?? state.currentAltitudeM,
      elevationGainM: elevation.gainM,
      altitudeRefM: elevation.referenceAltitudeM,
      heartRateBpm: pointHr,
      heartRateSource: isSimulatedHr ? 'simulation' : state.heartRateSource,
      lastAnnouncedKm,
      isOffRoute,
      offRouteDistM,
      nextManeuver,
      nextManeuverDistM,
      passedManeuverIdx,
      voiceCueManeuverIndex,
      voiceCueStage,
      checkpointLogs: cpLogs,
      lastCpTimeS,
      lastCpDistM,
      lastMoveAtMs: Date.now(),
      isAutoPaused: false,
      statusBanner: wasAutoPaused ? 'Auto-resume: kamu bergerak lagi' : statusBanner,
    });
    writeTrackingDraft(get());
  };

  const interpolateAlongCoords = (
    coords: [number, number][],
    targetDistM: number
  ): { lat: number; lng: number; done: boolean } => {
    let acc = 0;
    for (let i = 1; i < coords.length; i++) {
      const a = { lat: coords[i - 1][1], lng: coords[i - 1][0] };
      const b = { lat: coords[i][1], lng: coords[i][0] };
      const seg = vincentyDistanceM(a, b);
      if (acc + seg >= targetDistM && seg > 0) {
        const r = (targetDistM - acc) / seg;
        return {
          lat: a.lat + r * (b.lat - a.lat),
          lng: a.lng + r * (b.lng - a.lng),
          done: false,
        };
      }
      acc += seg;
    }
    const last = coords[coords.length - 1];
    return { lat: last[1], lng: last[0], done: true };
  };

  return {
    status: 'idle',
    mode: 'gps',
    activityType: 'run',
    targetRoute: null,
    programLink: null,
    weightKg: 65,
    startedAtMs: null,
    elapsedS: 0,
    movingS: 0,
    distanceM: 0,
    currentPaceSecPerKm: null,
    lastAccuracyM: null,
    headingDeg: null,
    currentPos: null,
    lastFilteredPoint: null,
    track: [],
    currentAltitudeM: null,
    elevationGainM: 0,
    altitudeRefM: null,
    heartRateBpm: null,
    heartRateSource: 'none',
    heartRateDeviceName: null,
    heartRateConnecting: false,
    heartRateError: null,
    heartRateLastAtMs: null,
    checkpointLogs: [],
    lastCpTimeS: 0,
    lastCpDistM: 0,
    lastAnnouncedKm: 0,
    isOffRoute: false,
    offRouteDistM: 0,
    nextManeuver: null,
    nextManeuverDistM: 0,
    passedManeuverIdx: 0,
    voiceCueManeuverIndex: -1,
    voiceCueStage: null,
    voiceEnabled: true,
    vibrationEnabled: true,
    gpsMaxAccuracyM: 25,
    autoPause: true,
    isAutoPaused: false,
    lastMoveAtMs: null,
    simulationCompleted: false,
    gpsError: null,
    statusBanner: null,

    startSession: async (opts) => {
      clearAllTimers();
      const mode = opts.mode || 'gps';
      const nowMs = Date.now();
      const voiceEnabled = opts.voiceEnabled ?? true;
      const vibrationEnabled = opts.vibrationEnabled ?? true;
      const prev = get();
      const sensorActive = hrConnection !== null && prev.heartRateSource === 'sensor';

      set({
        status: 'recording',
        mode,
        activityType: opts.activityType,
        targetRoute: opts.route || null,
        programLink: opts.programLink || null,
        weightKg: opts.weightKg && opts.weightKg > 0 ? opts.weightKg : 65,
        startedAtMs: nowMs,
        elapsedS: 0,
        movingS: 0,
        distanceM: 0,
        currentPaceSecPerKm: null,
        lastAccuracyM: mode === 'simulation' ? 4 : null,
        headingDeg: 0,
        currentPos: null,
        lastFilteredPoint: null,
        track: [],
        currentAltitudeM: null,
        elevationGainM: 0,
        altitudeRefM: null,
        heartRateBpm: sensorActive
          ? prev.heartRateBpm
          : mode === 'simulation'
          ? simulateHeartRate(0, opts.activityType)
          : null,
        heartRateSource: sensorActive ? 'sensor' : mode === 'simulation' ? 'simulation' : 'none',
        heartRateDeviceName: sensorActive ? prev.heartRateDeviceName : null,
        heartRateError: null,
        heartRateLastAtMs: sensorActive ? prev.heartRateLastAtMs : null,
        checkpointLogs: [],
        lastCpTimeS: 0,
        lastCpDistM: 0,
        lastAnnouncedKm: 0,
        isOffRoute: false,
        offRouteDistM: 0,
        nextManeuver: opts.route?.maneuvers?.[0] || null,
        nextManeuverDistM: 0,
        passedManeuverIdx: 0,
        voiceCueManeuverIndex: -1,
        voiceCueStage: null,
        voiceEnabled,
        vibrationEnabled,
        gpsMaxAccuracyM: opts.gpsMaxAccuracyM ?? 25,
        autoPause: opts.autoPause ?? true,
        isAutoPaused: false,
        lastMoveAtMs: nowMs,
        simulationCompleted: false,
        gpsError: null,
        statusBanner:
          mode === 'simulation' ? 'Simulasi GPS berjalan (tanpa GPS asli)' : 'Pelacakan GPS dimulai',
      });

      await requestWakeLock();
      speakId(
        opts.activityType === 'run' ? 'Sesi lari dimulai.' : 'Sesi jalan kaki dimulai.',
        voiceEnabled
      );

      ensureTimerRunning();

      if (mode === 'simulation') {
        const simCoords: [number, number][] =
          opts.route && opts.route.coordinates.length >= 2
            ? opts.route.coordinates
            : [
                [106.8286, -6.1965],
                [106.8297, -6.1961],
                [106.8305, -6.1969],
                [106.8312, -6.1981],
                [106.8303, -6.1991],
                [106.8292, -6.1989],
                [106.8281, -6.1980],
                [106.8286, -6.1965],
              ];
        simProgressM = 0;
        const speedMps = opts.activityType === 'run' ? 4.2 : 2.1; // simulasi ~2.5x nyaman dites

        // Titik awal
        processRawPoint({
          lat: simCoords[0][1],
          lng: simCoords[0][0],
          accuracy: 5,
          timestamp: Date.now(),
          altitude: simulateAltitudeM(0),
        });

        simInterval = window.setInterval(() => {
          const s = get();
          if (s.status !== 'recording') return;
          simProgressM += speedMps * 2.5;
          const pt = interpolateAlongCoords(simCoords, simProgressM);
          processRawPoint({
            lat: pt.lat,
            lng: pt.lng,
            accuracy: 5,
            timestamp: Date.now(),
            altitude: simulateAltitudeM(simProgressM),
          });
          if (pt.done) {
            set({
              simulationCompleted: true,
              statusBanner: 'Simulasi selesai melewati rute — tekan tombol berhenti untuk simpan.',
            });
            clearInterval(simInterval!);
            simInterval = null;
          }
        }, 700);
        return;
      }

      // Real GPS Geolocation
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        set({ gpsError: 'Browser ini tidak mendukung Geolocation API.' });
        return;
      }

      if (opts.initialFix) {
        processRawPoint({
          ...opts.initialFix,
          timestamp: opts.initialFix.timestamp || Date.now(),
        });
      }

      ensureGpsWatchRunning();
    },

    pauseSession: () => {
      if (get().status !== 'recording') return;
      set({ status: 'paused', isAutoPaused: false, statusBanner: 'Latihan dijeda' });
      writeTrackingDraft(get(), 'paused');
      speakId('Latihan dijeda', get().voiceEnabled);
    },

    resumeSession: () => {
      if (get().status !== 'paused') return;
      set({
        status: 'recording',
        isAutoPaused: false,
        lastMoveAtMs: Date.now(),
        statusBanner: 'Melanjutkan latihan',
      });
      ensureTimerRunning();
      if (get().mode === 'gps') ensureGpsWatchRunning();
      void requestWakeLock();
      speakId('Melanjutkan latihan', get().voiceEnabled);
    },

    resumeFromSummary: () => {
      if (get().status !== 'finished') return;
      set({
        status: 'paused',
        isAutoPaused: false,
        statusBanner: 'Sesi dibuka kembali (jeda) — tekan Lanjutkan bila siap.',
      });
      ensureTimerRunning();
      if (get().mode === 'gps') ensureGpsWatchRunning();
      writeTrackingDraft(get(), 'paused');
    },

    restoreDraft: (draft) => {
      clearAllTimers();
      set({
        status: draft.status,
        mode: draft.mode,
        activityType: draft.activityType,
        targetRoute: draft.targetRoute,
        programLink: draft.programLink,
        weightKg: draft.weightKg,
        startedAtMs: draft.startedAtMs,
        elapsedS: draft.elapsedS,
        movingS: draft.movingS,
        distanceM: draft.distanceM,
        currentPaceSecPerKm:
          draft.distanceM > 30 ? draft.movingS / (draft.distanceM / 1000) : null,
        lastAccuracyM: draft.lastAccuracyM,
        headingDeg: draft.headingDeg,
        currentPos: draft.currentPos,
        lastFilteredPoint: draft.lastFilteredPoint,
        track: draft.track,
        currentAltitudeM: draft.currentAltitudeM,
        elevationGainM: draft.elevationGainM,
        altitudeRefM: draft.altitudeRefM,
        checkpointLogs: draft.checkpointLogs,
        lastCpTimeS: draft.lastCpTimeS,
        lastCpDistM: draft.lastCpDistM,
        lastAnnouncedKm: draft.lastAnnouncedKm,
        passedManeuverIdx: draft.passedManeuverIdx,
        voiceEnabled: draft.voiceEnabled,
        vibrationEnabled: draft.vibrationEnabled,
        gpsMaxAccuracyM: draft.gpsMaxAccuracyM,
        autoPause: draft.autoPause,
        isAutoPaused: false,
        simulationCompleted: draft.mode === 'simulation',
        gpsError: null,
        statusBanner:
          draft.status === 'paused'
            ? 'Sesi sebelumnya dipulihkan (jeda)'
            : 'Ringkasan sesi sebelumnya dipulihkan',
      });
      if (draft.status === 'paused') {
        ensureTimerRunning();
      }
    },

    stopAndPrepareSummary: () => {
      clearAllTimers();
      closeHeartRateSensor();
      releaseWakeLock();
      set({
        status: 'finished',
        statusBanner: null,
        heartRateSource: 'none',
        heartRateDeviceName: null,
        heartRateConnecting: false,
        heartRateError: null,
      });
      writeTrackingDraft(get(), 'finished');
      speakId('Latihan selesai. Hebat!', get().voiceEnabled);
    },

    resetSession: () => {
      clearAllTimers();
      closeHeartRateSensor();
      releaseWakeLock();
      clearTrackingDraft();
      set({
        status: 'idle',
        startedAtMs: null,
        elapsedS: 0,
        movingS: 0,
        distanceM: 0,
        currentPaceSecPerKm: null,
        lastAccuracyM: null,
        currentPos: null,
        track: [],
        lastFilteredPoint: null,
        currentAltitudeM: null,
        elevationGainM: 0,
        altitudeRefM: null,
        heartRateBpm: null,
        heartRateSource: 'none',
        heartRateDeviceName: null,
        heartRateConnecting: false,
        heartRateError: null,
        heartRateLastAtMs: null,
        checkpointLogs: [],
        lastCpTimeS: 0,
        lastCpDistM: 0,
        lastAnnouncedKm: 0,
        isOffRoute: false,
        offRouteDistM: 0,
        nextManeuver: null,
        nextManeuverDistM: 0,
        passedManeuverIdx: 0,
        voiceCueManeuverIndex: -1,
        voiceCueStage: null,
        gpsError: null,
        statusBanner: null,
        isAutoPaused: false,
        lastMoveAtMs: null,
        simulationCompleted: false,
      });
    },

    manualCheckInCheckpoint: (cp) => {
      const s = get();
      if (s.checkpointLogs.some((l) => l.checkpointId === cp.id)) return;
      const log: CheckpointLog = {
        checkpointId: cp.id,
        label: cp.label,
        category: cp.category,
        arrivedAt: new Date().toISOString(),
        elapsedS: s.movingS,
        splitDistanceM: s.distanceM - s.lastCpDistM,
        splitDurationS: s.movingS - s.lastCpTimeS,
        method: 'manual_checkin',
      };
      set({
        checkpointLogs: [...s.checkpointLogs, log],
        lastCpDistM: s.distanceM,
        lastCpTimeS: s.movingS,
        statusBanner: `Check-in manual: ${cp.label}`,
      });
      writeTrackingDraft(get());
      speakId(`Check-in manual ${cp.label}`, s.voiceEnabled);
      vibratePattern([100, 50, 100], s.vibrationEnabled);
    },

    toggleVoice: () => set((s) => ({ voiceEnabled: !s.voiceEnabled })),
    dismissBanner: () => set({ statusBanner: null }),

    connectHeartRate: async () => {
      const current = get();
      if (current.heartRateConnecting || (hrConnection && current.heartRateSource === 'sensor')) {
        return;
      }
      set({ heartRateConnecting: true, heartRateError: null });
      try {
        const connection = await connectHeartRateSensor(
          (bpm) => {
            set({ heartRateBpm: bpm, heartRateSource: 'sensor', heartRateLastAtMs: Date.now() });
          },
          () => {
            hrConnection = null;
            const s = get();
            const useSim = s.status === 'recording' && s.mode === 'simulation';
            set({
              heartRateSource: useSim ? 'simulation' : 'none',
              heartRateDeviceName: null,
              heartRateBpm: useSim ? simulateHeartRate(s.distanceM, s.activityType) : null,
              heartRateError: 'Sensor heart rate terputus.',
            });
          }
        );
        hrConnection = connection;
        set({
          heartRateConnecting: false,
          heartRateSource: 'sensor',
          heartRateDeviceName: connection.deviceName,
          heartRateError: null,
        });
      } catch (err) {
        const errorName = err instanceof Error ? err.name : '';
        const message = err instanceof Error ? err.message : 'Gagal menghubungkan sensor heart rate.';
        set({
          heartRateConnecting: false,
          // Pengguna menutup dialog pemilih perangkat: bukan error.
          heartRateError: errorName === 'NotFoundError' ? null : message,
        });
      }
    },

    disconnectHeartRate: () => {
      closeHeartRateSensor();
      const s = get();
      const useSim = s.status === 'recording' && s.mode === 'simulation';
      set({
        heartRateSource: useSim ? 'simulation' : 'none',
        heartRateDeviceName: null,
        heartRateBpm: useSim ? simulateHeartRate(s.distanceM, s.activityType) : s.heartRateBpm,
        heartRateError: null,
      });
    },

    getBuildSessionPayload: (userId, meta) => {
      const s = get();
      const startedIso = new Date(s.startedAtMs || Date.now() - s.elapsedS * 1000).toISOString();
      const endedIso = new Date().toISOString();
      const avgPace = s.distanceM > 30 ? s.movingS / (s.distanceM / 1000) : null;
      const hrValues = s.track
        .map((p) => p[5])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
      const avgHeartRateBpm =
        hrValues.length > 0
          ? Math.round(hrValues.reduce((a, b) => a + b, 0) / hrValues.length)
          : null;
      const maxHeartRateBpm = hrValues.length > 0 ? Math.max(...hrValues) : null;

      return {
        id: crypto.randomUUID(),
        userId,
        routeId: s.targetRoute?.id || null,
        programId: s.programLink?.programId || null,
        programDayId: s.programLink?.programDayId || null,
        title:
          meta.title.trim() ||
          (s.activityType === 'run' ? 'Lari MyMaps' : 'Jalan Kaki MyMaps'),
        activityType: s.activityType,
        startedAt: startedIso,
        endedAt: endedIso,
        movingDurationS: Math.max(1, s.movingS),
        elapsedDurationS: Math.max(1, s.elapsedS),
        distanceM: s.distanceM,
        plannedDistanceM: s.targetRoute?.totalDistanceM ?? s.programLink?.targetDistanceM ?? null,
        avgPaceSecPerKm: avgPace,
        caloriesEst: estimateCalories(s.distanceM, s.activityType, s.weightKg),
        splits: calculateSplits(s.track, 1000),
        track: s.track,
        checkpointLogs: s.checkpointLogs,
        elevationGainM: Math.round(s.elevationGainM),
        avgHeartRateBpm,
        maxHeartRateBpm,
        rpeRating: meta.rpeRating,
        feeling: meta.feeling,
        notes: meta.notes,
        isManual: false,
        isSimulated: s.mode === 'simulation',
        createdAt: endedIso,
        synced: false,
      };
    },
  };
});
