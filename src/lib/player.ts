// Full player profiles for /players/[accountId], built from OpenDota's player endpoints.
//
// A player's whole match history can be several MB (thousands of rows), so it's
// reduced here to compact rows and only that is cached. Everything the page shows
// about matches is computed from those rows (see playerStats.ts); the other
// endpoints cover what the match list can't: teammates, hero matchups, lifetime
// totals from parsed games, regions, patches and chat.

import { cacheLife } from "next/cache";
import { od } from "./opendota";

/** One match, as the profile uses it. Short keys keep the cache entry small. */
export type PM = {
  id: number;
  hero: number;
  t: number; // start time, unix seconds
  dur: number; // seconds
  win: boolean;
  rad: boolean; // played on Radiant
  k: number;
  d: number;
  a: number;
  gpm: number;
  xpm: number;
  lh: number;
  dn: number;
  lvl: number;
  /** Damage and healing are missing for very old matches. */
  hd: number | null;
  td: number | null;
  heal: number | null;
  party: number | null;
  /** 1 safe, 2 mid, 3 off, 4 jungle. Only for parsed matches. */
  lane: number | null;
  /** Average rank tier of the match. */
  rank: number | null;
  leaver: number;
  mode: number;
  lobby: number;
  /** Six inventory slots (0 = empty), or [] when OpenDota has no item data. */
  items: number[];
  nt: number | null; // neutral item
};

type RawMatch = {
  match_id: number;
  player_slot: number;
  radiant_win: boolean | null;
  start_time: number;
  duration: number;
  game_mode: number;
  lobby_type: number;
  hero_id: number;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  gold_per_min: number | null;
  xp_per_min: number | null;
  last_hits: number | null;
  denies: number | null;
  level: number | null;
  hero_damage: number | null;
  tower_damage: number | null;
  hero_healing: number | null;
  party_size: number | null;
  lane_role: number | null;
  average_rank: number | null;
  leaver_status: number | null;
  item_0: number | null;
  item_1: number | null;
  item_2: number | null;
  item_3: number | null;
  item_4: number | null;
  item_5: number | null;
  item_neutral: number | null;
};

const FIELDS = [
  "player_slot", "radiant_win", "start_time", "duration", "game_mode", "lobby_type", "hero_id",
  "kills", "deaths", "assists", "gold_per_min", "xp_per_min", "last_hits", "denies", "level",
  "hero_damage", "tower_damage", "hero_healing", "party_size", "lane_role", "average_rank",
  "leaver_status", "item_0", "item_1", "item_2", "item_3", "item_4", "item_5", "item_neutral",
];

/** Every public match the player has, newest first. */
export async function getPlayerMatches(accountId: number): Promise<PM[]> {
  "use cache";
  cacheLife("hours");
  const project = FIELDS.map((f) => `project=${f}`).join("&");
  const raw = await od<RawMatch[]>(`/players/${accountId}/matches?${project}`);
  return raw
    .filter((m) => m.radiant_win !== null && m.duration > 0)
    .map((m) => {
      const rad = m.player_slot < 128;
      const slots = [m.item_0, m.item_1, m.item_2, m.item_3, m.item_4, m.item_5];
      return {
        id: m.match_id,
        hero: m.hero_id,
        t: m.start_time,
        dur: m.duration,
        win: rad === m.radiant_win,
        rad,
        k: m.kills ?? 0,
        d: m.deaths ?? 0,
        a: m.assists ?? 0,
        gpm: m.gold_per_min ?? 0,
        xpm: m.xp_per_min ?? 0,
        lh: m.last_hits ?? 0,
        dn: m.denies ?? 0,
        lvl: m.level ?? 0,
        hd: m.hero_damage,
        td: m.tower_damage,
        heal: m.hero_healing,
        party: m.party_size,
        lane: m.lane_role || null,
        rank: m.average_rank || null,
        leaver: m.leaver_status ?? 0,
        mode: m.game_mode,
        lobby: m.lobby_type,
        items: slots.every((s) => s == null) ? [] : slots.map((s) => s ?? 0),
        nt: m.item_neutral || null,
      };
    })
    .sort((a, b) => b.t - a.t);
}

// ---------- Profile ----------

export type FullProfile = {
  accountId: number;
  name: string;
  avatar: string | null;
  profileUrl: string | null;
  country: string | null;
  rankTier: number | null;
  leaderboardRank: number | null;
  plus: boolean;
  /** Earlier Steam names, newest first. */
  aliases: string[];
};

