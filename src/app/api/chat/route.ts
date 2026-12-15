import { NextResponse, type NextRequest } from "next/server";
import {
  addMessage,
  clean,
  listMessages,
  MAX_NAME,
  MAX_TEXT,
  type ChatMessage,
  type SharedProfile,
} from "@/lib/chat";
import { getPosterData } from "@/lib/poster";
import { rejectBots } from "@/lib/botGuard";
import { checkLimits, clientIp, isCrossSite, tooManyRequests, type Limit } from "@/lib/ratelimit";
import { isValidAccountId } from "@/lib/steamid";

// The client polls every 5-20s. Counted per instance so polling
// costs no Redis calls; it only has to stop a runaway script.
const READ_LIMITS: Limit[] = [{ name: "chat:get", limit: 120, windowSec: 60, local: true }];

// Shared across instances via Redis.
const POST_LIMITS: Limit[] = [
  { name: "chat:post:5s", limit: 3, windowSec: 5 },
  { name: "chat:post:1m", limit: 12, windowSec: 60 },
  { name: "chat:post:1h", limit: 120, windowSec: 3600 },
];

const SHARE_LIMITS: Limit[] = [
  { name: "chat:share:1m", limit: 2, windowSec: 60 },
  { name: "chat:share:1h", limit: 20, windowSec: 3600 },
];

const MAX_BODY_BYTES = 2048;

/** Only hosts next/image is configured for, so a bad URL can't break rendering. */
function safeAvatar(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "avatars.steamstatic.com" ? u.toString() : null;
  } catch {
    return null;
  }
}

async function buildShare(accountId: number): Promise<SharedProfile | null> {
  const d = await getPosterData(accountId).catch(() => null);
  if (!d) return null;
  const top = d.topHeroes[0];
  return {
    accountId: d.accountId,
    name: clean(d.name, 32) || "Unknown",
    avatar: safeAvatar(d.avatar),
    rankTier: d.rankTier,
    leaderboardRank: d.leaderboardRank,
    label: d.label,
    games: d.games,
    winRate: d.winRate,
    persona: clean(d.persona, 40),
    topHero: top ? { short: top.short, name: top.name } : null,
  };
}

const noStore = { "Cache-Control": "no-store" };
// Up-to-date clients all ask for the same `after`, so Vercel's CDN answers most polls
// and the database sees about one read per 4s however many tabs are open.
const sharedCache = { "Cache-Control": "public, max-age=0, s-maxage=4" };

export async function GET(req: NextRequest) {
  const hit = await checkLimits(READ_LIMITS, clientIp(req));
  if (hit) return tooManyRequests(hit);

  const raw = Number(req.nextUrl.searchParams.get("after") ?? 0);
  const after = Number.isSafeInteger(raw) && raw > 0 ? raw : 0;
  try {
    return NextResponse.json({ messages: await listMessages(after) }, { headers: sharedCache });
  } catch (err) {
    console.error("chat: read failed", err);
    return NextResponse.json({ error: "Chat is unavailable right now." }, { status: 503, headers: noStore });
  }
}

export async function POST(req: NextRequest) {
  if (isCrossSite(req)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403, headers: noStore });
  }
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "Expected JSON." }, { status: 415, headers: noStore });
  }
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Message is too long." }, { status: 413, headers: noStore });
  }

  const hit = await checkLimits(POST_LIMITS, clientIp(req));
  if (hit) return tooManyRequests(hit);
  const bot = await rejectBots();
  if (bot) return bot;

  // Content-Length can be absent (chunked), so check the real size too.
  const rawBody = await req.text().catch(() => "");
  if (rawBody.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Message is too long." }, { status: 413, headers: noStore });
  }
  let body: { name?: unknown; text?: unknown; share?: unknown } | null = null;
  try {
    body = JSON.parse(rawBody);
  } catch {
    // handled below
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Bad request." }, { status: 400, headers: noStore });
  }

  const text = clean(body.text, MAX_TEXT);
  const name = clean(body.name, MAX_NAME) || "Anonymous";

  let share: SharedProfile | undefined;
  if (body.share !== undefined) {
    const raw = (body.share as { accountId?: unknown } | null)?.accountId;
    const accountId =
      typeof raw === "number" || typeof raw === "string" ? isValidAccountId(String(raw)) : null;
    if (!accountId) {
      return NextResponse.json({ error: "That isn't a valid player." }, { status: 400, headers: noStore });
    }
    // Uncached profiles cost several OpenDota calls, so shares get a tighter limit.
    const shareHit = await checkLimits(SHARE_LIMITS, clientIp(req));
    if (shareHit) return tooManyRequests(shareHit, "You're sharing too fast. Try again in a minute.");

    const result = await buildShare(accountId);
    if (!result) {
      return NextResponse.json(
        { error: "Couldn't load that profile. It may be private." },
        { status: 404, headers: noStore },
      );
    }
    share = result;
  } else if (!text) {
    return NextResponse.json({ error: "Say something first." }, { status: 400, headers: noStore });
  }

  const message: ChatMessage = { id: crypto.randomUUID(), name, text, ts: Date.now(), ...(share && { share }) };
  try {
    await addMessage(message);
  } catch (err) {
    console.error("chat: send failed", err);
    return NextResponse.json({ error: "Couldn't send. Try again." }, { status: 503, headers: noStore });
  }
  return NextResponse.json({ message }, { headers: noStore });
}
