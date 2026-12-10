import type { NextRequest } from "next/server";
import { privateJson, sessionFrom, unauthorized } from "@/lib/apiAuth";
import { rejectBots } from "@/lib/botGuard";
import { checkLimits, clientIp, isCrossSite, tooManyRequests } from "@/lib/ratelimit";
import { claimDaily } from "@/lib/rewards";

export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return privateJson({ error: "Cross-site request" }, 403);
  const steam64 = sessionFrom(req);
  if (!steam64) return unauthorized();
  const limited = await checkLimits([{ name: "rw:claim", limit: 10, windowSec: 60 }], `${steam64}:${clientIp(req)}`);
  if (limited) return tooManyRequests(limited);
  const bot = await rejectBots();
  if (bot) return bot;

  const r = await claimDaily(steam64);
  if (r.ok) return privateJson(r);
  if (r.reason === "already") return privateJson({ ...r, error: "Already claimed today. Come back after 00:00 UTC." }, 409);
  return unauthorized();
}
