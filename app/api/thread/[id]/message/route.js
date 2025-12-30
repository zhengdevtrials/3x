import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getCollection, COLLECTIONS } from '@/lib/mongodb';
import { DEFAULT_COUNCIL_MODELS } from '@/lib/models';

// Local user ID for all operations
const LOCAL_USER_ID = 'local-user';

/**
 * POST /api/thread/[id]/message - Submit a message and start a council run
 */
export async function POST(request, { params }) {
  try {
    const { id: threadId } = await params;
    const {
      message,
      selectedModels = DEFAULT_COUNCIL_MODELS,
      judgeMode = 'auto',
      judgeModelKey = null,
      webSearchEnabled = false, // Legacy: enables verification (Phase D)
      groundingSearchEnabled = false, // NEW: enables grounding search (Phase 0)
      depth = 'fast',
    } = await request.json();

    if (!message || message.trim().length === 0) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    // Get thread
    const threads = await getCollection(COLLECTIONS.THREADS);
    const thread = await threads.findOne({
      _id: new ObjectId(threadId),
    });

    if (!thread) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    // Update thread title if this is the first message
    if (thread.title === 'New Research Thread') {
      const newTitle = message.slice(0, 100) + (message.length > 100 ? '...' : '');
      await threads.updateOne(
        { _id: new ObjectId(threadId) },
        { $set: { title: newTitle, updatedAt: new Date() } }
      );
    } else {
      await threads.updateOne(
        { _id: new ObjectId(threadId) },
        { $set: { updatedAt: new Date() } }
      );
    }

    // Create the run
    const runs = await getCollection(COLLECTIONS.RUNS);
    const run = {
      threadId: new ObjectId(threadId),
      userId: LOCAL_USER_ID,
      userMessage: message,
      selectedModels,
      judgeMode,
      judgeModelKey,
      webSearchEnabled, // Verification search (Phase D)
      groundingSearchEnabled, // Grounding search (Phase 0)
      depth,
      status: 'pending',
      createdAt: new Date(),
    };

    const { insertedId: runId } = await runs.insertOne(run);

    // Return immediately with run ID for client to connect to SSE
    return NextResponse.json({
      runId: runId.toString(),
      status: 'pending',
      message: 'Council run started. Connect to /api/run/[id]/stream for updates.',
    });
  } catch (error) {
    console.error('Failed to start council run:', error);
    return NextResponse.json({ error: 'Failed to start council run' }, { status: 500 });
  }
}
