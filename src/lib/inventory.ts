// Estimates what a player's Dota 2 inventory is worth on the Steam Community Market.
//
// Steam has no bulk price API and throttles the market hard (roughly 20 price
// lookups a minute per IP), so prices are cached in Redis per item for days and
// each page view looks up at most a handful of new ones, most valuable rarities
// first. Items still unpriced are reported, and get priced on later views.

import { connection } from "next/server";
import { hasRedis, redis, redisPipeline } from "./redis";
import { rateLimit, type Limit } from "./ratelimit";
import type { DisplayCurrency } from "./money";
import { toSteam64 } from "./steamid";

const COMMUNITY = "https://steamcommunity.com";
const ICON_CDN = "https://community.cloudflare.steamstatic.com/economy/image";

/** Fresh market lookups one page view may make. */
const LOOKUPS_PER_VIEW = 12;
/** Market lookups across every visitor, to keep the server's IP off Steam's blocklist. */
const PRICE_BUDGET: Limit = { name: "steam:price", limit: 18, windowSec: 60 };
/** Inventory fetches across every visitor (each can be up to MAX_PAGES Steam calls). */
const INVENTORY_BUDGET: Limit = { name: "steam:inv", limit: 10, windowSec: 60 };
const PRICE_TTL = 3 * 86_400;
const NO_PRICE_TTL = 86_400;
const PAGE_SIZE = 2000;
const MAX_PAGES = 3;

export type StashItem = {
  name: string;
  icon: string;
  /** Rarity colour from Steam, e.g. "#b28a33". */
  color: string | null;
  rarity: string | null;
  count: number;
  /** Unit price in cents. */
  price: number;
};

export type InventoryValue =
  | { status: "private" }
  | { status: "empty" }
  | { status: "error" }
  | {
      status: "ok";
      /** Sum of priced items, in US cents. */
      total: number;
      /** Every item in the inventory, stacks counted. */
      items: number;
      /** Distinct item types that can be sold on the market. */
      marketable: number;
      /** How many of those have a known price. */
      priced: number;
      top: StashItem[];
    };

// Most valuable first: the order unpriced items are looked up in.
const RARITY_RANK: Record<string, number> = {
  Rarity_Arcana: 0,
  Rarity_Ancient: 1,
  Rarity_Immortal: 2,
  Rarity_Legendary: 3,
  Rarity_Mythical: 4,
  Rarity_Seasonal: 5,
  Rarity_Rare: 6,
  Rarity_Uncommon: 7,
  Rarity_Common: 8,
};

type RawTag = { category: string; internal_name: string; localized_tag_name?: string; color?: string };
type RawDescription = {
  classid: string;
  instanceid: string;
  market_hash_name?: string;
  name: string;
  icon_url: string;
  name_color?: string;
  marketable: number;
  tags?: RawTag[];
};
type RawInventory = {
  success?: number | boolean;
  total_inventory_count?: number;
  assets?: { classid: string; instanceid: string; amount: string }[];
  descriptions?: RawDescription[];
  more_items?: number;
  last_assetid?: string;
};

type Grouped = {
  hash: string;
  name: string;
  icon: string;
  color: string | null;
  rarity: string | null;
  rank: number;
  unusual: boolean;
  count: number;
};

class PrivateInventory extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Steam refuses the inventory endpoint from Vercel's shared IPs (fast 429s), so in
// production the request can go through a small relay on other infrastructure
// (proxy/steam-inventory.ts). Unset, Steam is called directly, as in local dev.
const PROXY_URL = process.env.STEAM_INVENTORY_PROXY_URL;
const PROXY_SECRET = process.env.STEAM_INVENTORY_PROXY_SECRET;

function inventoryRequest(steamId: string, start?: string): { url: string; headers: HeadersInit } {
  if (PROXY_URL) {
    const q = new URLSearchParams({ steamid: steamId, count: String(PAGE_SIZE) });
    if (start) q.set("start", start);
    return { url: `${PROXY_URL}?${q}`, headers: PROXY_SECRET ? { "x-proxy-secret": PROXY_SECRET } : {} };
  }
  return {
    url: `${COMMUNITY}/inventory/${steamId}/570/2?l=english&count=${PAGE_SIZE}` + (start ? `&start_assetid=${start}` : ""),
    headers: {},
  };
}

