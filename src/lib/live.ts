import { cacheLife } from "next/cache";
import { withKey } from "./opendota";

// ---------- Live league matches (OpenDota, no key needed) ----------

export type LiveTeam = { name: string; score: number };

export type LiveMatch = {
  matchId: string;
  /** Game server's Steam ID: the key for Valve's realtime stats (live view) */
  serverId: string | null;
  leagueId: number;
  leagueName: string;
  radiant: LiveTeam;
  dire: LiveTeam;
  /** Seconds since the horn; negative during the draft */
  gameTime: number;
  /** Gold lead from Radiant's point of view */
  radiantLead: number;
  spectators: number;
};

type RawLiveGame = {
  match_id: string;
  server_steam_id?: string;
  league_id: number;
  game_time: number;
  spectators: number;
  radiant_lead: number;
  radiant_score: number;
  dire_score: number;
  team_name_radiant?: string;
  team_name_dire?: string;
  deactivate_time: number;
};

async function leagueName(id: number): Promise<string> {
  "use cache";
  cacheLife("days");
  try {
    const res = await fetch(withKey(`https://api.opendota.com/api/leagues/${id}`));
    if (!res.ok) return "League match";
    const data = (await res.json()) as { name?: string } | null;
    return data?.name || "League match";
  } catch {
    return "League match";
  }
}

/** Games being played in a ticketed league (tournaments, qualifiers, leagues). */
export async function getLiveMatches(): Promise<LiveMatch[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const res = await fetch(withKey("https://api.opendota.com/api/live"));
  if (!res.ok) throw new Error(`OpenDota returned ${res.status}`);
  const games = (await res.json()) as RawLiveGame[];

  const league = games.filter((g) => g.league_id > 0 && !g.deactivate_time);
  const names = new Map<number, string>();
  await Promise.all(
    [...new Set(league.map((g) => g.league_id))].map(async (id) => names.set(id, await leagueName(id))),
  );

  return league
    .map((g) => ({
      matchId: g.match_id,
      serverId: g.server_steam_id && /^\d{15,20}$/.test(g.server_steam_id) ? g.server_steam_id : null,
      leagueId: g.league_id,
      leagueName: names.get(g.league_id) ?? "League match",
      radiant: { name: g.team_name_radiant || "Radiant", score: g.radiant_score },
      dire: { name: g.team_name_dire || "Dire", score: g.dire_score },
      gameTime: g.game_time,
      radiantLead: g.radiant_lead,
      spectators: g.spectators,
    }))
    .sort((a, b) => b.spectators - a.spectators);
}

// ---------- Recently finished pro matches (OpenDota /proMatches) ----------

export type ProMatch = {
  matchId: number;
  leagueName: string;
  /** Unix seconds */
  startTime: number;
  /** Seconds */
  duration: number;
  radiant: LiveTeam;
  dire: LiveTeam;
  radiantWin: boolean;
};

type RawProMatch = {
  match_id: number;
  duration: number;
  start_time: number;
  radiant_name: string | null;
  dire_name: string | null;
  league_name: string | null;
  radiant_score: number;
  dire_score: number;
  radiant_win: boolean | null;
};

/** The latest ~100 finished matches from ticketed pro and semi-pro leagues, newest first. */
export async function getRecentProMatches(): Promise<{ fetchedAt: number; matches: ProMatch[] }> {
  "use cache";
  cacheLife("minutes");
  const res = await fetch(withKey("https://api.opendota.com/api/proMatches"));
  if (!res.ok) throw new Error(`OpenDota returned ${res.status}`);
  const raw = (await res.json()) as RawProMatch[];
  // Read the clock here, inside the cache, so "N min ago" is relative to this fetch.
  const fetchedAt = Math.floor(Date.now() / 1000);
  const matches = raw
    .filter((m) => m.radiant_win !== null)
    .map((m) => ({
      matchId: m.match_id,
      leagueName: m.league_name?.trim() || "League match",
      startTime: m.start_time,
      duration: m.duration,
      radiant: { name: m.radiant_name?.trim() || "Radiant", score: m.radiant_score },
      dire: { name: m.dire_name?.trim() || "Dire", score: m.dire_score },
      radiantWin: !!m.radiant_win,
    }))
    .sort((a, b) => b.startTime - a.startTime);
  return { fetchedAt, matches };
}

// ---------- Event broadcasts (Twitch Helix, needs an app key) ----------

