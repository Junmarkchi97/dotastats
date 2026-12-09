import { getHeroes } from "./opendota";
import { getItemNames } from "./player";

/**
 * Live game state from Steam's GetRealtimeStats, keyed by the game server's
 * Steam ID (OpenDota's /live gives it as server_steam_id). Valve refreshes it
 * every few seconds, on the same spectator delay as in-game spectating.
 */

export type RealtimePlayer = {
  accountId: number;
  name: string;
  heroId: number;
  /** Hero URL name, e.g. "antimage"; null if the hero list is unavailable */
  hero: string | null;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  lastHits: number;
  denies: number;
  gold: number;
  netWorth: number;
  /** Map position, 0..1 left to right and bottom to top; null when not reported */
  x: number | null;
  y: number | null;
  /** Item URL names in inventory order (main six) */
  items: string[];
};

export type RealtimeTeam = {
  name: string;
  score: number;
  netWorth: number;
  players: RealtimePlayer[];
};

export type RealtimeBuilding = {
  radiant: boolean;
  x: number;
  y: number;
  /** "tower", "barracks", "ancient" or "other" */
  kind: string;
  destroyed: boolean;
};

export type RealtimeState = {
  matchId: string;
  /** Seconds since the horn; negative during the draft */
  gameTime: number;
  radiant: RealtimeTeam;
  dire: RealtimeTeam;
  buildings: RealtimeBuilding[];
  /** Radiant gold lead per minute, as Valve's graph reports it */
  goldLead: number[];
};

export class RealtimeError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** The live map needs a Steam Web API key; without one, hide every way into it. */
export function hasRealtime() {
  return Boolean(process.env.STEAM_API_KEY);
}

// Server IDs are 64-bit Steam IDs, so keep them as digit strings.
export function isServerId(s: string) {
  return /^\d{15,20}$/.test(s);
}

type RawPlayer = {
  accountid?: number;
  name?: string;
  heroid?: number;
  level?: number;
  kill_count?: number;
  death_count?: number;
  assists_count?: number;
  lh_count?: number;
  denies_count?: number;
  gold?: number;
  net_worth?: number;
  x?: number;
  y?: number;
  items?: number[];
};

type RawTeam = {
  team_number?: number;
  team_name?: string;
  score?: number;
  net_worth?: number;
  players?: RawPlayer[];
};

type RawBuilding = { team?: number; type?: number; x?: number; y?: number; destroyed?: boolean };

type RawRealtime = {
  match?: { matchid?: string | number; game_time?: number };
  teams?: RawTeam[];
  buildings?: RawBuilding[];
  graph_data?: { graph_gold?: number[] };
};

// Playable map bounds in world units (the 7.33+ map); positions map into 0..1.
const WORLD = 8300;

/** Valve has sent both normalized (-1..1) and world-unit coordinates; accept either. */
function toUnit(v: number | undefined, isWorld: boolean): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const n = isWorld ? v / WORLD : v;
  return Math.min(1, Math.max(0, (n + 1) / 2));
}

const BUILDING_KIND: Record<number, string> = { 0: "tower", 1: "barracks", 2: "ancient" };

export async function getRealtime(serverId: string): Promise<RealtimeState> {
  const key = process.env.STEAM_API_KEY;
  if (!key) {
    console.error("[realtime] STEAM_API_KEY is not set: the live map is disabled.");
    throw new RealtimeError("The live map isn't available right now. Try again later.", 503);
  }
  if (!isServerId(serverId)) throw new RealtimeError("Bad server id.", 400);

  const url = new URL("https://api.steampowered.com/IDOTA2MatchStats_570/GetRealtimeStats/v1/");
  url.searchParams.set("key", key);
  url.searchParams.set("server_steam_id", serverId);
  const res = await fetch(url, { cache: "no-store" });
  // Steam answers 400/404/500 once the game is over and the server is gone.
  if (!res.ok) throw new RealtimeError("This game isn't live anymore.", res.status === 403 ? 503 : 404);
  const raw = (await res.json().catch(() => null)) as RawRealtime | null;
  if (!raw?.teams?.length) throw new RealtimeError("This game isn't live anymore.", 404);

  const [heroes, items] = await Promise.all([
    getHeroes().catch(() => ({}) as Awaited<ReturnType<typeof getHeroes>>),
    getItemNames().catch(() => ({}) as Awaited<ReturnType<typeof getItemNames>>),
  ]);

  const allCoords = [
    ...raw.teams.flatMap((t) => (t.players ?? []).flatMap((p) => [p.x ?? 0, p.y ?? 0])),
    ...(raw.buildings ?? []).flatMap((b) => [b.x ?? 0, b.y ?? 0]),
  ];
  const isWorld = allCoords.some((v) => Math.abs(v) > 1.5);

  const team = (number: number, fallback: string): RealtimeTeam => {
    const t = raw.teams!.find((x) => x.team_number === number);
    return {
      name: t?.team_name?.trim() || fallback,
      score: t?.score ?? 0,
      netWorth: t?.net_worth ?? 0,
      players: (t?.players ?? []).map((p) => ({
        accountId: p.accountid ?? 0,
        name: p.name?.trim() || "Player",
        heroId: p.heroid ?? 0,
        hero: heroes[p.heroid ?? 0]?.short ?? null,
        level: p.level ?? 0,
        kills: p.kill_count ?? 0,
        deaths: p.death_count ?? 0,
        assists: p.assists_count ?? 0,
        lastHits: p.lh_count ?? 0,
        denies: p.denies_count ?? 0,
        gold: p.gold ?? 0,
        netWorth: p.net_worth ?? 0,
        x: toUnit(p.x, isWorld),
        y: toUnit(p.y, isWorld),
        items: (p.items ?? [])
          .slice(0, 6)
          .flatMap((id) => (id > 0 && items[id] ? [items[id].name] : [])),
      })),
    };
  };

  return {
    matchId: String(raw.match?.matchid ?? ""),
    gameTime: raw.match?.game_time ?? 0,
    radiant: team(2, "Radiant"),
    dire: team(3, "Dire"),
    buildings: (raw.buildings ?? []).flatMap((b) => {
      const x = toUnit(b.x, isWorld);
      const y = toUnit(b.y, isWorld);
      return x == null || y == null
        ? []
        : [{ radiant: b.team === 2, x, y, kind: BUILDING_KIND[b.type ?? -1] ?? "other", destroyed: !!b.destroyed }];
    }),
    goldLead: raw.graph_data?.graph_gold ?? [],
  };
}
