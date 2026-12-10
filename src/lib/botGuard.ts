import { checkBotId } from "botid/server";
import { NextResponse } from "next/server";

// Vercel BotID: an invisible challenge run by the browser script that
// src/instrumentation-client.ts loads. Every path checked here must also be listed
// in that file's `protect` list, or real visitors are reported as bots.
//
// BotID only works on a Vercel deployment, so elsewhere the check is skipped and the
// rate limits are the only guard. NEXT_PUBLIC_BOTID is set in next.config.ts.

const enforced = process.env.NEXT_PUBLIC_BOTID === "1";

/** A 403 response if this request came from a bot, otherwise null. */
export async function rejectBots(): Promise<NextResponse | null> {
  if (!enforced) return null;
  try {
    const { isBot } = await checkBotId();
    if (!isBot) return null;
  } catch {
    // BotID itself failed: let the request through to the rate limits rather than
    // lock every visitor out.
    return null;
  }
  return NextResponse.json(
    { error: "Automated requests aren't allowed. Reload the page and try again." },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
