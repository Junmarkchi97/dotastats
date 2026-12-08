// Pro team details for /teams/[id], built from OpenDota's team endpoints.
//
// A team's full match list can run to thousands of rows, so it's reduced here to
// the summaries the page shows (seasons, tournaments, rivals, recent games) and
// only that result is cached.

import { cacheLife } from "next/cache";
import { getHeroes, getPlayer } from "./opendota";

const API = "https://api.opendota.com/api";

async function od<T>(path: string): Promise<T> {
  const key = process.env.OPENDOTA_API_KEY;
  const url = API + path + (key ? `?api_key=${encodeURIComponent(key)}` : "");
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`OpenDota returned ${res.status} for ${path}`);
  return res.json() as Promise<T>;
}

type RawTeam = {
  team_id: number;
  name: string | null;
  tag: string | null;
  logo_url: string | null;
  rating: number;
  wins: number;
  losses: number;
  last_match_time: number;
};
type RawTeamPlayer = {
  account_id: number;
  name: string | null;
  games_played: number;
  wins: number;
  is_current_team_member: boolean | null;
};
type RawTeamMatch = {
  match_id: number;
  radiant_win: boolean | null;
  radiant_score: number | null;
  dire_score: number | null;
  radiant: boolean;
  duration: number;
  start_time: number;
  leagueid: number;
  league_name: string | null;
  opposing_team_id: number | null;
  opposing_team_name: string | null;
  opposing_team_logo: string | null;
};
type RawTeamHero = { hero_id: number; localized_name: string; games_played: number; wins: number };

export type TeamRecord = { games: number; wins: number };

export type TeamMember = TeamRecord & {
  accountId: number;
  name: string;
  avatar: string | null;
  country: string | null;
};

export type TeamMatch = {
  id: number;
  date: number;
  won: boolean;
  /** Kills: ours, theirs. */
  score: [number, number];
  duration: number;
  league: string;
  opponent: { id: number | null; name: string; logo: string | null };
};

export type TeamDetail = {
  id: number;
  name: string;
  tag: string;
  logo: string | null;
  rating: number;
  wins: number;
  losses: number;
  /** Unix seconds of the first and latest recorded match. */
  firstMatch: number | null;
  lastMatch: number | null;
  roster: TeamMember[];
  /** Everyone else who has played for the team, most games first. */
  formerPlayers: TeamMember[];
  seasons: (TeamRecord & { year: number })[];
  tournaments: (TeamRecord & { id: number; name: string; first: number; last: number })[];
  rivals: (TeamRecord & { id: number; name: string; logo: string | null })[];
  heroes: (TeamRecord & { id: number; short: string; name: string })[];
  recent: TeamMatch[];
};

const won = (m: RawTeamMatch) => m.radiant_win != null && m.radiant_win === m.radiant;

function tally<K>(map: Map<K, TeamRecord>, key: K, win: boolean) {
  const r = map.get(key) ?? { games: 0, wins: 0 };
  r.games++;
  if (win) r.wins++;
  map.set(key, r);
  return r;
}

