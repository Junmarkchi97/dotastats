import { cacheLife } from "next/cache";
import { blocks, fetchXml, tag, text, toUnix } from "./feed";
import { hasPhrase, norm } from "./live";
import { od } from "./opendota";

/**
 * Finds a YouTube video of a pro match: first in the recent uploads of the big
 * tournament channels (public RSS, no key), then with one YouTube Data API search
 * (needs YOUTUBE_API_KEY, ~100 searches a day on the free quota). Results are
 * cached per match, so each match costs at most one search.
 */

export type YouTubeVod = {
  videoId: string;
  title: string;
  channel: string;
  /** Seconds into the video where this game starts (from chapters), else 0 */
  start: number;
};

export type VodQuery = {
  matchId: number;
  /** Unix seconds */
  start: number;
  duration: number;
  radiant: { name: string | null; id: number | null };
  dire: { name: string | null; id: number | null };
  league: string | null;
};

/** Tournament broadcasters' YouTube channels (ids checked against their @handles). */
const TOURNAMENT_CHANNELS: [string, string][] = [
  ["ESL Dota 2", "UCaYLBJfw6d8XqmNlL204lNg"],
  ["PGL DOTA2", "UC7VWLs_Ivccq22rM2_xo0Rg"],
  ["BLAST SLAM Dota 2", "UCAvIC2XmBLLXFPdveirTrmw"],
  ["Dota 2", "UCTQKT5QqO3h7y32G8VzuySQ"],
];

type Candidate = { videoId: string; title: string; channel: string; published: number; description: string };