type RawProfile = {
  profile?: {
    personaname: string | null;
    avatarfull: string | null;
    profileurl: string | null;
    loccountrycode: string | null;
    plus?: boolean | null;
  };
  rank_tier: number | null;
  leaderboard_rank: number | null;
  aliases?: { personaname?: string; name_since?: string }[];
};

export async function getFullProfile(accountId: number): Promise<FullProfile | null> {
  "use cache";
  cacheLife("hours");
  const raw = await od<RawProfile>(`/players/${accountId}`);
  if (!raw.profile) return null;
  const name = raw.profile.personaname || `Player ${accountId}`;
  const aliases = [
    ...new Set(
      (raw.aliases ?? [])
        .sort((a, b) => (b.name_since ?? "").localeCompare(a.name_since ?? ""))
        .map((a) => a.personaname?.trim() ?? "")
        .filter((n) => n && n !== name),
    ),
  ].slice(0, 8);
  return {
    accountId,
    name,
    avatar: raw.profile.avatarfull,
    profileUrl: raw.profile.profileurl,
    country: raw.profile.loccountrycode?.toUpperCase() || null,
    rankTier: raw.rank_tier,
    leaderboardRank: raw.leaderboard_rank,
    plus: !!raw.profile.plus,
    aliases,
  };
}

// ---------- Online status (Steam) ----------

export type OnlineStatus =
  | { state: "in-dota" }
  | { state: "in-game"; game: string }
  | { state: "online" | "away" | "busy" }
  | { state: "offline" };

/**
 * Whether the player is on Steam right now, and in Dota. OpenDota doesn't have
 * this, so it comes from Steam's GetPlayerSummaries. Needs STEAM_API_KEY; without
 * it (or if Steam fails) this returns null and the page shows nothing.
 * Private profiles report as offline, and Steam hides the game they're in.
 */
export async function getOnlineStatus(steam64: string): Promise<OnlineStatus | null> {
  "use cache";
  // Status changes often, but a minute old is fine and keeps Steam calls down.
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const key = process.env.STEAM_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(
      `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(key)}&steamids=${steam64}`,
      { headers: { Accept: "application/json" } },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      response?: { players?: { personastate?: number; gameid?: string; gameextrainfo?: string }[] };
    };
    const p = data.response?.players?.[0];
    if (!p) return null;
    if (p.gameid === "570") return { state: "in-dota" };
    if (p.gameid) return { state: "in-game", game: p.gameextrainfo || "a game" };
    // 0 offline, 1 online, 2 busy, 3 away, 4 snooze, 5 looking to trade, 6 looking to play.
    switch (p.personastate) {
      case 1:
      case 5:
      case 6:
        return { state: "online" };
      case 2:
        return { state: "busy" };
      case 3:
      case 4:
        return { state: "away" };
      default:
        return { state: "offline" };
    }
  } catch {
    return null;
  }
}

// ---------- Hero matchups ----------

export type HeroMatchup = {
  hero: number;
  withGames: number;
  withWins: number;
  againstGames: number;
  againstWins: number;
};

/** How the player does with each hero on their team and against each hero on the enemy team. */
export async function getHeroMatchups(accountId: number): Promise<HeroMatchup[]> {
  "use cache";
  cacheLife("hours");
  const raw = await od<
    { hero_id: number; with_games: number; with_win: number; against_games: number; against_win: number }[]
  >(`/players/${accountId}/heroes`);
  return raw.map((h) => ({
    hero: Number(h.hero_id),
    withGames: h.with_games,
    withWins: h.with_win,
    againstGames: h.against_games,
    againstWins: h.against_win,
  }));
}

// ---------- Teammates ----------

export type Mate = {
  accountId: number;
  name: string;
  avatar: string | null;
  lastPlayed: number;
  withGames: number;
  withWins: number;
  againstGames: number;
  againstWins: number;
  /** Pros only. */
  team?: string | null;
  country?: string | null;
};

type RawMate = {
  account_id: number;
  personaname: string | null;
  name?: string | null;
  avatarfull: string | null;
  last_played: number;
  with_games: number;
  with_win: number;
  against_games: number;
  against_win: number;
  team_name?: string | null;
  country_code?: string | null;
  loccountrycode?: string | null;
};

