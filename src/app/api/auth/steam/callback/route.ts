import { NextResponse, type NextRequest } from "next/server";
import { clientIp, checkLimits, tooManyRequests } from "@/lib/ratelimit";
import { rewardsEnabled, upsertUser, consumeNonce } from "@/lib/rewards";
import { createSessionValue, SESSION_COOKIE, sessionCookieOptions, sessionsEnabled } from "@/lib/session";
import { SIGNIN_ENABLED } from "@/lib/site";
import { fetchSteamProfile, verifySteamResponse } from "@/lib/steamAuth";

/** Steam sends the browser back here after sign-in. */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const fail = (reason: string) => NextResponse.redirect(`${origin}/rewards?login=${reason}`);
  if (!SIGNIN_ENABLED || !sessionsEnabled || !rewardsEnabled) return fail("unavailable");

  const limited = await checkLimits([{ name: "auth:callback", limit: 20, windowSec: 60 }], clientIp(req));
  if (limited) return tooManyRequests(limited);

  const verified = await verifySteamResponse(req.nextUrl.searchParams, origin);
  if (!verified) return fail("failed");
  if (!(await consumeNonce(verified.nonce))) return fail("failed");

  await upsertUser(verified.steam64, await fetchSteamProfile(verified.steam64));

  const next = req.cookies.get("di_next")?.value;
  const dest = next && /^\/(?![/\\])/.test(next) ? next : "/rewards";
  const res = NextResponse.redirect(`${origin}${dest}`);
  res.cookies.set(SESSION_COOKIE, createSessionValue(verified.steam64), sessionCookieOptions);
  res.cookies.delete("di_next");
  return res;
}