export type LiveStream = {
  login: string;
  channel: string;
  title: string;
  viewers: number;
  language: string;
  startedAt: string;
  thumbnail: string;
  /** Live league match this broadcast appears to be showing */
  match: LiveMatch | null;
};

export type StreamsResult =
  | { status: "ok"; streams: LiveStream[] }
  | { status: "unconfigured" }
  | { status: "error"; message: string };

const DOTA_GAME_ID = "29595";

/** Official tournament and organizer channels. Add more here as events come and go. */
const EVENT_CHANNELS = new Set([
  "dota2ti",
  "dota2ti_ru",
  "pgl_dota2",
  "pgl_dota2en2",
  "esl_dota2",
  "esl_dota2ember",
  "blastdota",
  "dreamleague",
  "beyondthesummit",
]);

/** Words that show up in tournament broadcast titles but rarely in pub streams. */
const EVENT_WORDS =
  /\b(major|minor|league|cup|championship|qualifiers?|playoffs?|group stage|grand finals?|upper bracket|lower bracket|tournament|invitational|the international|masters|slam|dreamleague|pgl|esl|blast|fissure|betboom|riyadh|ewc|weplay|epl|dpc|bo[1235])\b/i;

const EVENT_TAGS = /^(tournament|esports|competitive|e-sports)$/i;

type RawStream = {
  user_login: string;
  user_name: string;
  title: string;
  viewer_count: number;
  language: string;
  started_at: string;
  thumbnail_url: string;
  tags?: string[] | null;
};

async function twitchToken(id: string, secret: string): Promise<string> {
  "use cache";
  // App tokens last about 60 days; refresh well before that.
  cacheLife("days");
  const res = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: "client_credentials" }),
  });
  if (!res.ok) throw new Error(`Twitch login failed (${res.status}).`);
  return ((await res.json()) as { access_token: string }).access_token;
}

