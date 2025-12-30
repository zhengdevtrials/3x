import { ObjectId } from 'mongodb';
import { getCollection, COLLECTIONS } from '../mongodb.js';
import { callModel, callModelStream, MODEL_REGISTRY } from '../models.js';
import {
  getAnswerPrompt,
  getCritiquePrompt,
  getSynthesisPrompt,
  parseModelJson,
  validateSchema,
} from '../schemas.js';
import { searchWeb } from '../search.js';

/**
 * Phase A: Get independent answers from all selected models
 */
export async function runPhaseA({
  runId,
  threadId,
  userMessage,
  selectedModels,
  livingSummary,
  openQuestions,
  groundingContext, // NEW: Web search grounding results
  onModelAnswer,
  onModelChunk,
  onThinkingChunk,
}) {
  const modelAnswers = await getCollection(COLLECTIONS.MODEL_ANSWERS);
  const prompt = getAnswerPrompt(userMessage, livingSummary, openQuestions, groundingContext);

  const messages = [{ role: 'user', content: prompt }];
  const answers = {};

  // Call all models in parallel with streaming
  await Promise.all(
    selectedModels.map(async (modelKey) => {
      const startTime = Date.now();
      const modelConfig = MODEL_REGISTRY[modelKey];
      
      try {
        const result = await callModelStream({
          modelKey,
          messages,
          onChunk: (chunk, fullText) => {
            if (onModelChunk) {
              onModelChunk(modelKey, chunk, fullText, false); // false = not thinking
            }
          },
          onThinkingChunk: (chunk, fullText) => {
            if (onThinkingChunk) {
              onThinkingChunk(modelKey, chunk, fullText);
            }
            if (onModelChunk) {
              onModelChunk(modelKey, chunk, fullText, true); // true = is thinking
            }
          },
        });

        const parsed = parseModelJson(result.text);
        const validation = validateSchema(parsed, 'answer');

        const answer = {
          runId: new ObjectId(runId),
          threadId: new ObjectId(threadId),
          modelKey,
          rawText: result.text,
          thinking: result.thinking,
          fullText: result.fullText,
          parsed: validation.valid ? parsed : null,
          parseError: !validation.valid ? validation.missing : null,
          usage: result.usage,
          cost: result.cost,
          latencyMs: result.latencyMs,
          isThinkingModel: result.isThinkingModel,
          createdAt: new Date(),
        };

        await modelAnswers.insertOne(answer);
        
        // Include thinking and cost in the answer object
        answers[modelKey] = {
          ...(parsed || { text: result.text, answerMarkdown: result.text }),
          thinking: result.thinking,
          isThinkingModel: result.isThinkingModel,
          cost: result.cost,
          usage: result.usage,
        };

        if (onModelAnswer) {
          onModelAnswer(modelKey, answers[modelKey]);
        }
      } catch (error) {
        console.error(`Phase A failed for ${modelKey}:`, error);
        
        const answer = {
          runId: new ObjectId(runId),
          threadId: new ObjectId(threadId),
          modelKey,
          rawText: null,
          thinking: null,
          parsed: null,
          error: error.message,
          latencyMs: Date.now() - startTime,
          createdAt: new Date(),
        };

        await modelAnswers.insertOne(answer);
        answers[modelKey] = { error: error.message };

        if (onModelAnswer) {
          onModelAnswer(modelKey, answers[modelKey]);
        }
      }
    })
  );

  return answers;
}

/**
 * Phase B: Cross-review where each model critiques the others
 */
export async function runPhaseB({
  runId,
  threadId,
  userMessage,
  answers,
  selectedModels,
  onModelCritique,
}) {
  const modelCritiques = await getCollection(COLLECTIONS.MODEL_CRITIQUES);
  const critiques = {};

  await Promise.all(
    selectedModels.map(async (modelKey) => {
      const prompt = getCritiquePrompt(userMessage, answers, modelKey);
      const messages = [{ role: 'user', content: prompt }];

      try {
        const result = await callModel({
          modelKey,
          messages,
        });

        const parsed = parseModelJson(result.text);
        const validation = validateSchema(parsed, 'critique');

        const critique = {
          runId: new ObjectId(runId),
          threadId: new ObjectId(threadId),
          modelKey,
          rawText: result.text,
          thinking: result.thinking,
          parsed: validation.valid ? parsed : null,
          parseError: !validation.valid ? validation.missing : null,
          usage: result.usage,
          cost: result.cost,
          latencyMs: result.latencyMs,
          createdAt: new Date(),
        };

        await modelCritiques.insertOne(critique);
        critiques[modelKey] = {
          ...(parsed || { text: result.text }),
          thinking: result.thinking,
          cost: result.cost,
          usage: result.usage,
        };

        if (onModelCritique) {
          onModelCritique(modelKey, critiques[modelKey]);
        }
      } catch (error) {
        console.error(`Phase B failed for ${modelKey}:`, error);
        
        const critique = {
          runId: new ObjectId(runId),
          threadId: new ObjectId(threadId),
          modelKey,
          rawText: null,
          thinking: null,
          parsed: null,
          error: error.message,
          createdAt: new Date(),
        };

        await modelCritiques.insertOne(critique);
        critiques[modelKey] = { error: error.message };

        if (onModelCritique) {
          onModelCritique(modelKey, critiques[modelKey]);
        }
      }
    })
  );

  return critiques;
}

