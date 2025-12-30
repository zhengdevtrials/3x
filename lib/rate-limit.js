/**
 * Simple in-memory rate limiter for API routes
 * For production, use Redis or a distributed store
 */

const rateLimitMap = new Map();

// Clean up old entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, data] of rateLimitMap.entries()) {
    if (now - data.resetTime > 0) {
      rateLimitMap.delete(key);
    }
  }
}, 5 * 60 * 1000);

/**
 * Check and apply rate limit
 * 
 * @param {string} identifier - Unique identifier (e.g., user ID, IP)
 * @param {Object} options - Rate limit options
 * @param {number} options.limit - Max requests in window
 * @param {number} options.windowMs - Time window in milliseconds
 * @returns {{ success: boolean, remaining: number, resetTime: number }}
 */
export function checkRateLimit(identifier, { limit = 10, windowMs = 60000 } = {}) {
  const now = Date.now();
  const key = `rate:${identifier}`;
  
  let data = rateLimitMap.get(key);
  
  if (!data || now >= data.resetTime) {
    // Start new window
    data = {
      count: 1,
      resetTime: now + windowMs,
    };
    rateLimitMap.set(key, data);
    
    return {
      success: true,
      remaining: limit - 1,
      resetTime: data.resetTime,
    };
  }
  
  if (data.count >= limit) {
    return {
      success: false,
      remaining: 0,
      resetTime: data.resetTime,
    };
  }
  
  data.count++;
  rateLimitMap.set(key, data);
  
  return {
    success: true,
    remaining: limit - data.count,
    resetTime: data.resetTime,
  };
}

/**
 * Rate limit middleware for API routes
 */
export function withRateLimit(handler, options = {}) {
  return async (request, context) => {
    // Get identifier from session or IP
    const identifier = request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       'anonymous';
    
    const result = checkRateLimit(identifier, options);
    
    if (!result.success) {
      return new Response(
        JSON.stringify({ 
          error: 'Too many requests', 
          retryAfter: Math.ceil((result.resetTime - Date.now()) / 1000) 
        }),
        { 
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': String(Math.ceil((result.resetTime - Date.now()) / 1000)),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(result.resetTime),
          },
        }
      );
    }
    
    // Add rate limit headers to response
    const response = await handler(request, context);
    
    // Clone response to add headers
    const newHeaders = new Headers(response.headers);
    newHeaders.set('X-RateLimit-Remaining', String(result.remaining));
    newHeaders.set('X-RateLimit-Reset', String(result.resetTime));
    
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  };
}

// Rate limit presets
export const RATE_LIMITS = {
  // Council runs: 10 per hour per user
  COUNCIL_RUN: { limit: 10, windowMs: 60 * 60 * 1000 },
  // API calls: 60 per minute
  API_GENERAL: { limit: 60, windowMs: 60 * 1000 },
  // Auth attempts: 5 per minute
  AUTH: { limit: 5, windowMs: 60 * 1000 },
};

