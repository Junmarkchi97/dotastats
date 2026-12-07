import { cacheLife } from "next/cache";
import { rankName } from "./dota";
import { getHeroes, getPeers, getPlayer, getRecentMatches } from "./opendota";
import { computeWrapped } from "./wrapped";

export type PosterData = {
  accountId: number;
  name: string;
  avatar: string | null;
  rank: string;
  rankTier: number | null;
  leaderboardRank: number | null;
  label: string;
  wins: number;
  games: number;
  winRate: number;
  hours: number;
  kda: string;
  uniqueHeroes: number;
  winStreak: number;
  persona: string;
  topHeroes: { short: string; name: string; games: number; winRate: number }[];
};

/**
 * Server-side Wrapped summary for share previews (Open Graph image and meta tags).
 * Computed in the server's timezone; only the playstyle label depends on time of day.
 */
export async function getPosterData(accountId: number): Promise<PosterData | null> {
  "use cache";
  cacheLife("hours");

  const [player, matches, heroes, peers] = await Promise.all([
    getPlayer(accountId),
    getRecentMatches(accountId),
    getHeroes(),
    getPeers(accountId).catch(() => []),
  ]);
  if (!player) return null;

  const s = computeWrapped(matches, heroes, peers, new Date());
  const base = {
    accountId,
    name: player.name,
    avatar: player.avatar,
    rank: rankName(player.rankTier, player.leaderboardRank),
    rankTier: player.rankTier ?? null,
    leaderboardRank: player.leaderboardRank ?? null,
  };
  if (!s) {
    return {
      ...base,
      label: String(new Date().getFullYear()),
      games: 0,
      wins: 0,
      winRate: 0,
      hours: 0,
      kda: "0.00",
      uniqueHeroes: 0,
      winStreak: 0,
      persona: "",
      topHeroes: [],
    };
  }
  return {
    ...base,
    label: s.label,
    games: s.games,
    wins: s.wins,
    winRate: s.winRate,
    hours: Math.round(s.seconds / 3600),
    kda: ((s.kills + s.assists) / Math.max(s.deaths, 1)).toFixed(2),
    uniqueHeroes: s.uniqueHeroes,
    winStreak: s.winStreak,
    persona: s.persona.title,
    topHeroes: s.heroStats.slice(0, 3).map((h) => ({
      short: h.hero.short,
      name: h.hero.name,
      games: h.games,
      winRate: h.wins / h.games,
    })),
  };
}

export function posterDescription(d: PosterData) {
  if (!d.games) return `${d.name} has no public matches in ${d.label} yet.`;
  const top = d.topHeroes[0];
  return [
    `${d.games.toLocaleString("en-US")} matches`,
    `${Math.round(d.winRate * 100)}% win rate`,
    `${d.hours.toLocaleString("en-US")} hours`,
    top ? `#1 hero: ${top.name}` : null,
    d.persona,
  ]
    .filter(Boolean)
    .join(" · ");
}
