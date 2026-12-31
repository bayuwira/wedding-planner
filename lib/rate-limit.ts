import { getDb } from "./db";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const memoryBuckets = new Map<string, { attempts: number; windowStart: number; blockedUntil: number }>();

function checkMemoryRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds: number,
  blockSeconds: number,
  consume: boolean
): RateLimitResult {
  const now = Date.now();
  const entry = memoryBuckets.get(key);

  if (!consume) {
    if (entry && entry.blockedUntil > now) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.blockedUntil - now) / 1000)),
      };
    }
    return { allowed: true, remaining: maxAttempts, retryAfterSeconds: 0 };
  }

  if (entry && entry.blockedUntil > now) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.blockedUntil - now) / 1000)),
    };
  }

  const expired = !entry || entry.blockedUntil > 0 || now - entry.windowStart >= windowSeconds * 1000;
  if (expired) {
    memoryBuckets.set(key, { attempts: 1, windowStart: now, blockedUntil: 0 });
    return { allowed: true, remaining: Math.max(0, maxAttempts - 1), retryAfterSeconds: 0 };
  }

  const nextAttempts = entry.attempts + 1;
  if (nextAttempts > maxAttempts) {
    entry.attempts = nextAttempts;
    entry.blockedUntil = now + blockSeconds * 1000;
    memoryBuckets.set(key, entry);
    return { allowed: false, remaining: 0, retryAfterSeconds: blockSeconds };
  }

  entry.attempts = nextAttempts;
  memoryBuckets.set(key, entry);
  return { allowed: true, remaining: Math.max(0, maxAttempts - nextAttempts), retryAfterSeconds: 0 };
}

/** Persistent DB-backed rate limiter (falls back to memory if migration 0016 is not yet applied). */
export async function checkPersistentRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds: number,
  blockSeconds: number,
  consume = true
): Promise<RateLimitResult> {
  try {
    const { data, error } = await getDb().rpc("check_and_bump_rate_limit", {
      p_key: key,
      p_max_attempts: maxAttempts,
      p_window_seconds: windowSeconds,
      p_block_seconds: blockSeconds,
      p_consume: consume,
    });
    if (error) {
      return checkMemoryRateLimit(key, maxAttempts, windowSeconds, blockSeconds, consume);
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row.allowed !== "boolean") {
      return checkMemoryRateLimit(key, maxAttempts, windowSeconds, blockSeconds, consume);
    }
    return {
      allowed: row.allowed,
      remaining: Number(row.remaining ?? 0),
      retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
    };
  } catch {
    return checkMemoryRateLimit(key, maxAttempts, windowSeconds, blockSeconds, consume);
  }
}
