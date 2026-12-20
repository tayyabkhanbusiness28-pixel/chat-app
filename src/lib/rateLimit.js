const buckets = globalThis.__chatwaveRateLimits || new Map();
globalThis.__chatwaveRateLimits = buckets;

/**
 * Sliding-window in-memory rate limiter for sensitive endpoints.
 */
export function checkRateLimit(key, maxRequests = 20, windowMs = 60_000) {
  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = (buckets.get(key) || []).filter((ts) => ts > windowStart);

  if (timestamps.length >= maxRequests) {
    const retryAfterSec = Math.ceil((timestamps[0] + windowMs - now) / 1000);
    return { allowed: false, remaining: 0, retryAfterSec: Math.max(1, retryAfterSec) };
  }

  timestamps.push(now);
  buckets.set(key, timestamps);

  if (buckets.size > 5000) {
    for (const [k, list] of buckets.entries()) {
      if (list.every((ts) => ts <= windowStart)) buckets.delete(k);
    }
  }

  return { allowed: true, remaining: maxRequests - timestamps.length, retryAfterSec: 0 };
}

export function getClientIp(request) {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return request.headers.get('x-real-ip') || '127.0.0.1';
}
