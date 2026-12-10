// Relay for Steam's Dota 2 inventory endpoint, deployed outside Vercel (Supabase Edge
// Function / Deno Deploy). Steam answers Vercel's shared IPs with 429s, so the site's
// server asks this instead: set STEAM_INVENTORY_PROXY_URL (and _SECRET) on Vercel.
//
// It only ever fetches steamcommunity.com/inventory/<steamid>/570/2, so it can't be
// used as an open proxy. Set PROXY_SECRET here to the same value as the site's
// STEAM_INVENTORY_PROXY_SECRET.

const SECRET = Deno.env.get("PROXY_SECRET") ?? "";

Deno.serve(async (req) => {
  if (SECRET && req.headers.get("x-proxy-secret") !== SECRET) {
    return new Response("Forbidden", { status: 403 });
  }
  const q = new URL(req.url).searchParams;
  const steamid = q.get("steamid") ?? "";
  const count = Math.min(Number(q.get("count")) || 2000, 2000);
  const start = q.get("start") ?? "";
  if (!/^7656\d{13}$/.test(steamid) || (start && !/^\d{1,20}$/.test(start))) {
    return new Response("Bad request", { status: 400 });
  }

  const url =
    `https://steamcommunity.com/inventory/${steamid}/570/2?l=english&count=${count}` +
    (start ? `&start_assetid=${start}` : "");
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
