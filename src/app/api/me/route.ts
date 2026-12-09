import type { NextRequest } from "next/server";
import { privateJson, sessionFrom } from "@/lib/apiAuth";
import { checkLimits, clientIp, tooManyRequests } from "@/lib/ratelimit";
import { dayKey, getAccount, ledger, nextStreak, rewardsEnabled, stockLeft, userOrders } from "@/lib/rewards";
import { dailyAmount, REWARDS } from "@/lib/rewardsCatalog";
import { isAdmin, sessionsEnabled } from "@/lib/session";

/**
 * Who is signed in, and their points. ?full=1 adds what the Rewards page needs:
 * stock, order history and the points ledger.
 */
export async function GET(req: NextRequest) {
  const enabled = sessionsEnabled && rewardsEnabled;
  const steam64 = sessionFrom(req);
  const full = req.nextUrl.searchParams.get("full") === "1";

  const limited = await checkLimits([{ name: "me", limit: 120, windowSec: 60, local: true }], clientIp(req));
  if (limited) return tooManyRequests(limited);

  const stock = full && rewardsEnabled ? await stockLeft(REWARDS).catch(() => null) : null;
  if (!enabled || !steam64) return privateJson({ enabled, user: null, stock });

  const account = await getAccount(steam64);
  if (!account) return privateJson({ enabled, user: null, stock });

  const streakIfClaimed = nextStreak(account);
  const today = dayKey();
  const [orders, history] = full ? await Promise.all([userOrders(steam64), ledger(steam64)]) : [null, null];

  return privateJson({
    enabled,
    stock,
    user: {
      steam64: account.steam64,
      name: account.name,
      avatar: account.avatar,
      points: account.points,
      streak: account.lastClaim === today ? account.streak : account.lastClaim === dayKey(Date.now() - 86400000) ? account.streak : 0,
      claimedToday: account.lastClaim === today,
      nextClaimAmount: dailyAmount(account.lastClaim === today ? streakIfClaimed + 1 : streakIfClaimed),
      tradeUrl: account.tradeUrl,
      admin: isAdmin(steam64),
    },
    orders,
    history,
  });
}
