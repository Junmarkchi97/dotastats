import { initBotId } from "botid/client/core";

// Vercel BotID: attaches challenge headers to these requests so the server can tell
// browsers from scripts (see src/lib/botGuard.ts). Keep in sync with every route
// that calls rejectBots(). Only on Vercel (see next.config.ts): elsewhere there is no
// challenge script and protected requests would fail.
if (process.env.NEXT_PUBLIC_BOTID === "1") {
  initBotId({
    protect: [
      { path: "/api/chat", method: "POST" },
      // Called with ?vanity=...: the wildcard covers the query string.
      { path: "/api/resolve*", method: "GET" },
      { path: "/api/rewards/claim", method: "POST" },
      { path: "/api/rewards/redeem", method: "POST" },
      { path: "/api/rewards/trade-url", method: "POST" },
    ],
  });
}
