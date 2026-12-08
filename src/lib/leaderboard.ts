// Ranked leaderboards for /leaderboard, from Valve's official Dota 2 web API.
//
// Valve posts each region's top ~5,000 Immortal players about once an hour. Rows
// carry only a name, team and country (no account id), so players are linked to
// their profiles only when OpenDota lists a pro with the same name on the same team.

import { cacheLife } from "next/cache";
import { od } from "./opendota";

export const REGIONS = [
  { key: "americas", label: "Americas" },
  { key: "europe", label: "Europe" },
  { key: "se_asia", label: "SE Asia" },
  { key: "china", label: "China" },
] as const;

export type RegionKey = (typeof REGIONS)[number]["key"];

export function leaderboardRegion(value: unknown) {
  return REGIONS.find((r) => r.key === value) ?? REGIONS[1];
}

export type LeaderboardRow = {
  rank: number;
  name: string;
  /** Two-letter country code, upper case. */
  country: string | null;
  team: { id: number; tag: string } | null;
  /** Set when the player matches a known pro on OpenDota. */
  accountId: number | null;
  avatar: string | null;
};

export type Leaderboard = {
  rows: LeaderboardRow[];
  /** Unix seconds. */
  postedAt: number;
  nextPostAt: number;
};

type RawLeaderboard = {
  time_posted: number;
  next_scheduled_post_time: number;
  leaderboard: { rank: number; name?: string; team_id?: number; team_tag?: string; country?: string }[];
};

type ProLink = { accountId: number; avatar: string | null };

const proKey = (teamId: number, name: string) => `${teamId}:${name.trim().toLowerCase()}`;

/** Known pros keyed by team and name. The raw list is several MB, so only this index is cached. */
async function getProIndex(): Promise<Record<string, ProLink>> {
  "use cache";
  cacheLife("hours");
  const pros = await od<
    { account_id: number; name: string | null; team_id: number | null; avatarmedium: string | null }[]
  >("/proPlayers");
  const index: Record<string, ProLink> = {};
  for (const p of pros) {
    if (!p.team_id || !p.name) continue;
    index[proKey(p.team_id, p.name)] = { accountId: p.account_id, avatar: p.avatarmedium };
  }
  return index;
}

export async function getLeaderboard(region: RegionKey): Promise<Leaderboard> {
  "use cache";
  cacheLife("hours");

  const [res, pros] = await Promise.all([
    fetch(`https://www.dota2.com/webapi/ILeaderboard/GetDivisionLeaderboard/v0001?division=${region}&leaderboard=0`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    }),
    // Profile links are a nice-to-have: the board still shows without them.
    getProIndex().catch(() => ({}) as Record<string, ProLink>),
  ]);
  if (!res.ok) throw new Error(`Valve leaderboard returned ${res.status}`);
  const raw = (await res.json()) as RawLeaderboard;

  return {
    postedAt: raw.time_posted,
    nextPostAt: raw.next_scheduled_post_time,
    rows: raw.leaderboard.map((r) => {
      const name = r.name?.trim() || "Anonymous";
      const pro = r.team_id ? pros[proKey(r.team_id, name)] : undefined;
      return {
        rank: r.rank,
        name,
        country: r.country ? r.country.toUpperCase() : null,
        team: r.team_id && r.team_tag ? { id: r.team_id, tag: r.team_tag } : null,
        accountId: pro?.accountId ?? null,
        avatar: pro?.avatar ?? null,
      };
    }),
  };
}