/**
 * Phase C: Judge synthesizes the best answer
 */
export async function runPhaseC({
  runId,
  threadId,
  userMessage,
  answers,
  critiques,
  judgeModelKey,
  livingSummary,
  onChunk,
  onThinkingChunk,
}) {
  const runSynthesis = await getCollection(COLLECTIONS.RUN_SYNTHESIS);
  const prompt = getSynthesisPrompt(userMessage, answers, critiques, livingSummary, false);
  const messages = [{ role: 'user', content: prompt }];

  try {
    const result = await callModelStream({
      modelKey: judgeModelKey,
      messages,
      onChunk,
      onThinkingChunk,
    });

    const parsed = parseModelJson(result.text);
    const validation = validateSchema(parsed, 'synthesis');

    const synthesis = {
      runId: new ObjectId(runId),
      threadId: new ObjectId(threadId),
      judgeModelKey,
      draft: {
        rawText: result.text,
        thinking: result.thinking,
        parsed: validation.valid ? parsed : null,
        parseError: !validation.valid ? validation.missing : null,
      },
      final: null,
      verificationTargets: parsed?.verificationTargets || [],
      usage: result.usage,
      cost: result.cost,
      latencyMs: result.latencyMs,
      createdAt: new Date(),
    };

    await runSynthesis.insertOne(synthesis);
    return {
      ...(parsed || { text: result.text, finalAnswerMarkdown: result.text }),
      thinking: result.thinking,
      cost: result.cost,
      usage: result.usage,
    };
  } catch (error) {
    console.error('Phase C failed:', error);
    throw error;
  }
}

/**
 * Phase D: Verification via web search
 */
export async function runPhaseD({
  runId,
  threadId,
  verificationTargets,
  judgeModelKey,
}) {
  const runVerification = await getCollection(COLLECTIONS.RUN_VERIFICATION);
  
  const verified = [];
  const corrected = [];
  const unverified = [];
  const allSources = [];

  for (const target of verificationTargets) {
    try {
      // Search for the claim
      const searchResponse = await searchWeb(target);
      const searchResults = searchResponse.results || [];
      
      if (searchResults.length === 0) {
        unverified.push(target);
        continue;
      }

      allSources.push(...searchResults);

      // Build search context with full content when available
      const searchContext = searchResults.map((r, i) => {
        let entry = `${i + 1}. ${r.title}\n   URL: ${r.url}\n   Summary: ${r.snippet}`;
        if (r.rawContent) {
          // Include first ~2000 chars of raw content for verification
          const content = r.rawContent.length > 2000 
            ? r.rawContent.substring(0, 2000) + '...' 
            : r.rawContent;
          entry += `\n   Full Content: ${content}`;
        }
        return entry;
      }).join('\n\n');

      // Use judge to verify the claim against search results
      const verifyPrompt = `You are verifying a claim against search results.

CLAIM TO VERIFY: "${target}"

SEARCH RESULTS:
${searchContext}

Based on these search results, determine if the claim is:
1. VERIFIED - The search results support the claim
2. CORRECTED - The search results show the claim needs correction
3. UNVERIFIED - Cannot determine from available sources

Respond with JSON:
{
  "status": "verified" | "corrected" | "unverified",
  "correctedClaim": "if corrected, the correct version",
  "confidence": 0.0 to 1.0,
  "relevantSources": ["url1", "url2"]
}`;

      const result = await callModel({
        modelKey: judgeModelKey,
        messages: [{ role: 'user', content: verifyPrompt }],
      });

      const parsed = parseModelJson(result.text);
      
      if (parsed?.status === 'verified') {
        verified.push({
          claim: target,
          sources: parsed.relevantSources || [],
          confidence: parsed.confidence || 0.5,
        });
      } else if (parsed?.status === 'corrected') {
        corrected.push({
          originalClaim: target,
          correctedClaim: parsed.correctedClaim,
          sources: parsed.relevantSources || [],
        });
      } else {
        unverified.push(target);
      }
    } catch (error) {
      console.error(`Verification failed for "${target}":`, error);
      unverified.push(target);
    }
  }

  const verificationDoc = {
    runId: new ObjectId(runId),
    threadId: new ObjectId(threadId),
    verifierModelKey: judgeModelKey,
    results: { verified, corrected, unverified },
    sources: allSources,
    createdAt: new Date(),
  };

  await runVerification.insertOne(verificationDoc);

  return { verified, corrected, unverified };
}

