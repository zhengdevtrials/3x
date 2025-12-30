/**
 * Simple logger for the application
 * In production, replace with a proper logging service (e.g., Axiom, Logtail)
 */

const LOG_LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const currentLevel = LOG_LEVELS[process.env.LOG_LEVEL] ?? LOG_LEVELS.info;

function formatMessage(level, message, meta = {}) {
  const timestamp = new Date().toISOString();
  const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
}

export const logger = {
  debug(message, meta) {
    if (currentLevel <= LOG_LEVELS.debug) {
      console.debug(formatMessage('debug', message, meta));
    }
  },

  info(message, meta) {
    if (currentLevel <= LOG_LEVELS.info) {
      console.info(formatMessage('info', message, meta));
    }
  },

  warn(message, meta) {
    if (currentLevel <= LOG_LEVELS.warn) {
      console.warn(formatMessage('warn', message, meta));
    }
  },

  error(message, meta) {
    if (currentLevel <= LOG_LEVELS.error) {
      console.error(formatMessage('error', message, meta));
    }
  },

  // Log a council run with timing and cost info
  logRun(runId, data) {
    const { 
      userId, 
      threadId, 
      selectedModels, 
      totalLatencyMs, 
      totalTokens,
      status,
      error,
    } = data;

    this.info('Council run', {
      runId,
      userId,
      threadId,
      models: selectedModels?.join(','),
      latencyMs: totalLatencyMs,
      tokens: totalTokens,
      status,
      error: error?.message,
    });
  },

  // Log a model call
  logModelCall(data) {
    const { modelKey, latencyMs, tokens, success, error } = data;
    
    this.debug('Model call', {
      model: modelKey,
      latencyMs,
      tokens,
      success,
      error: error?.message,
    });
  },
};

/**
 * Estimate cost based on tokens used
 * Rough estimates - update based on actual pricing
 */
export function estimateCost(usage, modelKey) {
  const COST_PER_1K = {
    'claude-sonnet': { input: 0.003, output: 0.015 },
    'claude-opus': { input: 0.015, output: 0.075 },
    'gpt-4o': { input: 0.005, output: 0.015 },
    'gpt-4o-mini': { input: 0.00015, output: 0.0006 },
    'gemini-pro': { input: 0.00125, output: 0.005 },
    'gemini-flash': { input: 0.000075, output: 0.0003 },
  };

  const costs = COST_PER_1K[modelKey] || { input: 0.001, output: 0.002 };
  
  if (!usage) return 0;

  const inputCost = ((usage.promptTokens || 0) / 1000) * costs.input;
  const outputCost = ((usage.completionTokens || 0) / 1000) * costs.output;
  
  return inputCost + outputCost;
}

