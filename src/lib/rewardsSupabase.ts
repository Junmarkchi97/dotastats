// Daily Rewards storage in Supabase. Tables and functions: supabase/rewards.sql.
// Every change to a balance is one Postgres function call, so it happens completely or
// not at all. Use these through rewards.ts, which picks the store.

import type { Account, LedgerEntry, Order, OrderStatus } from "./rewards";
import type { DAILY, Reward } from "./rewardsCatalog";
import { supabase, supabaseRpc } from "./supabase";

const USER = "steam64,name,avatar,points,streak,lastClaim:last_claim,tradeUrl:trade_url";
const ORDER =
  "id,steam64,player,rewardId:reward_id,rewardName:reward_name,cost,tradeUrl:trade_url,status,created,updated,note";

async function rows<T>(path: string): Promise<T[]> {
  return (await (await supabase(path)).json()) as T[];
}

export const consumeNonce = (nonce: string) => supabaseRpc<boolean>("rw_consume_nonce", { p_nonce: nonce });

export async function upsertUser(steam64: string, profile: { name: string; avatar: string | null } | null) {
  await supabaseRpc("rw_upsert_user", {
    p_steam64: steam64,
    p_name: profile?.name ?? null,
    p_avatar: profile?.avatar ?? null,
    p_now: Date.now(),
  });
}

export async function getAccount(steam64: string): Promise<Account | null> {
  return (await rows<Account>(`rw_users?select=${USER}&steam64=eq.${encodeURIComponent(steam64)}`))[0] ?? null;
}

export function claim(steam64: string, today: string, now: number, daily: typeof DAILY) {
  return supabaseRpc<{ status: number; points: number; streak: number; amount: number }>("rw_claim", {
    p_steam64: steam64,
    p_today: today,
    p_now: now,
    p_base: daily.BASE,
    p_step: daily.STEP,
    p_max_bonus_days: daily.MAX_BONUS_DAYS,
  });
}

export async function setTradeUrl(steam64: string, tradeUrl: string) {
  await supabase(`rw_users?steam64=eq.${encodeURIComponent(steam64)}`, {
    method: "PATCH",
    body: { trade_url: tradeUrl },
  });
}

export function redeem(steam64: string, orderId: string, reward: Reward, now: number) {
  return supabaseRpc<{ status: number; points: number }>("rw_redeem", {
    p_steam64: steam64,
    p_order_id: orderId,
    p_reward_id: reward.id,
    p_reward_name: reward.name,
    p_cost: reward.cost,
    p_stock: reward.stock,
    p_now: now,
  });
}

export async function stockUsed(): Promise<Map<string, number>> {
  const used = await supabaseRpc<{ reward_id: string; used: number }[]>("rw_stock_used", {});
  return new Map(used.map((r) => [r.reward_id, r.used]));
}

export const userOrders = (steam64: string) =>
  rows<Order>(`rw_orders?select=${ORDER}&steam64=eq.${encodeURIComponent(steam64)}&order=created.desc&limit=20`);

export const ledger = (steam64: string) =>
  rows<LedgerEntry>(`rw_ledger?select=t,d,r&steam64=eq.${encodeURIComponent(steam64)}&order=t.desc,id.desc&limit=20`);

export async function adminOrders(): Promise<{ pending: Order[]; done: Order[] }> {
  const [pending, done] = await Promise.all([
    rows<Order>(`rw_orders?select=${ORDER}&status=eq.pending&order=created.asc&limit=200`),
    rows<Order>(`rw_orders?select=${ORDER}&status=neq.pending&order=updated.desc&limit=50`),
  ]);
  return { pending, done };
}

export const resolveOrder = (id: string, status: Exclude<OrderStatus, "pending">, note: string) =>
  supabaseRpc<boolean>("rw_resolve", { p_id: id, p_status: status, p_note: note, p_now: Date.now() });
