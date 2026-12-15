// One-time copy of Daily Rewards (points, streaks, orders, history) from Upstash Redis to
// Supabase. Changes nothing in Upstash. The import is all or nothing and only works once.
// Old points are added to whatever people have earned in Supabase since.
//
// The live site must already be on REWARDS_STORE=supabase (or paused), or points earned
// in Upstash after the copy are lost. Then:
//
//   node --env-file=.env.migrate scripts/migrate-rewards.mjs            (check only)
//   node --env-file=.env.migrate scripts/migrate-rewards.mjs --write    (copy)
//
// .env.migrate needs KV_REST_API_URL, KV_REST_API_TOKEN, SUPABASE_URL, SUPABASE_SECRET_KEY.

const NS = "dotainfo:rw"; // production keys; local dev uses dotainfo:rw-dev
const write = process.argv.includes("--write");

// Let Node exit on its own: process.exit() right after a fetch crashes on Windows.
process.on("uncaughtException", (err) => {
  console.error(err.message);
  process.exitCode = 1;
});
function fail(message) {
  throw new Error(`${message}\nNothing was copied.`);
}
const env = (name) => process.env[name]?.trim().replace(/\/+$/, "") || fail(`Missing ${name} in .env.migrate`);
const from = { url: env("KV_REST_API_URL"), token: env("KV_REST_API_TOKEN") };
const to = { url: env("SUPABASE_URL"), key: env("SUPABASE_SECRET_KEY") };

/** Runs Redis commands in batches and returns their results in order. */
async function redis(commands) {
  const out = [];
  for (let i = 0; i < commands.length; i += 100) {
    const res = await fetch(`${from.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${from.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands.slice(i, i + 100)),
    });
    const data = await res.json().catch(() => null);
    const error = data?.error ?? (Array.isArray(data) ? data.find((r) => r.error)?.error : null);
    if (!res.ok || error || !Array.isArray(data)) fail(`Upstash refused the read (${res.status}): ${error ?? "no details"}`);
    out.push(...data.map((r) => r.result));
  }
  return out;
}

async function scan(pattern) {
  const keys = new Set();
  let cursor = "0";
  do {
    const [[next, found]] = await redis([["SCAN", cursor, "MATCH", pattern, "COUNT", 1000]]);
    found.forEach((key) => keys.add(key));
    cursor = String(next);
  } while (cursor !== "0");
  return [...keys].sort();
}

const hash = (list) => Object.fromEntries((list ?? []).flatMap((v, i, a) => (i % 2 ? [] : [[v, a[i + 1]]])));
const int = (v, what) => {
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : fail(`Unexpected value for ${what}: ${v}`);
};

const userKeys = await scan(`${NS}:u:*`);
const users = (await redis(userKeys.map((key) => ["HGETALL", key]))).map((list, i) => {
  const h = hash(list);
  const steam64 = userKeys[i].slice(`${NS}:u:`.length);
  return {
    steam64,
    name: h.name || steam64,
    avatar: h.avatar || null,
    points: int(h.pts ?? 0, `${steam64} points`),
    streak: int(h.streak ?? 0, `${steam64} streak`),
    last_claim: h.last || null,
    trade_url: h.trade || null,
    created: int(h.created ?? Date.now(), `${steam64} created`),
  };
});

const orderKeys = await scan(`${NS}:order:*`);
const orders = (await redis(orderKeys.map((key) => ["HGETALL", key]))).map((list) => {
  const h = hash(list);
  return {
    id: h.id,
    steam64: h.sid,
    player: h.player || h.sid,
    reward_id: h.reward,
    reward_name: h.rname,
    cost: int(h.cost, `order ${h.id} cost`),
    trade_url: h.trade,
    status: h.status,
    created: int(h.created, `order ${h.id} created`),
    updated: h.updated ? int(h.updated, `order ${h.id} updated`) : null,
    note: h.note ?? "",
  };
});

// Redis keeps history newest first; insert oldest first so ids follow time.
const ledger = (await redis(users.map((u) => ["LRANGE", `${NS}:ledger:${u.steam64}`, 0, -1]))).flatMap((list, i) =>
  (list ?? []).reverse().map((raw) => ({ steam64: users[i].steam64, ...JSON.parse(raw) })),
);

// Redis counts redeemed stock separately; Supabase counts orders. They should agree.
const stockKeys = await scan(`${NS}:redeemed:*`);
const counters = await redis(stockKeys.map((key) => ["GET", key]));
stockKeys.forEach((key, i) => {
  const id = key.slice(`${NS}:redeemed:`.length);
  const used = orders.filter((o) => o.reward_id === id && o.status !== "rejected").length;
  if (used !== Number(counters[i])) {
    console.warn(`Warning: "${id}" stock shows ${counters[i]} redeemed but has ${used} orders. Supabase will use ${used}.`);
  }
});

const expected = {
  users: users.length,
  points: users.reduce((sum, u) => sum + u.points, 0),
  orders: orders.length,
  ledger: ledger.length,
};
const describe = (c) => `${c.users} accounts, ${c.points} points, ${c.orders} orders, ${c.ledger} history entries`;
console.log(`Found in Upstash: ${describe(expected)}.`);
if (!users.length) fail("No accounts found.");
if (!write) {
  console.log("Check only: nothing was copied. Add --write to copy.");
} else {
  await copy();
}

async function copy() {
  const res = await fetch(`${to.url}/rest/v1/rpc/rw_import`, {
    method: "POST",
    headers: {
      apikey: to.key,
      ...(to.key.startsWith("eyJ") && { Authorization: `Bearer ${to.key}` }),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p: { users, orders, ledger } }),
  });
  if (!res.ok) fail(`Supabase refused the import (${res.status}): ${await res.text()}`);
  const got = await res.json();
  console.log(`Added to Supabase: ${describe(got)}.`);
  if (Object.keys(expected).some((key) => Number(got[key]) !== expected[key])) {
    throw new Error("The totals don't match. Check the balances in Supabase.");
  }
  console.log("Totals match. All done.");
}
