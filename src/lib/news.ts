import { cacheLife } from "next/cache";

const CLAN_IMAGES = "https://clan.akamai.steamstatic.com/images";

export type NewsItem = {
  id: string;
  title: string;
  author: string;
  date: number; // unix seconds
  url: string;
  image: string | null;
  excerpt: string;
  html: string;
  isPatch: boolean;
  patchVersion: string | null;
};

type RawNews = {
  gid: string;
  title: string;
  url: string;
  author: string;
  contents: string;
  date: number;
};

function resolveSteamUrl(src: string) {
  return src.replace(/\{STEAM_CLAN(?:_LOC)?_IMAGE\}/g, CLAN_IMAGES).trim();
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(raw: string): string | null {
  const url = resolveSteamUrl(raw.replace(/&quot;/g, "").replace(/^["']|["']$/g, ""));
  return /^https?:\/\//i.test(url) ? url : null;
}

/**
 * Steam announcements are written in Steam's BBCode dialect. Everything is
 * HTML-escaped first, so the only markup in the output is what we add here.
 */
export function bbcodeToHtml(bbcode: string): string {
  let s = escapeHtml(bbcode.replace(/\r\n/g, "\n"));

  s = s.replace(/\[img\]([\s\S]*?)\[\/img\]/gi, (_, src: string) => {
    const url = safeUrl(src);
    return url ? `<img src="${url}" alt="" loading="lazy" />` : "";
  });
  s = s.replace(/\[previewyoutube=([\w-]+)[^\]]*\]\[\/previewyoutube\]/gi, (_, id: string) =>
    `<a class="yt" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noreferrer">▶ Watch on YouTube</a>`,
  );
  s = s.replace(/\[url=([^\]]*?)\]([\s\S]*?)\[\/url\]/gi, (_, href: string, text: string) => {
    const url = safeUrl(href);
    return url ? `<a href="${url}" target="_blank" rel="noreferrer">${text}</a>` : text;
  });
  s = s.replace(/\[url\]([\s\S]*?)\[\/url\]/gi, (_, href: string) => {
    const url = safeUrl(href);
    return url ? `<a href="${url}" target="_blank" rel="noreferrer">${url}</a>` : href;
  });

  const simple: [RegExp, string][] = [
    [/\[h1\]/gi, "<h2>"],
    [/\[\/h1\]/gi, "</h2>"],
    [/\[h2\]/gi, "<h3>"],
    [/\[\/h2\]/gi, "</h3>"],
    [/\[h3\]/gi, "<h4>"],
    [/\[\/h3\]/gi, "</h4>"],
    [/\[b\]/gi, "<strong>"],
    [/\[\/b\]/gi, "</strong>"],
    [/\[i\]/gi, "<em>"],
    [/\[\/i\]/gi, "</em>"],
    [/\[u\]/gi, "<u>"],
    [/\[\/u\]/gi, "</u>"],
    [/\[strike\]/gi, "<s>"],
    [/\[\/strike\]/gi, "</s>"],
    [/\[list\]/gi, "<ul>"],
    [/\[\/list\]/gi, "</ul>"],
    [/\[olist\]/gi, "<ol>"],
    [/\[\/olist\]/gi, "</ol>"],
    [/\[\*\]/g, "<li>"],
    [/\[quote(=[^\]]*)?\]/gi, "<blockquote>"],
    [/\[\/quote\]/gi, "</blockquote>"],
    [/\[hr\]\[\/hr\]|\[hr\]/gi, "<hr />"],
    [/\[\/?(p|table|tr|td|th|noparse|spoiler|code|carousel|video)[^\]]*\]/gi, ""],
  ];
  for (const [re, rep] of simple) s = s.replace(re, rep);

  // Paragraphs: blank lines split blocks, single newlines become <br>.
  return s
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) =>
      /^<(h\d|ul|ol|blockquote|img|hr)/.test(block)
        ? block.replace(/\n/g, "")
        : `<p>${block.replace(/\n/g, "<br />")}</p>`,
    )
    .join("\n");
}

