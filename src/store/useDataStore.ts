import { create } from 'zustand';
import { db, enqueueSync } from '../lib/db';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  SavedRoute,
  TrainingProgram,
  WorkoutSession,
} from '../types/domain';

interface DataState {
  routes: SavedRoute[];
  programs: TrainingProgram[];
  sessions: WorkoutSession[];
  loading: boolean;
  syncing: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  loadUserData: (userId: string) => Promise<void>;
  saveRoute: (route: SavedRoute, isLocalDemo: boolean) => Promise<void>;
  deleteRoute: (id: string, isLocalDemo: boolean) => Promise<void>;
  saveProgram: (program: TrainingProgram, isLocalDemo: boolean) => Promise<void>;
  setActiveProgram: (programId: string, userId: string, isLocalDemo: boolean) => Promise<void>;
  deleteProgram: (id: string, isLocalDemo: boolean) => Promise<void>;
  markProgramDayComplete: (
    programId: string,
    dayId: string,
    sessionId: string,
    isLocalDemo: boolean
  ) => Promise<void>;
  saveSession: (session: WorkoutSession, isLocalDemo: boolean) => Promise<void>;
  deleteSession: (id: string, isLocalDemo: boolean) => Promise<void>;
  syncNow: (userId: string) => Promise<{ pushed: number; pulled: number; error?: string }>;
  importBackupJson: (userId: string, jsonText: string, isLocalDemo: boolean) => Promise<number>;
  clearDemoData: (userId: string) => Promise<void>;
}

