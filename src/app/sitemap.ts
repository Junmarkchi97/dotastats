import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { getNews } from "@/lib/news";
import { getHeroes, getTopTeams } from "@/lib/opendota";
import { absoluteUrl } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Cached so the sitemap is prerendered; refreshed hourly as news is published.
  "use cache";
  cacheLife("hours");

  const [news, heroes, teams] = await Promise.all([
    getNews().catch(() => []),
    getHeroes().catch(() => ({})),
    // Same limit as the Search page's team list, so both share one cached result.
    getTopTeams(48).catch(() => []),
  ]);
  const latestNews = news[0] ? new Date(news[0].date * 1000) : undefined;

  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: latestNews, changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/news"), lastModified: latestNews, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/live"), changeFrequency: "hourly", priority: 0.8 },
    { url: absoluteUrl("/heroes"), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/wrapped"), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/search"), changeFrequency: "weekly", priority: 0.6 },
    { url: absoluteUrl("/leaderboard"), changeFrequency: "hourly", priority: 0.7 },
  ];

  const heroPages: MetadataRoute.Sitemap = Object.values(heroes)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((h) => ({
      url: absoluteUrl(`/heroes/${h.short}`),
      changeFrequency: "weekly",
      priority: 0.7,
    }));

  // News ids are Steam announcement ids, so each article URL is stable.
  const newsPages: MetadataRoute.Sitemap = news.map((n) => ({
    url: absoluteUrl(`/news/${n.id}`),
    lastModified: new Date(n.date * 1000),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  // Active pro teams, highest rated first: the ones people search for by name.
  const teamPages: MetadataRoute.Sitemap = teams.map((t) => ({
    url: absoluteUrl(`/teams/${t.id}`),
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  // Player Wrapped pages (/wrapped/<id>) are left out: there is one per player and
  // the stats are drawn client-side, so they aren't useful landing pages.
  return [...staticPages, ...heroPages, ...teamPages, ...newsPages];
}
