/**
 * Small in-memory rate limiter for the public /api endpoints.
 *
 * This is a best-effort guard that slows down accidental or casual abuse on a
 * single warm serverless instance. Serverless instances are not shared, so for
 * high-traffic production use a durable limiter (for example Vercel Firewall or
 * Upstash Redis). No IP addresses are written to disk or logged.
 */

const MAX_TRACKED_KEYS = 5_000;

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

export type RateLimitOptions = {
  limit: number;
  windowMs: number;
};

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

export function checkRateLimit(
  key: string,
  { limit, windowMs }: RateLimitOptions,
  now = Date.now(),
): RateLimitResult {
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    if (buckets.size >= MAX_TRACKED_KEYS) pruneExpired(now);
    // If still full (extreme traffic), evict the oldest entries.
    if (buckets.size >= MAX_TRACKED_KEYS) {
      const overflow = buckets.size - MAX_TRACKED_KEYS + 1;
      let removed = 0;
      for (const oldestKey of buckets.keys()) {
        buckets.delete(oldestKey);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Exposed for tests so each case can start from a clean slate. */
export function resetRateLimitStore(): void {
  buckets.clear();
}