async function channelUploads(channel: string, id: string): Promise<Candidate[]> {
  "use cache";
  cacheLife("hours");
  const xml = await fetchXml(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
  return blocks(xml, "entry").flatMap((e) => {
    const videoId = tag(e, "yt:videoId");
    const title = text(tag(e, "title"));
    const published = toUnix(tag(e, "published"));
    if (!videoId || !title || !published || /\/shorts\//.test(e)) return [];
    return [{ videoId, title, channel, published, description: tag(e, "media:description") }];
  });
}

type RawSearch = {
  items?: {
    id?: { videoId?: string };
    snippet?: { title?: string; channelTitle?: string; publishedAt?: string; description?: string };
  }[];
};

async function apiSearch(key: string, q: string, after: number): Promise<Candidate[]> {
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("maxResults", "10");
  url.searchParams.set("q", q);
  url.searchParams.set("publishedAfter", new Date(after * 1000).toISOString());
  url.searchParams.set("key", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`YouTube search returned ${res.status}`);
  const data = (await res.json()) as RawSearch;
  return (data.items ?? []).flatMap((it) => {
    const videoId = it.id?.videoId;
    const s = it.snippet;
    if (!videoId || !s?.title) return [];
    return [
      {
        videoId,
        title: decode(s.title),
        channel: s.channelTitle ?? "YouTube",
        published: Math.floor(Date.parse(s.publishedAt ?? "") / 1000) || 0,
        description: s.description ?? "",
      },
    ];
  });
}

/**
 * Full description (search snippets cut it short; chapters need all of it) and, for a
 * past live stream, when it actually went on air. 1 quota unit.
 */
async function videoDetails(
  key: string,
  videoId: string,
): Promise<{ description: string; liveStart: number | null; length: number | null }> {
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "snippet,liveStreamingDetails,contentDetails");
  url.searchParams.set("id", videoId);
  url.searchParams.set("key", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return { description: "", liveStart: null, length: null };
  const data = (await res.json()) as {
    items?: {
      snippet?: { description?: string };
      liveStreamingDetails?: { actualStartTime?: string };
      contentDetails?: { duration?: string };
    }[];
  };
  const item = data.items?.[0];
  const live = Date.parse(item?.liveStreamingDetails?.actualStartTime ?? "");
  // ISO 8601 duration, e.g. "PT8H3M48S".
  const d = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(item?.contentDetails?.duration ?? "");
  return {
    description: item?.snippet?.description ?? "",
    liveStart: Number.isFinite(live) ? Math.floor(live / 1000) : null,
    length: d ? Number(d[1] ?? 0) * 3600 + Number(d[2] ?? 0) * 60 + Number(d[3] ?? 0) : null,
  };
}

function decode(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/**
 * Which game of the series this was (1-based): earlier games between the same two
 * teams in the same league within the few hours before it. Null if unknown.
 */
async function gameNumber(q: VodQuery): Promise<number | null> {
  const teamId = q.radiant.id ?? q.dire.id;
  const opponentId = q.radiant.id ? q.dire.id : q.radiant.id;
  if (!teamId || !opponentId) return null;
  try {
    const games = await od<{ match_id: number; start_time: number; opposing_team_id: number; league_name?: string }[]>(
      `/teams/${teamId}/matches`,
    );
    const series = games.filter(
      (g) =>
        g.opposing_team_id === opponentId &&
        g.start_time <= q.start &&
        q.start - g.start_time < 8 * 3600 &&
        (!q.league || norm(g.league_name ?? "") === norm(q.league)),
    );
    return series.some((g) => g.match_id === q.matchId) ? series.length : null;
  } catch {
    return null;
  }
}

/** "Game 2", "G2", "Map 2" in a title; null if it doesn't name one. */
function titleGame(title: string): number | null {
  const m = /\b(?:game|map|g)\s*#?\s*([1-5])\b/i.exec(title);
  return m ? Number(m[1]) : null;
}

/** "1:23:45 Game 2" style chapter for this game in a description; seconds or null. */
function chapterStart(description: string, game: number): number | null {
  for (const line of description.split(/\r?\n/)) {
    const m = /(?:^|\s)((?:\d{1,2}:)?\d{1,2}:\d{2})\b/.exec(line);
    if (!m || titleGame(line) !== game) continue;
    const parts = m[1].split(":").map(Number);
    return parts.reduce((s, p) => s * 60 + p, 0);
  }
  return null;
}

function pick(cands: Candidate[], q: VodQuery, game: number | null): Candidate | null {
  const radiant = q.radiant.name;
  const dire = q.dire.name;
  let best: { c: Candidate; score: number } | null = null;
  for (const c of cands) {
    // Uploaded within two weeks after the game, or a live stream that went on air up to
    // 12h before it (a live VOD is dated by when the broadcast started).
    if (c.published < q.start - 12 * 3600 || c.published > q.start + 14 * 86_400) continue;
    const t = norm(c.title);
    const teams = [radiant, dire].filter((n): n is string => !!n && hasPhrase(t, n)).length;
    const league = q.league ? hasPhrase(t, q.league) : false;
    // Both teams named, or one team and the league: anything less is too loose.
    if (!(teams === 2 || (teams === 1 && league))) continue;
    // A video of one specific game must be this game.
    const g = titleGame(c.title);
    if (g != null && game != null && g !== game) continue;
    if (/#shorts|\bshorts?\b/i.test(c.title)) continue;
    // Prefer uploads made after the game (cut videos) over long live-stream VODs.
    const score = teams * 2 + (league ? 1 : 0) + (g != null && g === game ? 2 : 0) + (c.published >= q.start ? 1 : 0);
    if (!best || score > best.score) best = { c, score };
  }
  return best?.c ?? null;
}

/**
 * The API search for a series: same query for every game of it whichever side each team
 * played (names sorted) and a window rounded to 6h, so the match list and every game's
 * page share one cached search. Throws when there's no key, quota is spent or YouTube fails.
 */
function seriesSearch(q: VodQuery): Promise<Candidate[]> {
  const names = [q.radiant.name, q.dire.name].filter((n): n is string => !!n).sort();
  const query = [names.join(" vs "), q.league, "dota 2"].filter(Boolean).join(" ");
  const block = 6 * 3600;
  return cachedSearch(query, Math.floor((q.start - 12 * 3600) / block) * block);
}

async function cachedSearch(query: string, after: number): Promise<Candidate[]> {
  "use cache";
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("YOUTUBE_API_KEY not set");
  const results = await apiSearch(key, query, after);
  // Uploads keep coming for a day or two after a series; later on, look rarely.
  const old = Date.now() / 1000 - after > 3 * 86_400;
  if (old) cacheLife("days");
  else cacheLife({ stale: 1800, revalidate: 4 * 3600, expire: 86_400 });
  return results;
}

/**
 * For match lists: is there a video of this game? Tournament channels' uploads (free
 * RSS), then the series' shared search, the same one the match page runs. The game
 * number isn't known here, so a whole-series video counts for every game of it.
 */
export async function hasMatchVideo(q: VodQuery): Promise<boolean> {
  if (!q.radiant.name && !q.dire.name) return false;
  const feeds = await Promise.all(
    TOURNAMENT_CHANNELS.map(([name, id]) => channelUploads(name, id).catch(() => [] as Candidate[])),
  );
  if (pick(feeds.flat(), q, null)) return true;
  const series = await seriesSearch(q).catch(() => [] as Candidate[]);
  return pick(series, q, null) != null;
}

/** The match's YouTube video, or null. Cached per match: long when found, short when not. */
export async function findYouTubeVod(q: VodQuery): Promise<YouTubeVod | null> {
  "use cache";
  if (!q.radiant.name && !q.dire.name) {
    cacheLife("days");
    return null;
  }

  const game = await gameNumber(q);

  const feeds = await Promise.all(
    TOURNAMENT_CHANNELS.map(([name, id]) => channelUploads(name, id).catch(() => [] as Candidate[])),
  );
  let found = pick(feeds.flat(), q, game);

  const key = process.env.YOUTUBE_API_KEY;
  let liveStart: number | null = null;
  let length: number | null = null;
  if (!found && key) {
    try {
      found = pick(await seriesSearch(q), q, game);
      if (found) {
        const details = await videoDetails(key, found.videoId).catch(() => null);
        if (details) {
          found = { ...found, description: details.description || found.description };
          liveStart = details.liveStart;
          length = details.length;
        }
      }
    } catch {
      // Quota spent or YouTube down: try again in a while rather than caching a miss for long.
      cacheLife("hours");
      return null;
    }
  }

  if (!found) {
    // Videos often go up hours or days after the game: look again later.
    cacheLife("hours");
    return null;
  }

  // Where this game starts in the video: its chapter in a whole-series video, else for a
  // live-stream VOD the time since the stream went on air (streams run a minute or two
  // behind the game), else the beginning.
  const chapter =
    game != null && titleGame(found.title) == null ? chapterStart(found.description, game) : null;
  const aired = liveStart ?? (found.published < q.start ? found.published : null);
  const start = chapter ?? (aired != null ? Math.max(0, q.start - aired + 60) : 0);
  // A stream that had ended before this game started doesn't show it.
  if (length != null && start > length) {
    cacheLife("hours");
    return null;
  }
  cacheLife("weeks");
  return { videoId: found.videoId, title: found.title, channel: found.channel, start };
}

// ---------- Live broadcasts ----------

export type LiveYouTube = { videoId: string; title: string; channel: string };

/** "EPL Masters 2026" → "EPL Masters": broadcast titles rarely carry the year. */
function leagueCore(league: string) {
  return league.replace(/\b(19|20)\d{2}\b/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Dota broadcasts live on YouTube right now for one search. 100 quota units, so it's
 * keyed by league (every game of a league shares it) and kept for 15 minutes:
 * broadcasts run for hours, and a stale hit still plays.
 */
async function liveSearch(query: string): Promise<Candidate[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 1800 });
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("YOUTUBE_API_KEY not set");
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("eventType", "live");
  url.searchParams.set("maxResults", "10");
  url.searchParams.set("q", query);
  url.searchParams.set("key", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`YouTube search returned ${res.status}`);
  const data = (await res.json()) as RawSearch;
  return (data.items ?? []).flatMap((it) => {
    const videoId = it.id?.videoId;
    const s = it.snippet;
    if (!videoId || !s?.title) return [];
    return [{ videoId, title: decode(s.title), channel: s.channelTitle ?? "YouTube", published: 0, description: "" }];
  });
}

/**
 * A YouTube broadcast showing this live league game: a live stream naming one of the
 * teams, else one naming the league. Null without an API key, when the quota is spent
 * or when nobody is streaming it on YouTube.
 */
export async function findLiveYouTube(game: {
  league: string;
  radiant: string | null;
  dire: string | null;
}): Promise<LiveYouTube | null> {
  const league = leagueCore(game.league);
  if (!league || /^league match$/i.test(league)) return null;
  const results = await liveSearch(`${league} dota 2`).catch(() => [] as Candidate[]);
  const dota = results.filter((c) => /dota|\bdota2\b/i.test(c.title + " " + c.channel) || hasPhrase(norm(c.title), league));
  const teams = [game.radiant, game.dire].filter((n): n is string => !!n);
  const found =
    dota.find((c) => teams.some((t) => hasPhrase(norm(c.title), t))) ??
    dota.find((c) => hasPhrase(norm(c.title), league)) ??
    null;
  return found ? { videoId: found.videoId, title: found.title, channel: found.channel } : null;
}
