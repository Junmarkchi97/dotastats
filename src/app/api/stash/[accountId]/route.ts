import { NextResponse, type NextRequest } from "next/server";
import { countryFromHeaders, currencyForCountry } from "@/lib/currency";
import { getInventoryValue, type Stash } from "@/lib/inventory";
import { checkLimits, clientIp, tooManyRequests, type Limit } from "@/lib/ratelimit";
import { isValidAccountId } from "@/lib/steamid";

// Retries from the Wrapped stash slide; each one can reach Steam, so keep them rare.
const PER_IP: Limit[] = [{ name: "stash:1m", limit: 6, windowSec: 60 }];

const noStore = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest, { params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  const id = isValidAccountId(accountId);
  if (id == null) {
    return NextResponse.json({ error: "Invalid account id." }, { status: 400, headers: noStore });
  }

  const hit = await checkLimits(PER_IP, clientIp(req));
  if (hit) return tooManyRequests(hit, "Too many retries. Try again in a minute.");

  const [value, currency] = await Promise.all([
    getInventoryValue(id),
    currencyForCountry(countryFromHeaders(req.headers)),
  ]);
  return NextResponse.json({ value, currency } satisfies Stash, { headers: noStore });
}
