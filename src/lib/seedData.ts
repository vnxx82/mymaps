import type { SavedRoute, TrackPoint, TrainingProgram, WorkoutSession } from '../types/domain';
import { calculateCoordinatesDistanceM, calculateSplits } from './geo/distance';
import { PROGRAM_TEMPLATES, instantiateProgramFromTemplate } from './recommendations';

/**
 * Data contoh awal (hanya dibuat sekali untuk user baru di Mode Lokal)
 * agar tampilan feed, mini-peta, dan grafik langsung hidup saat pertama kali dibuka.
 */
export function buildInitialDemoData(userId: string): {
  routes: SavedRoute[];
  sessions: WorkoutSession[];
  programs: TrainingProgram[];
} {
  const now = Date.now();
  const dayMs = 86400000;

  // Rute loop contoh di sekitar Taman Menteng / Jl. HOS Cokroaminoto Jakarta (banyak jalan & gang sekitar)
  const routeCoords1: [number, number][] = [
    [106.8286, -6.1965],
    [106.8297, -6.1961],
    [106.8305, -6.1969],
    [106.8312, -6.1981],
    [106.8303, -6.1991],
    [106.8292, -6.1989],
    [106.8281, -6.1980],
    [106.8286, -6.1965],
  ];
  const dist1 = calculateCoordinatesDistanceM(routeCoords1);

  const route1: SavedRoute = {
    id: 'demo-route-1',
    userId,
    title: 'Loop Taman & Gang Pagi',
    description: 'Rute uji coba melewati jalur taman dan gang tenang sekitar pemukiman.',
    activityType: 'run',
    routingMode: 'hybrid',
    alleyMode: 'prefer_alleys',
    totalDistanceM: dist1,
    waypoints: routeCoords1.slice(0, -1).map(([lng, lat], idx) => ({
      id: `wp-${idx}`,
      lat,
      lng,
      segmentMode: idx === 3 ? 'manual' : 'snap',
    })),
    coordinates: routeCoords1,
    maneuvers: [
      { index: 0, lat: -6.1965, lng: 106.8286, instruction: 'Mulai dari Gerbang Taman', distanceM: 140, type: 'start' },
      { index: 1, lat: -6.1961, lng: 106.8297, instruction: 'Belok kanan masuk gang kecil', distanceM: 130, type: 'right' },
      { index: 2, lat: -6.1981, lng: 106.8312, instruction: 'Belok kanan ke pos air', distanceM: 160, type: 'right' },
      { index: 3, lat: -6.1980, lng: 106.8281, instruction: 'Lurus kembali ke Start', distanceM: 170, type: 'arrive' },
    ],
    checkpoints: [
      { id: 'demo-cp-1', seqOrder: 1, label: 'Start Gerbang', category: 'start', lat: -6.1965, lng: 106.8286, radiusM: 20, notes: 'Sinyal GPS bagus' },
      { id: 'demo-cp-2', seqOrder: 2, label: 'Tikungan Gang', category: 'checkpoint', lat: -6.1969, lng: 106.8305, radiusM: 20, notes: 'Jalan sempit, hati-hati motor' },
      { id: 'demo-cp-3', seqOrder: 3, label: 'Pos Minum', category: 'water', lat: -6.1991, lng: 106.8303, radiusM: 25, notes: 'Ada warung buka pagi' },
      { id: 'demo-cp-4', seqOrder: 4, label: 'Finish', category: 'finish', lat: -6.1965, lng: 106.8286, radiusM: 20, notes: 'Tutup loop' },
    ],
    isShared: true,
    createdAt: new Date(now - 5 * dayMs).toISOString(),
    updatedAt: new Date(now - 5 * dayMs).toISOString(),
    synced: false,
  };

  // Helper bikin track simulasi sepanjang beberapa putaran
  const makeDemoTrack = (
    coords: [number, number][],
    startMs: number,
    targetDistM: number,
    paceSecPerKm: number,
    baseHeartRate: number
  ): TrackPoint[] => {
    const out: TrackPoint[] = [];
    let cumDist = 0;
    const laps = Math.max(1, Math.ceil(targetDistM / dist1));
    const stepPts: [number, number][] = [];
    for (let l = 0; l < laps; l++) {
      stepPts.push(...(l === 0 ? coords : coords.slice(1)));
    }
    const perSegDist = targetDistM / Math.max(1, stepPts.length - 1);
    const msPerM = paceSecPerKm; // since pace is sec/km, ms/m = sec/km
    for (let i = 0; i < stepPts.length; i++) {
      if (i > 0) cumDist += perSegDist;
      const ts = startMs + cumDist * msPerM;
      const altitudeM = 42 + 9 * Math.sin(cumDist / 220) + 4 * Math.sin(cumDist / 80);
      const heartRateBpm = Math.round(
        baseHeartRate + Math.min(12, cumDist / 250) + 10 * Math.sin(cumDist / 300)
      );
      out.push([
        stepPts[i][0],
        stepPts[i][1],
        Math.round(ts),
        Math.round(cumDist),
        Number(altitudeM.toFixed(1)),
        heartRateBpm,
      ]);
    }
    return out;
  };

  const trackA = makeDemoTrack(routeCoords1, now - 1 * dayMs, 3200, 395, 140);
  const trackB = makeDemoTrack(routeCoords1, now - 3 * dayMs, 2650, 415, 112);
  const trackC = makeDemoTrack(routeCoords1, now - 6 * dayMs, 3850, 405, 138);

  const sessionA: WorkoutSession = {
    id: 'demo-session-1',
    userId,
    routeId: route1.id,
    title: 'Lari Pagi Loop Gang',
    activityType: 'run',
    startedAt: new Date(now - 1 * dayMs).toISOString(),
    endedAt: new Date(now - 1 * dayMs + 1264 * 1000).toISOString(),
    movingDurationS: 1264,
    elapsedDurationS: 1310,
    distanceM: 3200,
    plannedDistanceM: 3000,
    avgPaceSecPerKm: 395,
    caloriesEst: 218,
    splits: calculateSplits(trackA),
    track: trackA,
    elevationGainM: 28,
    avgHeartRateBpm: 146,
    maxHeartRateBpm: 158,
    checkpointLogs: [
      { checkpointId: 'demo-cp-1', label: 'Start Gerbang', category: 'start', arrivedAt: new Date(now - 1 * dayMs).toISOString(), elapsedS: 0, splitDistanceM: 0, splitDurationS: 0, method: 'auto_geofence' },
      { checkpointId: 'demo-cp-2', label: 'Tikungan Gang', category: 'checkpoint', arrivedAt: new Date(now - 1 * dayMs + 340 * 1000).toISOString(), elapsedS: 340, splitDistanceM: 860, splitDurationS: 340, method: 'auto_geofence' },
      { checkpointId: 'demo-cp-3', label: 'Pos Minum', category: 'water', arrivedAt: new Date(now - 1 * dayMs + 690 * 1000).toISOString(), elapsedS: 690, splitDistanceM: 880, splitDurationS: 350, method: 'manual_checkin' },
      { checkpointId: 'demo-cp-4', label: 'Finish', category: 'finish', arrivedAt: new Date(now - 1 * dayMs + 1264 * 1000).toISOString(), elapsedS: 1264, splitDistanceM: 1460, splitDurationS: 574, method: 'auto_geofence' },
    ],
    rpeRating: 3,
    feeling: 'great',
    notes: 'Udara sejuk, GPS stabil di sepanjang gang kecuali sedikit bergeser dekat pos minum.',
    isManual: false,
    createdAt: new Date(now - 1 * dayMs).toISOString(),
    synced: false,
  };

  const sessionB: WorkoutSession = {
    id: 'demo-session-2',
    userId,
    routeId: route1.id,
    title: 'Jalan Cepat Sore',
    activityType: 'walk',
    startedAt: new Date(now - 3 * dayMs).toISOString(),
    endedAt: new Date(now - 3 * dayMs + 1590 * 1000).toISOString(),
    movingDurationS: 1590,
    elapsedDurationS: 1640,
    distanceM: 2650,
    avgPaceSecPerKm: 600,
    caloriesEst: 127,
    splits: calculateSplits(trackB),
    track: trackB,
    elevationGainM: 22,
    avgHeartRateBpm: 118,
    maxHeartRateBpm: 127,
    checkpointLogs: [],
    rpeRating: 2,
    feeling: 'good',
    notes: 'Tes radius checkpoint 20m — terasa pas untuk jalan kaki.',
    isManual: false,
    createdAt: new Date(now - 3 * dayMs).toISOString(),
    synced: false,
  };

  const sessionC: WorkoutSession = {
    id: 'demo-session-3',
    userId,
    routeId: route1.id,
    title: 'Jogging Akhir Pekan',
    activityType: 'run',
    startedAt: new Date(now - 6 * dayMs).toISOString(),
    endedAt: new Date(now - 6 * dayMs + 1559 * 1000).toISOString(),
    movingDurationS: 1559,
    elapsedDurationS: 1612,
    distanceM: 3850,
    avgPaceSecPerKm: 405,
    caloriesEst: 262,
    splits: calculateSplits(trackC),
    track: trackC,
    elevationGainM: 34,
    avgHeartRateBpm: 144,
    maxHeartRateBpm: 154,
    checkpointLogs: [],
    rpeRating: 4,
    feeling: 'good',
    notes: 'Menambah jarak perlahan, kondisi kaki aman.',
    isManual: false,
    createdAt: new Date(now - 6 * dayMs).toISOString(),
    synced: false,
  };

  const starterProgram = instantiateProgramFromTemplate(PROGRAM_TEMPLATES[1], userId);
  // Tandai 1 hari selesai
  if (starterProgram.days[0]) {
    starterProgram.days[0].completedSessionId = sessionA.id;
  }

  return {
    routes: [route1],
    sessions: [sessionA, sessionB, sessionC],
    programs: [starterProgram],
  };
}
