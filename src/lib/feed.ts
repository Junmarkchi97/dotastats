// The News page's combined feed: Steam announcements, plus YouTube uploads from
// Dota channels and Dota articles from outside sites, newest first.
//
// Outside sources are public RSS/Atom feeds, so no API keys are needed. Each one
// is fetched independently: a source that's down is left out, not fatal.

import { cacheLife } from "next/cache";
import { getNews } from "./news";

export type FeedKind = "steam" | "video" | "article";

export type FeedItem = {
  id: string;
  kind: FeedKind;
  /** Who published it, e.g. "Gorgc" or "PCGamesN". */
  source: string;
  title: string;
  date: number; // unix seconds
  /** Internal path for Steam posts, the original URL for everything else. */
  href: string;
  external: boolean;
  image: string | null;
  excerpt: string;
  isPatch: boolean;
  patchVersion: string | null;
};

/** YouTube channels to pull uploads from: [name, channel id]. */
const YOUTUBE_CHANNELS: [string, string][] = [
  ["Dota 2", "UCTQKT5QqO3h7y32G8VzuySQ"],
  ["ESL Dota 2", "UCaYLBJfw6d8XqmNlL204lNg"],
  ["Gorgc", "UCPkaARl89RCckNE_D7tj-aA"],
  ["Purge", "UCZsM8MOy0VC9blj_wBkbo-g"],
];
/** Latest uploads kept per channel, so one busy channel can't bury the rest. */
const VIDEOS_PER_CHANNEL = 4;

/** RSS feeds of Dota articles: [name, feed URL]. */
const ARTICLE_FEEDS: [string, string][] = [
  ["PCGamesN", "https://www.pcgamesn.com/dota-2/feed"],
  ["Dotabuff", "https://www.dotabuff.com/blog.rss"],
];
const ARTICLES_PER_FEED = 8;

export async function getFeed(): Promise<FeedItem[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 1800, expire: 86400 });

  const results = await Promise.allSettled([
    getNews().then((news) =>
      news.map<FeedItem>((n) => ({
        id: `steam:${n.id}`,
        kind: "steam",
        source: "Steam",
        title: n.title,
        date: n.date,
        href: `/news/${n.id}`,
        external: false,
        image: n.image,
        excerpt: n.excerpt,
        isPatch: n.isPatch,
        patchVersion: n.patchVersion,
      })),
    ),
    ...YOUTUBE_CHANNELS.map(([name, id]) => fromYouTube(name, id)),
    ...ARTICLE_FEEDS.map(([name, url]) => fromRss(name, url)),
  ]);

  // Steam is the backbone of the page: if it failed, let the page show its error.
  if (results[0].status === "rejected") throw results[0].reason;

  const seen = new Set<string>();
  return results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((item) => !seen.has(item.href) && seen.add(item.href))
    .sort((a, b) => b.date - a.date);
}

// ---------- Fetching ----------

async function fetchXml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; dotainfo news reader)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.text();
}

async function fromYouTube(channel: string, channelId: string): Promise<FeedItem[]> {
  const xml = await fetchXml(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
  return blocks(xml, "entry")
    .slice(0, VIDEOS_PER_CHANNEL)
    .flatMap((e) => {
      const videoId = tag(e, "yt:videoId");
      const title = text(tag(e, "title"));
      const date = toUnix(tag(e, "published"));
      if (!videoId || !/^[\w-]{6,20}$/.test(videoId) || !title || !date) return [];
      const shorts = /\/shorts\//.test(attr(e, "link", "href") ?? "");
      return [
        {
          id: `yt:${videoId}`,
          kind: "video" as const,
          source: channel,
          title,
          date,
          href: shorts ? `https://www.youtube.com/shorts/${videoId}` : `https://www.youtube.com/watch?v=${videoId}`,
          external: true,
          image: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          excerpt: clip(text(tag(e, "media:description"))),
          ...patchInfo(title),
        },
      ];
    });
}

async function fromRss(source: string, url: string): Promise<FeedItem[]> {
  const xml = await fetchXml(url);
  return blocks(xml, "item")
    .slice(0, ARTICLES_PER_FEED)
    .flatMap((it) => {
      const link = safeHttpUrl(text(tag(it, "link")));
      const title = text(tag(it, "title"));
      const date = toUnix(tag(it, "pubDate"));
      if (!link || !title || !date) return [];
      return [
        {
          id: `rss:${link}`,
          kind: "article" as const,
          source,
          title,
          date,
          href: link,
          external: true,
          image: rssImage(it),
          excerpt: clip(text(tag(it, "description"))),
          ...patchInfo(title),
        },
      ];
    });
}

/** Only images next/image is configured to fetch (see next.config.ts). */
function rssImage(item: string): string | null {
  const url = safeHttpUrl(attr(item, "enclosure", "url") ?? attr(item, "media:content", "url") ?? "");
  return url && /^https:\/\/www\.pcgamesn\.com\/wp-content\//.test(url) ? url : null;
}

function patchInfo(title: string) {
  const m = title.match(/\b(?:patch|update)\s+(\d+\.\d+[a-z]?)\b/i) ?? title.match(/\b(\d+\.\d+[a-z]?)\s+(?:gameplay\s+)?(?:patch|update)\b/i);
  return { isPatch: Boolean(m), patchVersion: m ? m[1] : null };
}

// ---------- Minimal XML reading (feeds are simple and flat) ----------

function blocks(xml: string, name: string): string[] {
  const re = new RegExp(`<${name}[\\s>][\\s\\S]*?</${name}>`, "g");
  return xml.match(re) ?? [];
}

function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? m[1] : "";
}

function attr(xml: string, name: string, attribute: string): string | null {
  const el = xml.match(new RegExp(`<${name}\\s[^>]*>`));
  const m = el?.[0].match(new RegExp(`\\s${attribute}="([^"]*)"`));
  return m ? decodeEntities(m[1]) : null;
}

/** Element content as plain text: CDATA unwrapped, tags dropped, entities decoded. */
function text(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  // Some feeds escape their HTML (&lt;p&gt;), so decode before dropping tags, then again for the text.
  return decodeEntities(decodeEntities(unwrapped).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return named[e.toLowerCase()] ?? m;
  });
}

function clip(s: string, max = 220) {
  return s.length > max ? s.slice(0, max).replace(/\s\S*$/, "") + "…" : s;
}

function toUnix(s: string): number {
  const t = Date.parse(s.trim());
  return Number.isFinite(t) ? Math.floor(t / 1000) : 0;
}

function safeHttpUrl(s: string): string | null {
  return /^https?:\/\/[^\s"<>]+$/i.test(s.trim()) ? s.trim() : null;
}
