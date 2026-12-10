import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { changedUrls, submitToIndexNow } from "@/lib/indexnow";

const noStore = { "Cache-Control": "no-store" };

/** Constant-time comparison, so the secret can't be guessed byte by byte from timings. */
function sameSecret(given: string, expected: string) {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

// Called once a day by the Vercel cron in vercel.json. Vercel sends
// "Authorization: Bearer <CRON_SECRET>" when the CRON_SECRET env var is set.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Not available." }, { status: 503, headers: noStore });
  }
  if (!sameSecret(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: noStore });
  }

  const urls = await changedUrls();
  if (!urls.length) return NextResponse.json({ submitted: 0 }, { headers: noStore });

  try {
    const status = await submitToIndexNow(urls);
    const ok = status === 200 || status === 202;
    return NextResponse.json(
      { submitted: ok ? urls.length : 0, indexNowStatus: status },
      { status: ok ? 200 : 502, headers: noStore },
    );
  } catch {
    return NextResponse.json({ error: "IndexNow didn't respond." }, { status: 502, headers: noStore });
  }
}
