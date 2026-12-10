// The News page's combined feed: Steam announcements, plus YouTube uploads from
// Dota channels and Dota articles from outside sites, newest first.
//
// Outside sources are public RSS/Atom feeds, so no API keys are needed. Each one
// is fetched independently: a source that's down is left out, not fatal.

import { createHash } from "node:crypto";
import { cacheLife } from "next/cache";
import { getNews } from "./news";
import { getHeroes, type Hero } from "./opendota";

export type FeedKind = "steam" | "video" | "article";

export type FeedItem = {
  id: string;
  kind: FeedKind;
  /** Who published it, e.g. "Gorgc" or "PCGamesN". */
  source: string;
  title: string;
  date: number; // unix seconds
  /** This site's page for the item: /news/<gid>, /news/video/<id> or /news/article/<id>. */
  href: string;
  /** Where it was first published (Steam, YouTube or the article's site). */
  sourceUrl: string;
  image: string | null;
  excerpt: string;
  isPatch: boolean;
  patchVersion: string | null;
  /** The writer, when the feed names one. */
  author?: string;
  /** YouTube video id, for videos. */
  videoId?: string;
  /**
   * For an article with no usable image: the hero its title (or summary) names,
   * so the cover can show that hero's art instead.
   */
  hero?: { short: string; name: string };
  /** Full description with line breaks, for the video and article pages. Not sent with cards. */
  text?: string;
};

/** A feed item as the card grid needs it: without the long description. */
export function toCard(item: FeedItem): FeedItem {
  const card = { ...item };
  delete card.text;
  return card;
}

/** Stable short id for an article, from its URL. */
function articleId(url: string) {
  return createHash("sha1").update(url).digest("hex").slice(0, 12);
}

/** Look up a video or article by the id in its page's URL. */
export async function findFeedItem(kind: "video" | "article", id: string): Promise<FeedItem | undefined> {
  const feed = await getFeed().catch(() => [] as FeedItem[]);
  return feed.find((n) => n.kind === kind && (kind === "video" ? n.videoId === id : n.id === `rss:${id}`));
}

export const isVideoId = (id: string) => /^[\w-]{6,20}$/.test(id);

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

/** The News page's filter tabs. Shared by the page and /api/news so both filter the same way. */
export const FEED_TABS = [
  { key: "all", label: "All", match: () => true },
  { key: "patches", label: "Patches", match: (n: FeedItem) => n.isPatch },
  { key: "videos", label: "Videos", match: (n: FeedItem) => n.kind === "video" },
  { key: "articles", label: "Articles", match: (n: FeedItem) => n.kind === "article" },
] as const;
export type FeedTab = (typeof FEED_TABS)[number]["key"];

export function feedTab(key: string | string[] | undefined | null) {
  return FEED_TABS.find((t) => t.key === key) ?? FEED_TABS[0];
}

/** Cards per page: the first page is server-rendered, the rest load as the reader scrolls. */
export const FEED_PAGE_SIZE = 12;

export type FeedPage = { items: FeedItem[]; nextOffset: number | null };

/** One page of a tab's items, from the cached feed. */
export async function getFeedPage(tab: FeedTab, offset: number, limit = FEED_PAGE_SIZE): Promise<FeedPage> {
  const all = (await getFeed()).filter(feedTab(tab).match);
  const items = all.slice(offset, offset + limit).map(toCard);
  const next = offset + items.length;
  return { items, nextOffset: next < all.length ? next : null };
}

