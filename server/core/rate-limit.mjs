export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 20,
  maxEntries = 10_000,
  now = () => Date.now(),
} = {}) {
  if (!Number.isSafeInteger(windowMs) || windowMs <= 0 ||
      !Number.isSafeInteger(maxRequests) || maxRequests <= 0 ||
      !Number.isSafeInteger(maxEntries) || maxEntries <= 0 ||
      typeof now !== "function") {
    throw new TypeError("Invalid rate limiter configuration");
  }

  const buckets = new Map();

  function prune(timestamp) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= timestamp) buckets.delete(key);
    }
  }

  function check(key) {
    if (typeof key !== "string" || key.length === 0 || key.length > 512) {
      throw new TypeError("Rate limit key must be a non-empty string up to 512 characters");
    }

    const timestamp = now();
    let bucket = buckets.get(key);
    if (bucket && bucket.resetAt <= timestamp) {
      buckets.delete(key);
      bucket = undefined;
    }

    if (!bucket) {
      if (buckets.size >= maxEntries) prune(timestamp);
      // Fail closed if the bounded in-memory table is still full.
      if (buckets.size >= maxEntries) {
        return Object.freeze({ allowed: false, retryAfterSeconds: 1 });
      }
      bucket = { count: 0, resetAt: timestamp + windowMs };
      buckets.set(key, bucket);
    }

    if (bucket.count >= maxRequests) {
      return Object.freeze({
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - timestamp) / 1000)),
      });
    }

    bucket.count += 1;
    return Object.freeze({
      allowed: true,
      remaining: maxRequests - bucket.count,
      retryAfterSeconds: 0,
    });
  }

  return Object.freeze({ check });
}
