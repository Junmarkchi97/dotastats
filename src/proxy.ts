import { NextResponse, type NextRequest } from "next/server";
import { banIp, checkLimits, clientIp, isBanned, tooManyRequests, type Limit } from "@/lib/ratelimit";

// Front gate for the routes bots can make expensive. Runs before rendering:
//
// 1. Exploit probes (/wp-login.php, /.env, ...) get a bare 404 without rendering,
//    and an IP that keeps probing is banned from the site for an hour.
// 2. Known attack tools, and clients that send no User-Agent at all, are refused.
//    Search engines and AI crawlers are welcome (see robots.ts) and are not blocked.
// 3. Per-IP limits on the pages that call OpenDota/Steam for every new id, and a
//    coarse ceiling on the API (each route also has its own, stricter limits).
//
// The matcher below keeps this off static files and cached pages: on Vercel every
// matched request runs a function, so only routes worth guarding go through here.

/** Paths no page on this site uses; only vulnerability scanners ask for them. */
const PROBE =
  /(?:\.(?:php\d?|aspx?|jsp|cgi|env|ini|sql|bak|old|swp|ya?ml|log)$)|^\/(?:wp-|wordpress|\.(?:env|git|svn|hg|aws|ssh|docker|vscode|idea|DS_Store)|phpmyadmin|pma|cgi-bin|xmlrpc|vendor\/|actuator|server-status|config\.json|setup|install|administrator|boaform|HNAP1|owa\/|autodiscover)/i;

/** Vulnerability scanners and attack tools, matched on User-Agent. */
const ATTACK_TOOLS =
  /sqlmap|nikto|nmap|masscan|zgrab|nuclei|wpscan|dirbuster|gobuster|feroxbuster|ffuf|acunetix|netsparker|nessus|openvas|w3af|havij|jaeles|whatweb|commix|hydra|zmeu|morfeus|fuzz/i;

const PROBE_LIMIT: Limit = { name: "gate:probe", limit: 3, windowSec: 600 };
const PROBE_BAN_SEC = 3600;

// Player, match, team and Wrapped pages each make several OpenDota calls (and Wrapped
// a Steam inventory lookup) for whatever id is in the URL, so a crawler walking through
// ids would use up the free OpenDota quota. Each IP gets a budget of these page renders,
// set well above what a person clicking around uses (the site-wide OpenDota budget in
// opendota.ts is what really protects the quota).
// Link prefetches count too, but they are few: with partial prefetching a route's
// static shell is fetched once and reused for every link to it (60 player links on
// screen cost about 3 requests). Next strips the prefetch headers before this runs,
// so they can't be used to tell prefetches apart (and a bot could fake them anyway).
const PAGE_LIMITS: Limit[] = [
  { name: "page:1m", limit: 60, windowSec: 60 },
  { name: "page:1h", limit: 600, windowSec: 3600 },
];
// Chat polls every 5-20 seconds, so this sits well above normal use.
const API_LIMITS: Limit[] = [{ name: "gate:api:1m", limit: 300, windowSec: 60, local: true }];

const noStore = { "Cache-Control": "no-store" };

function deny(status: number, message: string, api: boolean) {
  return api
    ? NextResponse.json({ error: message }, { status, headers: noStore })
    : new NextResponse(message, { status, headers: { ...noStore, "Content-Type": "text/plain; charset=utf-8" } });
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip = clientIp(req);
  const api = pathname.startsWith("/api/");

  if (PROBE.test(pathname)) {
    const hit = await checkLimits([PROBE_LIMIT], ip);
    if (hit) await banIp(ip, PROBE_BAN_SEC, "probe");
    return new NextResponse("Not found", { status: 404, headers: noStore });
  }

  // Chat polls skip the ban lookup: it would cost Redis commands around the clock for
  // every open tab, and reading the public chat is harmless. Sending is still checked.
  const chatPoll = pathname === "/api/chat" && req.method === "GET";
  if (!chatPoll && (await isBanned(ip))) return deny(403, "Access denied.", api);

  const ua = req.headers.get("user-agent")?.trim() ?? "";
  if (!ua || ATTACK_TOOLS.test(ua)) return deny(403, "Access denied.", api);

  // No trusted client IP (self-hosted without a proxy that sets one): one shared
  // bucket would throttle every visitor at once, so leave it to the route limits.
  if (ip === "unknown") return;

  const limits = api ? API_LIMITS : PAGE_LIMITS;
  const hit = await checkLimits(limits, ip);
  if (hit) {
    if (api) return tooManyRequests(hit);
    const retryAfter = String(Math.max(1, Math.ceil((hit.reset - Date.now()) / 1000)));
    return new NextResponse("Too many requests. Wait a minute and reload the page.", {
      status: 429,
      headers: { ...noStore, "Content-Type": "text/plain; charset=utf-8", "Retry-After": retryAfter },
    });
  }
}

export const config = {
  matcher: [
    "/api/:path*",
    // Pages that fetch fresh data from OpenDota or Steam for each id.
    "/players/:path+",
    "/matches/:path+",
    "/teams/:path+",
    "/wrapped/:path+",
    "/live/:path+",
    "/search",
    "/admin/:path*",
    // Common exploit probes (kept in step with PROBE above).
    "/(.*\\.(?:php\\d?|aspx?|jsp|cgi|env|ini|sql|bak|old|swp|ya?ml|log))",
    "/(wp-.*|wordpress.*|\\.(?:env|git|svn|hg|aws|ssh|docker|vscode|idea|DS_Store).*|phpmyadmin.*|pma.*|cgi-bin.*|xmlrpc.*|vendor/.*|actuator.*|server-status.*|config\\.json|setup.*|install.*|administrator.*|boaform.*|HNAP1.*|owa/.*|autodiscover.*)",
  ],
};
