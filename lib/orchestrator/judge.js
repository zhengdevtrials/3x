/**
 * Judge Selection Logic
 * 
 * Determines which model should act as the judge/synthesizer
 * based on the quality of their critiques in Phase B.
 */

/**
 * Select the best model to be judge based on critique quality
 * 
 * @param {string[]} selectedModels - Array of model keys that participated
 * @param {Object} critiques - Object mapping model keys to their critiques
 * @returns {string} - The model key selected as judge
 */
export function selectJudge(selectedModels, critiques) {
  if (selectedModels.length === 0) {
    throw new Error('No models available for judge selection');
  }

  if (selectedModels.length === 1) {
    return selectedModels[0];
  }

  const scores = {};

  for (const modelKey of selectedModels) {
    scores[modelKey] = scoreModelCritique(critiques[modelKey]);
  }

  // Find the model with highest score
  let bestModel = selectedModels[0];
  let bestScore = scores[selectedModels[0]];

  for (const modelKey of selectedModels) {
    if (scores[modelKey] > bestScore) {
      bestScore = scores[modelKey];
      bestModel = modelKey;
    }
  }

  return bestModel;
}

/**
 * Score a model's critique for judge selection
 * 
 * Higher scores indicate better critical thinking and synthesis potential
 * 
 * @param {Object} critique - The parsed critique object
 * @returns {number} - Score from 0-10
 */
export function scoreModelCritique(critique) {
  if (!critique || critique.error) {
    return 0;
  }

  let score = 0;

  // +2 points for having a valid parsed structure (not just raw text)
  if (critique.missingPoints || critique.disagreements || critique.suggestedImprovements) {
    score += 2;
  }

  // +1 point for each non-empty array field (up to 5 points)
  const arrayFields = [
    'missingPoints',
    'weakReasoning',
    'disagreements',
    'bestIdeasFromOthers',
    'suggestedImprovements',
  ];

  for (const field of arrayFields) {
    if (Array.isArray(critique[field]) && critique[field].length > 0) {
      score += 1;
    }
  }

  // +1 point for concrete disagreements (more than 1)
  if (Array.isArray(critique.disagreements) && critique.disagreements.length > 1) {
    score += 1;
  }

  // +1 point for identifying best ideas from others (shows balanced thinking)
  if (Array.isArray(critique.bestIdeasFromOthers) && critique.bestIdeasFromOthers.length > 0) {
    score += 1;
  }

  // +1 point for actionable improvements
  if (Array.isArray(critique.suggestedImprovements) && critique.suggestedImprovements.length >= 2) {
    score += 1;
  }

  return Math.min(score, 10);
}

/**
 * Get judge selection explanation for UI
 * 
 * @param {string[]} selectedModels - Array of model keys
 * @param {Object} critiques - Object mapping model keys to critiques
 * @param {string} selectedJudge - The selected judge model key
 * @returns {Object} - Explanation with scores and reasoning
 */
export function getJudgeSelectionExplanation(selectedModels, critiques, selectedJudge) {
  const scores = {};
  const explanations = {};

  for (const modelKey of selectedModels) {
    const critique = critiques[modelKey];
    scores[modelKey] = scoreModelCritique(critique);
    explanations[modelKey] = getScoreBreakdown(critique);
  }

  return {
    selectedJudge,
    scores,
    explanations,
    reasoning: `${selectedJudge} was selected as judge based on critique quality analysis. ` +
      `Score: ${scores[selectedJudge]}/10.`,
  };
}

/**
 * Get breakdown of how a critique was scored
 */
function getScoreBreakdown(critique) {
  if (!critique || critique.error) {
    return 'No valid critique provided';
  }

  const breakdown = [];

  if (critique.missingPoints || critique.disagreements || critique.suggestedImprovements) {
    breakdown.push('Valid structure (+2)');
  }

  const arrayFields = {
    missingPoints: 'Missing points identified',
    weakReasoning: 'Weak reasoning flagged',
    disagreements: 'Disagreements noted',
    bestIdeasFromOthers: 'Acknowledged good ideas from others',
    suggestedImprovements: 'Improvement suggestions',
  };

  for (const [field, label] of Object.entries(arrayFields)) {
    if (Array.isArray(critique[field]) && critique[field].length > 0) {
      breakdown.push(`${label} (+1)`);
    }
  }

  return breakdown.join(', ') || 'Basic critique provided';
}

/**
 * Fixed judge selection - just returns the specified model
 * 
 * @param {string} judgeModelKey - The pre-selected judge model
 * @param {string[]} selectedModels - Array of available models
 * @returns {string} - The judge model key
 */
export function selectFixedJudge(judgeModelKey, selectedModels) {
  if (!selectedModels.includes(judgeModelKey)) {
    console.warn(`Fixed judge ${judgeModelKey} not in selected models, using first available`);
    return selectedModels[0];
  }
  return judgeModelKey;
}

