import { NextResponse, type NextRequest } from "next/server";
import { checkLimits, clientIp, type Limit } from "@/lib/ratelimit";

// Player, match, team and Wrapped pages each make several billed OpenDota calls (and
// Wrapped a Steam inventory lookup) for whatever id is in the URL, so a crawler walking
// through ids runs up the bill. Each IP gets a generous budget of these page renders;
// everything else on the site is untouched.

const PAGE_LIMITS: Limit[] = [
  { name: "page:1m", limit: 20, windowSec: 60 },
  { name: "page:1h", limit: 150, windowSec: 3600 },
];

export async function proxy(req: NextRequest) {
  // Link prefetches only fetch the page shell, not the OpenDota data.
  if (req.headers.get("next-router-prefetch")) return NextResponse.next();

  const hit = await checkLimits(PAGE_LIMITS, clientIp(req));
  if (!hit) return NextResponse.next();

  const retryAfter = Math.max(1, Math.ceil((hit.reset - Date.now()) / 1000));
  return new NextResponse(
    "Too many pages opened in a short time. Please wait a minute and try again.",
    {
      status: 429,
      headers: { "Retry-After": String(retryAfter), "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    },
  );
}

export const config = {
  matcher: ["/players/:id+", "/matches/:id+", "/teams/:id+", "/wrapped/:id+"],
};
