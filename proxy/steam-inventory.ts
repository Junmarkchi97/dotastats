// Relay for Steam's Dota 2 inventory endpoint, deployed outside Vercel (Supabase Edge
// Function / Deno Deploy). Steam answers Vercel's shared IPs with 429s, so the site's
// server asks this instead: set STEAM_INVENTORY_PROXY_URL (and _SECRET) on Vercel.
//
// It only ever fetches steamcommunity.com/inventory/<steamid>/570/2 and the Dota 2
// market price of one item (?price=<market_hash_name>), so it can't be used as an
// open proxy. Set PROXY_SECRET here to the same value as the site's
// STEAM_INVENTORY_PROXY_SECRET.

const SECRET = Deno.env.get("PROXY_SECRET") ?? "";
const encoder = new TextEncoder();

/** Constant-time comparison of two strings via their SHA-256 digests. */
async function sameSecret(given: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all(
    [given, expected].map((s) => crypto.subtle.digest("SHA-256", encoder.encode(s))),
  );
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  // Refuse everything until a secret is set: an open relay would let anyone spend
  // this server's Steam allowance.
  if (SECRET.length < 16) return new Response("Relay is not configured", { status: 503 });
  if (!(await sameSecret(req.headers.get("x-proxy-secret") ?? "", SECRET))) {
    return new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const q = new URL(req.url).searchParams;
  let url: string;
  const price = q.get("price");
  if (price != null) {
    // Market price of one Dota 2 item, by its market_hash_name, in USD.
    if (!price || price.length > 200) return new Response("Bad request", { status: 400 });
    url =
      "https://steamcommunity.com/market/priceoverview/?appid=570&currency=1&market_hash_name=" +
      encodeURIComponent(price);
  } else {
    const steamid = q.get("steamid") ?? "";
    const count = Math.min(Number(q.get("count")) || 2000, 2000);
    const start = q.get("start") ?? "";
    if (!/^7656\d{13}$/.test(steamid) || (start && !/^\d{1,20}$/.test(start))) {
      return new Response("Bad request", { status: 400 });
    }
    url =
      `https://steamcommunity.com/inventory/${steamid}/570/2?l=english&count=${count}` +
      (start ? `&start_assetid=${start}` : "");
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    const headers = new Headers({ "content-type": "application/json", "cache-control": "no-store" });
    const retryAfter = res.headers.get("retry-after");
    if (retryAfter) headers.set("retry-after", retryAfter);
    // Pass Steam's status through: 401/403 mean a private inventory, 429 means throttled.
    return new Response(res.body, { status: res.status, headers });
  } catch {
    return new Response("Steam did not answer", { status: 504 });
  }
});
