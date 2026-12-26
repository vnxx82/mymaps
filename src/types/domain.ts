export type ActivityType = 'run' | 'walk';
export type AlleyMode = 'prefer_alleys' | 'balanced' | 'avoid_alleys';
export type RoutingMode = 'valhalla' | 'osrm' | 'manual' | 'hybrid';
export type CheckpointCategory = 'start' | 'checkpoint' | 'water' | 'interval' | 'finish';
export type TrainingGoal = 'beginner_5k' | 'fitness' | 'stamina_10k' | 'speed_interval' | 'daily_walk';
export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';
export type WorkoutType = 'easy' | 'walk' | 'interval' | 'tempo' | 'long_run' | 'recovery' | 'rest';
export type FeelingRating = 'great' | 'good' | 'ok' | 'tired';
export type Gender = 'male' | 'female' | 'other' | 'unspecified';
export type RecapTemplateId =
  | 'complete'
  | 'map'
  | 'distance'
  | 'duration'
  | 'map-distance'
  | 'map-duration'
  | 'distance-duration'
  | 'distance-duration-pace'
  | 'map-distance-duration';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteWaypoint {
  id: string;
  lat: number;
  lng: number;
  /** 'snap' mengikuti jalan/gang via router, 'manual' menarik garis lurus */
  segmentMode: 'snap' | 'manual';
}

export interface RouteManeuver {
  index: number;
  lat: number;
  lng: number;
  instruction: string;
  distanceM: number;
  streetName?: string;
  type: 'start' | 'left' | 'right' | 'slight_left' | 'slight_right' | 'uturn' | 'straight' | 'arrive';
}

export interface Checkpoint {
  id: string;
  seqOrder: number;
  label: string;
  category: CheckpointCategory;
  lat: number;
  lng: number;
  radiusM: number;
  notes: string;
}

export interface SavedRoute {
  id: string;
  userId: string;
  title: string;
  description: string;
  activityType: ActivityType;
  routingMode: RoutingMode;
  alleyMode: AlleyMode;
  totalDistanceM: number;
  waypoints: RouteWaypoint[];
  /** Array koordinat [lng, lat] */
  coordinates: [number, number][];
  maneuvers: RouteManeuver[];
  checkpoints: Checkpoint[];
  isShared: boolean;
  createdAt: string;
  updatedAt: string;
  synced?: boolean;
}

export interface RawGpsPoint {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
  heading?: number | null;
  speed?: number | null;
  altitude?: number | null;
}

export interface FilteredTrackPoint extends RawGpsPoint {
  smoothedLat: number;
  smoothedLng: number;
  cumulativeDistanceM: number;
}

/**
 * Titik track aktivitas: [lng, lat, timestampMs, cumulativeDistanceM, altitudeM?, heartRateBpm?].
 * Altitude & heart rate opsional agar data lama tetap kompatibel.
 */
export type TrackPoint = [
  number,
  number,
  number,
  number,
  (number | null)?,
  (number | null)?,
];

export interface KmSplit {
  km: number;
  distanceM: number;
  durationS: number;
  paceSecPerKm: number;
}

export interface CheckpointLog {
  checkpointId: string;
  label: string;
  category: CheckpointCategory;
  arrivedAt: string;
  elapsedS: number;
  splitDistanceM: number;
  splitDurationS: number;
  method: 'auto_geofence' | 'manual_checkin';
}

export interface WorkoutSession {
  id: string;
  userId: string;
  routeId?: string | null;
  programId?: string | null;
  programDayId?: string | null;
  title: string;
  activityType: ActivityType;
  startedAt: string;
  endedAt: string;
  movingDurationS: number;
  elapsedDurationS: number;
  distanceM: number;
  plannedDistanceM?: number | null;
  avgPaceSecPerKm: number | null;
  caloriesEst: number;
  splits: KmSplit[];
  /** Array titik [lng, lat, timestamp, distanceM, altitudeM?, heartRateBpm?] untuk replay hemat memori */
  track: TrackPoint[];
  checkpointLogs: CheckpointLog[];
  /** Total kenaikan elevasi (meter) selama aktivitas */
  elevationGainM?: number;
  /** Rata-rata heart rate (bpm) selama aktivitas */
  avgHeartRateBpm?: number | null;
  /** Heart rate maksimum (bpm) selama aktivitas */
  maxHeartRateBpm?: number | null;
  rpeRating?: number | null;
  feeling?: FeelingRating | null;
  notes: string;
  isManual: boolean;
  /** True bila sesi berasal dari mode Simulasi GPS (tidak dihitung ke rekor pribadi / HR asli) */
  isSimulated?: boolean;
  createdAt: string;
  synced?: boolean;
}

export interface ProgramDay {
  id: string;
  weekNumber: number;
  dayOfWeek: number; // 1 = Senin .. 7 = Minggu
  title: string;
  workoutType: WorkoutType;
  targetDistanceM: number;
  targetDurationS: number;
  targetPaceSecPerKm: number | null;
  linkedRouteId?: string | null;
  notes: string;
  completedSessionId?: string | null;
}

export interface TrainingProgram {
  id: string;
  userId: string;
  title: string;
  description: string;
  goal: TrainingGoal;
  level: FitnessLevel;
  durationWeeks: number;
  days: ProgramDay[];
  isActive: boolean;
  startDate?: string | null;
  createdAt: string;
  updatedAt: string;
  synced?: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  isLocalDemo: boolean;
  goal: TrainingGoal;
  level: FitnessLevel;
  /** Tinggi badan (cm) — dipakai untuk estimasi kalori & profil */
  heightCm: number;
  /** Berat badan (kg) — dipakai untuk estimasi kalori */
  weightKg: number;
  /** Tahun lahir (opsional) */
  birthYear?: number | null;
  gender?: Gender;
  weeklyTargetKm: number;
  daysPerWeek: number;
  alleyMode: AlleyMode;
  gpsMaxAccuracyM: number;
  checkpointRadiusM: number;
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  autoPause: boolean;
  theme: 'light' | 'dark';
  mapStyle: 'liberty' | 'bright' | 'dark';
  updatedAt: string;
}

export interface SyncQueueItem {
  id?: number;
  table: 'routes' | 'training_programs' | 'workout_sessions' | 'profiles';
  recordId: string;
  operation: 'upsert' | 'delete';
  payload?: unknown;
  createdAt: string;
}

export interface RouteCacheEntry {
  cacheKey: string;
  coordinates: [number, number][];
  distanceM: number;
  maneuvers: RouteManeuver[];
  provider: 'valhalla' | 'osrm';
  createdAt: string;
}
