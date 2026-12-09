import { NextResponse, type NextRequest } from "next/server";
import { checkLimits, clientIp, tooManyRequests, type Limit } from "@/lib/ratelimit";
import { getRealtime, isServerId, RealtimeError } from "@/lib/realtime";

// The live view polls every 4s (15/min per tab); the cap only stops runaway scripts.
const READ_LIMITS: Limit[] = [{ name: "live:get", limit: 90, windowSec: 60, local: true }];

/** Realtime state of one live game: /api/live/<server_steam_id> */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/live/[serverId]">) {
  const { serverId } = await ctx.params;
  if (!isServerId(serverId)) return NextResponse.json({ error: "Bad server id." }, { status: 400 });

  const hit = await checkLimits(READ_LIMITS, clientIp(req));
  if (hit) return tooManyRequests(hit);

  try {
    const state = await getRealtime(serverId);
    // Everyone watching the same game shares one Steam call every few seconds via the CDN.
    return NextResponse.json(state, {
      headers: { "Cache-Control": "public, max-age=2, s-maxage=3, stale-while-revalidate=5" },
    });
  } catch (err) {
    const status = err instanceof RealtimeError ? err.status : 502;
    const message = err instanceof RealtimeError ? err.message : "Steam didn't respond.";
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
