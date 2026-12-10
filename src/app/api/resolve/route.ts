import { NextResponse, type NextRequest } from "next/server";
import { checkLimits, clientIp, rateLimit, tooManyRequests, type Limit } from "@/lib/ratelimit";
import { rejectBots } from "@/lib/botGuard";

const STEAM64_BASE = BigInt("76561197960265728");

// Each lookup spends a call from the Steam Web API key's daily quota (100k/day),
// so cap it per IP and overall.
const PER_IP: Limit[] = [
  { name: "resolve:1m", limit: 10, windowSec: 60 },
  { name: "resolve:1h", limit: 60, windowSec: 3600 },
];
const GLOBAL: Limit = { name: "resolve:global", limit: 20_000, windowSec: 86_400 };

const noStore = { "Cache-Control": "no-store" };

/** Resolve a steamcommunity.com/id/<vanity> link. Needs STEAM_API_KEY in the environment. */
export async function GET(req: NextRequest) {
  const vanity = req.nextUrl.searchParams.get("vanity")?.trim();
  if (!vanity || !/^[\w-]{2,64}$/.test(vanity)) {
    return NextResponse.json({ error: "That doesn't look like a Steam custom URL." }, { status: 400, headers: noStore });
  }

  const key = process.env.STEAM_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "Custom Steam URLs aren't supported here yet. Paste your numeric Friend ID instead." },
      { status: 501, headers: noStore },
    );
  }

  const hit = await checkLimits(PER_IP, clientIp(req));
  if (hit) return tooManyRequests(hit, "Too many lookups. Try again in a minute.");
  // Before the global budget, so bots can't spend it for everyone.
  const bot = await rejectBots();
  if (bot) return bot;
  const global = await rateLimit(GLOBAL, "all");
  if (!global.ok) {
    return tooManyRequests(global, "Custom URL lookups are busy right now. Paste your numeric Friend ID instead.");
  }

  let data: { response?: { success: number; steamid?: string } } | null = null;
  try {
    const res = await fetch(
      `https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(key)}&vanityurl=${encodeURIComponent(vanity)}`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" },
    );
    data = res.ok ? await res.json() : null;
  } catch {
    return NextResponse.json({ error: "Steam didn't respond. Try again." }, { status: 502, headers: noStore });
  }

  const steamid = data?.response?.success === 1 ? data.response.steamid : undefined;
  if (!steamid || !/^\d{17}$/.test(steamid)) {
    return NextResponse.json({ error: `No Steam profile found for "${vanity}".` }, { status: 404, headers: noStore });
  }
  return NextResponse.json({ accountId: Number(BigInt(steamid) - STEAM64_BASE) }, { headers: noStore });
}
