import { create } from 'zustand';
import type {
  ActivityType,
  AlleyMode,
  Checkpoint,
  CheckpointCategory,
  RouteManeuver,
  RouteWaypoint,
  RoutingMode,
  SavedRoute,
} from '../types/domain';
import { computeHybridRoute } from '../lib/routing/router';

interface MapBuilderState {
  activeRouteId: string | null;
  title: string;
  description: string;
  activityType: ActivityType;
  alleyMode: AlleyMode;
  segmentMode: 'snap' | 'manual';
  tapMode: 'waypoint' | 'checkpoint';
  defaultCheckpointCategory: CheckpointCategory;
  waypoints: RouteWaypoint[];
  coordinates: [number, number][];
  maneuvers: RouteManeuver[];
  checkpoints: Checkpoint[];
  totalDistanceM: number;
  routingMode: RoutingMode;
  computing: boolean;
  warnings: string[];

  setMeta: (patch: Partial<Pick<MapBuilderState, 'title' | 'description' | 'activityType' | 'segmentMode' | 'tapMode' | 'defaultCheckpointCategory'>>) => void;
  setAlleyMode: (mode: AlleyMode) => Promise<void>;
  addWaypoint: (lat: number, lng: number) => Promise<void>;
  undoWaypoint: () => Promise<void>;
  closeLoop: () => Promise<void>;
  reverseRoute: () => Promise<void>;
  clearBuilder: () => void;
  loadRouteIntoBuilder: (route: SavedRoute) => void;
  addCheckpoint: (cp: Omit<Checkpoint, 'id' | 'seqOrder'>) => void;
  updateCheckpoint: (id: string, patch: Partial<Checkpoint>) => void;
  removeCheckpoint: (id: string) => void;
  recompute: () => Promise<void>;
}

let recomputeSeq = 0;

export const useMapStore = create<MapBuilderState>((set, get) => ({
  activeRouteId: null,
  title: '',
  description: '',
  activityType: 'run',
  alleyMode: 'prefer_alleys',
  segmentMode: 'snap',
  tapMode: 'waypoint',
  defaultCheckpointCategory: 'checkpoint',
  waypoints: [],
  coordinates: [],
  maneuvers: [],
  checkpoints: [],
  totalDistanceM: 0,
  routingMode: 'valhalla',
  computing: false,
  warnings: [],

  setMeta: (patch) => set((s) => ({ ...s, ...patch })),

  setAlleyMode: async (mode) => {
    set({ alleyMode: mode });
    if (get().waypoints.length >= 2) {
      await get().recompute();
    }
  },

  addWaypoint: async (lat, lng) => {
    const wp: RouteWaypoint = {
      id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lat,
      lng,
      segmentMode: get().segmentMode,
    };
    const nextWaypoints = [...get().waypoints, wp];
    set({ waypoints: nextWaypoints });

    // Otomatis buat checkpoint Start pada titik pertama
    if (nextWaypoints.length === 1 && get().checkpoints.length === 0) {
      get().addCheckpoint({
        label: 'Start',
        category: 'start',
        lat,
        lng,
        radiusM: 20,
        notes: '',
      });
    }

    await get().recompute();
  },

  undoWaypoint: async () => {
    const prev = get().waypoints;
    if (prev.length === 0) return;
    const removed = prev[prev.length - 1];
    const nextWaypoints = prev.slice(0, -1);
    const nextState: Partial<MapBuilderState> = { waypoints: nextWaypoints };

    // Bila titik pertama dihapus, bersihkan checkpoint Start otomatis yang berimpit dengannya
    if (nextWaypoints.length === 0) {
      const remainingCps = get().checkpoints.filter(
        (c) =>
          !(
            c.category === 'start' &&
            c.label === 'Start' &&
            Math.abs(c.lat - removed.lat) < 1e-6 &&
            Math.abs(c.lng - removed.lng) < 1e-6
          )
      );
      nextState.checkpoints = remainingCps.map((c, idx) => ({ ...c, seqOrder: idx + 1 }));
    }
    set(nextState);
    await get().recompute();
  },

  closeLoop: async () => {
    const wps = get().waypoints;
    if (wps.length < 2) return;
    const first = wps[0];
    await get().addWaypoint(first.lat, first.lng);
  },

  reverseRoute: async () => {
    const wps = [...get().waypoints].reverse();
    const cps = [...get().checkpoints].reverse().map((c, idx) => ({ ...c, seqOrder: idx + 1 }));
    set({ waypoints: wps, checkpoints: cps });
    await get().recompute();
  },

  clearBuilder: () =>
    set({
      activeRouteId: null,
      title: '',
      description: '',
      waypoints: [],
      coordinates: [],
      maneuvers: [],
      checkpoints: [],
      totalDistanceM: 0,
      warnings: [],
    }),

  loadRouteIntoBuilder: (route) =>
    set({
      activeRouteId: route.id,
      title: route.title,
      description: route.description,
      activityType: route.activityType,
      alleyMode: route.alleyMode,
      waypoints: route.waypoints,
      coordinates: route.coordinates,
      maneuvers: route.maneuvers,
      checkpoints: route.checkpoints,
      totalDistanceM: route.totalDistanceM,
      routingMode: route.routingMode,
      warnings: [],
    }),

  addCheckpoint: (cp) =>
    set((s) => ({
      checkpoints: [
        ...s.checkpoints,
        {
          ...cp,
          id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          seqOrder: s.checkpoints.length + 1,
        },
      ],
    })),

  updateCheckpoint: (id, patch) =>
    set((s) => ({
      checkpoints: s.checkpoints.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    })),

  removeCheckpoint: (id) =>
    set((s) => ({
      checkpoints: s.checkpoints
        .filter((c) => c.id !== id)
        .map((c, idx) => ({ ...c, seqOrder: idx + 1 })),
    })),

  recompute: async () => {
    const seq = ++recomputeSeq;
    const { waypoints, alleyMode } = get();
    if (waypoints.length === 0) {
      set({ coordinates: [], totalDistanceM: 0, maneuvers: [], warnings: [], computing: false });
      return;
    }
    set({ computing: true });
    try {
      const result = await computeHybridRoute(waypoints, alleyMode);
      // Cegah respons lama yang lebih lambat menimpa rute terbaru
      if (seq !== recomputeSeq) return;
      set({
        coordinates: result.coordinates,
        totalDistanceM: result.totalDistanceM,
        maneuvers: result.maneuvers,
        routingMode: result.routingMode,
        warnings: result.warnings,
        computing: false,
      });
    } catch {
      if (seq !== recomputeSeq) return;
      set({ computing: false, warnings: ['Gagal menghitung rute.'] });
    }
  },
}));
