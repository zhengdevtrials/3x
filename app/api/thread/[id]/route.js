import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getCollection, COLLECTIONS } from '@/lib/mongodb';

/**
 * GET /api/thread/[id] - Get a thread with its state and runs (including all data)
 */
export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const threads = await getCollection(COLLECTIONS.THREADS);
    const threadState = await getCollection(COLLECTIONS.THREAD_STATE);
    const runs = await getCollection(COLLECTIONS.RUNS);
    const modelAnswers = await getCollection(COLLECTIONS.MODEL_ANSWERS);
    const modelCritiques = await getCollection(COLLECTIONS.MODEL_CRITIQUES);
    const runSynthesis = await getCollection(COLLECTIONS.RUN_SYNTHESIS);

    // Get thread
    const thread = await threads.findOne({
      _id: new ObjectId(id),
    });

    if (!thread) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    // Get thread state
    const state = await threadState.findOne({ threadId: new ObjectId(id) });

    // Get runs for this thread
    const threadRuns = await runs
      .find({ threadId: new ObjectId(id) })
      .sort({ createdAt: -1 })
      .toArray();

    // Get all answers, critiques, and synthesis for these runs
    const runIds = threadRuns.map((r) => r._id);
    
    const [allAnswers, allCritiques, allSynthesis] = await Promise.all([
      modelAnswers.find({ runId: { $in: runIds } }).toArray(),
      modelCritiques.find({ runId: { $in: runIds } }).toArray(),
      runSynthesis.find({ runId: { $in: runIds } }).toArray(),
    ]);

    // Group by runId for easy lookup
    const answersByRun = {};
    const critiquesByRun = {};
    const synthesisByRun = {};

    for (const answer of allAnswers) {
      const runId = answer.runId.toString();
      if (!answersByRun[runId]) answersByRun[runId] = [];
      answersByRun[runId].push(answer);
    }

    for (const critique of allCritiques) {
      const runId = critique.runId.toString();
      if (!critiquesByRun[runId]) critiquesByRun[runId] = [];
      critiquesByRun[runId].push(critique);
    }

    for (const synthesis of allSynthesis) {
      const runId = synthesis.runId.toString();
      synthesisByRun[runId] = synthesis;
    }

    return NextResponse.json({
      id: thread._id.toString(),
      title: thread.title,
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
      state: state
        ? {
            version: state.version,
            livingSummary: state.livingSummary,
            agreedFacts: state.agreedFacts,
            assumptions: state.assumptions,
            openQuestions: state.openQuestions,
            citations: state.citations,
          }
        : null,
      runs: threadRuns.map((r) => {
        const runId = r._id.toString();
        const runAnswers = answersByRun[runId] || [];
        const runCritiques = critiquesByRun[runId] || [];
        const runSynth = synthesisByRun[runId];

        return {
          id: runId,
          userMessage: r.userMessage,
          selectedModels: r.selectedModels,
          judgeModelKey: r.judgeModelKey,
          webSearchEnabled: r.webSearchEnabled,
          groundingSearchEnabled: r.groundingSearchEnabled,
          groundingResults: r.groundingResults || null,
          depth: r.depth,
          status: r.status,
          currentPhase: r.currentPhase,
          createdAt: r.createdAt,
          completedAt: r.completedAt,
          summarySnapshot: r.summarySnapshot || null,
          openQuestionsSnapshot: r.openQuestionsSnapshot || [],
          totalCost: r.totalCost || null,
          // Include answers as array (will be converted to object on client)
          answers: runAnswers.map((a) => ({
            modelKey: a.modelKey,
            parsed: a.parsed,
            rawText: a.rawText,
            thinking: a.thinking,
            error: a.error,
            cost: a.cost,
            usage: a.usage,
            latencyMs: a.latencyMs,
          })),
          // Include critiques as array
          critiques: runCritiques.map((c) => ({
            modelKey: c.modelKey,
            parsed: c.parsed,
            rawText: c.rawText,
            thinking: c.thinking,
            error: c.error,
            cost: c.cost,
            usage: c.usage,
          })),
          // Include synthesis
          synthesis: runSynth
            ? {
                judgeModelKey: runSynth.judgeModelKey,
                draft: runSynth.draft
                  ? {
                      parsed: runSynth.draft.parsed,
                      thinking: runSynth.draft.thinking,
                    }
                  : null,
                final: runSynth.final
                  ? {
                      parsed: runSynth.final.parsed,
                      thinking: runSynth.final.thinking,
                    }
                  : null,
                cost: runSynth.cost,
                usage: runSynth.usage,
              }
            : null,
        };
      }),
    });
  } catch (error) {
    console.error('Failed to fetch thread:', error);
    return NextResponse.json({ error: 'Failed to fetch thread' }, { status: 500 });
  }
}

/**
 * PATCH /api/thread/[id] - Update thread (title, archive)
 */
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const { title, archived } = await request.json();
    const threads = await getCollection(COLLECTIONS.THREADS);

    const update = { updatedAt: new Date() };
    if (title !== undefined) update.title = title;
    if (archived !== undefined) update.archived = archived;

    const result = await threads.updateOne(
      { _id: new ObjectId(id) },
      { $set: update }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update thread:', error);
    return NextResponse.json({ error: 'Failed to update thread' }, { status: 500 });
  }
}

/**
 * DELETE /api/thread/[id] - Delete thread and all related data
 */
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const threadId = new ObjectId(id);

    const threads = await getCollection(COLLECTIONS.THREADS);
    const threadState = await getCollection(COLLECTIONS.THREAD_STATE);
    const runs = await getCollection(COLLECTIONS.RUNS);
    const modelAnswers = await getCollection(COLLECTIONS.MODEL_ANSWERS);
    const modelCritiques = await getCollection(COLLECTIONS.MODEL_CRITIQUES);
    const runSynthesis = await getCollection(COLLECTIONS.RUN_SYNTHESIS);
    const runVerification = await getCollection(COLLECTIONS.RUN_VERIFICATION);

    // Delete all related data
    await Promise.all([
      threads.deleteOne({ _id: threadId }),
      threadState.deleteOne({ threadId }),
      runs.deleteMany({ threadId }),
      modelAnswers.deleteMany({ threadId }),
      modelCritiques.deleteMany({ threadId }),
      runSynthesis.deleteMany({ threadId }),
      runVerification.deleteMany({ threadId }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete thread:', error);
    return NextResponse.json({ error: 'Failed to delete thread' }, { status: 500 });
  }
}
