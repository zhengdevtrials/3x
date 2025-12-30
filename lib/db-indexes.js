/**
 * Run this script once to set up MongoDB indexes:
 * node -e "require('./lib/db-indexes.js').createIndexes().then(() => process.exit())"
 * 
 * Or call createIndexes() on app startup (idempotent operation)
 */

import { getDb, COLLECTIONS } from './mongodb.js';

export async function createIndexes() {
  const db = await getDb();
  
  console.log('Creating MongoDB indexes...');

  // threads: index on { userId: 1, updatedAt: -1 }
  await db.collection(COLLECTIONS.THREADS).createIndex(
    { userId: 1, updatedAt: -1 },
    { name: 'threads_userId_updatedAt' }
  );

  // runs: index on { threadId: 1, createdAt: -1 }
  await db.collection(COLLECTIONS.RUNS).createIndex(
    { threadId: 1, createdAt: -1 },
    { name: 'runs_threadId_createdAt' }
  );

  // model_answers: index on { runId: 1 }
  await db.collection(COLLECTIONS.MODEL_ANSWERS).createIndex(
    { runId: 1 },
    { name: 'model_answers_runId' }
  );

  // model_critiques: index on { runId: 1 }
  await db.collection(COLLECTIONS.MODEL_CRITIQUES).createIndex(
    { runId: 1 },
    { name: 'model_critiques_runId' }
  );

  // thread_state: unique index on { threadId: 1 }
  await db.collection(COLLECTIONS.THREAD_STATE).createIndex(
    { threadId: 1 },
    { unique: true, name: 'thread_state_threadId_unique' }
  );

  // auth_tokens: index on { token: 1 } and TTL index for expiry
  await db.collection(COLLECTIONS.AUTH_TOKENS).createIndex(
    { token: 1 },
    { unique: true, name: 'auth_tokens_token_unique' }
  );
  
  await db.collection(COLLECTIONS.AUTH_TOKENS).createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0, name: 'auth_tokens_expiry_ttl' }
  );

  // users: index on { email: 1 }
  await db.collection(COLLECTIONS.USERS).createIndex(
    { email: 1 },
    { unique: true, name: 'users_email_unique' }
  );

  console.log('MongoDB indexes created successfully');
}