function toMate(p: RawMate, pro = false): Mate {
  return {
    accountId: p.account_id,
    name: (pro ? p.name || p.personaname : p.personaname) || `Player ${p.account_id}`,
    avatar: p.avatarfull,
    lastPlayed: p.last_played,
    withGames: p.with_games,
    withWins: p.with_win,
    againstGames: p.against_games,
    againstWins: p.against_win,
    ...(pro && {
      team: p.team_name || null,
      country: (p.country_code || p.loccountrycode || "").toUpperCase() || null,
    }),
  };
}

export async function getMates(accountId: number): Promise<{ peers: Mate[]; pros: Mate[] }> {
  "use cache";
  cacheLife("hours");
  const [peers, pros] = await Promise.all([
    od<RawMate[]>(`/players/${accountId}/peers`).catch(() => [] as RawMate[]),
    od<RawMate[]>(`/players/${accountId}/pros`).catch(() => [] as RawMate[]),
  ]);
  return {
    peers: peers
      .filter((p) => p.with_games + p.against_games > 0)
      .slice(0, 60)
      .map((p) => toMate(p)),
    pros: pros
      .sort((a, b) => b.with_games + b.against_games - (a.with_games + a.against_games))
      .slice(0, 40)
      .map((p) => toMate(p, true)),
  };
}

// ---------- Lifetime totals, regions, patches, chat ----------

export type Totals = Record<string, { n: number; sum: number }>;
export type Tally = { key: string; games: number; wins: number };

export type PlayerExtras = {
  totals: Totals;
  regions: Tally[];
  patches: Tally[];
  words: { word: string; count: number }[];
};

type CountMap = Record<string, { games: number; win: number }>;

export async function getPlayerExtras(accountId: number): Promise<PlayerExtras> {
  "use cache";
  cacheLife("hours");
  const [totals, counts, words, regionNames, patchList] = await Promise.all([
    od<{ field: string; n: number; sum: number }[]>(`/players/${accountId}/totals`).catch(() => []),
    od<{ region?: CountMap; patch?: CountMap }>(`/players/${accountId}/counts`).catch(() => ({}) as Record<string, never>),
    od<{ my_word_counts?: Record<string, number> }>(`/players/${accountId}/wordcloud`).catch(() => ({}) as Record<string, never>),
    getRegionNames(),
    getPatchNames(),
  ]);

  const tally = (map: CountMap | undefined, label: (k: string) => string) =>
    Object.entries(map ?? {})
      .filter(([, v]) => v.games > 0)
      .map(([k, v]) => ({ key: label(k), games: v.games, wins: v.win }));

  return {
    totals: Object.fromEntries(totals.map((t) => [t.field, { n: t.n, sum: t.sum }])),
    regions: tally(counts.region, (k) => regionNames[k] ?? `Region ${k}`).sort((a, b) => b.games - a.games),
    // Newest patch first.
    patches: tally(counts.patch, (k) => k)
      .sort((a, b) => Number(b.key) - Number(a.key))
      .map((p) => ({ ...p, key: patchList[p.key] ?? `Patch ${p.key}` })),
    words: Object.entries(words.my_word_counts ?? {})
      // Single characters and dashes are noise.
      .filter(([w]) => w.length > 1 && /[\p{L}\p{N}]/u.test(w))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([word, count]) => ({ word, count })),
  };
}

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(pw|us)\b/g, (x) => x.toUpperCase())
    .replace(/\b\w/g, (c) => c.toUpperCase());

async function getRegionNames(): Promise<Record<string, string>> {
  "use cache";
  cacheLife("days");
  const raw = await od<Record<string, string>>("/constants/region").catch(() => ({}) as Record<string, string>);
  const fixed: Record<string, string> = { SOUTHAFRICA: "South Africa", SINGAPORE: "SE Asia" };
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, fixed[v] ?? titleCase(v)]));
}

async function getPatchNames(): Promise<Record<string, string>> {
  "use cache";
  cacheLife("days");
  const raw = await od<{ id: number; name: string }[]>("/constants/patch").catch(() => []);
  return Object.fromEntries(raw.map((p) => [String(p.id), p.name]));
}

// ---------- Items ----------

export type ItemInfo = { name: string; dname: string };

/** Item id → internal name (for the icon) and display name. */
export async function getItemNames(): Promise<Record<number, ItemInfo>> {
  "use cache";
  cacheLife("days");
  const raw = await od<Record<string, { id: number; dname?: string }>>("/constants/items");
  const out: Record<number, ItemInfo> = {};
  for (const [name, it] of Object.entries(raw)) {
    if (typeof it?.id === "number") out[it.id] = { name, dname: it.dname || name.replace(/_/g, " ") };
  }
  return out;
}
