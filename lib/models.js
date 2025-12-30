import { createOpenAI } from '@ai-sdk/openai';
import { generateText, streamText } from 'ai';

// OpenRouter client configured as OpenAI-compatible
const openrouter = createOpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY,
  headers: {
    'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    'X-Title': '3x AI Council',
  },
});

// Pricing per million tokens (from OpenRouter)
// Format: [inputPrice, outputPrice] in USD per million tokens
const PRICING = {
  // Latest Flagships
  'openai/gpt-5.2': [1.75, 14.00],
  'anthropic/claude-opus-4.5': [5.00, 25.00],
  'google/gemini-3-pro-preview': [2.00, 12.00],
  'google/gemini-3-flash-preview': [0.50, 3.00],
  // Thinking Models
  'deepseek/deepseek-r1': [0.55, 2.19],
  'deepseek/deepseek-r1-distill-llama-70b': [0.23, 0.69],
  'qwen/qwq-32b': [0.12, 0.18],
  'openai/o3-mini': [1.10, 4.40],
  'openai/o1': [15.00, 60.00],
  'openai/o1-mini': [1.10, 4.40],
  'google/gemini-2.0-flash-thinking-exp:free': [0, 0],
  // Claude
  'anthropic/claude-sonnet-4.5': [3.00, 15.00],
  'anthropic/claude-haiku-4.5': [0.80, 4.00],
  'anthropic/claude-sonnet-4': [3.00, 15.00],
  'anthropic/claude-3.5-sonnet': [3.00, 15.00],
  'anthropic/claude-3-opus': [15.00, 75.00],
  // OpenAI GPT
  'openai/gpt-5.1': [1.50, 12.00],
  'openai/gpt-5-mini':[0.25,2.00],
  'openai/gpt-4.1': [2.00, 8.00],
  'openai/gpt-4o': [2.50, 10.00],
  'openai/gpt-4o-mini': [0.15, 0.60],
  'openai/gpt-4-turbo': [10.00, 30.00],
  // Gemini
  'google/gemini-2.5-pro-preview-06-05': [1.25, 10.00],
  'google/gemini-2.5-flash-preview-05-20': [0.15, 0.60],
  'google/gemini-2.0-flash-001': [0.10, 0.40],
  'google/gemini-pro-1.5': [1.25, 5.00],
  'google/gemini-flash-1.5': [0.075, 0.30],
  // xAI Grok
  'x-ai/grok-4.1-fast':[0.20,0.50],
  'x-ai/grok-4': [3.00, 15.00],
  'x-ai/grok-code-fast-1':[0.20,1.50],
  'x-ai/grok-4-fast':[0.20,0.50],
  // Moonshot AI Kimi
  'moonshotai/kimi-k2': [0.60, 2.40],
  'moonshotai/kimi-k2-thinking': [0.60, 2.40],
};