async function fetchDotaStreams(id: string, token: string): Promise<RawStream[]> {
  const out: RawStream[] = [];
  let cursor: string | undefined;
  // Event broadcasts are almost always among the most watched; 3 pages covers the top 300.
  for (let page = 0; page < 3; page++) {
    const url = new URL("https://api.twitch.tv/helix/streams");
    url.searchParams.set("game_id", DOTA_GAME_ID);
    url.searchParams.set("type", "live");
    url.searchParams.set("first", "100");
    if (cursor) url.searchParams.set("after", cursor);
    const res = await fetch(url, { headers: { "Client-Id": id, Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Twitch returned ${res.status}`);
    const data = (await res.json()) as { data: RawStream[]; pagination?: { cursor?: string } };
    out.push(...data.data);
    cursor = data.pagination?.cursor;
    if (!cursor || data.data.length < 100) break;
  }
  return out;
}

export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function hasPhrase(title: string, phrase: string) {
  const p = norm(phrase);
  return p.length >= 3 && ` ${title} `.includes(` ${p} `);
}

/** A stream is matched to a live game when its title names both teams, or the league. */
function findMatch(title: string, matches: LiveMatch[]): LiveMatch | null {
  const t = norm(title);
  return (
    matches.find((m) => hasPhrase(t, m.radiant.name) && hasPhrase(t, m.dire.name)) ??
    matches.find((m) => hasPhrase(t, m.leagueName)) ??
    null
  );
}

export async function getEventStreams(matches: LiveMatch[]): Promise<StreamsResult> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const id = process.env.TWITCH_CLIENT_ID;
  const secret = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !secret) return { status: "unconfigured" };

  try {
    const token = await twitchToken(id, secret);
    const raw = await fetchDotaStreams(id, token);
    // Thumbnails are refreshed by Twitch at the same URL; bust browser caches per fetch.
    const bust = Math.floor(Date.now() / 60_000);

    const streams = raw
      .map((s): LiveStream => {
        const match = findMatch(s.title, matches);
        return {
          login: s.user_login,
          channel: s.user_name,
          title: s.title,
          viewers: s.viewer_count,
          language: s.language,
          startedAt: s.started_at,
          thumbnail: s.thumbnail_url.replace("{width}", "640").replace("{height}", "360") + `?t=${bust}`,
          match,
        };
      })
      .filter((s, i) => {
        const tags = raw[i].tags ?? [];
        return (
          s.match !== null ||
          EVENT_CHANNELS.has(s.login.toLowerCase()) ||
          EVENT_WORDS.test(s.title) ||
          tags.some((tag) => EVENT_TAGS.test(tag))
        );
      })
      .sort((a, b) => b.viewers - a.viewers);

    return { status: "ok", streams };
  } catch (e) {
    return { status: "error", message: e instanceof Error ? e.message : "Twitch didn't respond." };
  }
}

// ---------- Match VODs (Twitch past broadcasts, same app key) ----------

/** A past Twitch broadcast that covers a finished match, and where in it the game starts. */
export type MatchVod = {
  videoId: string;
  login: string;
  channel: string;
  title: string;
  /** Seconds into the VOD where the game is expected to begin */
  offset: number;
};

type RawVideo = {
  id: string;
  user_id: string;
  user_login: string;
  user_name: string;
  title: string;
  created_at: string;
  duration: string;
};

/** Twitch durations look like "3h12m5s". */
function twitchSeconds(d: string) {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(d);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

async function helix<T>(id: string, token: string, path: string, params: [string, string][]) {
  const url = new URL(`https://api.twitch.tv/helix/${path}`);
  for (const [k, v] of params) url.searchParams.append(k, v);
  const res = await fetch(url, { headers: { "Client-Id": id, Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Twitch returned ${res.status}`);
  return (await res.json()) as { data: T[]; pagination?: { cursor?: string } };
}

/**
 * Recent Dota 2 past broadcasts: the newest archives in the Dota category, plus the
 * archives of the known tournament channels (those can be older than the category's newest).
 */
async function recentDotaVods(): Promise<RawVideo[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
  const id = process.env.TWITCH_CLIENT_ID;
  const secret = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !secret) return [];
  const token = await twitchToken(id, secret);

  const out = new Map<string, RawVideo>();
  let cursor: string | undefined;
  for (let page = 0; page < 5; page++) {
    const params: [string, string][] = [
      ["game_id", DOTA_GAME_ID],
      ["type", "archive"],
      ["sort", "time"],
      ["period", "week"],
      ["first", "100"],
    ];
    if (cursor) params.push(["after", cursor]);
    const res = await helix<RawVideo>(id, token, "videos", params);
    for (const v of res.data) out.set(v.id, v);
    cursor = res.pagination?.cursor;
    if (!cursor || res.data.length < 100) break;
  }

  const users = await helix<{ id: string }>(id, token, "users", [...EVENT_CHANNELS].map((l) => ["login", l]));
  await Promise.all(
    users.data.map(async (u) => {
      const res = await helix<RawVideo>(id, token, "videos", [
        ["user_id", u.id],
        ["type", "archive"],
        ["first", "30"],
      ]);
      for (const v of res.data) out.set(v.id, v);
    }),
  );
  return [...out.values()];
}

/**
 * Finds the past broadcast that was on air when a pro match was played and whose title
 * names the teams or the league. Null when Twitch isn't configured or nothing fits.
 */
export async function findMatchVod(match: {
  start: number;
  duration: number;
  radiant: string | null;
  dire: string | null;
  league: string | null;
}): Promise<MatchVod | null> {
  let vods: RawVideo[];
  try {
    vods = await recentDotaVods();
  } catch {
    return null;
  }

  let best: { v: RawVideo; score: number; offset: number } | null = null;
  for (const v of vods) {
    const created = Math.floor(Date.parse(v.created_at) / 1000);
    const end = created + twitchSeconds(v.duration);
    // The VOD must have been recording from the start of the game until at least halfway in.
    if (created > match.start || end < match.start + match.duration / 2) continue;

    const t = norm(v.title);
    const teams = [match.radiant, match.dire].filter((n): n is string => !!n && hasPhrase(t, n)).length;
    const score =
      teams * 2 +
      (match.league && hasPhrase(t, match.league) ? 2 : 0) +
      (EVENT_CHANNELS.has(v.user_login.toLowerCase()) ? 1 : 0);
    if (score < 2) continue;

    // Broadcasts run a couple of minutes behind the game; land just before the horn.
    const offset = Math.max(0, match.start - created + 60);
    if (!best || score > best.score) best = { v, score, offset };
  }

  return best
    ? {
        videoId: best.v.id,
        login: best.v.user_login,
        channel: best.v.user_name,
        title: best.v.title,
        offset: best.offset,
      }
    : null;
}