/** null when OpenDota has no such team. */
export async function getTeamDetail(id: number): Promise<TeamDetail | null> {
  "use cache";
  cacheLife("hours");

  const [team, players, matches, heroStats, heroes] = await Promise.all([
    od<RawTeam | null>(`/teams/${id}`).catch(() => null),
    od<RawTeamPlayer[]>(`/teams/${id}/players`).catch(() => []),
    od<RawTeamMatch[]>(`/teams/${id}/matches`).catch(() => []),
    od<RawTeamHero[]>(`/teams/${id}/heroes`).catch(() => []),
    getHeroes().catch(() => ({}) as Awaited<ReturnType<typeof getHeroes>>),
  ]);
  if (!team?.team_id) return null;

  // Current members: add avatars and countries from their profiles.
  const current = players.filter((p) => p.is_current_team_member);
  const profiles = await Promise.all(current.map((p) => getPlayer(p.account_id).catch(() => null)));
  const roster: TeamMember[] = current
    .map((p, i) => ({
      accountId: p.account_id,
      name: p.name?.trim() || profiles[i]?.name || String(p.account_id),
      avatar: profiles[i]?.avatar ?? null,
      country: profiles[i]?.country?.toUpperCase() ?? null,
      games: p.games_played,
      wins: p.wins,
    }))
    .sort((a, b) => b.games - a.games);

  const formerPlayers: TeamMember[] = players
    .filter((p) => !p.is_current_team_member && p.games_played > 0)
    .sort((a, b) => b.games_played - a.games_played)
    .map((p) => ({
      accountId: p.account_id,
      name: p.name?.trim() || String(p.account_id),
      avatar: null,
      country: null,
      games: p.games_played,
      wins: p.wins,
    }));

  const seasons = new Map<number, TeamRecord>();
  const tournaments = new Map<number, TeamRecord & { name: string; first: number; last: number }>();
  const rivals = new Map<number, TeamRecord & { name: string; logo: string | null }>();
  let firstMatch: number | null = null;
  let lastMatch: number | null = null;

  for (const m of matches) {
    const w = won(m);
    firstMatch = firstMatch == null ? m.start_time : Math.min(firstMatch, m.start_time);
    lastMatch = lastMatch == null ? m.start_time : Math.max(lastMatch, m.start_time);
    tally(seasons, new Date(m.start_time * 1000).getUTCFullYear(), w);

    if (m.leagueid) {
      const t = tournaments.get(m.leagueid) ?? {
        games: 0,
        wins: 0,
        name: m.league_name?.trim() || `League ${m.leagueid}`,
        first: m.start_time,
        last: m.start_time,
      };
      t.games++;
      if (w) t.wins++;
      t.first = Math.min(t.first, m.start_time);
      t.last = Math.max(t.last, m.start_time);
      tournaments.set(m.leagueid, t);
    }

    if (m.opposing_team_id && m.opposing_team_name) {
      const r = rivals.get(m.opposing_team_id) ?? {
        games: 0,
        wins: 0,
        name: m.opposing_team_name.trim(),
        logo: m.opposing_team_logo,
      };
      r.games++;
      if (w) r.wins++;
      rivals.set(m.opposing_team_id, r);
    }
  }

  const recent: TeamMatch[] = [...matches]
    .sort((a, b) => b.start_time - a.start_time)
    .slice(0, 15)
    .map((m) => ({
      id: m.match_id,
      date: m.start_time,
      won: won(m),
      score: m.radiant
        ? [m.radiant_score ?? 0, m.dire_score ?? 0]
        : [m.dire_score ?? 0, m.radiant_score ?? 0],
      duration: m.duration,
      league: m.league_name?.trim() || "",
      opponent: {
        id: m.opposing_team_id,
        name: m.opposing_team_name?.trim() || "Unknown team",
        logo: m.opposing_team_logo,
      },
    }));

  return {
    id: team.team_id,
    name: team.name?.trim() || `Team ${team.team_id}`,
    tag: team.tag?.trim() || "",
    logo: team.logo_url,
    rating: Math.round(team.rating),
    wins: team.wins,
    losses: team.losses,
    firstMatch,
    lastMatch: lastMatch ?? team.last_match_time ?? null,
    roster,
    formerPlayers,
    seasons: [...seasons].map(([year, r]) => ({ year, ...r })).sort((a, b) => b.year - a.year),
    tournaments: [...tournaments]
      .map(([tid, t]) => ({ id: tid, ...t }))
      .sort((a, b) => b.last - a.last),
    rivals: [...rivals]
      .map(([rid, r]) => ({ id: rid, ...r }))
      .sort((a, b) => b.games - a.games)
      .slice(0, 8),
    heroes: heroStats
      .filter((h) => h.games_played > 0 && heroes[h.hero_id])
      .sort((a, b) => b.games_played - a.games_played)
      .slice(0, 10)
      .map((h) => ({
        id: h.hero_id,
        short: heroes[h.hero_id].short,
        name: heroes[h.hero_id].name,
        games: h.games_played,
        wins: h.wins,
      })),
    recent,
  };
}