export const useDataStore = create<DataState>((set, get) => ({
  routes: [],
  programs: [],
  sessions: [],
  loading: false,
  syncing: false,
  pendingSyncCount: 0,
  lastSyncedAt: null,

  loadUserData: async (userId) => {
    set({ loading: true });
    try {
      const [routes, programs, sessions, queueCount] = await Promise.all([
        db.routes.where('userId').equals(userId).reverse().sortBy('updatedAt'),
        db.trainingPrograms.where('userId').equals(userId).reverse().sortBy('updatedAt'),
        db.workoutSessions.where('userId').equals(userId).reverse().sortBy('startedAt'),
        db.syncQueue.count(),
      ]);
      set({
        routes: routes.reverse(),
        programs: programs.reverse(),
        sessions: sessions.reverse(),
        pendingSyncCount: queueCount,
        loading: false,
      });
    } catch {
      set({ loading: false });
    }
  },

  saveRoute: async (route, isLocalDemo) => {
    const record: SavedRoute = { ...route, updatedAt: new Date().toISOString(), synced: false };
    await db.routes.put(record);
    set((s) => {
      const exists = s.routes.some((r) => r.id === record.id);
      const next = exists
        ? s.routes.map((r) => (r.id === record.id ? record : r))
        : [record, ...s.routes];
      return { routes: next };
    });

    if (!isLocalDemo && isSupabaseConfigured) {
      await enqueueSync({ table: 'routes', recordId: record.id, operation: 'upsert', payload: record });
      set({ pendingSyncCount: await db.syncQueue.count() });
    }
  },

  deleteRoute: async (id, isLocalDemo) => {
    await db.routes.delete(id);
    // Lepas tautan rute dari jadwal program yang mengacu pada rute ini
    const affectedPrograms = get().programs.filter((p) =>
      p.days.some((d) => d.linkedRouteId === id)
    );
    for (const p of affectedPrograms) {
      await get().saveProgram(
        {
          ...p,
          days: p.days.map((d) =>
            d.linkedRouteId === id ? { ...d, linkedRouteId: null } : d
          ),
        },
        isLocalDemo
      );
    }
    set((s) => ({ routes: s.routes.filter((r) => r.id !== id) }));
    if (!isLocalDemo && isSupabaseConfigured) {
      await enqueueSync({ table: 'routes', recordId: id, operation: 'delete' });
      set({ pendingSyncCount: await db.syncQueue.count() });
    }
  },

  saveProgram: async (program, isLocalDemo) => {
    const record: TrainingProgram = {
      ...program,
      updatedAt: new Date().toISOString(),
      synced: false,
    };
    await db.trainingPrograms.put(record);
    set((s) => {
      const exists = s.programs.some((p) => p.id === record.id);
      const next = exists
        ? s.programs.map((p) => (p.id === record.id ? record : p))
        : [record, ...s.programs];
      return { programs: next };
    });
    if (!isLocalDemo && isSupabaseConfigured) {
      await enqueueSync({
        table: 'training_programs',
        recordId: record.id,
        operation: 'upsert',
        payload: record,
      });
      set({ pendingSyncCount: await db.syncQueue.count() });
    }
  },

  setActiveProgram: async (programId, userId, isLocalDemo) => {
    const updatedList: TrainingProgram[] = [];
    const current = get().programs;
    for (const p of current) {
      if (p.userId !== userId) continue;
      const isActive = p.id === programId;
      if (p.isActive !== isActive) {
        const next: TrainingProgram = {
          ...p,
          isActive,
          startDate: isActive ? p.startDate || new Date().toISOString().slice(0, 10) : p.startDate,
          updatedAt: new Date().toISOString(),
        };
        await db.trainingPrograms.put(next);
        updatedList.push(next);
        if (!isLocalDemo && isSupabaseConfigured) {
          await enqueueSync({
            table: 'training_programs',
            recordId: next.id,
            operation: 'upsert',
            payload: next,
          });
        }
      } else {
        updatedList.push(p);
      }
    }
    set({
      programs: updatedList,
      pendingSyncCount: await db.syncQueue.count(),
    });
  },

  deleteProgram: async (id, isLocalDemo) => {
    await db.trainingPrograms.delete(id);
    set((s) => ({ programs: s.programs.filter((p) => p.id !== id) }));
    if (!isLocalDemo && isSupabaseConfigured) {
      await enqueueSync({ table: 'training_programs', recordId: id, operation: 'delete' });
      set({ pendingSyncCount: await db.syncQueue.count() });
    }
  },

  markProgramDayComplete: async (programId, dayId, sessionId, isLocalDemo) => {
    const prog = get().programs.find((p) => p.id === programId);
    if (!prog) return;
    const updated: TrainingProgram = {
      ...prog,
      days: prog.days.map((d) =>
        d.id === dayId ? { ...d, completedSessionId: sessionId } : d
      ),
      updatedAt: new Date().toISOString(),
    };
    await get().saveProgram(updated, isLocalDemo);
  },

  saveSession: async (session, isLocalDemo) => {
    const record: WorkoutSession = { ...session, synced: false };
    await db.workoutSessions.put(record);
    set((s) => ({
      sessions: [record, ...s.sessions.filter((x) => x.id !== record.id)].sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      ),
    }));
    if (!isLocalDemo && isSupabaseConfigured) {
      await enqueueSync({
        table: 'workout_sessions',
        recordId: record.id,
        operation: 'upsert',
        payload: record,
      });
      set({ pendingSyncCount: await db.syncQueue.count() });
    }
  },

  deleteSession: async (id, isLocalDemo) => {
    await db.workoutSessions.delete(id);
    // Kembalikan status hari program menjadi belum selesai bila sesinya dihapus
    const affectedPrograms = get().programs.filter((p) =>
      p.days.some((d) => d.completedSessionId === id)
    );
    for (const p of affectedPrograms) {
      await get().saveProgram(
        {
          ...p,
          days: p.days.map((d) =>
            d.completedSessionId === id ? { ...d, completedSessionId: null } : d
          ),
        },
        isLocalDemo
      );
    }
    set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) }));
    if (!isLocalDemo && isSupabaseConfigured) {
      await enqueueSync({ table: 'workout_sessions', recordId: id, operation: 'delete' });
      set({ pendingSyncCount: await db.syncQueue.count() });
    }
  },

  syncNow: async (userId) => {
    if (!isSupabaseConfigured || !supabase) {
      return { pushed: 0, pulled: 0, error: 'Supabase belum dikonfigurasi.' };
    }
    set({ syncing: true });
    let pushed = 0;
    let pulled = 0;
    let firstError: string | undefined;
    try {
      const queue = await db.syncQueue.orderBy('createdAt').toArray();
      for (const item of queue) {
        let opError: string | null = null;
        if (item.operation === 'delete') {
          const { error } = await supabase.from(item.table).delete().eq('id', item.recordId);
          if (error) opError = error.message;
        } else if (item.payload) {
          if (item.table === 'profiles') {
            const pf = item.payload as import('../types/domain').UserProfile;
            const { error } = await supabase.from('profiles').upsert({
              id: userId,
              display_name: pf.displayName,
              goal: pf.goal,
              level: pf.level,
              height_cm: pf.heightCm ?? 170,
              weight_kg: pf.weightKg ?? 65,
              birth_year: pf.birthYear ?? null,
              gender: pf.gender ?? 'unspecified',
              weekly_target_km: pf.weeklyTargetKm,
              days_per_week: pf.daysPerWeek,
              alley_mode: pf.alleyMode,
              gps_max_accuracy_m: pf.gpsMaxAccuracyM,
              checkpoint_radius_m: pf.checkpointRadiusM,
              voice_enabled: pf.voiceEnabled,
              vibration_enabled: pf.vibrationEnabled,
              auto_pause: pf.autoPause,
              updated_at: pf.updatedAt,
            });
            if (error) opError = error.message;
          } else if (item.table === 'routes') {
            const r = item.payload as SavedRoute;
            const { error } = await supabase.from('routes').upsert({
              id: r.id,
              user_id: userId,
              title: r.title,
              description: r.description,
              activity_type: r.activityType,
              routing_mode: r.routingMode,
              alley_mode: r.alleyMode,
              total_distance_m: r.totalDistanceM,
              waypoints_json: r.waypoints,
              coordinates_json: r.coordinates,
              maneuvers_json: r.maneuvers,
              checkpoints_json: r.checkpoints,
              is_shared: r.isShared,
              updated_at: r.updatedAt,
            });
            if (error) opError = error.message;
          } else if (item.table === 'training_programs') {
            const p = item.payload as TrainingProgram;
            const { error } = await supabase.from('training_programs').upsert({
              id: p.id,
              user_id: userId,
              title: p.title,
              description: p.description,
              goal: p.goal,
              level: p.level,
              duration_weeks: p.durationWeeks,
              days_json: p.days,
              is_active: p.isActive,
              start_date: p.startDate || null,
              updated_at: p.updatedAt,
            });
            if (error) opError = error.message;
          } else if (item.table === 'workout_sessions') {
            const w = item.payload as WorkoutSession;
            const { error } = await supabase.from('workout_sessions').upsert({
              id: w.id,
              user_id: userId,
              route_id: w.routeId || null,
              program_id: w.programId || null,
              program_day_id: w.programDayId || null,
              title: w.title,
              activity_type: w.activityType,
              started_at: w.startedAt,
              ended_at: w.endedAt,
              moving_duration_s: Math.round(w.movingDurationS),
              elapsed_duration_s: Math.round(w.elapsedDurationS),
              distance_m: w.distanceM,
              planned_distance_m: w.plannedDistanceM ?? null,
              avg_pace_sec_per_km: w.avgPaceSecPerKm,
              calories_est: w.caloriesEst,
              splits_json: w.splits,
              track_json: w.track,
              checkpoint_logs_json: w.checkpointLogs,
              elevation_gain_m: w.elevationGainM ?? 0,
              avg_heart_rate_bpm: w.avgHeartRateBpm ?? null,
              max_heart_rate_bpm: w.maxHeartRateBpm ?? null,
              rpe_rating: w.rpeRating ?? null,
              feeling: w.feeling ?? null,
              notes: w.notes,
              is_manual: w.isManual,
            });
            if (error) opError = error.message;
          }
        }
        if (opError) {
          if (!firstError) firstError = opError;
          // Jangan hapus item dari syncQueue bila Supabase menolak / error!
          continue;
        }
        if (item.id != null) {
          await db.syncQueue.delete(item.id);
          pushed++;
        }
      }

      // Pull latest records
      const [remoteRoutes, remotePrograms, remoteSessions] = await Promise.all([
        supabase.from('routes').select('*').eq('user_id', userId),
        supabase.from('training_programs').select('*').eq('user_id', userId),
        supabase.from('workout_sessions').select('*').eq('user_id', userId),
      ]);

      if (remoteRoutes.data) {
        const mapped: SavedRoute[] = remoteRoutes.data.map((row) => ({
          id: row.id,
          userId: row.user_id,
          title: row.title,
          description: row.description || '',
          activityType: row.activity_type,
          routingMode: row.routing_mode,
          alleyMode: row.alley_mode,
          totalDistanceM: Number(row.total_distance_m),
          waypoints: row.waypoints_json || [],
          coordinates: row.coordinates_json || [],
          maneuvers: row.maneuvers_json || [],
          checkpoints: row.checkpoints_json || [],
          isShared: Boolean(row.is_shared),
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          synced: true,
        }));
        await db.routes.bulkPut(mapped);
        pulled += mapped.length;
      }

      if (remotePrograms.data) {
        const mapped: TrainingProgram[] = remotePrograms.data.map((row) => ({
          id: row.id,
          userId: row.user_id,
          title: row.title,
          description: row.description || '',
          goal: row.goal,
          level: row.level,
          durationWeeks: Number(row.duration_weeks),
          days: row.days_json || [],
          isActive: Boolean(row.is_active),
          startDate: row.start_date,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          synced: true,
        }));
        await db.trainingPrograms.bulkPut(mapped);
        pulled += mapped.length;
      }

      if (remoteSessions.data) {
        const mapped: WorkoutSession[] = remoteSessions.data.map((row) => ({
          id: row.id,
          userId: row.user_id,
          routeId: row.route_id,
          programId: row.program_id,
          programDayId: row.program_day_id,
          title: row.title,
          activityType: row.activity_type,
          startedAt: row.started_at,
          endedAt: row.ended_at,
          movingDurationS: Number(row.moving_duration_s),
          elapsedDurationS: Number(row.elapsed_duration_s),
          distanceM: Number(row.distance_m),
          plannedDistanceM: row.planned_distance_m ? Number(row.planned_distance_m) : null,
          avgPaceSecPerKm: row.avg_pace_sec_per_km ? Number(row.avg_pace_sec_per_km) : null,
          caloriesEst: Number(row.calories_est),
          splits: row.splits_json || [],
          track: row.track_json || [],
          checkpointLogs: row.checkpoint_logs_json || [],
          elevationGainM: row.elevation_gain_m != null ? Number(row.elevation_gain_m) : undefined,
          avgHeartRateBpm:
            row.avg_heart_rate_bpm != null ? Number(row.avg_heart_rate_bpm) : null,
          maxHeartRateBpm:
            row.max_heart_rate_bpm != null ? Number(row.max_heart_rate_bpm) : null,
          rpeRating: row.rpe_rating,
          feeling: row.feeling,
          notes: row.notes || '',
          isManual: Boolean(row.is_manual),
          createdAt: row.created_at,
          synced: true,
        }));
        await db.workoutSessions.bulkPut(mapped);
        pulled += mapped.length;
      }

      await get().loadUserData(userId);
      set({ lastSyncedAt: firstError ? get().lastSyncedAt : new Date().toISOString(), syncing: false });
      return { pushed, pulled, error: firstError };
    } catch (err) {
      set({ syncing: false });
      return {
        pushed,
        pulled,
        error: err instanceof Error ? err.message : 'Gagal sinkronisasi ke Supabase.',
      };
    }
  },

  importBackupJson: async (userId, jsonText, isLocalDemo) => {
    const parsed = JSON.parse(jsonText);
    let count = 0;
    if (Array.isArray(parsed.routes)) {
      for (const r of parsed.routes as SavedRoute[]) {
        await get().saveRoute({ ...r, userId }, isLocalDemo);
        count++;
      }
    }
    if (Array.isArray(parsed.programs)) {
      for (const p of parsed.programs as TrainingProgram[]) {
        await get().saveProgram({ ...p, userId }, isLocalDemo);
        count++;
      }
    }
    if (Array.isArray(parsed.sessions)) {
      for (const s of parsed.sessions as WorkoutSession[]) {
        await get().saveSession({ ...s, userId }, isLocalDemo);
        count++;
      }
    }
    return count;
  },

  clearDemoData: async (userId) => {
    const demoRouteIds = get()
      .routes.filter((r) => r.userId === userId && r.id.startsWith('demo-'))
      .map((r) => r.id);
    const demoSessionIds = get()
      .sessions.filter((s) => s.userId === userId && s.id.startsWith('demo-'))
      .map((s) => s.id);
    await db.routes.bulkDelete(demoRouteIds);
    await db.workoutSessions.bulkDelete(demoSessionIds);
    set((s) => ({
      routes: s.routes.filter((r) => !demoRouteIds.includes(r.id)),
      sessions: s.sessions.filter((x) => !demoSessionIds.includes(x.id)),
    }));
  },
}));
