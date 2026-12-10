import type { NextRequest } from "next/server";
import { privateJson, sessionFrom, unauthorized } from "@/lib/apiAuth";
import { rejectBots } from "@/lib/botGuard";
import { checkLimits, isCrossSite, tooManyRequests } from "@/lib/ratelimit";
import { redeem } from "@/lib/rewards";

const MESSAGES = {
  points: "You don't have enough points for that yet.",
  stock: "That reward is out of stock.",
  "trade-url": "Add your Steam trade offer link first, so we know where to send it.",
  "unknown-reward": "That reward doesn't exist.",
  "no-account": "Sign in with Steam first.",
} as const;

export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return privateJson({ error: "Cross-site request" }, 403);
  const steam64 = sessionFrom(req);
  if (!steam64) return unauthorized();
  const limited = await checkLimits(
    [
      { name: "rw:redeem:1m", limit: 5, windowSec: 60 },
      { name: "rw:redeem:1d", limit: 10, windowSec: 86400 },
    ],
    steam64,
  );
  if (limited) return tooManyRequests(limited);
  const bot = await rejectBots();
  if (bot) return bot;

  const body = (await req.json().catch(() => null)) as { rewardId?: unknown } | null;
  const rewardId = typeof body?.rewardId === "string" ? body.rewardId : "";
  const r = await redeem(steam64, rewardId);
  if (r.ok) return privateJson(r);
  return privateJson({ ...r, error: MESSAGES[r.reason] }, r.reason === "no-account" ? 401 : 400);
}
