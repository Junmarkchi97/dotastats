import { cacheLife } from "next/cache";
import { getNews } from "@/lib/news";
import { SITE_NAME, absoluteUrl } from "@/lib/site";

/** /llms.txt: a plain-text guide to the site for AI assistants (https://llmstxt.org). */
async function buildText() {
  "use cache";
  cacheLife("hours");

  const news = await getNews().catch(() => []);
  const latestPatch = news.find((n) => n.isPatch && n.patchVersion);

  const body = `# ${SITE_NAME}

> ${SITE_NAME} is a free, independent Dota 2 fan site. It collects official Dota 2 news and patch notes from Steam, live Dota 2 tournament broadcasts and league scores, a guide to every Dota 2 hero (abilities, talents, stats and lore), Dota 2 player search, and a Spotify Wrapped-style recap of a player's year in Dota. Match and player data come from OpenDota. ${SITE_NAME} is not affiliated with or endorsed by Valve.

Key facts:
- Site: ${absoluteUrl("/")}
- Free to use, no sign-in required.
- ${latestPatch ? `Latest gameplay patch listed: ${latestPatch.patchVersion} (${latestPatch.title}).` : "Patch notes are listed on the news page."}
- Sitemap: ${absoluteUrl("/sitemap.xml")}
- Detailed version of this file: ${absoluteUrl("/llms-full.txt")}

## Main sections

- [Home](${absoluteUrl("/")}): featured Dota 2 announcement, latest patch, hero of the day, latest news and live player counts.
- [Dota 2 news and patch notes](${absoluteUrl("/news")}): official Steam announcements and patch notes, readable in-site. Patch notes only: ${absoluteUrl("/news?tab=patches")}
- [Live Dota 2 tournaments](${absoluteUrl("/live")}): every Dota 2 tournament broadcast currently on air (Twitch) with an embedded player, plus live league game scores.
- [Dota 2 heroes](${absoluteUrl("/heroes")}): the full hero roster grouped by primary attribute (Strength, Agility, Intelligence, Universal), each linking to a hero page with abilities, talents, base stats and lore.
- [Dota 2 Wrapped](${absoluteUrl("/wrapped")}): enter a Friend ID, Steam profile link or Steam name to get a Wrapped-style story of a player's year: matches, win rate, top heroes, hero pool, best game, play times, top teammate, rank and playstyle. Each recap can be shared as a stat poster.
- [Dota 2 player search](${absoluteUrl("/search")}): find players by Steam name (${absoluteUrl("/search?q=NAME")}) and see the top pro teams with their rosters.
- [Dota 2 ranked leaderboard](${absoluteUrl("/leaderboard")}): Valve's official top ranked players for each region (Americas, Europe, SE Asia, China), with teams and countries, updated hourly.

## Data sources

- Matches, players, heroes and live league games: OpenDota (https://www.opendota.com/)
- News and patch notes: Steam community announcements for Dota 2 (app 570)
- Tournament broadcasts: Twitch
`;

  return body;
}

export async function GET() {
  return new Response(await buildText(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
