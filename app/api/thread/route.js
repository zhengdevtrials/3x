import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getCollection, COLLECTIONS } from '@/lib/mongodb';

// Local user ID for all operations
const LOCAL_USER_ID = 'local-user';

/**
 * GET /api/thread - List all threads
 */
export async function GET() {
  try {
    const threads = await getCollection(COLLECTIONS.THREADS);
    
    const userThreads = await threads
      .find({
        userId: LOCAL_USER_ID,
        archived: { $ne: true },
      })
      .sort({ updatedAt: -1 })
      .limit(50)
      .toArray();

    return NextResponse.json({
      threads: userThreads.map((t) => ({
        id: t._id.toString(),
        title: t.title,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      })),
    });
  } catch (error) {
    console.error('Failed to fetch threads:', error);
    return NextResponse.json({ error: 'Failed to fetch threads' }, { status: 500 });
  }
}

/**
 * POST /api/thread - Create a new thread
 */
export async function POST(request) {
  try {
    const { title } = await request.json();
    const threads = await getCollection(COLLECTIONS.THREADS);
    const threadState = await getCollection(COLLECTIONS.THREAD_STATE);

    const now = new Date();
    const thread = {
      userId: LOCAL_USER_ID,
      title: title || 'New Research Thread',
      createdAt: now,
      updatedAt: now,
      archived: false,
    };

    const { insertedId } = await threads.insertOne(thread);

    // Initialize thread state
    await threadState.insertOne({
      threadId: insertedId,
      version: 1,
      livingSummary: null,
      agreedFacts: [],
      assumptions: [],
      openQuestions: [],
      citations: [],
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({
      id: insertedId.toString(),
      title: thread.title,
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
    });
  } catch (error) {
    console.error('Failed to create thread:', error);
    return NextResponse.json({ error: 'Failed to create thread' }, { status: 500 });
  }
}
