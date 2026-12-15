// Points, daily claims and reward orders. Every change to a balance is atomic (one Lua
// script in Redis, one function in Postgres), so two clicks at once can't claim twice
// or spend the same points twice.
//
// REWARDS_STORE picks where they live:
//   unset / "redis"  Upstash Redis
//   "paused"         rewards are switched off, so balances can't change while being copied
//   "supabase"       Supabase (rewardsSupabase.ts). scripts/migrate-rewards.mjs adds the
//                    old Redis balances, before or after the switch.

import { randomUUID } from "node:crypto";
import { hasRedis, redis, redisPipeline } from "./redis";
import { DAILY, findReward, type Reward } from "./rewardsCatalog";
import * as pg from "./rewardsSupabase";
import { hasSupabase } from "./supabase";

const setting = process.env.REWARDS_STORE?.trim().toLowerCase() || "redis";
// An unrecognised value pauses rewards: guessing a store could split balances across two.
const store = setting === "redis" || setting === "supabase" ? setting : "paused";

export const rewardsEnabled = store === "supabase" ? hasSupabase : store === "redis" && hasRedis;

function assertNotPaused() {
  if (store === "paused") throw new Error("Rewards are paused (REWARDS_STORE).");
}

// Local dev shares the Redis store with production, so it keeps its own keys.
const NS = process.env.VERCEL_ENV === "production" ? "dotainfo:rw" : "dotainfo:rw-dev";

const k = {
  user: (sid: string) => `${NS}:u:${sid}`,
  ledger: (sid: string) => `${NS}:ledger:${sid}`,
  userOrders: (sid: string) => `${NS}:uorders:${sid}`,
  order: (id: string) => `${NS}:order:${id}`,
  redeemed: (rewardId: string) => `${NS}:redeemed:${rewardId}`,
  pending: `${NS}:orders:pending`,
  done: `${NS}:orders:done`,
  nonce: (n: string) => `${NS}:nonce:${n}`,
};

export type Account = {
  steam64: string;
  name: string;
  avatar: string | null;
  points: number;
  streak: number;
  lastClaim: string | null;
  tradeUrl: string | null;
};

export type OrderStatus = "pending" | "sent" | "rejected";

export type Order = {
  id: string;
  steam64: string;
  player: string;
  rewardId: string;
  rewardName: string;
  cost: number;
  tradeUrl: string;
  status: OrderStatus;
  created: number;
  updated: number | null;
  note: string;
};

export type LedgerEntry = { t: number; d: number; r: string };

/** Day keys are UTC, so everyone's day rolls over at 00:00 UTC. */
export function dayKey(ms = Date.now()) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Steam OpenID nonces may only be used once. */
export async function consumeNonce(nonce: string): Promise<boolean> {
  if (store === "supabase") return pg.consumeNonce(nonce);
  assertNotPaused();
  const r = await redis<string | null>(["SET", k.nonce(nonce), "1", "NX", "EX", 3600]);
  return r === "OK";
}

/** Creates the account on first sign-in and refreshes the name and avatar. */
export async function upsertUser(steam64: string, profile: { name: string; avatar: string | null } | null) {
  if (store === "supabase") return pg.upsertUser(steam64, profile);
  assertNotPaused();
  const fields: (string | number)[] = [];
  if (profile) fields.push("name", profile.name, "avatar", profile.avatar ?? "");
  await redisPipeline([
    ["HSETNX", k.user(steam64), "created", Date.now()],
    ["HSETNX", k.user(steam64), "pts", 0],
    ["HSETNX", k.user(steam64), "name", steam64],
    ...(fields.length ? [["HSET", k.user(steam64), ...fields]] : []),
  ]);
}

function toAccount(steam64: string, h: Record<string, string>): Account | null {
  if (!h.created) return null;
  return {
    steam64,
    name: h.name || steam64,
    avatar: h.avatar || null,
    points: Number(h.pts ?? 0),
    streak: Number(h.streak ?? 0),
    lastClaim: h.last || null,
    tradeUrl: h.trade || null,
  };
}

function pairs(list: string[] | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!list) return out;
  for (let i = 0; i + 1 < list.length; i += 2) out[list[i]] = list[i + 1];
  return out;
}

export async function getAccount(steam64: string): Promise<Account | null> {
  if (store === "supabase") return pg.getAccount(steam64);
  assertNotPaused();
  const h = await redis<string[]>(["HGETALL", k.user(steam64)]);
  return toAccount(steam64, pairs(h));
}

/** The streak the user would be on if they claimed today. */
export function nextStreak(account: Pick<Account, "streak" | "lastClaim">, now = Date.now()) {
  const today = dayKey(now);
  if (account.lastClaim === today) return account.streak;
  return account.lastClaim === dayKey(now - 86400000) ? account.streak + 1 : 1;
}

