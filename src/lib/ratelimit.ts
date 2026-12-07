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

/** Checks each rule in order and stops at the first one exceeded. */
export async function checkLimits(rules: Limit[], id: string): Promise<LimitResult | null> {
  for (const rule of rules) {
    const r = await rateLimit(rule, id);
    if (!r.ok) return r;
  }
  return null;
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
