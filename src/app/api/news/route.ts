import { NextResponse, type NextRequest } from "next/server";
import { feedTab, getFeedPage } from "@/lib/feed";
import { checkLimits, clientIp, tooManyRequests, type Limit } from "@/lib/ratelimit";

// Pages come from the cached feed, so this is cheap; the cap only stops scraping loops.
const PER_IP: Limit[] = [{ name: "news:1m", limit: 60, windowSec: 60 }];

/** The next page of News cards for a tab: /api/news?tab=videos&offset=12 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const tab = feedTab(params.get("tab")).key;
  const offset = Number(params.get("offset") ?? 0);
  if (!Number.isInteger(offset) || offset < 0 || offset > 1000) {
    return NextResponse.json({ error: "Bad offset." }, { status: 400 });
  }

  const hit = await checkLimits(PER_IP, clientIp(req));
  if (hit) return tooManyRequests(hit);

  try {
    const page = await getFeedPage(tab, offset);
    return NextResponse.json(page, {
      headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=1800" },
    });
  } catch {
    return NextResponse.json({ error: "The news feed didn't respond." }, { status: 502 });
  }
}
