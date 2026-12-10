import type { NextRequest } from "next/server";
import { privateJson, sessionFrom, unauthorized } from "@/lib/apiAuth";
import { rejectBots } from "@/lib/botGuard";
import { checkLimits, clientIp, isCrossSite, tooManyRequests } from "@/lib/ratelimit";
import { getAccount, parseTradeUrl, setTradeUrl } from "@/lib/rewards";

export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return privateJson({ error: "Cross-site request" }, 403);
  const steam64 = sessionFrom(req);
  if (!steam64) return unauthorized();
  const limited = await checkLimits([{ name: "rw:trade", limit: 10, windowSec: 60 }], `${steam64}:${clientIp(req)}`);
  if (limited) return tooManyRequests(limited);
  const bot = await rejectBots();
  if (bot) return bot;

  const body = (await req.json().catch(() => null)) as { tradeUrl?: unknown } | null;
  const raw = typeof body?.tradeUrl === "string" ? body.tradeUrl.slice(0, 300) : "";
  const tradeUrl = parseTradeUrl(raw, steam64);
  if (!tradeUrl) {
    return privateJson(
      { error: "That isn't your Steam trade offer link. Copy it from Steam: Inventory → Trade Offers → Who can send me Trade Offers?" },
      400,
    );
  }
  if (!(await getAccount(steam64))) return unauthorized();
  await setTradeUrl(steam64, tradeUrl);
  return privateJson({ ok: true, tradeUrl });
}
