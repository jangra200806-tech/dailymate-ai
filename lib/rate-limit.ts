/**
 * Small in-memory rate limiter for the public /api/plan endpoint.
 *
 * This is a best-effort guard that slows down accidental or casual abuse on a
 * single warm server instance. Serverless instances are not shared, so for
 * high-traffic production use a durable limiter (for example Vercel Firewall
 * or Upstash Redis). No IP addresses are written to disk or logged.
 */

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 12;
const MAX_TRACKED_KEYS = 5_000;

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function checkRateLimit(key: string, now = Date.now()): RateLimitResult {
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    if (buckets.size >= MAX_TRACKED_KEYS) pruneExpired(now);
    // If still full (extreme traffic), clear the oldest entries.
    if (buckets.size >= MAX_TRACKED_KEYS) {
      const overflow = buckets.size - MAX_TRACKED_KEYS + 1;
      let removed = 0;
      for (const oldestKey of buckets.keys()) {
        buckets.delete(oldestKey);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= MAX_REQUESTS_PER_WINDOW) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Exposed for tests so each case can start from a clean slate. */
export function resetRateLimitStore(): void {
  buckets.clear();
}