const CLAIM = `
local last = redis.call('HGET', KEYS[1], 'last')
if not redis.call('HGET', KEYS[1], 'created') then return {-1, 0, 0, 0} end
if last == ARGV[1] then
  return {0, tonumber(redis.call('HGET', KEYS[1], 'pts') or '0'), tonumber(redis.call('HGET', KEYS[1], 'streak') or '0'), 0}
end
local streak = 1
if last == ARGV[2] then streak = tonumber(redis.call('HGET', KEYS[1], 'streak') or '0') + 1 end
local amount = tonumber(ARGV[4]) + math.min(streak - 1, tonumber(ARGV[6])) * tonumber(ARGV[5])
local pts = redis.call('HINCRBY', KEYS[1], 'pts', amount)
redis.call('HSET', KEYS[1], 'last', ARGV[1], 'streak', streak)
redis.call('LPUSH', KEYS[2], cjson.encode({t = tonumber(ARGV[3]), d = amount, r = 'Daily login, day ' .. streak}))
redis.call('LTRIM', KEYS[2], 0, 49)
return {1, pts, streak, amount}
`;

export type ClaimResult =
  | { ok: true; points: number; streak: number; amount: number }
  | { ok: false; reason: "already" | "no-account"; points: number; streak: number };

function claimResult(r: { status: number; points: number; streak: number; amount: number }): ClaimResult {
  const { status, points, streak, amount } = r;
  if (status === 1) return { ok: true, points, streak, amount };
  return { ok: false, reason: status === 0 ? "already" : "no-account", points, streak };
}

export async function claimDaily(steam64: string): Promise<ClaimResult> {
  assertNotPaused();
  const now = Date.now();
  if (store === "supabase") return claimResult(await pg.claim(steam64, dayKey(now), now, DAILY));
  const [status, points, streak, amount] = await redis<number[]>([
    "EVAL",
    CLAIM,
    2,
    k.user(steam64),
    k.ledger(steam64),
    dayKey(now),
    dayKey(now - 86400000),
    now,
    DAILY.BASE,
    DAILY.STEP,
    DAILY.MAX_BONUS_DAYS,
  ]);
  return claimResult({ status, points, streak, amount });
}

/** Steam trade offer links look like https://steamcommunity.com/tradeoffer/new/?partner=123&token=AbC-12 */
export function parseTradeUrl(raw: string, steam64: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "steamcommunity.com" || url.pathname !== "/tradeoffer/new/") {
    return null;
  }
  const partner = url.searchParams.get("partner") ?? "";
  const token = url.searchParams.get("token") ?? "";
  if (!/^\d+$/.test(partner) || !/^[\w-]{6,16}$/.test(token)) return null;
  // The link must belong to the signed-in account, so items can't be routed elsewhere.
  const accountId = (BigInt(steam64) - BigInt("76561197960265728")).toString();
  if (partner !== accountId) return null;
  return `https://steamcommunity.com/tradeoffer/new/?partner=${partner}&token=${token}`;
}

export async function setTradeUrl(steam64: string, tradeUrl: string) {
  if (store === "supabase") return pg.setTradeUrl(steam64, tradeUrl);
  assertNotPaused();
  await redis(["HSET", k.user(steam64), "trade", tradeUrl]);
}

const REDEEM = `
if not redis.call('HGET', KEYS[1], 'created') then return {-4, 0} end
local trade = redis.call('HGET', KEYS[1], 'trade')
if not trade or trade == '' then return {-3, 0} end
local pts = tonumber(redis.call('HGET', KEYS[1], 'pts') or '0')
local cost = tonumber(ARGV[1])
if pts < cost then return {-1, pts} end
local stock = tonumber(ARGV[2])
if tonumber(redis.call('GET', KEYS[3]) or '0') >= stock then return {-2, pts} end
redis.call('INCR', KEYS[3])
pts = redis.call('HINCRBY', KEYS[1], 'pts', -cost)
redis.call('HSET', KEYS[6],
  'id', ARGV[3], 'sid', ARGV[7], 'reward', ARGV[5], 'rname', ARGV[6], 'cost', cost,
  'trade', trade, 'status', 'pending', 'created', ARGV[4],
  'player', redis.call('HGET', KEYS[1], 'name') or ARGV[7])
redis.call('ZADD', KEYS[4], ARGV[4], ARGV[3])
redis.call('LPUSH', KEYS[5], ARGV[3])
redis.call('LTRIM', KEYS[5], 0, 99)
redis.call('LPUSH', KEYS[2], cjson.encode({t = tonumber(ARGV[4]), d = -cost, r = 'Redeemed ' .. ARGV[6]}))
redis.call('LTRIM', KEYS[2], 0, 49)
return {1, pts}
`;

export type RedeemResult =
  | { ok: true; points: number; orderId: string }
  | { ok: false; reason: "points" | "stock" | "trade-url" | "no-account" | "unknown-reward"; points?: number };

function redeemResult(status: number, points: number, orderId: string): RedeemResult {
  if (status === 1) return { ok: true, points, orderId };
  const reason = ({ [-1]: "points", [-2]: "stock", [-3]: "trade-url", [-4]: "no-account" } as const)[
    status as -1 | -2 | -3 | -4
  ];
  return { ok: false, reason, points };
}