// Model registry with display names and configurations
// OpenRouter IDs sourced from: https://openrouter.ai/models
export const MODEL_REGISTRY = {
  // ═══════════════════════════════════════════════════════════════════════════
  // 🚀 LATEST FLAGSHIP MODELS (Dec 2025) - All have reasoning capabilities
  // ═══════════════════════════════════════════════════════════════════════════
  
  'gpt-5.2': {
    displayName: 'GPT-5.2',
    openRouterId: 'openai/gpt-5.2',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Latest OpenAI flagship (Dec 2025) - enhanced intelligence & reasoning',
    isLatest: true,
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'claude-opus-4.5': {
    displayName: 'Claude Opus 4.5',
    openRouterId: 'anthropic/claude-opus-4.5',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Latest Anthropic flagship with extended thinking mode',
    isLatest: true,
    isThinkingModel: true,
    thinkingTag: 'thinking',
  },
  'gemini-3-pro': {
    displayName: 'Gemini 3 Pro',
    openRouterId: 'google/gemini-3-pro-preview',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Latest Google flagship with Deep Think mode (Nov 2025)',
    isLatest: true,
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'gemini-3-flash': {
    displayName: 'Gemini 3 Flash',
    openRouterId: 'google/gemini-3-flash-preview',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Fast Gemini 3 with Pro-level intelligence (Dec 2025)',
    isLatest: true,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 🧠 THINKING/REASONING MODELS - Visible chain-of-thought
  // ═══════════════════════════════════════════════════════════════════════════
  
  'deepseek-r1': {
    displayName: 'DeepSeek R1',
    openRouterId: 'deepseek/deepseek-r1',
    maxTokens: 32768, // High limit for thinking (10K+) + detailed response
    defaultTemp: 0.6,
    description: 'Powerful reasoning model with visible chain-of-thought',
    isThinkingModel: true,
    thinkingTag: 'think',
  },
  'deepseek-r1-distill-70b': {
    displayName: 'DeepSeek R1 Distill 70B',
    openRouterId: 'deepseek/deepseek-r1-distill-llama-70b',
    maxTokens: 32768, // High limit for thinking + response
    defaultTemp: 0.6,
    description: 'Distilled R1 reasoning, faster and cheaper',
    isThinkingModel: true,
    thinkingTag: 'think',
  },
  'qwq-32b': {
    displayName: 'QwQ 32B',
    openRouterId: 'qwen/qwq-32b',
    maxTokens: 32768,
    defaultTemp: 0.7,
    description: 'Qwen reasoning model with deep thinking',
    isThinkingModel: true,
    thinkingTag: 'think',
  },
  'o3-mini': {
    displayName: 'OpenAI o3 Mini',
    openRouterId: 'openai/o3-mini',
    maxTokens: 100000,
    defaultTemp: 1,
    description: 'Latest OpenAI reasoning model (Dec 2025)',
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'o1': {
    displayName: 'OpenAI o1',
    openRouterId: 'openai/o1',
    maxTokens: 100000,
    defaultTemp: 1,
    description: 'OpenAI flagship reasoning model',
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'o1-mini': {
    displayName: 'OpenAI o1 Mini',
    openRouterId: 'openai/o1-mini',
    maxTokens: 65536,
    defaultTemp: 1,
    description: 'Faster, cheaper OpenAI reasoning',
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'gemini-2-flash-thinking': {
    displayName: 'Gemini 2.0 Flash Thinking',
    openRouterId: 'google/gemini-2.0-flash-thinking-exp:free',
    maxTokens: 32768, // Higher for thinking mode
    defaultTemp: 0.7,
    description: 'FREE Gemini with experimental thinking mode',
    isThinkingModel: true,
    thinkingHidden: true,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 💜 ANTHROPIC CLAUDE MODELS
  // ═══════════════════════════════════════════════════════════════════════════
  
  'claude-sonnet-4.5': {
    displayName: 'Claude Sonnet 4.5',
    openRouterId: 'anthropic/claude-sonnet-4.5',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Claude 4.5 with extended thinking support',
    isThinkingModel: true,
    thinkingTag: 'thinking',
  },
  'claude-haiku-4.5': {
    displayName: 'Claude Haiku 4.5',
    openRouterId: 'anthropic/claude-haiku-4.5',
    maxTokens: 8192,
    defaultTemp: 0.7,
    description: 'Fastest Claude 4 for rapid responses',
  },
  'claude-sonnet-4': {
    displayName: 'Claude Sonnet 4',
    openRouterId: 'anthropic/claude-sonnet-4',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Claude 4 Sonnet with extended thinking',
    isThinkingModel: true,
    thinkingTag: 'thinking',
  },
  'claude-3.5-sonnet': {
    displayName: 'Claude 3.5 Sonnet',
    openRouterId: 'anthropic/claude-3.5-sonnet',
    maxTokens: 8192, // Claude 3.5 max output
    defaultTemp: 0.7,
    description: 'Previous-gen workhorse with nuanced reasoning',
  },
  'claude-3-opus': {
    displayName: 'Claude 3 Opus',
    openRouterId: 'anthropic/claude-3-opus',
    maxTokens: 4096, // Claude 3 Opus has 4K max output limit
    defaultTemp: 0.7,
    description: 'Claude 3 flagship for complex tasks',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 🟢 OPENAI GPT MODELS
  // ═══════════════════════════════════════════════════════════════════════════
  
  'gpt-5.1': {
    displayName: 'GPT-5.1',
    openRouterId: 'openai/gpt-5.1',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Previous GPT-5 iteration with strong capabilities',
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'gpt-4.1': {
    displayName: 'GPT-4.1',
    openRouterId: 'openai/gpt-4.1',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Improved GPT-4 with better instruction following',
  },
  'gpt-4o': {
    displayName: 'GPT-4o',
    openRouterId: 'openai/gpt-4o',
    maxTokens: 16384, // GPT-4o supports up to 16K output
    defaultTemp: 0.7,
    description: 'Omni model - strong general capabilities',
  },
  'gpt-4o-mini': {
    displayName: 'GPT-4o Mini',
    openRouterId: 'openai/gpt-4o-mini',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Fast and cost-effective for simpler tasks',
  },
  'gpt-4-turbo': {
    displayName: 'GPT-4 Turbo',
    openRouterId: 'openai/gpt-4-turbo',
    maxTokens: 4096, // GPT-4 Turbo has 4K output limit
    defaultTemp: 0.7,
    description: 'GPT-4 Turbo with 128k context',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 🔵 GOOGLE GEMINI MODELS
  // ═══════════════════════════════════════════════════════════════════════════
  
  'gemini-2.5-pro': {
    displayName: 'Gemini 2.5 Pro',
    openRouterId: 'google/gemini-2.5-pro-preview-06-05',
    maxTokens: 65536, // Gemini 2.5 Pro supports very high output
    defaultTemp: 0.7,
    description: 'Advanced Gemini with 1M token context',
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'gemini-2.5-flash': {
    displayName: 'Gemini 2.5 Flash',
    openRouterId: 'google/gemini-2.5-flash-preview-05-20',
    maxTokens: 65536, // Gemini 2.5 Flash also supports high output
    defaultTemp: 0.7,
    description: 'Fast Gemini 2.5 for quick responses',
  },
  'gemini-2-flash': {
    displayName: 'Gemini 2.0 Flash',
    openRouterId: 'google/gemini-2.0-flash-001',
    maxTokens: 8192,
    defaultTemp: 0.7,
    description: 'Gemini 2.0 optimized for speed',
  },
  'gemini-1.5-pro': {
    displayName: 'Gemini 1.5 Pro',
    openRouterId: 'google/gemini-pro-1.5',
    maxTokens: 8192,
    defaultTemp: 0.7,
    description: 'Reliable Gemini with large context window',
  },
  'gemini-1.5-flash': {
    displayName: 'Gemini 1.5 Flash',
    openRouterId: 'google/gemini-flash-1.5',
    maxTokens: 8192,
    defaultTemp: 0.7,
    description: 'Fast Gemini 1.5 for quick tasks',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 🚀 xAI GROK MODELS
  // ═══════════════════════════════════════════════════════════════════════════
  
  'grok-4': {
    displayName: 'Grok 4',
    openRouterId: 'x-ai/grok-4',
    maxTokens: 32768,
    defaultTemp: 0.7,
    description: 'Latest xAI flagship - most advanced Grok model',
    isLatest: true,
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'grok-3': {
    displayName: 'Grok 3',
    openRouterId: 'x-ai/grok-3',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'xAI flagship with real-time knowledge & wit',
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'grok-3-mini': {
    displayName: 'Grok 3 Mini',
    openRouterId: 'x-ai/grok-3-mini',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Fast & cheap Grok with reasoning capabilities',
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'grok-3-mini-beta': {
    displayName: 'Grok 3 Mini Beta',
    openRouterId: 'x-ai/grok-3-mini-beta',
    maxTokens: 131072,
    defaultTemp: 0.7,
    description: 'Grok 3 Mini with extended 131K context window',
    isThinkingModel: true,
    thinkingHidden: true,
  },
  'grok-2-1212': {
    displayName: 'Grok 2 (1212)',
    openRouterId: 'x-ai/grok-2-1212',
    maxTokens: 8192,
    defaultTemp: 0.7,
    description: 'Grok 2 December 2024 snapshot',
  },
  'grok-2-vision-1212': {
    displayName: 'Grok 2 Vision',
    openRouterId: 'x-ai/grok-2-vision-1212',
    maxTokens: 8192,
    defaultTemp: 0.7,
    description: 'Grok 2 with vision/image understanding',
  },
  'grok-2': {
    displayName: 'Grok 2',
    openRouterId: 'x-ai/grok-2',
    maxTokens: 8192,
    defaultTemp: 0.7,
    description: 'Previous Grok generation with strong capabilities',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 🌙 MOONSHOT AI KIMI MODELS
  // ═══════════════════════════════════════════════════════════════════════════
  
  'kimi-k2': {
    displayName: 'Kimi K2',
    openRouterId: 'moonshotai/kimi-k2',
    maxTokens: 16384,
    defaultTemp: 0.7,
    description: 'Moonshot flagship with MoE architecture (1T params)',
  },
  'kimi-k2-thinking': {
    displayName: 'Kimi K2 Thinking',
    openRouterId: 'moonshotai/kimi-k2-thinking',
    maxTokens: 32768,
    defaultTemp: 0.7,
    description: 'Kimi K2 with visible chain-of-thought reasoning',
    isThinkingModel: true,
    thinkingTag: 'think',
  },
};

// Default models for council - use latest flagships from each provider
export const DEFAULT_COUNCIL_MODELS = ['gpt-5.2', 'claude-opus-4.5', 'gemini-3-pro'];

/**
 * Get pricing for a model (per million tokens)
 * @returns {{ input: number, output: number }} Prices in USD per million tokens
 */
export function getModelPricing(modelKey) {
  const config = MODEL_REGISTRY[modelKey];
  if (!config) return { input: 0, output: 0 };
  
  const pricing = PRICING[config.openRouterId];
  if (!pricing) return { input: 0, output: 0 };
  
  return { input: pricing[0], output: pricing[1] };
}

/**
 * Calculate cost for a model call
 * @param {string} modelKey - Model key
 * @param {Object} usage - Usage object from Vercel AI SDK (inputTokens, outputTokens)
 * @returns {{ inputCost: number, outputCost: number, totalCost: number, inputTokens: number, outputTokens: number }}
 */
export function calculateCost(modelKey, usage) {
  if (!usage) return { inputCost: 0, outputCost: 0, totalCost: 0, inputTokens: 0, outputTokens: 0 };
  
  const pricing = getModelPricing(modelKey);
  // Vercel AI SDK uses inputTokens/outputTokens, OpenAI uses promptTokens/completionTokens
  const inputTokens = usage.inputTokens || usage.promptTokens || 0;
  const outputTokens = usage.outputTokens || usage.completionTokens || 0;
  
  const inputCost = (inputTokens / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;
  
  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
    inputTokens,
    outputTokens,
  };
}

/**
 * Format cost as a string (e.g., "$0.0023")
 */
export function formatCost(cost) {
  if (cost === 0) return 'FREE';
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  if (cost < 1) return `$${cost.toFixed(3)}`;
  return `$${cost.toFixed(2)}`;
}

/**
 * Format token count (e.g., "1.2K" or "15K")
 */
export function formatTokens(tokens) {
  if (tokens < 1000) return tokens.toString();
  if (tokens < 10000) return `${(tokens / 1000).toFixed(1)}K`;
  return `${Math.round(tokens / 1000)}K`;
}

/**
 * Parse thinking from model response
 * Extracts <think>...</think> or <thinking>...</thinking> tags
 */
export function parseThinking(text, modelKey) {
  const modelConfig = MODEL_REGISTRY[modelKey];
  
  if (!modelConfig?.isThinkingModel || modelConfig.thinkingHidden) {
    return { thinking: null, response: text };
  }

  const tag = modelConfig.thinkingTag || 'think';
  
  // Match <think>...</think> or <thinking>...</thinking> including newlines
  const thinkRegex = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  
  let thinking = '';
  let response = text;
  
  // Extract all thinking blocks
  const matches = text.matchAll(thinkRegex);
  for (const match of matches) {
    thinking += match[1].trim() + '\n\n';
  }
  
  // Remove thinking blocks from response
  response = text.replace(thinkRegex, '').trim();
  
  // Clean up extra newlines
  thinking = thinking.trim();
  response = response.replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n');
  
  return {
    thinking: thinking || null,
    response: response || text,
  };
}

/**
 * Call a model and get a complete response
 */
export async function callModel({
  modelKey,
  messages,
  temperature,
  maxTokens,
  jsonMode = false,
}) {
  const modelConfig = MODEL_REGISTRY[modelKey];
  if (!modelConfig) {
    throw new Error(`Unknown model: ${modelKey}`);
  }

  const startTime = Date.now();

  try {
    const result = await generateText({
      model: openrouter(modelConfig.openRouterId),
      messages,
      temperature: temperature ?? modelConfig.defaultTemp,
      maxTokens: maxTokens ?? modelConfig.maxTokens,
      ...(jsonMode && {
        response_format: { type: 'json_object' },
      }),
    });

    const latencyMs = Date.now() - startTime;
    
    // Parse thinking from response
    const { thinking, response } = parseThinking(result.text, modelKey);
    
    // Calculate cost
    const cost = calculateCost(modelKey, result.usage);

    return {
      text: response,
      thinking,
      fullText: result.text,
      usage: result.usage,
      cost,
      latencyMs,
      finishReason: result.finishReason,
      isThinkingModel: modelConfig.isThinkingModel || false,
      raw: result,
    };
  } catch (error) {
    console.error(`Model call failed for ${modelKey}:`, error);
    throw error;
  }
}

/**
 * Call a model with streaming response
 */
export async function callModelStream({
  modelKey,
  messages,
  temperature,
  maxTokens,
  onChunk,
  onThinkingChunk,
}) {
  const modelConfig = MODEL_REGISTRY[modelKey];
  if (!modelConfig) {
    throw new Error(`Unknown model: ${modelKey}`);
  }

  const startTime = Date.now();
  let fullText = '';
  let inThinking = false;
  const tag = modelConfig.thinkingTag || 'think';

  try {
    const result = await streamText({
      model: openrouter(modelConfig.openRouterId),
      messages,
      temperature: temperature ?? modelConfig.defaultTemp,
      maxTokens: maxTokens ?? modelConfig.maxTokens,
    });

    for await (const chunk of result.textStream) {
      fullText += chunk;
      
      // For thinking models, parse in real-time
      if (modelConfig.isThinkingModel && !modelConfig.thinkingHidden) {
        // Check if we're entering thinking block
        if (fullText.includes(`<${tag}>`) && !fullText.includes(`</${tag}>`)) {
          inThinking = true;
        }
        
        // Check if we've exited thinking block
        if (fullText.includes(`</${tag}>`)) {
          inThinking = false;
        }
        
        if (inThinking && onThinkingChunk) {
          onThinkingChunk(chunk, fullText);
        } else if (onChunk) {
          onChunk(chunk, fullText);
        }
      } else if (onChunk) {
        onChunk(chunk, fullText);
      }
    }

    const latencyMs = Date.now() - startTime;
    const usage = await result.usage;
    
    // Parse final thinking
    const { thinking, response } = parseThinking(fullText, modelKey);
    
    // Calculate cost
    const cost = calculateCost(modelKey, usage);

    return {
      text: response,
      thinking,
      fullText,
      usage,
      cost,
      latencyMs,
      finishReason: await result.finishReason,
      isThinkingModel: modelConfig.isThinkingModel || false,
    };
  } catch (error) {
    console.error(`Model stream failed for ${modelKey}:`, error);
    throw error;
  }
}

/**
 * Call multiple models in parallel
 */
export async function callModelsParallel({
  modelKeys,
  messages,
  temperature,
  onModelComplete,
}) {
  const results = await Promise.allSettled(
    modelKeys.map(async (modelKey) => {
      const result = await callModel({
        modelKey,
        messages,
        temperature,
      });
      if (onModelComplete) {
        onModelComplete(modelKey, result);
      }
      return { modelKey, ...result };
    })
  );

  return results.map((result, index) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        modelKey: modelKeys[index],
        error: result.reason.message,
        text: null,
        thinking: null,
        usage: null,
        cost: { inputCost: 0, outputCost: 0, totalCost: 0 },
        latencyMs: null,
      };
    }
  });
}

/**
 * Get list of available models for API
 */
export function getAvailableModels() {
  return Object.entries(MODEL_REGISTRY).map(([key, config]) => {
    const pricing = getModelPricing(key);
    return {
      key,
      displayName: config.displayName,
      description: config.description,
      isThinkingModel: config.isThinkingModel || false,
      isLatest: config.isLatest || false,
      pricing,
    };
  });
}

/**
 * Aggregate costs from multiple results
 */
export function aggregateCosts(results) {
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCost = 0;
  
  for (const result of results) {
    if (result.cost) {
      totalInputTokens += result.cost.inputTokens || 0;
      totalOutputTokens += result.cost.outputTokens || 0;
      totalCost += result.cost.totalCost || 0;
    }
  }
  
  return {
    totalInputTokens,
    totalOutputTokens,
    totalTokens: totalInputTokens + totalOutputTokens,
    totalCost,
  };
}
