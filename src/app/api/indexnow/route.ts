import { NextResponse, type NextRequest } from "next/server";
import { changedUrls, submitToIndexNow } from "@/lib/indexnow";

const noStore = { "Cache-Control": "no-store" };

// Called once a day by the Vercel cron in vercel.json. Vercel sends
// "Authorization: Bearer <CRON_SECRET>" when the CRON_SECRET env var is set.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not set." }, { status: 503, headers: noStore });
  }
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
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