/** Steam throttles the inventory endpoint per IP (429) and has brief 5xx blips: back off and retry. */
async function fetchInventoryPage({ url, headers }: { url: string; headers: HeadersInit }): Promise<Response> {
  const delays = [800, 2000];
  for (let attempt = 0; ; attempt++) {
    let res: Response | null = null;
    try {
      res = await fetch(url, { cache: "no-store", headers, signal: AbortSignal.timeout(8000) });
    } catch (err) {
      if (attempt >= delays.length) throw err;
    }
    if (res && res.status !== 429 && res.status < 500) return res;
    if (attempt >= delays.length) return res!;
    const retryAfter = Number(res?.headers.get("retry-after"));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 3000) : delays[attempt]);
  }
}

async function fetchInventory(steamId: string): Promise<{ total: number; groups: Grouped[] }> {
  const descriptions = new Map<string, RawDescription>();
  const counts = new Map<string, number>();
  let total = 0;
  let start: string | undefined;

  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await fetchInventoryPage(inventoryRequest(steamId, start));
    // Steam answers 403 (and sometimes 401 or a null body) for private inventories.
    if (res.status === 403 || res.status === 401) throw new PrivateInventory();
    if (!res.ok) throw new Error(`Steam inventory ${res.status}${PROXY_URL ? " (via proxy)" : ""}`);
    const data = (await res.json()) as RawInventory | null;
    if (!data || data.success === 0 || data.success === false) throw new PrivateInventory();

    total = data.total_inventory_count ?? total;
    for (const d of data.descriptions ?? []) descriptions.set(`${d.classid}_${d.instanceid}`, d);
    for (const a of data.assets ?? []) {
      const key = `${a.classid}_${a.instanceid}`;
      counts.set(key, (counts.get(key) ?? 0) + (Number(a.amount) || 1));
    }
    if (!data.more_items || !data.last_assetid) break;
    start = data.last_assetid;
  }

  // Several class/instance pairs can share one market listing, so group by its name.
  const groups = new Map<string, Grouped>();
  for (const [key, count] of counts) {
    const d = descriptions.get(key);
    if (!d || !d.marketable || !d.market_hash_name) continue;
    const rarity = d.tags?.find((t) => t.category === "Rarity");
    const quality = d.tags?.find((t) => t.category === "Quality");
    const g = groups.get(d.market_hash_name);
    if (g) {
      g.count += count;
      continue;
    }
    groups.set(d.market_hash_name, {
      hash: d.market_hash_name,
      name: d.name,
      icon: `${ICON_CDN}/${d.icon_url}/256fx256f`,
      color: rarity?.color ? `#${rarity.color}` : d.name_color ? `#${d.name_color}` : null,
      rarity: rarity?.localized_tag_name ?? null,
      rank: RARITY_RANK[rarity?.internal_name ?? ""] ?? 9,
      unusual: quality?.internal_name === "unusual",
      count,
    });
  }
  return { total: total || [...counts.values()].reduce((a, b) => a + b, 0), groups: [...groups.values()] };
}

// ---------- Inventory cache ----------
//
// Steam's inventory endpoint is the call that gets throttled (429) for minutes at a
// time, so a fetched inventory is reused: fresh for INV_FRESH, and as a stale
// fallback for INV_KEEP when Steam refuses. Prices are still looked up per view.

type RawStash = { total: number; groups: Grouped[]; at: number };

const INV_FRESH = 30 * 60 * 1000;
const INV_KEEP = 7 * 86_400;
const invKey = (accountId: number) => `dotainfo:inv:raw:${accountId}`;

const memInv: Map<number, RawStash> = ((globalThis as { __dotainfoRawInv?: Map<number, RawStash> }).__dotainfoRawInv ??=
  new Map());

async function readInventory(accountId: number): Promise<RawStash | null> {
  if (hasRedis) {
    try {
      const raw = await redis<string | null>(["GET", invKey(accountId)]);
      if (raw) return JSON.parse(raw) as RawStash;
    } catch {
      /* fall through to memory */
    }
  }
  return memInv.get(accountId) ?? null;
}

async function writeInventory(accountId: number, inv: RawStash) {
  memInv.set(accountId, inv);
  if (memInv.size > 200) memInv.delete(memInv.keys().next().value!);
  if (hasRedis) {
    await redis(["SET", invKey(accountId), JSON.stringify(inv), "EX", INV_KEEP]).catch(() => {});
  }
}