export async function redeem(steam64: string, rewardId: string): Promise<RedeemResult> {
  const reward = findReward(rewardId);
  if (!reward) return { ok: false, reason: "unknown-reward" };
  const id = randomUUID();
  const now = Date.now();
  assertNotPaused();
  if (store === "supabase") {
    const r = await pg.redeem(steam64, id, reward, now);
    return redeemResult(r.status, r.points, id);
  }
  const [status, points] = await redis<number[]>([
    "EVAL",
    REDEEM,
    6,
    k.user(steam64),
    k.ledger(steam64),
    k.redeemed(reward.id),
    k.pending,
    k.userOrders(steam64),
    k.order(id),
    reward.cost,
    reward.stock,
    id,
    now,
    reward.id,
    reward.name,
    steam64,
  ]);
  return redeemResult(status, points, id);
}

/** How many of each reward are left. */
export async function stockLeft(rewards: Reward[]): Promise<Record<string, number>> {
  if (store === "supabase") {
    const taken = await pg.stockUsed();
    return Object.fromEntries(rewards.map((r) => [r.id, Math.max(0, r.stock - (taken.get(r.id) ?? 0))]));
  }
  assertNotPaused();
  const used = await redisPipeline<(string | null)[]>(rewards.map((r) => ["GET", k.redeemed(r.id)]));
  return Object.fromEntries(rewards.map((r, i) => [r.id, Math.max(0, r.stock - Number(used[i] ?? 0))]));
}

function toOrder(h: Record<string, string>): Order | null {
  if (!h.id) return null;
  return {
    id: h.id,
    steam64: h.sid,
    player: h.player || h.sid,
    rewardId: h.reward,
    rewardName: h.rname,
    cost: Number(h.cost),
    tradeUrl: h.trade,
    status: h.status as OrderStatus,
    created: Number(h.created),
    updated: h.updated ? Number(h.updated) : null,
    note: h.note ?? "",
  };
}

async function loadOrders(ids: string[]): Promise<Order[]> {
  if (!ids.length) return [];
  const rows = await redisPipeline<string[][]>(ids.map((id) => ["HGETALL", k.order(id)]));
  return rows.map((r) => toOrder(pairs(r))).filter((o): o is Order => o !== null);
}

export async function userOrders(steam64: string): Promise<Order[]> {
  if (store === "supabase") return pg.userOrders(steam64);
  assertNotPaused();
  const ids = await redis<string[]>(["LRANGE", k.userOrders(steam64), 0, 19]);
  return loadOrders(ids);
}

export async function ledger(steam64: string): Promise<LedgerEntry[]> {
  if (store === "supabase") return pg.ledger(steam64);
  assertNotPaused();
  const rows = await redis<string[]>(["LRANGE", k.ledger(steam64), 0, 19]);
  return rows.flatMap((s) => {
    try {
      return [JSON.parse(s) as LedgerEntry];
    } catch {
      return [];
    }
  });
}

/** For the admin page: oldest pending first, then the most recently handled. */
export async function adminOrders(): Promise<{ pending: Order[]; done: Order[] }> {
  if (store === "supabase") return pg.adminOrders();
  assertNotPaused();
  const [pendingIds, doneIds] = await redisPipeline<[string[], string[]]>([
    ["ZRANGE", k.pending, 0, 199],
    ["ZREVRANGE", k.done, 0, 49],
  ]);
  const [pending, done] = await Promise.all([loadOrders(pendingIds), loadOrders(doneIds)]);
  return { pending, done };
}

const RESOLVE = `
local st = redis.call('HGET', KEYS[1], 'status')
if st ~= 'pending' then return {0} end
redis.call('HSET', KEYS[1], 'status', ARGV[1], 'updated', ARGV[2], 'note', ARGV[3])
redis.call('ZREM', KEYS[5], ARGV[4])
redis.call('ZADD', KEYS[6], ARGV[2], ARGV[4])
if ARGV[1] == 'rejected' then
  local cost = tonumber(redis.call('HGET', KEYS[1], 'cost'))
  redis.call('HINCRBY', KEYS[2], 'pts', cost)
  redis.call('DECR', KEYS[4])
  redis.call('LPUSH', KEYS[3], cjson.encode({t = tonumber(ARGV[2]), d = cost, r = 'Refund: ' .. redis.call('HGET', KEYS[1], 'rname')}))
  redis.call('LTRIM', KEYS[3], 0, 49)
end
return {1}
`;

/** Marks a pending order as sent, or rejects it and refunds the points. */
export async function resolveOrder(id: string, status: "sent" | "rejected", note: string): Promise<boolean> {
  if (store === "supabase") return pg.resolveOrder(id, status, note.slice(0, 200));
  assertNotPaused();
  const h = pairs(await redis<string[]>(["HGETALL", k.order(id)]));
  const order = toOrder(h);
  if (!order || order.status !== "pending") return false;
  const [ok] = await redis<number[]>([
    "EVAL",
    RESOLVE,
    6,
    k.order(id),
    k.user(order.steam64),
    k.ledger(order.steam64),
    k.redeemed(order.rewardId),
    k.pending,
    k.done,
    status,
    Date.now(),
    note.slice(0, 200),
    id,
  ]);
  return ok === 1;
}
