import mongoose from 'mongoose';
import { db } from './sqliteDb.ts';
import { isMongoConnected } from '../models/mongooseSchemas.ts';

// All relational tables synchronized 1:1 with MongoDB Atlas collections
export const SYNC_TABLES = [
  'users',
  'password_resets',
  'trainers',
  'exercises',
  'workout_plans',
  'workout_plan_items',
  'workout_sessions',
  'appointments',
  'attendance',
  'fitness_progress',
  'diet_plans',
  'diet_meals',
  'notifications',
  'gym_settings',
] as const;

type SyncTableName = (typeof SYNC_TABLES)[number];

function getPkColumn(table: SyncTableName): 'key' | 'id' {
  return table === 'gym_settings' ? 'key' : 'id';
}

type MongoDoc = { _id: string; [key: string]: unknown };

function getMongoCollection(table: SyncTableName) {
  const nativeDb = mongoose.connection.db;
  if (!nativeDb) {
    throw new Error('MongoDB native connection is not initialized.');
  }
  return nativeDb.collection<MongoDoc>(table);
}

/**
 * Push all current rows from every table into MongoDB Atlas via upsert + stale-delete.
 * Uses each row's primary key (`id` or `key`) as MongoDB `_id` for idempotency.
 */
export async function pushAllTablesToMongo(): Promise<Record<string, number>> {
  if (!isMongoConnected()) return {};

  const counts: Record<string, number> = {};
  for (const table of SYNC_TABLES) {
    const pk = getPkColumn(table);
    const col = getMongoCollection(table);
    const rows = db.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>;
    const activeIds: string[] = [];

    if (rows.length > 0) {
      const ops = rows.map((row) => {
        const docId = String(row[pk]);
        activeIds.push(docId);
        return {
          replaceOne: {
            filter: { _id: docId },
            replacement: { ...row, _id: docId },
            upsert: true,
          },
        };
      });
      await col.bulkWrite(ops, { ordered: false });
    }

    if (activeIds.length > 0) {
      await col.deleteMany({ _id: { $nin: activeIds } });
    } else {
      await col.deleteMany({});
    }

    counts[table] = rows.length;
  }

  return counts;
}

/**
 * Hydrate local SQLite from MongoDB Atlas on startup when MongoDB already contains data
 * (so Atlas acts as the durable cloud source of truth across restarts/redeploys).
 */
export async function hydrateSqliteFromMongoIfPresent(): Promise<number> {
  if (!isMongoConnected()) return 0;

  let restoredRows = 0;
  const mongoUsersCount = await getMongoCollection('users').countDocuments();
  const mongoExercisesCount = await getMongoCollection('exercises').countDocuments();
  if (mongoUsersCount === 0 && mongoExercisesCount === 0) {
    return 0;
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const table of SYNC_TABLES) {
      const col = getMongoCollection(table);
      const docs = await col.find({}).toArray();
      if (docs.length === 0) continue;

      const tableInfo = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      const validCols = tableInfo.map((c) => c.name);
      if (validCols.length === 0) continue;

      const placeholders = validCols.map(() => '?').join(', ');
      const colList = validCols.join(', ');
      const insertStmt = db.prepare(
        `INSERT OR REPLACE INTO ${table} (${colList}) VALUES (${placeholders})`
      );

      for (const doc of docs) {
        const vals = validCols.map((c) => {
          const v = doc[c];
          if (v === undefined) return null;
          if (typeof v === 'boolean') return v ? 1 : 0;
          return v as string | number | null;
        });
        insertStmt.run(...vals);
        restoredRows++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  return restoredRows;
}

let pendingSync: Promise<void> | null = null;
let syncQueued = false;

/**
 * Coalesced background sync triggered after every successful mutating API request.
 */
export function scheduleMongoSync() {
  if (!isMongoConnected()) return;
  if (pendingSync) {
    syncQueued = true;
    return;
  }

  pendingSync = (async () => {
    try {
      await pushAllTablesToMongo();
    } catch (err) {
      console.warn(
        'MongoDB sync error:',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      pendingSync = null;
      if (syncQueued) {
        syncQueued = false;
        scheduleMongoSync();
      }
    }
  })();
}

const REMOVED_COLLECTIONS = ['membership_plans', 'payments', 'memberships'] as const;

export async function dropRemovedMongoCollections(): Promise<string[]> {
  if (!isMongoConnected()) return [];
  const nativeDb = mongoose.connection.db;
  if (!nativeDb) return [];

  const dropped: string[] = [];
  for (const name of REMOVED_COLLECTIONS) {
    try {
      await nativeDb.collection(name).drop();
      dropped.push(name);
    } catch (err) {
      const code = (err as { code?: number; codeName?: string })?.code;
      const codeName = (err as { codeName?: string })?.codeName;
      if (code === 26 || codeName === 'NamespaceNotFound') {
        continue;
      }
      console.warn(
        `Could not drop MongoDB collection "${name}":`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }
  return dropped;
}

export async function getMongoCollectionCounts(): Promise<Record<string, number>> {
  if (!isMongoConnected()) return {};
  const counts: Record<string, number> = {};
  for (const table of SYNC_TABLES) {
    counts[table] = await getMongoCollection(table).countDocuments();
  }
  return counts;
}
