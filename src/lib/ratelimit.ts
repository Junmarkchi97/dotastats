import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { hasRedis, redisPipeline } from "./redis";

// Fixed-window rate limiting. With Upstash configured the counters live in
// Redis, so limits hold across every serverless instance; otherwise (local dev)
// they are kept per process.

export type Limit = {
  /** Namespace for the counter, e.g. "chat:post". */
  name: string;
  /** Requests allowed per window. */
  limit: number;
  windowSec: number;
  /** Keep the counter in this instance's memory only. Costs no Redis calls, but
   *  each serverless instance counts separately: use for cheap, high-volume routes. */
  local?: boolean;
};

export type LimitResult = { ok: boolean; limit: number; remaining: number; reset: number };

const memory: Map<string, { count: number; reset: number }> = ((
  globalThis as { __dotainfoRate?: Map<string, { count: number; reset: number }> }
).__dotainfoRate ??= new Map());

function hitMemory(key: string, windowMs: number, now: number) {
  let entry = memory.get(key);
  if (!entry || entry.reset <= now) {
    if (memory.size > 10_000) {
      for (const [k, v] of memory) if (v.reset <= now) memory.delete(k);
      if (memory.size > 10_000) memory.clear();
    }
    entry = { count: 0, reset: now + windowMs };
    memory.set(key, entry);
  }
  entry.count++;
  return entry;
}

export async function rateLimit(rule: Limit, id: string): Promise<LimitResult> {
  const now = Date.now();
  const windowMs = rule.windowSec * 1000;
  const slot = Math.floor(now / windowMs);
  const key = `dotainfo:rl:${rule.name}:${id}:${slot}`;

  let count: number;
  let reset = (slot + 1) * windowMs;
  if (hasRedis && !rule.local) {
    try {
      const [n] = await redisPipeline<[number, unknown]>([
        ["INCR", key],
        ["EXPIRE", key, rule.windowSec + 1, "NX"],
      ]);
      count = n;
    } catch {
      // Redis is down: fall back to per-instance counting instead of failing open.
      const e = hitMemory(key, windowMs, now);
      count = e.count;
      reset = e.reset;
    }
  } else {
    const e = hitMemory(key, windowMs, now);
    count = e.count;
    reset = e.reset;
  }

  return { ok: count <= rule.limit, limit: rule.limit, remaining: Math.max(0, rule.limit - count), reset };
}

/**
 * Counts the request against every rule and returns the first one exceeded, or
 * null. Shared (Redis) rules go out in a single pipeline, so several windows cost
 * one round trip.
 */
export async function checkLimits(rules: Limit[], id: string): Promise<LimitResult | null> {
  const now = Date.now();
  const shared = hasRedis ? rules.filter((r) => !r.local) : [];
  const counts = new Map<Limit, { count: number; reset: number }>();

  if (shared.length) {
    const keys = shared.map((r) => {
      const slot = Math.floor(now / (r.windowSec * 1000));
      return { r, key: `dotainfo:rl:${r.name}:${id}:${slot}`, reset: (slot + 1) * r.windowSec * 1000 };
    });
    try {
      const res = await redisPipeline<number[]>(
        keys.flatMap(({ r, key }) => [
          ["INCR", key],
          ["EXPIRE", key, r.windowSec + 1, "NX"],
        ]),
      );
      keys.forEach(({ r, reset }, i) => counts.set(r, { count: res[i * 2], reset }));
    } catch {
      // Redis is down: the loop below counts these per instance instead.
    }
  }

  for (const rule of rules) {
    const c = counts.get(rule) ?? hitMemory(`dotainfo:rl:${rule.name}:${id}`, rule.windowSec * 1000, now);
    if (c.count > rule.limit) {
      return { ok: false, limit: rule.limit, remaining: 0, reset: c.reset };
    }
  }
  return null;
}

// ---------- Temporary IP bans ----------

const BAN_PREFIX = "dotainfo:ban:";
/** How long a ban verdict (either way) is trusted before Redis is asked again. */
const BAN_CACHE_MS = 30_000;

const banCache: Map<string, { banned: boolean; until: number }> = ((
  globalThis as { __dotainfoBans?: Map<string, { banned: boolean; until: number }> }
).__dotainfoBans ??= new Map());

/** Bans an IP from the site for `seconds`. Shared across instances when Redis is set. */
export async function banIp(ip: string, seconds: number, reason: string): Promise<void> {
  if (ip === "unknown") return;
  const until = Date.now() + seconds * 1000;
  banCache.set(ip, { banned: true, until });
  if (hasRedis) {
    await redisPipeline([["SET", BAN_PREFIX + ip, reason, "EX", seconds]]).catch(() => {});
  }
}

/** Whether an IP is banned. Cached in memory for 30s so it costs at most one Redis call per IP per instance. */
export async function isBanned(ip: string): Promise<boolean> {
  if (ip === "unknown") return false;
  const now = Date.now();
  const cached = banCache.get(ip);
  if (cached && cached.until > now) return cached.banned;
  if (cached?.banned) banCache.delete(ip);
  if (!hasRedis) return false;

  let banned = false;
  try {
    const [v] = await redisPipeline<[string | null]>([["GET", BAN_PREFIX + ip]]);
    banned = v != null;
  } catch {
    return false;
  }
  if (banCache.size > 10_000) banCache.clear();
  banCache.set(ip, { banned, until: now + BAN_CACHE_MS });
  return banned;
}

/**
 * The caller's IP. On Vercel `x-real-ip` and `x-forwarded-for` are set by the
 * platform and can't be spoofed. If you self-host, make sure your reverse proxy
 * overwrites these headers, or anyone can pick their own rate-limit bucket.
 */
export function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function tooManyRequests(r: LimitResult, message = "Too many requests. Slow down a little.") {
  const retryAfter = Math.max(1, Math.ceil((r.reset - Date.now()) / 1000));
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfter),
        "RateLimit-Limit": String(r.limit),
        "RateLimit-Remaining": String(r.remaining),
        "RateLimit-Reset": String(retryAfter),
        "Cache-Control": "no-store",
      },
    },
  );
}

/**
 * Rejects cross-site requests. Browsers always send Origin on POST, so a form or
 * script on another site posting here is refused. Requests with no Origin
 * (curl, server-to-server) are left to the rate limiter.
 */
export function isCrossSite(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") === "cross-site";
  try {
    return new URL(origin).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return true;
  }
}
