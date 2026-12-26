import Dexie, { type Table } from 'dexie';
import type {
  SavedRoute,
  TrainingProgram,
  WorkoutSession,
  UserProfile,
  SyncQueueItem,
  RouteCacheEntry,
} from '../types/domain';

class MyMapsDatabase extends Dexie {
  profiles!: Table<UserProfile, string>;
  routes!: Table<SavedRoute, string>;
  trainingPrograms!: Table<TrainingProgram, string>;
  workoutSessions!: Table<WorkoutSession, string>;
  syncQueue!: Table<SyncQueueItem, number>;
  routeCache!: Table<RouteCacheEntry, string>;

  constructor() {
    super('mymaps_db_v1');
    this.version(1).stores({
      profiles: 'id, email',
      routes: 'id, userId, activityType, updatedAt',
      trainingPrograms: 'id, userId, isActive, updatedAt',
      workoutSessions: 'id, userId, routeId, programId, startedAt',
      syncQueue: '++id, table, recordId, createdAt',
      routeCache: 'cacheKey, createdAt',
    });
  }
}

export const db = new MyMapsDatabase();

export async function enqueueSync(item: Omit<SyncQueueItem, 'id' | 'createdAt'>): Promise<void> {
  // Replace duplicate queued entry for same table+recordId
  const existing = await db.syncQueue
    .where('table')
    .equals(item.table)
    .filter((row) => row.recordId === item.recordId)
    .toArray();
  if (existing.length > 0) {
    await db.syncQueue.bulkDelete(existing.map((e) => e.id!).filter(Boolean));
  }
  await db.syncQueue.add({
    ...item,
    createdAt: new Date().toISOString(),
  });
}

export async function exportAllLocalData(userId: string) {
  const [profile, routes, programs, sessions] = await Promise.all([
    db.profiles.get(userId),
    db.routes.where('userId').equals(userId).toArray(),
    db.trainingPrograms.where('userId').equals(userId).toArray(),
    db.workoutSessions.where('userId').equals(userId).toArray(),
  ]);
  return {
    app: 'MyMaps',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile,
    routes,
    programs,
    sessions,
  };
}
