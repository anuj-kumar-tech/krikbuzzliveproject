/**
 * Server-side sliding window rate limiter keyed per user ID.
 * Works across multiple concurrent HTTP/WebSocket connections from the same user.
 * Limit required by spec: maximum 5 messages per user in 10 seconds.
 */
class SlidingWindowRateLimiter {
  constructor({ maxRequests = 5, windowMs = 10000 } = {}) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }

  check(key) {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const id = String(key);

    let timestamps = this.buckets.get(id) || [];
    timestamps = timestamps.filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldestInWindow = timestamps[0];
      const retryAfterMs = Math.max(100, oldestInWindow + this.windowMs - now);
      this.buckets.set(id, timestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
      };
    }

    timestamps.push(now);
    this.buckets.set(id, timestamps);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      retryAfterMs: 0,
    };
  }

  reset(key) {
    if (key !== undefined) {
      this.buckets.delete(String(key));
    } else {
      this.buckets.clear();
    }
  }
}

const chatRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 5,
  windowMs: 10000,
});

module.exports = {
  SlidingWindowRateLimiter,
  chatRateLimiter,
};