export async function getFeed(): Promise<FeedItem[]> {
  "use cache";
  // Matches getNews(), so a new Steam post isn't held back by this outer cache.
  cacheLife({ stale: 60, revalidate: 300, expire: 86400 });

  // Started now so it loads alongside the feeds. Without it, articles just keep the plain placeholder.
  const heroesLoad = getHeroes().catch(() => ({}) as Record<number, Hero>);
  const results = await Promise.allSettled([
    getNews().then((news) =>
      news.map<FeedItem>((n) => ({
        id: `steam:${n.id}`,
        kind: "steam",
        source: "Steam",
        title: n.title,
        date: n.date,
        href: `/news/${n.id}`,
        sourceUrl: n.url,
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

  const findHero = heroMatcher(Object.values(await heroesLoad));
  const seen = new Set<string>();
  return results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((item) => !seen.has(item.href) && seen.add(item.href))
    .map((item) => {
      if (item.kind !== "article" || item.image) return item;
      const hero = findHero(item.title) ?? findHero(item.text ?? item.excerpt);
      return hero ? { ...item, hero: { short: hero.short, name: hero.name } } : item;
    })
    .sort((a, b) => b.date - a.date);
}

// ---------- Fetching ----------

export async function fetchXml(url: string): Promise<string> {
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
      if (!videoId || !isVideoId(videoId) || !title || !date) return [];
      const shorts = /\/shorts\//.test(attr(e, "link", "href") ?? "");
      const description = tag(e, "media:description");
      return [
        {
          id: `yt:${videoId}`,
          kind: "video" as const,
          source: channel,
          title,
          date,
          href: `/news/video/${videoId}`,
          sourceUrl: shorts ? `https://www.youtube.com/shorts/${videoId}` : `https://www.youtube.com/watch?v=${videoId}`,
          image: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          excerpt: clip(text(description)),
          videoId,
          text: textLines(description),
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
      const id = articleId(link);
      const description = tag(it, "description");
      return [
        {
          id: `rss:${id}`,
          kind: "article" as const,
          source,
          title,
          date,
          href: `/news/article/${id}`,
          sourceUrl: link,
          image: rssImage(it),
          author: text(tag(it, "dc:creator") || tag(it, "author")) || undefined,
          excerpt: clip(text(description)),
          text: textLines(description),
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

/**
 * Finds the hero named earliest in a piece of text. Names match as whole words and
 * case-sensitively ("Tiny" the hero, not "tiny"); longer names are tried first so a
 * name that contains another ("Shadow Shaman" vs a shorter one) wins at the same spot.
 */
function heroMatcher(heroes: Hero[]) {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [...heroes]
    .sort((a, b) => b.name.length - a.name.length)
    .map((hero) => ({ hero, re: new RegExp(`(?<![\\w-])${escape(hero.name)}(?![\\w-])`) }));
  return (text: string): Hero | undefined => {
    let best: { hero: Hero; at: number } | undefined;
    for (const { hero, re } of patterns) {
      const m = re.exec(text);
      if (m && (!best || m.index < best.at)) best = { hero, at: m.index };
    }
    return best?.hero;
  };
}

function patchInfo(title: string) {
  const m = title.match(/\b(?:patch|update)\s+(\d+\.\d+[a-z]?)\b/i) ?? title.match(/\b(\d+\.\d+[a-z]?)\s+(?:gameplay\s+)?(?:patch|update)\b/i);
  return { isPatch: Boolean(m), patchVersion: m ? m[1] : null };
}

// ---------- Minimal XML reading (feeds are simple and flat) ----------

export function blocks(xml: string, name: string): string[] {
  const re = new RegExp(`<${name}[\\s>][\\s\\S]*?</${name}>`, "g");
  return xml.match(re) ?? [];
}

export function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? m[1] : "";
}

function attr(xml: string, name: string, attribute: string): string | null {
  const el = xml.match(new RegExp(`<${name}\\s[^>]*>`));
  const m = el?.[0].match(new RegExp(`\\s${attribute}="([^"]*)"`));
  return m ? decodeEntities(m[1]) : null;
}

/** Element content as plain text: CDATA unwrapped, tags dropped, entities decoded. */
export function text(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  // Some feeds escape their HTML (&lt;p&gt;), so decode before dropping tags, then again for the text.
  return decodeEntities(decodeEntities(unwrapped).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Like text(), but keeps paragraph and line breaks. */
function textLines(raw: string): string {
  const unwrapped = decodeEntities(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
  return decodeEntities(unwrapped.replace(/<br\s*\/?>|<\/p>/gi, "\n").replace(/<[^>]*>/g, ""))
    .split("\n")
    .map((line) => line.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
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

export function toUnix(s: string): number {
  const t = Date.parse(s.trim());
  return Number.isFinite(t) ? Math.floor(t / 1000) : 0;
}

function safeHttpUrl(s: string): string | null {
  return /^https?:\/\/[^\s"<>]+$/i.test(s.trim()) ? s.trim() : null;
}
