/**
 * Web Search Module
 * 
 * Supports multiple search providers:
 * - Tavily (AI-optimized with full content)
 * - Serper (Google Search API)
 */

import { callModel } from './models.js';

/**
 * Search the web for information with full content support
 * 
 * @param {string} query - The search query
 * @param {Object} options - Search options
 * @param {number} options.maxResults - Maximum number of results
 * @returns {Promise<{results: Array<{title: string, url: string, snippet: string, rawContent: string|null}>, aiAnswer: string|null}>}
 */
export async function searchWeb(query, options = {}) {
  const { maxResults = 5 } = options;

  // Check if we have a search provider configured
  const provider = getConfiguredProvider();
  
  if (!provider) {
    console.warn('No search provider configured. Returning empty results.');
    return { results: [], aiAnswer: null };
  }

  try {
    switch (provider) {
      case 'tavily':
        return await searchTavily(query, maxResults);
      case 'serper':
        return await searchSerper(query, maxResults);
      default:
        return { results: [], aiAnswer: null };
    }
  } catch (error) {
    console.error('Search failed:', error);
    return { results: [], aiAnswer: null };
  }
}

/**
 * Determine which search provider is configured
 */
function getConfiguredProvider() {
  if (process.env.TAVILY_API_KEY) {
    return 'tavily';
  }
  if (process.env.SERPER_API_KEY) {
    return 'serper';
  }
  return null;
}

/**
 * Search using Tavily API
 * Returns full content for better model comprehension
 */
async function searchTavily(query, maxResults) {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      api_key: process.env.TAVILY_API_KEY,
      query,
      max_results: maxResults,
      search_depth: 'advanced',      // Deeper search for better results
      include_answer: true,          // Get Tavily's AI-generated summary
      include_raw_content: true,     // Get full page content for thorough analysis
    }),
  });

  if (!response.ok) {
    throw new Error(`Tavily search failed: ${response.statusText}`);
  }

  const data = await response.json();
  
  // Include both snippet and full content
  const results = data.results?.map((result) => ({
    title: result.title,
    url: result.url,
    snippet: result.content,
    rawContent: result.raw_content || null,  // Full page content when available
    score: result.score,
  })) || [];

  // Return with Tavily's AI answer as bonus context
  return {
    results,
    aiAnswer: data.answer || null,  // Tavily's synthesized answer
  };
}

/**
 * Search using Serper API (Google Search)
 * Note: Serper only returns snippets, not full content
 */
async function searchSerper(query, maxResults) {
  const response = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': process.env.SERPER_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: query,
      num: maxResults,
    }),
  });

  if (!response.ok) {
    throw new Error(`Serper search failed: ${response.statusText}`);
  }

  const data = await response.json();
  
  const results = data.organic?.map((result) => ({
    title: result.title,
    url: result.link,
    snippet: result.snippet,
    rawContent: null,  // Serper doesn't provide raw content
  })) || [];

  return { results, aiAnswer: null };
}

/**
 * Check if search is available
 */
export function isSearchAvailable() {
  return getConfiguredProvider() !== null;
}

/**
 * Perform grounding search to get current factual context
 * This searches for up-to-date information before models answer
 * Uses LLM to extract optimized search queries from the question
 * 
 * @param {string} userMessage - The user's question
 * @param {Object} options - Search options
 * @returns {Promise<Object>} - Grounding context with search results
 */
export async function searchForGrounding(userMessage, options = {}) {
  const { maxResultsPerQuery = 3 } = options;
  
  if (!isSearchAvailable()) {
    return { available: false, results: [], queries: [], summary: null };
  }

  try {
    // Use LLM to extract optimized search queries
    const searchQueries = await extractSearchQueries(userMessage);
    console.log('Extracted search queries:', searchQueries);
    
    // Execute all queries in parallel
    const searchPromises = searchQueries.map(query => 
      searchWeb(query, { maxResults: maxResultsPerQuery })
    );
    const searchResponses = await Promise.all(searchPromises);
    
    // Merge and deduplicate results by URL
    const seenUrls = new Set();
    const allResults = [];
    let aiAnswer = null;
    
    for (const response of searchResponses) {
      // Take the first AI answer we get
      if (!aiAnswer && response.aiAnswer) {
        aiAnswer = response.aiAnswer;
      }
      
      for (const result of response.results) {
        if (!seenUrls.has(result.url)) {
          seenUrls.add(result.url);
          allResults.push(result);
        }
      }
    }
    
    if (allResults.length === 0) {
      return { available: true, results: [], queries: searchQueries, summary: null };
    }

    // Format results for context (includes full content when available)
    const summary = formatGroundingResults({ results: allResults, aiAnswer }, userMessage);
    
    return {
      available: true,
      queries: searchQueries,  // Now returns array of queries
      results: allResults,
      aiAnswer,
      summary,
    };
  } catch (error) {
    console.error('Grounding search failed:', error);
    return { available: false, results: [], queries: [], summary: null, error: error.message };
  }
}

