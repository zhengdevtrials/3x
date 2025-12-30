import { ObjectId } from 'mongodb';
import { getCollection, COLLECTIONS } from '../mongodb.js';
import { runPhaseA, runPhaseB, runPhaseC, runPhaseD, runPhaseE } from './phases.js';
import { selectJudge } from './judge.js';
import { searchForGrounding } from '../search.js';

/**
 * Calculate total cost for a run by aggregating costs from all phases
 */
function calculateRunCost(answers, critiques, synthesis) {
  let cost = 0;
  let inputTokens = 0;
  let outputTokens = 0;

  // Aggregate from answers
  Object.values(answers || {}).forEach((answer) => {
    if (answer.cost) {
      cost += answer.cost.totalCost || 0;
      inputTokens += answer.cost.inputTokens || 0;
      outputTokens += answer.cost.outputTokens || 0;
    } else if (answer.usage) {
      // Fallback to usage if cost not available
      inputTokens += answer.usage.inputTokens || answer.usage.promptTokens || 0;
      outputTokens += answer.usage.outputTokens || answer.usage.completionTokens || 0;
    }
  });

  // Aggregate from critiques
  Object.values(critiques || {}).forEach((critique) => {
    if (critique.cost) {
      cost += critique.cost.totalCost || 0;
      inputTokens += critique.cost.inputTokens || 0;
      outputTokens += critique.cost.outputTokens || 0;
    } else if (critique.usage) {
      inputTokens += critique.usage.inputTokens || critique.usage.promptTokens || 0;
      outputTokens += critique.usage.outputTokens || critique.usage.completionTokens || 0;
    }
  });

  // Aggregate from synthesis
  if (synthesis?.cost) {
    cost += synthesis.cost.totalCost || 0;
    inputTokens += synthesis.cost.inputTokens || 0;
    outputTokens += synthesis.cost.outputTokens || 0;
  } else if (synthesis?.usage) {
    inputTokens += synthesis.usage.inputTokens || synthesis.usage.promptTokens || 0;
    outputTokens += synthesis.usage.outputTokens || synthesis.usage.completionTokens || 0;
  }

  return { cost, inputTokens, outputTokens };
}

/**
 * Main council orchestrator - runs the full AI council workflow
 * 
 * @param {Object} params
 * @param {string} params.threadId - Thread ID
 * @param {string} params.userId - User ID
 * @param {string} params.userMessage - The user's question
 * @param {string[]} params.selectedModels - Array of model keys to use
 * @param {string} params.judgeMode - 'auto' | 'fixed' | 'user'
 * @param {string} params.judgeModelKey - Model key for judge (if fixed/user mode)
 * @param {boolean} params.webSearchEnabled - Whether to run verification search (Phase D)
 * @param {boolean} params.groundingSearchEnabled - Whether to run grounding search (Phase 0)
 * @param {string} params.depth - 'fast' | 'thorough'
 * @param {AbortSignal} params.abortSignal - Optional abort signal for cancellation
 * @param {Function} params.onProgress - Callback for progress updates
 * @param {string} params.existingRunId - Optional existing run ID (to avoid creating duplicate)
 */