// ---------- Price cache: Redis when configured, else this process's memory ----------

const memPrices: Map<string, { cents: number; until: number }> = ((
  globalThis as { __dotainfoPrices?: Map<string, { cents: number; until: number }> }
).__dotainfoPrices ??= new Map());

const priceKey = (hash: string) => `dotainfo:price:570:${hash}`;

/** Cached prices in cents; -1 means "no market listing". Missing keys were never looked up. */
async function cachedPrices(hashes: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!hashes.length) return out;
  if (hasRedis) {
    try {
      const values = await redis<(string | null)[]>(["MGET", ...hashes.map(priceKey)]);
      values.forEach((v, i) => v != null && out.set(hashes[i], Number(v)));
      return out;
    } catch {
      /* fall through to memory */
    }
  }
  const now = Date.now();
  for (const h of hashes) {
    const e = memPrices.get(h);
    if (e && e.until > now) out.set(h, e.cents);
  }
  return out;
}

async function storePrices(entries: [string, number][]) {
  if (!entries.length) return;
  const now = Date.now();
  for (const [h, cents] of entries) {
    memPrices.set(h, { cents, until: now + (cents < 0 ? NO_PRICE_TTL : PRICE_TTL) * 1000 });
  }
  if (hasRedis) {
    await redisPipeline(
      entries.map(([h, cents]) => ["SET", priceKey(h), cents, "EX", cents < 0 ? NO_PRICE_TTL : PRICE_TTL]),
    ).catch(() => {});
  }
}

