import { NextResponse, type NextRequest } from "next/server";
import { isCrossSite } from "@/lib/ratelimit";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Cross-site request" }, { status: 403 });
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
