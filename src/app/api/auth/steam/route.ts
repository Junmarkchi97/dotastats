import { NextResponse, type NextRequest } from "next/server";
import { checkLimits, clientIp, tooManyRequests } from "@/lib/ratelimit";
import { sessionsEnabled } from "@/lib/session";
import { SIGNIN_ENABLED } from "@/lib/site";
import { steamLoginUrl } from "@/lib/steamAuth";

/** Starts Steam sign-in. ?next=/some/path is where to land afterwards. */
export async function GET(req: NextRequest) {
  if (!SIGNIN_ENABLED) return NextResponse.redirect(`${req.nextUrl.origin}/rewards?login=unavailable`);
  if (!sessionsEnabled) return new NextResponse("Steam sign-in is not configured.", { status: 503 });
  const limited = await checkLimits([{ name: "auth:start", limit: 20, windowSec: 60 }], clientIp(req));
  if (limited) return tooManyRequests(limited);

  const res = NextResponse.redirect(steamLoginUrl(req.nextUrl.origin));
  const next = req.nextUrl.searchParams.get("next");
  // Only same-site paths: "/x" but never "//evil.com" or "/\evil.com".
  if (next && /^\/(?![/\\])/.test(next)) {
    res.cookies.set("di_next", next.slice(0, 200), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  }
  return res;
}
