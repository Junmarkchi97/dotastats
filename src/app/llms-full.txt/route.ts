import { cacheLife } from "next/cache";
import { ATTR_LABEL } from "@/lib/dota";
import { formatNewsDate, getNews } from "@/lib/news";
import { getHeroes, type Hero } from "@/lib/opendota";
import { SITE_NAME, absoluteUrl } from "@/lib/site";

const ORDER: Hero["attr"][] = ["str", "agi", "int", "all"];

/** /llms-full.txt: the llms.txt overview plus every hero page and recent news article. */
async function buildText() {
  "use cache";
  cacheLife("hours");

  const [news, heroMap] = await Promise.all([getNews().catch(() => []), getHeroes().catch(() => ({}))]);
  const heroes = Object.values(heroMap).sort((a, b) => a.name.localeCompare(b.name));

  const heroSections = ORDER.map((attr) => {
    const list = heroes.filter((h) => h.attr === attr);
    if (!list.length) return "";
    return `### ${ATTR_LABEL[attr]} heroes\n\n${list
      .map((h) => `- [${h.name}](${absoluteUrl(`/heroes/${h.short}`)}): ${h.attackType}; ${h.roles.join(", ")}`)
      .join("\n")}\n`;
  })
    .filter(Boolean)
    .join("\n");

  const newsList = news
    .slice(0, 30)
    .map(
      (n) =>
        `- [${n.title}](${absoluteUrl(`/news/${n.id}`)}) (${formatNewsDate(n.date)}${n.isPatch ? ", patch notes" : ""})${n.excerpt ? `: ${n.excerpt}` : ""}`,
    )
    .join("\n");

  const body = `# ${SITE_NAME}: full site guide

> ${SITE_NAME} (${absoluteUrl("/")}) is a free, independent Dota 2 fan site with official Dota 2 news and patch notes, live Dota 2 tournament broadcasts and league scores, a guide to every Dota 2 hero, Dota 2 player search, and a Wrapped-style recap of a player's year in Dota. Match and player data come from OpenDota. Not affiliated with or endorsed by Valve.

## Pages

- [Home](${absoluteUrl("/")}): featured announcement, latest patch, hero of the day, news tiles, player counts.
- [News and patch notes](${absoluteUrl("/news")}): official Steam announcements rendered in-site.
- [Live tournaments](${absoluteUrl("/live")}): tournament broadcasts on air now and live league scores, refreshed every minute.
- [Heroes](${absoluteUrl("/heroes")}): all ${heroes.length || ""} Dota 2 heroes grouped by primary attribute.
- [Wrapped](${absoluteUrl("/wrapped")}): a player's year in Dota: matches, win rate, top heroes, best game, play times, top teammate, rank and playstyle. Built from public match history (the player must have "Expose Public Match Data" enabled in Dota 2).
- [Player search](${absoluteUrl("/search")}): search players by Steam name with ?q=, e.g. ${absoluteUrl("/search?q=miracle")}; also lists top pro teams.
- [Ranked leaderboard](${absoluteUrl("/leaderboard")}): Valve's official ranked leaderboard, updated hourly. Pick a region with ?region=americas|europe|se_asia|china, filter names with ?q= and page with ?page=.

## Recent Dota 2 news and patch notes

${newsList || "No news available right now."}

## Dota 2 hero pages

${heroSections || "Hero list unavailable right now."}
`;

  return body;
}

export async function GET() {
  return new Response(await buildText(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