export async function runCouncil({
  threadId,
  userId,
  userMessage,
  selectedModels,
  judgeMode = 'auto',
  judgeModelKey = null,
  webSearchEnabled = false,
  groundingSearchEnabled = false,
  depth = 'fast',
  abortSignal = null,
  onProgress,
  existingRunId = null,
}) {
  const runs = await getCollection(COLLECTIONS.RUNS);
  const threadState = await getCollection(COLLECTIONS.THREAD_STATE);

  // Helper to check if cancelled
  const checkCancelled = () => {
    if (abortSignal?.aborted) {
      throw new Error('Run cancelled');
    }
  };

  let runId;
  
  // Use existing run or create new one
  if (existingRunId) {
    runId = new ObjectId(existingRunId);
    await runs.updateOne(
      { _id: runId },
      { $set: { status: 'running', currentPhase: 'A', startedAt: new Date() } }
    );
  } else {
    // Create run document
    const run = {
      threadId: new ObjectId(threadId),
      userId: userId,
      userMessage,
      selectedModels,
      judgeMode,
      judgeModelKey,
      webSearchEnabled,
      depth,
      status: 'running',
      currentPhase: 'A',
      createdAt: new Date(),
    };
    const result = await runs.insertOne(run);
    runId = result.insertedId;
  }

  // Helper to emit progress
  const emit = (phase, status, data = {}) => {
    if (onProgress) {
      onProgress({ phase, status, runId: runId.toString(), ...data });
    }
  };

  try {
    // Load thread state (living summary)
    const state = await threadState.findOne({ threadId: new ObjectId(threadId) });
    const livingSummary = state?.livingSummary || null;
    const openQuestions = state?.openQuestions || [];

    // Check for cancellation before starting
    checkCancelled();

    // Phase 0: Grounding Search (if grounding search enabled)
    let groundingContext = null;
    let groundingResults = null;
    if (groundingSearchEnabled) {
      emit('grounding', 'started');
      
      const groundingResult = await searchForGrounding(userMessage);
      
      if (groundingResult.summary) {
        groundingContext = groundingResult.summary;
        groundingResults = {
          queries: groundingResult.queries,  // Now an array of optimized queries
          results: groundingResult.results,
          aiAnswer: groundingResult.aiAnswer,
          summary: groundingResult.summary,
        };
        
        // Save grounding results to run document
        await runs.updateOne(
          { _id: runId },
          { $set: { groundingResults } }
        );
        
        emit('grounding', 'completed', { 
          queries: groundingResult.queries,
          resultCount: groundingResult.results.length,
          results: groundingResult.results,
        });
      } else {
        emit('grounding', 'skipped', { reason: 'No results found' });
      }
    }

    // Check for cancellation
    checkCancelled();

    // Phase A: Independent Answers
    emit('A', 'started');
    await runs.updateOne({ _id: runId }, { $set: { currentPhase: 'A' } });
    
    const answers = await runPhaseA({
      runId,
      threadId,
      userMessage,
      selectedModels,
      livingSummary,
      openQuestions,
      groundingContext, // NEW: Pass grounding search results
      onModelAnswer: (modelKey, answer) => {
        checkCancelled();
        emit('A', 'model_complete', { modelKey, answer });
      },
      onModelChunk: (modelKey, chunk, fullText) => {
        checkCancelled();
        emit('A', 'chunk', { modelKey, chunk, fullText });
      },
    });
    emit('A', 'completed', { answers });

    // Check for cancellation between phases
    checkCancelled();

    // Phase B: Cross-Review
    emit('B', 'started');
    await runs.updateOne({ _id: runId }, { $set: { currentPhase: 'B' } });
    
    const critiques = await runPhaseB({
      runId,
      threadId,
      userMessage,
      answers,
      selectedModels,
      onModelCritique: (modelKey, critique) => {
        checkCancelled();
        emit('B', 'model_complete', { modelKey, critique });
      },
    });
    emit('B', 'completed', { critiques });

    // Check for cancellation
    checkCancelled();

    // Select Judge (if auto mode)
    let finalJudgeKey = judgeModelKey;
    if (judgeMode === 'auto') {
      finalJudgeKey = selectJudge(selectedModels, critiques);
      await runs.updateOne({ _id: runId }, { $set: { judgeModelKey: finalJudgeKey } });
    }
    emit('judge', 'selected', { judgeModelKey: finalJudgeKey });

    // Check for cancellation
    checkCancelled();

    // Phase C: Judge Synthesis (draft)
    emit('C', 'started');
    await runs.updateOne({ _id: runId }, { $set: { currentPhase: 'C' } });
    
    const draftSynthesis = await runPhaseC({
      runId,
      threadId,
      userMessage,
      answers,
      critiques,
      judgeModelKey: finalJudgeKey,
      livingSummary,
      onChunk: (chunk, fullText) => {
        emit('C', 'chunk', { chunk, fullText });
      },
    });
    emit('C', 'completed', { synthesis: draftSynthesis });

    // Phase D: Verification (if enabled)
    let verificationResults = null;
    if (webSearchEnabled && draftSynthesis.verificationTargets?.length > 0) {
      emit('D', 'started');
      await runs.updateOne({ _id: runId }, { $set: { currentPhase: 'D' } });
      
      verificationResults = await runPhaseD({
        runId,
        threadId,
        verificationTargets: draftSynthesis.verificationTargets,
        judgeModelKey: finalJudgeKey,
      });
      emit('D', 'completed', { verification: verificationResults });
    } else {
      emit('D', 'skipped');
    }

    // Phase E: Final Synthesis + Update Living Summary
    emit('E', 'started');
    await runs.updateOne({ _id: runId }, { $set: { currentPhase: 'E' } });
    
    const { finalSynthesis, newState, runSummary } = await runPhaseE({
      runId,
      threadId,
      userMessage,
      answers,
      critiques,
      draftSynthesis,
      verificationResults,
      judgeModelKey: finalJudgeKey,
      previousState: state,
      onChunk: (chunk, fullText) => {
        emit('E', 'chunk', { chunk, fullText });
      },
    });

    // Update thread state with new living summary
    await threadState.updateOne(
      { threadId: new ObjectId(threadId) },
      {
        $set: {
          ...newState,
          updatedAt: new Date(),
        },
        $inc: { version: 1 },
        $setOnInsert: {
          threadId: new ObjectId(threadId),
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    emit('E', 'completed', { synthesis: finalSynthesis, state: newState });

    // Calculate total cost for this run
    const totalCost = calculateRunCost(answers, critiques, finalSynthesis);

    // Mark run as completed and save summary snapshot
    await runs.updateOne(
      { _id: runId },
      {
        $set: {
          status: 'completed',
          currentPhase: null,
          completedAt: new Date(),
          // Save per-run summary (NOT cumulative) for display
          summarySnapshot: runSummary || null,
          openQuestionsSnapshot: newState.openQuestions || [],
          // Save aggregated cost at run level for persistence
          totalCost: totalCost,
        },
      }
    );

    emit('complete', 'success', { runId: runId.toString(), totalCost });

    return {
      runId: runId.toString(),
      answers,
      critiques,
      synthesis: finalSynthesis,
      verification: verificationResults,
      state: newState,
    };
  } catch (error) {
    console.error('Council run failed:', error);

    // Mark run as failed
    await runs.updateOne(
      { _id: runId },
      {
        $set: {
          status: 'failed',
          error: error.message,
          failedAt: new Date(),
        },
      }
    );

    emit('error', 'failed', { error: error.message });
    throw error;
  }
}

/**
 * Get a run by ID with all related data
 */
export async function getRunWithData(runId) {
  const runs = await getCollection(COLLECTIONS.RUNS);
  const answers = await getCollection(COLLECTIONS.MODEL_ANSWERS);
  const critiques = await getCollection(COLLECTIONS.MODEL_CRITIQUES);
  const synthesis = await getCollection(COLLECTIONS.RUN_SYNTHESIS);
  const verification = await getCollection(COLLECTIONS.RUN_VERIFICATION);

  const run = await runs.findOne({ _id: new ObjectId(runId) });
  if (!run) return null;

  const [runAnswers, runCritiques, runSynthesis, runVerification] = await Promise.all([
    answers.find({ runId: new ObjectId(runId) }).toArray(),
    critiques.find({ runId: new ObjectId(runId) }).toArray(),
    synthesis.findOne({ runId: new ObjectId(runId) }),
    verification.findOne({ runId: new ObjectId(runId) }),
  ]);

  return {
    ...run,
    answers: runAnswers,
    critiques: runCritiques,
    synthesis: runSynthesis,
    verification: runVerification,
  };
}

