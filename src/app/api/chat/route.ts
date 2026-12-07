import { NextResponse, type NextRequest } from "next/server";
import { addMessage, clean, listMessages, MAX_NAME, MAX_TEXT } from "@/lib/chat";

// Best-effort per-IP throttle (per instance).
const lastPost = new Map<string, number>();
const MIN_GAP_MS = 1500;

export async function GET(req: NextRequest) {
  const after = Number(req.nextUrl.searchParams.get("after") ?? 0) || 0;
  try {
    const all = await listMessages();
    return NextResponse.json(
      { messages: all.filter((m) => m.ts > after) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Chat is unavailable right now." }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { name?: unknown; text?: unknown } | null;
  const text = clean(body?.text, MAX_TEXT);
  const name = clean(body?.name, MAX_NAME) || "Anonymous";
  if (!text) return NextResponse.json({ error: "Say something first." }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  if (now - (lastPost.get(ip) ?? 0) < MIN_GAP_MS) {
    return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  }
  lastPost.set(ip, now);
  if (lastPost.size > 5000) lastPost.clear();

  const message = { id: crypto.randomUUID(), name, text, ts: now };
  try {
    await addMessage(message);
  } catch {
    return NextResponse.json({ error: "Couldn't send. Try again." }, { status: 503 });
  }
  return NextResponse.json({ message });
}
