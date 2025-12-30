import { MongoClient } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error('Please define the MONGODB_URI environment variable');
}

/**
 * Global is used here to maintain a cached connection across hot reloads
 * in development. This prevents connections growing exponentially
 * during API Route usage.
 */
let cached = global.mongo;

if (!cached) {
  cached = global.mongo = { conn: null, promise: null };
}

export async function connectToDatabase() {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      maxPoolSize: 10,
    };

    cached.promise = MongoClient.connect(MONGODB_URI, opts).then((client) => {
      return {
        client,
        db: client.db(),
      };
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }

  return cached.conn;
}

export async function getDb() {
  const { db } = await connectToDatabase();
  return db;
}

// Collection helpers
export async function getCollection(name) {
  const db = await getDb();
  return db.collection(name);
}

// Collection names
export const COLLECTIONS = {
  USERS: 'users',
  THREADS: 'threads',
  THREAD_STATE: 'thread_state',
  RUNS: 'runs',
  MODEL_ANSWERS: 'model_answers',
  MODEL_CRITIQUES: 'model_critiques',
  RUN_SYNTHESIS: 'run_synthesis',
  RUN_VERIFICATION: 'run_verification',
  AUTH_TOKENS: 'auth_tokens',
};

