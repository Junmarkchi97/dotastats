# DOTAINFO

A Dota 2 fan site with news and a Spotify Wrapped-style recap of a player's year. The interface is styled after the game client's main menu.

## Pages

| Route | What it shows |
|---|---|
| `/` | Main menu: featured announcement, latest patch, hero of the day, news tiles, global "To (All)" chat |
| `/news`, `/news/[id]` | Official Steam announcements and patch notes, rendered in-site |
| `/live` | Every tournament broadcast on air (Twitch) with an embedded player, plus live league scores |
| `/wrapped` | Lookup form plus instructions for finding a Friend ID |
| `/wrapped/[accountId]` | The story: matches, win rate, top heroes, hero pool, combat totals, best game, play times, top teammate, playstyle, and a summary card |
| `/heroes` | Hero roster grouped by attribute |
| `/search?q=` | Player search by Steam name |

## Data

- **Matches and players:** [OpenDota API](https://docs.opendota.com/). No key is needed. The free tier allows about 60 requests a minute.
- **Live:** OpenDota `/live` for league games in progress (no key). Twitch Helix for broadcasts, kept when the channel is a known organizer, the title has tournament words or names a live game's teams, or the stream is tagged Esports/Tournament. Both refresh every minute (`src/lib/live.ts`).
- **News:** Steam `ISteamNews/GetNewsForApp` (app 570, community announcements feed).
- **Images:** Steam's CDN, for hero portraits and announcement art.
- **Chat:** Supabase (`src/lib/chat.ts`, table in `supabase/chat.sql`), or Upstash Redis if only that is configured. Without keys it falls back to an in-memory store, which is fine for local dev.

Responses are cached with Next.js `"use cache"`: news, players and matches for hours, and the hero list for days.

Wrapped stats are computed in the browser (`src/lib/wrapped.ts`), so hour-of-day charts use the viewer's timezone. If the current calendar year has fewer than 10 games, the recap covers the last 12 months instead.

## Environment (optional)

```
NEXT_PUBLIC_SITE_URL=https://your-domain.com   # required in production for share previews
TWITCH_CLIENT_ID=...   # lists live event streams on /live (create an app at dev.twitch.tv)
TWITCH_CLIENT_SECRET=...
STEAM_API_KEY=...      # required for the live map on /live/[serverId] (Steam GetRealtimeStats); also resolves steamcommunity.com/id/<name> links
NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=...  # Search Console "HTML tag" verification code (the content value only)
NEXT_PUBLIC_BING_SITE_VERIFICATION=...    # Bing Webmaster Tools msvalidate.01 code
SUPABASE_URL=...               # global chat storage
SUPABASE_SECRET_KEY=...        # server-only secret key (SUPABASE_SERVICE_ROLE_KEY also works)
REWARDS_STORE=...              # Daily Rewards: "redis" (default), "paused" or "supabase" (see src/lib/rewards.ts)
UPSTASH_REDIS_REST_URL=...     # rate limits and inventory cache (KV_REST_API_URL also works)
UPSTASH_REDIS_REST_TOKEN=...   # (KV_REST_API_TOKEN also works)
BOTID_DISABLED=1       # turns off Vercel BotID (on by default on Vercel; redeploy after changing)
```

## Abuse and bot protection

- **`src/proxy.ts`** runs before the API and the per-id pages (`/players`, `/matches`, `/teams`, `/wrapped`, `/live`, `/search`, `/admin`):
  - Exploit probes (`/wp-login.php`, `/.env`, `/.git/...`) get a bare 404. An IP that probes 3 times in 10 minutes is banned from these routes for an hour.
  - Attack tools (sqlmap, nikto, nuclei, ...) and requests with no User-Agent get a 403. Search engines and AI crawlers are not blocked.
  - Per-IP limits: 20 pages/minute and 150/hour on the per-id pages, 300 API requests/minute overall.
- **Per-route limits** in each API handler (`src/lib/ratelimit.ts`) are stricter: chat posts, Steam lookups, rewards and sign-in each have their own windows.
- **Vercel BotID** (`src/lib/botGuard.ts`, `src/instrumentation-client.ts`) invisibly checks chat posts, Steam custom-URL lookups and reward actions, and rejects scripts. It only runs on Vercel.
- Limits and bans are shared across instances through Upstash Redis. Without it they are counted per instance.
- For volumetric attacks, also turn on Bot Protection and add a rate-limit rule in the Vercel Firewall dashboard. Those act at the edge, before any function runs.

## Search engines and AI assistants

- `/sitemap.xml` lists the main pages, every hero page and recent news articles (`src/app/sitemap.ts`).
- `/robots.txt` allows all crawlers, explicitly names AI crawlers (GPTBot, ClaudeBot, PerplexityBot, …) and blocks `/api/` (`src/app/robots.ts`).
- `/llms.txt` and `/llms-full.txt` describe the site and list its pages for AI assistants.
- Every page has a canonical URL, Open Graph/Twitter tags and JSON-LD structured data. Pages without their own image use the generated `/opengraph-image`.
- To verify the site in Google Search Console or Bing Webmaster Tools, choose the HTML meta tag method and set the env vars above in Vercel, then redeploy.

## Share previews

Each `/wrapped/<id>` page has its own 1200×630 stat poster, generated by `src/app/wrapped/[accountId]/opengraph-image.tsx`. The page's `og:image`, title and description point to it, so Facebook, X, Discord and others show the player's real stats.

- Social sites need a public absolute URL. Set `NEXT_PUBLIC_SITE_URL`; on Vercel the production domain is detected automatically. Previews can't work from `localhost`.
- Facebook caches previews. To refresh a link it has already seen, use the [Sharing Debugger](https://developers.facebook.com/tools/debug/) → "Scrape Again".
- Poster fonts (`src/assets/fonts`) are Cinzel, Tenor Sans and Source Sans 3, all under the SIL Open Font License.

## Develop

```
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

Built with Next.js 16 (App Router, Cache Components) and plain CSS. There are no UI or chart libraries.

Fan project. Not affiliated with or endorsed by Valve. Dota 2 and its assets are trademarks of Valve Corporation.
