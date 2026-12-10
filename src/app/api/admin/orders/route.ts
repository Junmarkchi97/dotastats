import type { NextRequest } from "next/server";
import { privateJson, sessionFrom } from "@/lib/apiAuth";
import { checkLimits, clientIp, isCrossSite, tooManyRequests, type Limit } from "@/lib/ratelimit";
import { adminOrders, resolveOrder } from "@/lib/rewards";
import { isAdmin } from "@/lib/session";

const forbidden = () => privateJson({ error: "Admins only." }, 403);

const LIMITS: Limit[] = [{ name: "admin:orders", limit: 60, windowSec: 60 }];

export async function GET(req: NextRequest) {
  const hit = await checkLimits(LIMITS, clientIp(req));
  if (hit) return tooManyRequests(hit);
  if (!isAdmin(sessionFrom(req))) return forbidden();
  return privateJson(await adminOrders());
}

/** { id, status: "sent" | "rejected", note? } — rejecting refunds the points. */
export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return privateJson({ error: "Cross-site request" }, 403);
  const hit = await checkLimits(LIMITS, clientIp(req));
  if (hit) return tooManyRequests(hit);
  if (!isAdmin(sessionFrom(req))) return forbidden();
  const body = (await req.json().catch(() => null)) as { id?: unknown; status?: unknown; note?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
  const status = body?.status === "sent" || body?.status === "rejected" ? body.status : null;
  if (!id || !status) return privateJson({ error: "Bad request" }, 400);
  const ok = await resolveOrder(id, status, typeof body?.note === "string" ? body.note : "");
  return ok ? privateJson({ ok: true }) : privateJson({ error: "Order not found or already handled." }, 409);
}
