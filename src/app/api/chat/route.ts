import { NextResponse, type NextRequest } from "next/server";
import { addMessage, clean, listMessages, MAX_NAME, MAX_TEXT } from "@/lib/chat";
import { checkLimits, clientIp, isCrossSite, tooManyRequests, type Limit } from "@/lib/ratelimit";

// The client polls every 3s (20/min per tab). Counted per instance so polling
// doesn't double the Redis bill; it only has to stop a runaway script.
const READ_LIMITS: Limit[] = [{ name: "chat:get", limit: 120, windowSec: 60, local: true }];

// Shared across instances via Redis.
const POST_LIMITS: Limit[] = [
  { name: "chat:post:5s", limit: 3, windowSec: 5 },
  { name: "chat:post:1m", limit: 12, windowSec: 60 },
  { name: "chat:post:1h", limit: 120, windowSec: 3600 },
];

const MAX_BODY_BYTES = 2048;

const noStore = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const hit = await checkLimits(READ_LIMITS, clientIp(req));
  if (hit) return tooManyRequests(hit);

  const raw = Number(req.nextUrl.searchParams.get("after") ?? 0);
  const after = Number.isFinite(raw) && raw > 0 ? raw : 0;
  try {
    const all = await listMessages();
    return NextResponse.json({ messages: all.filter((m) => m.ts > after) }, { headers: noStore });
  } catch {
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

  // Content-Length can be absent (chunked), so check the real size too.
  const rawBody = await req.text().catch(() => "");
  if (rawBody.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Message is too long." }, { status: 413, headers: noStore });
  }
  let body: { name?: unknown; text?: unknown } | null = null;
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
  if (!text) return NextResponse.json({ error: "Say something first." }, { status: 400, headers: noStore });

  const message = { id: crypto.randomUUID(), name, text, ts: Date.now() };
  try {
    await addMessage(message);
  } catch {
    return NextResponse.json({ error: "Couldn't send. Try again." }, { status: 503, headers: noStore });
  }
  return NextResponse.json({ message }, { headers: noStore });
}
