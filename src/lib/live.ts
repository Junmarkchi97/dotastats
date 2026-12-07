import { cacheLife } from "next/cache";

// ---------- Live league matches (OpenDota, no key needed) ----------

export type LiveTeam = { name: string; score: number };

export type LiveMatch = {
  matchId: string;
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
    const res = await fetch(`https://api.opendota.com/api/leagues/${id}`);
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
  const res = await fetch("https://api.opendota.com/api/live");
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
  if (!res.ok) throw new Error(`Twitch login failed (${res.status}). Check TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET.`);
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

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function hasPhrase(title: string, phrase: string) {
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
