import { cacheLife } from "next/cache";
import { withKey } from "./opendota";

const DOTA_APPID = 570;
const STEAM = "https://api.steampowered.com";

export type PlayerStats = {
  /** Players in game right now (Steam). */
  current: number | null;
  /** Highest concurrent count over the last 24 hours (Steam charts). */
  peak24h: number | null;
  /** Position on Steam's "most played right now" chart. */
  steamRank: number | null;
  /** Ranked players with a known medal, as sampled by OpenDota. */
  rankedPlayers: number | null;
};

async function json<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function getPlayerStats(): Promise<PlayerStats> {
  "use cache";
  cacheLife("minutes");

  const [current, charts, dist] = await Promise.all([
    json<{ response: { player_count?: number } }>(
      `${STEAM}/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${DOTA_APPID}`,
    ),
    json<{ response: { ranks?: { rank: number; appid: number; concurrent_in_game: number; peak_in_game: number }[] } }>(
      `${STEAM}/ISteamChartsService/GetGamesByConcurrentPlayers/v1/`,
    ),
    json<{ ranks?: { sum?: { count?: number } } }>(withKey("https://api.opendota.com/api/distributions")),
  ]);

  const chart = charts?.response.ranks?.find((r) => r.appid === DOTA_APPID);

  return {
    current: current?.response.player_count ?? chart?.concurrent_in_game ?? null,
    peak24h: chart?.peak_in_game ?? null,
    steamRank: chart?.rank ?? null,
    rankedPlayers: dist?.ranks?.sum?.count ?? null,
  };
}