function firstImage(bbcode: string): string | null {
  const m = bbcode.match(/\[img\](.*?)\[\/img\]/i);
  return m ? safeUrl(m[1]) : null;
}

function plainText(bbcode: string, max = 220) {
  const text = bbcode
    .replace(/\[img\].*?\[\/img\]/gi, "")
    .replace(/\[previewyoutube[^\]]*\].*?\[\/previewyoutube\]/gi, "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max).replace(/\s\S*$/, "") + "…" : text;
}

export async function getNews(): Promise<NewsItem[]> {
  "use cache";
  // Refresh every 5 minutes so new Steam posts show up quickly. If Steam is down,
  // keep serving the last good copy for up to a day.
  cacheLife({ stale: 60, revalidate: 300, expire: 86400 });
  const items = await fromEvents().catch(() => fromNewsApi());
  return items.sort((a, b) => b.date - a.date);
}

type RawEvent = {
  event_name: string;
  jsondata?: string;
  announcement_body?: {
    gid: string;
    clanid: string;
    headline: string;
    posttime: number;
    body: string;
  };
};

const NEWS_COUNT = 30;

function toItem(n: { gid: string; title: string; author: string; date: number; contents: string; cover: string | null }): NewsItem {
  const patch =
    n.title.match(/(\d+\.\d+[a-z]?)\s+(?:Gameplay\s+)?(?:Patch|Update)/i) ?? n.title.match(/Patch\s+(\d+\.\d+[a-z]?)/i);
  return {
    id: n.gid,
    title: n.title,
    author: n.author,
    date: n.date,
    url: `https://store.steampowered.com/news/app/570/view/${n.gid}`,
    image: n.cover ?? firstImage(n.contents),
    excerpt: plainText(n.contents),
    html: bbcodeToHtml(n.contents),
    isPatch: Boolean(patch) || /patch/i.test(n.title),
    patchVersion: patch ? patch[1] : null,
  };
}

/** The cover art Valve sets for each post, as shown on Steam's news hub (800×450). */
function capsuleImage(e: RawEvent): string | null {
  const clan = e.announcement_body?.clanid;
  if (!clan || !e.jsondata) return null;
  try {
    const j = JSON.parse(e.jsondata) as { localized_capsule_image?: (string | null)[] };
    const file = j.localized_capsule_image?.find(Boolean);
    return file && /^[\w.-]+$/.test(file) && /^\d+$/.test(clan) ? `${CLAN_IMAGES}/${clan}/${file}` : null;
  } catch {
    return null;
  }
}

/** Steam's event feed: the same announcements as the news API, plus their cover art. */
async function fromEvents(): Promise<NewsItem[]> {
  const res = await fetch(
    `https://store.steampowered.com/events/ajaxgetadjacentpartnerevents/?appid=570&count_before=0&count_after=${NEWS_COUNT}&lang_list=0`,
  );
  if (!res.ok) throw new Error(`Steam events returned ${res.status}`);
  const data = (await res.json()) as { events?: RawEvent[] };
  const items = (data.events ?? []).flatMap((e) => {
    const b = e.announcement_body;
    if (!b) return [];
    return [
      toItem({
        gid: b.gid,
        title: b.headline || e.event_name,
        author: "",
        date: b.posttime,
        contents: b.body,
        cover: capsuleImage(e),
      }),
    ];
  });
  if (items.length === 0) throw new Error("Steam events returned no posts");
  return items;
}

/** Fallback: the documented Web API. It has no cover art, so images come from the post body. */
async function fromNewsApi(): Promise<NewsItem[]> {
  const res = await fetch(
    `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=570&count=${NEWS_COUNT}&maxlength=0&feeds=steam_community_announcements`,
  );
  if (!res.ok) throw new Error(`Steam news returned ${res.status}`);
  const data = (await res.json()) as { appnews?: { newsitems?: RawNews[] } };
  return (data.appnews?.newsitems ?? []).map((n) =>
    toItem({ gid: n.gid, title: n.title, author: n.author, date: n.date, contents: n.contents, cover: null }),
  );
}

export function formatNewsDate(unix: number) {
  return new Date(unix * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