/**
 * Use LLM to extract optimized search queries from user's question
 * Returns 1-3 focused search queries that will yield better results
 */
async function extractSearchQueries(userMessage) {
  try {
    // Use a fast, cheap model for query extraction
    const extractionModel = 'gpt-5-mini'; // Fast and cheap
    
    const prompt = `Extract 1-3 optimized web search queries from this user question. 
The queries should be:
- Short and focused (3-8 words each)
- Use specific technical terms, product names, version numbers
- Remove conversational fluff
- If asking about current/latest info, include "2024" or "2025"

User question: "${userMessage}"

Return ONLY a JSON array of search query strings, nothing else.
Example: ["MongoDB 8.0 new features", "MongoDB query optimizer improvements 2024"]`;

    const result = await callModel({
      modelKey: extractionModel,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1, // Low temp for consistent extraction
    });

    // Parse the JSON array
    const text = result.text.trim();
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const queries = JSON.parse(jsonMatch[0]);
      if (Array.isArray(queries) && queries.length > 0) {
        // Validate and clean queries
        return queries
          .filter(q => typeof q === 'string' && q.length > 0)
          .slice(0, 3) // Max 3 queries
          .map(q => q.trim().substring(0, 150)); // Limit length
      }
    }
  } catch (error) {
    console.warn('LLM query extraction failed, using fallback:', error.message);
  }

  // Fallback to simple extraction
  return [extractSearchQuerySimple(userMessage)];
}

/**
 * Simple fallback query extraction (no LLM)
 */
function extractSearchQuerySimple(userMessage) {
  let query = userMessage
    .replace(/^(what|how|why|when|where|who|which|can you|could you|please|help me|tell me|explain)/i, '')
    .replace(/\?+$/, '')
    .trim();
  
  // Add recency for version/update queries
  const needsRecency = /version|latest|current|new|update|release/i.test(userMessage);
  if (needsRecency && !/2024|2025/i.test(query)) {
    query = `${query} 2024`;
  }
  
  return query.substring(0, 150) || userMessage.substring(0, 150);
}

/**
 * Format grounding search results into context for models
 * Includes full page content when available for thorough analysis
 */
function formatGroundingResults(searchResponse, originalQuestion) {
  const { results, aiAnswer } = searchResponse;
  if (results.length === 0) return null;
  
  // Build comprehensive context for each result
  const formattedResults = results.map((r, i) => {
    let entry = `### Source ${i + 1}: ${r.title}\n**URL:** ${r.url}\n\n`;
    
    // Add snippet as summary
    if (r.snippet) {
      entry += `**Summary:** ${r.snippet}\n\n`;
    }
    
    // Add full content if available (truncate if too long to avoid token bloat)
    if (r.rawContent) {
      const maxContentLength = 4000; // ~1000 tokens per source
      let content = r.rawContent;
      if (content.length > maxContentLength) {
        content = content.substring(0, maxContentLength) + '\n\n[Content truncated...]';
      }
      entry += `**Full Content:**\n${content}\n`;
    }
    
    return entry;
  }).join('\n---\n\n');
  
  // Include AI-synthesized answer if available (from Tavily)
  const aiSummary = aiAnswer 
    ? `## Quick Answer (AI-Synthesized)\n${aiAnswer}\n\n---\n\n` 
    : '';
  
  return `## Current Information from Web Search

The following search results provide up-to-date factual context for answering this question.
Use this information to ensure your answer reflects the latest developments and accurate data.

${aiSummary}## Detailed Source Content

${formattedResults}

---
**Instructions:** Incorporate relevant facts from these sources to ground your answer in current information.
Apply your own analysis, reasoning, and expertise while ensuring factual accuracy based on these sources.
Cite sources when making specific claims from the search results.`;
}

/**
 * Get search provider info for UI
 */
export function getSearchProviderInfo() {
  const provider = getConfiguredProvider();
  
  if (!provider) {
    return {
      available: false,
      provider: null,
      message: 'No search provider configured. Add TAVILY_API_KEY or SERPER_API_KEY to enable web search.',
    };
  }

  return {
    available: true,
    provider,
    message: `Web search enabled via ${provider}`,
  };
}

