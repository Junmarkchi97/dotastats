import { NextResponse, type NextRequest } from "next/server";
import { readSessionValue, SESSION_COOKIE } from "./session";

/** The signed-in SteamID64 for this request, or null. */
export function sessionFrom(req: NextRequest): string | null {
  return readSessionValue(req.cookies.get(SESSION_COOKIE)?.value);
}

/** JSON that is never cached: every response here is about one signed-in user. */
export function privateJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export const unauthorized = () => privateJson({ error: "Sign in with Steam first." }, 401);
