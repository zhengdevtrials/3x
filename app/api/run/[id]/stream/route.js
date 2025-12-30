import { ObjectId } from 'mongodb';
import { getCollection, COLLECTIONS } from '@/lib/mongodb';
import { runCouncil } from '@/lib/orchestrator/runCouncil';

// Local user ID for all operations
const LOCAL_USER_ID = 'local-user';

// Track active runs to prevent duplicates
const activeRuns = new Map();

/**
 * GET /api/run/[id]/stream - SSE endpoint for streaming run updates
 */
export async function GET(request, { params }) {
  const { id: runId } = await params;

  // Get run
  const runs = await getCollection(COLLECTIONS.RUNS);
  const run = await runs.findOne({ _id: new ObjectId(runId) });

  if (!run) {
    return new Response('Run not found', { status: 404 });
  }

  // If run is already completed or failed, return the final state
  if (run.status === 'completed' || run.status === 'failed') {
    return new Response(
      `event: ${run.status}\ndata: ${JSON.stringify({ runId, status: run.status })}\n\n`,
      {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      }
    );
  }

  // Check if this run is already being processed
  if (activeRuns.has(runId)) {
    console.log(`Run ${runId} is already active, skipping duplicate`);
    return new Response(
      `event: already_running\ndata: ${JSON.stringify({ runId, status: 'running', message: 'Run is already in progress' })}\n\n`,
      {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      }
    );
  }

  // Check if run is stale (started more than 5 minutes ago and still pending/running)
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  if (run.status === 'running' && run.createdAt < fiveMinutesAgo) {
    console.log(`Run ${runId} is stale, marking as failed`);
    await runs.updateOne(
      { _id: new ObjectId(runId) },
      { $set: { status: 'failed', error: 'Run timed out or was interrupted', failedAt: new Date() } }
    );
    return new Response(
      `event: failed\ndata: ${JSON.stringify({ runId, status: 'failed', error: 'Run was stale and has been cancelled' })}\n\n`,
      {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      }
    );
  }

  // Create abort controller for cancellation
  const abortController = new AbortController();
  activeRuns.set(runId, abortController);

  // Create SSE stream
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event, data) => {
        try {
          const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(message));
        } catch {
          // Controller might be closed
        }
      };

      try {
        // Mark run as running
        await runs.updateOne(
          { _id: new ObjectId(runId) },
          { $set: { status: 'running', startedAt: new Date() } }
        );

        sendEvent('started', { runId, status: 'running' });

        // Run the council with progress callbacks
        // Pass existingRunId to avoid creating a duplicate run document
        await runCouncil({
          threadId: run.threadId.toString(),
          userId: LOCAL_USER_ID,
          userMessage: run.userMessage,
          selectedModels: run.selectedModels,
          judgeMode: run.judgeMode,
          judgeModelKey: run.judgeModelKey,
          webSearchEnabled: run.webSearchEnabled,
          groundingSearchEnabled: run.groundingSearchEnabled,
          depth: run.depth,
          abortSignal: abortController.signal,
          existingRunId: runId, // Use existing run, don't create new one
          onProgress: (progress) => {
            if (abortController.signal.aborted) {
              throw new Error('Run cancelled');
            }
            sendEvent(progress.phase, progress);
          },
        });

        sendEvent('complete', { runId, status: 'completed' });
      } catch (error) {
        console.error('Stream run failed:', error);
        const isCancelled = error.message === 'Run cancelled' || abortController.signal.aborted;
        
        await runs.updateOne(
          { _id: new ObjectId(runId) },
          { 
            $set: { 
              status: isCancelled ? 'cancelled' : 'failed', 
              error: error.message,
              failedAt: new Date() 
            } 
          }
        );
        
        sendEvent('error', { 
          runId, 
          status: isCancelled ? 'cancelled' : 'failed', 
          error: error.message 
        });
      } finally {
        activeRuns.delete(runId);
        controller.close();
      }
    },
    cancel() {
      // Called when client disconnects
      console.log(`Client disconnected from run ${runId}`);
      abortController.abort();
      activeRuns.delete(runId);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