/**
 * Phase E: Final synthesis with verification + update living summary
 */
export async function runPhaseE({
  runId,
  threadId,
  userMessage,
  answers,
  critiques,
  draftSynthesis,
  verificationResults,
  judgeModelKey,
  previousState,
  onChunk,
  onThinkingChunk,
}) {
  const runSynthesis = await getCollection(COLLECTIONS.RUN_SYNTHESIS);
  
  let finalSynthesis = draftSynthesis;

  // If we have verification results, create a final synthesis that incorporates them
  if (verificationResults && (verificationResults.verified.length > 0 || verificationResults.corrected.length > 0)) {
    const prompt = getSynthesisPrompt(
      userMessage,
      answers,
      critiques,
      previousState?.livingSummary,
      true,
      verificationResults
    );

    const result = await callModelStream({
      modelKey: judgeModelKey,
      messages: [{ role: 'user', content: prompt }],
      onChunk,
      onThinkingChunk,
    });

    const parsed = parseModelJson(result.text);
    finalSynthesis = {
      ...(parsed || { text: result.text, finalAnswerMarkdown: result.text }),
      thinking: result.thinking,
    };

    // Update synthesis document with final
    await runSynthesis.updateOne(
      { runId: new ObjectId(runId) },
      {
        $set: {
          final: {
            rawText: result.text,
            thinking: result.thinking,
            parsed: finalSynthesis,
          },
        },
      }
    );
  }

  // Build new living summary state (cumulative for AI context)
  const newState = {
    livingSummary: buildLivingSummary(previousState?.livingSummary, finalSynthesis, userMessage),
    agreedFacts: mergeArrays(previousState?.agreedFacts, extractFacts(finalSynthesis)),
    assumptions: finalSynthesis.assumptionsThatStillHold || previousState?.assumptions || [],
    openQuestions: finalSynthesis.suggestedNextQuestions || [],
    citations: mergeArrays(
      previousState?.citations,
      verificationResults?.verified?.flatMap((v) =>
        v.sources.map((url) => ({ url, usedFor: v.claim }))
      ) || []
    ),
  };

  // Build per-run summary for display (NOT cumulative)
  const runSummary = buildRunSummary(finalSynthesis, userMessage);

  return { finalSynthesis, newState, runSummary };
}

// Helper functions

/**
 * Build cumulative living summary for AI context (used in follow-up questions)
 */
function buildLivingSummary(previous, synthesis, latestQuestion) {
  const changes = synthesis.changesSinceLastSummary || [];
  const newAnswer = synthesis.finalAnswerMarkdown || '';
  
  if (!previous) {
    return `## Research Summary\n\n**Question:** ${latestQuestion}\n\n${newAnswer}`;
  }

  return `${previous}\n\n---\n\n**Follow-up:** ${latestQuestion}\n\n${newAnswer}\n\n**Changes:** ${changes.join(', ') || 'Expanded on previous findings'}`;
}

/**
 * Build per-question summary for display (NOT cumulative)
 */
function buildRunSummary(synthesis, question) {
  const newAnswer = synthesis.finalAnswerMarkdown || '';
  return `## Research Summary\n\n**Question:** ${question}\n\n${newAnswer}`;
}

function extractFacts(synthesis) {
  // Extract facts from resolved disagreements and verified claims
  const facts = [];
  if (synthesis.resolvedDisagreements) {
    facts.push(...synthesis.resolvedDisagreements);
  }
  return facts;
}

function mergeArrays(existing, newItems) {
  if (!existing && !newItems) return [];
  if (!existing) return newItems || [];
  if (!newItems) return existing;
  
  // Simple deduplication
  const seen = new Set(existing.map((item) => JSON.stringify(item)));
  const merged = [...existing];
  
  for (const item of newItems) {
    const key = JSON.stringify(item);
    if (!seen.has(key)) {
      merged.push(item);
      seen.add(key);
    }
  }
  
  return merged;
}