/** "$1,234.56" → 123456 */
function parseUsd(s: string | undefined): number | null {
  if (!s) return null;
  const n = Number(s.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

/** Price in cents, -1 when nothing is listed, or null when Steam refused (try again later). */
async function lookupPrice(hash: string): Promise<number | null> {
  const budget = await rateLimit(PRICE_BUDGET, "all");
  if (!budget.ok) return null;
  try {
    // Through the relay when configured: Steam throttles Vercel's IPs on the market too.
    const res = PROXY_URL
      ? await fetch(`${PROXY_URL}?${new URLSearchParams({ price: hash })}`, {
          cache: "no-store",
          headers: PROXY_SECRET ? { "x-proxy-secret": PROXY_SECRET } : {},
          signal: AbortSignal.timeout(6000),
        })
      : await fetch(
          `${COMMUNITY}/market/priceoverview/?appid=570&currency=1&market_hash_name=${encodeURIComponent(hash)}`,
          { cache: "no-store", signal: AbortSignal.timeout(4000) },
        );
    if (res.status === 429 || res.status >= 500) return null;
    // From the relay, 401/403 mean it refused us (secret mismatch), not "no listing".
    if (PROXY_URL && (res.status === 401 || res.status === 403)) return null;
    if (!res.ok) return -1;
    const data = (await res.json()) as { success?: boolean; median_price?: string; lowest_price?: string };
    if (!data?.success) return -1;
    // Median of recent sales is steadier than the cheapest current listing.
    return parseUsd(data.median_price) ?? parseUsd(data.lowest_price) ?? -1;
  } catch {
    return null;
  }
}

// ---------- Result cache ----------

const resultKey = (accountId: number) => `dotainfo:inv:${accountId}`;
/** Last successful valuation, kept long so a throttled Steam doesn't blank the slide. */
const lastGoodKey = (accountId: number) => `dotainfo:inv:last:${accountId}`;
const LAST_GOOD_TTL = 7 * 86_400;

const memLastGood: Map<number, InventoryValue> = ((
  globalThis as { __dotainfoLastInv?: Map<number, InventoryValue> }
).__dotainfoLastInv ??= new Map());

async function readLastGood(accountId: number): Promise<InventoryValue | null> {
  if (hasRedis) {
    try {
      const raw = await redis<string | null>(["GET", lastGoodKey(accountId)]);
      if (raw) return JSON.parse(raw) as InventoryValue;
    } catch {
      /* fall through to memory */
    }
  }
  return memLastGood.get(accountId) ?? null;
}

async function writeLastGood(accountId: number, value: InventoryValue) {
  if (value.status !== "ok" && value.status !== "empty") return;
  if (value.status === "ok" && value.priced === 0 && value.marketable > 0) return;
  memLastGood.set(accountId, value);
  if (memLastGood.size > 500) memLastGood.delete(memLastGood.keys().next().value!);
  if (hasRedis) {
    await redis(["SET", lastGoodKey(accountId), JSON.stringify(value), "EX", LAST_GOOD_TTL]).catch(() => {});
  }
}

async function readResult(accountId: number): Promise<InventoryValue | null> {
  if (!hasRedis) return null;
  try {
    const raw = await redis<string | null>(["GET", resultKey(accountId)]);
    return raw ? (JSON.parse(raw) as InventoryValue) : null;
  } catch {
    return null;
  }
}

async function writeResult(accountId: number, value: InventoryValue) {
  if (!hasRedis || value.status === "error") return;
  // Nothing priced yet (market budget spent): don't pin that, retry on the next view.
  if (value.status === "ok" && value.priced === 0 && value.marketable > 0) return;
  // A complete valuation keeps for hours; a partial one or a private inventory is
  // retried soon, so missing prices fill in and newly public inventories show up.
  const complete = value.status === "ok" && value.priced === value.marketable;
  await redis(["SET", resultKey(accountId), JSON.stringify(value), "EX", complete ? 6 * 3600 : 120]).catch(() => {});
}

/** Never throws: failures come back as { status: "error" }. */
export async function getInventoryValue(accountId: number): Promise<InventoryValue> {
  // Reads the clock and live Steam data: only ever at request time, never while prerendering.
  await connection();
  const cached = await readResult(accountId);
  if (cached) return cached;

  const stored = await readInventory(accountId);
  let inv: RawStash;
  if (stored && Date.now() - stored.at < INV_FRESH) {
    inv = stored;
  } else {
    try {
      // Steam blocks an IP for minutes once it's pushed: keep the whole site well under that.
      const budget = await rateLimit(INVENTORY_BUDGET, "all");
      if (!budget.ok) throw new Error("inventory budget spent");
      inv = { ...(await fetchInventory(toSteam64(accountId))), at: Date.now() };
      await writeInventory(accountId, inv);
    } catch (err) {
      if (err instanceof PrivateInventory) {
        const value: InventoryValue = { status: "private" };
        await writeResult(accountId, value);
        return value;
      }
      console.warn(`[inventory] ${accountId}: ${err instanceof Error ? err.message : err}`);
      // Steam throttled or failed: price the copy we fetched earlier, else show the last valuation.
      if (stored) inv = stored;
      else return (await readLastGood(accountId)) ?? { status: "error" };
    }
  }
  if (inv.total === 0) {
    const value: InventoryValue = { status: "empty" };
    await Promise.all([writeResult(accountId, value), writeLastGood(accountId, value)]);
    return value;
  }

  const prices = await cachedPrices(inv.groups.map((g) => g.hash));

  // Look up a few missing prices, rarest first, a couple at a time.
  const missing = inv.groups
    .filter((g) => !prices.has(g.hash))
    .sort((a, b) => Number(b.unusual) - Number(a.unusual) || a.rank - b.rank)
    .slice(0, LOOKUPS_PER_VIEW);
  const fresh: [string, number][] = [];
  for (let i = 0; i < missing.length; i += 3) {
    const batch = await Promise.all(missing.slice(i, i + 3).map((g) => lookupPrice(g.hash)));
    batch.forEach((cents, j) => cents != null && fresh.push([missing[i + j].hash, cents]));
    if (batch.includes(null)) break; // out of budget or throttled: stop for now
  }
  for (const [h, cents] of fresh) prices.set(h, cents);
  await storePrices(fresh);

  let total = 0;
  const valued: StashItem[] = [];
  for (const g of inv.groups) {
    const cents = prices.get(g.hash);
    if (cents == null || cents < 0) continue;
    total += cents * g.count;
    valued.push({ name: g.name, icon: g.icon, color: g.color, rarity: g.rarity, count: g.count, price: cents });
  }

  const value: InventoryValue = {
    status: "ok",
    total,
    items: inv.total,
    marketable: inv.groups.length,
    priced: inv.groups.filter((g) => prices.has(g.hash)).length,
    top: valued.sort((a, b) => b.price - a.price).slice(0, 5),
  };
  await Promise.all([writeResult(accountId, value), writeLastGood(accountId, value)]);
  return value;
}

/** The inventory valuation plus the currency to show it in. */
export type Stash = { value: InventoryValue; currency: DisplayCurrency };
