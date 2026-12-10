import { cacheLife } from "next/cache";
import { hasRedis, redis } from "./redis";
import { rateLimit, type Limit } from "./ratelimit";

const API = "https://api.opendota.com/api";

/** Adds OPENDOTA_API_KEY (premium tier) to an OpenDota URL when it is set. */
export function withKey(url: string) {
  const key = process.env.OPENDOTA_API_KEY;
  if (!key) return url;
  return url + (url.includes("?") ? "&" : "?") + "api_key=" + encodeURIComponent(key);
}

export class OpenDotaError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Shared response cache ----------
//
// Every OpenDota call is billed once the API key is set, and "use cache" only lives
// in one serverless instance's memory, so the same player or match fetched by many
// instances (or many crawlers) was paid for again and again. Responses are kept in
// Redis, shared by every instance, for as long as each kind of data stays useful.

/** Seconds an OpenDota response stays fresh in Redis, by endpoint. */
function cacheTtl(path: string): number {
  if (path.startsWith("/constants/")) return 86_400;
  if (/^\/matches\/\d+/.test(path)) return 6 * 3600; // finished matches barely change
  if (path.startsWith("/search")) return 600;
  // Short: match lists run ~40 KB a player and crawlers touch thousands of players.
  if (path.startsWith("/players/")) return 900;
  return 600;
}

/** Billed OpenDota calls per minute across the whole site (300/min caps spend near $1.80/hour). */
const CALL_BUDGET: Limit = {
  name: "od:budget",
  limit: Number(process.env.OPENDOTA_CALLS_PER_MIN) || 300,
  windowSec: 60,
};

/** Upstash rejects very large values; the abilities constant alone is ~1.3 MB. */
const MAX_CACHED_BYTES = 900_000;
const cacheKey = (path: string) => `od:c:${path}`;
/** Fallback copies are for popular pages; a huge one isn't worth the space. */
const MAX_STALE_BYTES = 60_000;

async function readCached<T>(path: string): Promise<T | undefined> {
  if (!hasRedis) return undefined;
  const raw = await redis<string | null>(["GET", cacheKey(path)]).catch(() => null);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function writeCached(path: string, text: string) {
  if (!hasRedis || text.length > MAX_CACHED_BYTES) return;
  redis(["SET", cacheKey(path), text, "EX", cacheTtl(path)]).catch(() => {});
}

export async function od<T>(path: string): Promise<T> {
  const cached = await readCached<T>(path);
  if (cached !== undefined) return cached;

  // Site-wide ceiling on billed calls, so traffic spread over many IPs can't run up
  // the bill either. Over it, callers get a 429 and withStale serves its last copy.
  if (process.env.OPENDOTA_API_KEY) {
    const budget = await rateLimit(CALL_BUDGET, "all");
    if (!budget.ok) throw new OpenDotaError("OpenDota is rate limiting us right now. Try again in a minute.", 429);
  }

  // A 429 is not retried: each retry is another billed call, and under load it only
  // digs deeper into the limit (withStale serves the last good copy instead).
  // A 5xx is usually a blip, so it gets one more try.
  const delays = [800];
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(withKey(API + path), { headers: { Accept: "application/json" } });
    if (res.ok) {
      const text = await res.text();
      writeCached(path, text);
      return JSON.parse(text) as T;
    }
    if (res.status >= 500 && attempt < delays.length) {
      await sleep(delays[attempt]);
      continue;
    }
    if (res.status === 429) {
      throw new OpenDotaError("OpenDota is rate limiting us right now. Try again in a minute.", 429);
    }
    throw new OpenDotaError(`OpenDota returned ${res.status}`, res.status);
  }
}

/**
 * Runs `load` and keeps its result in Redis for a week. If OpenDota is rate limiting or
 * down, the last good copy is served instead of an error.
 */
async function withStale<T>(key: string, load: () => Promise<T>): Promise<T> {
  const k = `od:stale:${key}`;
  try {
    const fresh = await load();
    // Kept two days, and only when small: a crawler walking through players once
    // filled the whole Redis quota with week-old match lists.
    const text = JSON.stringify(fresh);
    if (hasRedis && text.length <= MAX_STALE_BYTES) {
      redis(["SET", k, text, "EX", 2 * 86_400]).catch(() => {});
    }
    return fresh;
  } catch (err) {
    const transient = err instanceof OpenDotaError && (err.status === 429 || err.status >= 500);
    if (transient && hasRedis) {
      const cached = await redis<string | null>(["GET", k]).catch(() => null);
      if (cached) return JSON.parse(cached) as T;
    }
    throw err;
  }
}

// ---------- Heroes ----------

export type Hero = {
  id: number;
  /** e.g. "antimage" */
  short: string;
  name: string;
  attr: "str" | "agi" | "int" | "all";
  roles: string[];
  attackType: string;
};

type RawHero = {
  id: number;
  name: string;
  localized_name: string;
  primary_attr: Hero["attr"];
  roles: string[];
  attack_type: string;
};

export async function getHeroes(): Promise<Record<number, Hero>> {
  "use cache";
  cacheLife("days");
  const raw = await withStale("heroes", () => od<Record<string, RawHero>>("/constants/heroes"));
  const out: Record<number, Hero> = {};
  for (const h of Object.values(raw)) {
    out[h.id] = {
      id: h.id,
      short: h.name.replace("npc_dota_hero_", ""),
      name: h.localized_name,
      attr: h.primary_attr,
      roles: h.roles,
      attackType: h.attack_type,
    };
  }
  return out;
}

// ---------- Hero detail ----------

export type HeroStats = {
  baseHealth: number;
  baseHealthRegen: number;
  baseMana: number;
  baseManaRegen: number;
  baseArmor: number;
  baseMr: number;
  attackMin: number;
  attackMax: number;
  str: number;
  agi: number;
  int: number;
  strGain: number;
  agiGain: number;
  intGain: number;
  attackRange: number;
  projectileSpeed: number;
  attackRate: number;
  attackPoint: number;
  moveSpeed: number;
  dayVision: number;
  nightVision: number;
};

export type Ability = {
  /** internal name, e.g. "antimage_mana_void"; also the video file name */
  key: string;
  name: string;
  desc: string;
  lore: string | null;
  img: string;
  innate: boolean;
  /** Hidden in the default kit: Scepter/Shard grants, alternate-form spells, Invoker's invocations. */
  secondary: boolean;
  behavior: string[];
  targetTeam: string | null;
  damageType: string | null;
  piercesImmunity: string | null;
  dispellable: string | null;
  manaCost: string | null;
  cooldown: string | null;
  attributes: { label: string; value: string }[];
};

export type Talent = { level: 10 | 15 | 20 | 25; left: string; right: string };

export type HeroDetail = Hero & {
  lore: string | null;
  stats: HeroStats;
  abilities: Ability[];
  talents: Talent[];
};

type RawHeroFull = RawHero & {
  base_health: number;
  base_health_regen: number;
  base_mana: number;
  base_mana_regen: number;
  base_armor: number;
  base_mr: number;
  base_attack_min: number;
  base_attack_max: number;
  base_str: number;
  base_agi: number;
  base_int: number;
  str_gain: number;
  agi_gain: number;
  int_gain: number;
  attack_range: number;
  projectile_speed: number;
  attack_rate: number;
  attack_point: number;
  move_speed: number;
  day_vision: number;
  night_vision: number;
};

export type RawAbility = {
  dname?: string;
  desc?: string;
  lore?: string;
  img?: string;
  is_innate?: boolean;
  behavior?: string | string[];
  target_team?: string | string[];
  dmg_type?: string;
  bkbpierce?: string;
  dispellable?: string;
  mc?: string | string[];
  cd?: string | string[];
  attrib?: { header?: string; value: string | string[]; generated?: boolean }[];
};

type RawHeroAbilities = { abilities: string[]; talents: { name: string; level: number }[] };

export const list = (v: string | string[] | undefined) => (v == null ? [] : Array.isArray(v) ? v : [v]);
export const joined = (v: string | string[] | undefined) => {
  const parts = list(v).filter((x) => x !== "");
  if (!parts.length || parts.every((x) => x === "0")) return null;
  // Collapse "70 / 70 / 70" to "70".
  return new Set(parts).size === 1 ? parts[0] : parts.join(" / ");
};

// The abilities constant is large (~1.3 MB); cache it once and slice per hero.
export async function getAbilityConstants() {
  "use cache";
  cacheLife("days");
  return od<Record<string, RawAbility>>("/constants/abilities");
}

async function getHeroConstants() {
  "use cache";
  cacheLife("days");
  const [heroes, heroAbilities, lore] = await Promise.all([
    od<Record<string, RawHeroFull>>("/constants/heroes"),
    od<Record<string, RawHeroAbilities>>("/constants/hero_abilities"),
    od<Record<string, string>>("/constants/hero_lore"),
  ]);
  return { heroes, heroAbilities, lore };
}

/** `short` is the hero's URL name, e.g. "antimage". Returns null for unknown heroes. */
export async function getHeroDetail(short: string): Promise<HeroDetail | null> {
  "use cache";
  cacheLife("days");
  const [{ heroes, heroAbilities, lore }, abilities] = await Promise.all([
    getHeroConstants(),
    getAbilityConstants(),
  ]);

  const internal = `npc_dota_hero_${short}`;
  const h = Object.values(heroes).find((x) => x.name === internal);
  if (!h) return null;
  const kit = heroAbilities[internal] ?? { abilities: [], talents: [] };

  const abilityList: Ability[] = [];
  for (const key of kit.abilities) {
    const a = abilities[key];
    if (!a?.dname || !a.desc) continue;
    const behavior = list(a.behavior);
    if (/_empty\d|_hidden\d?$/.test(key)) continue;
    const hidden = behavior.includes("Hidden");
    // Hidden helpers of another ability (e.g. rubick_telekinesis_land) aren't worth a slot.
    if (hidden && kit.abilities.some((o) => o !== key && key.startsWith(o + "_"))) continue;
    abilityList.push({
      key,
      name: a.dname,
      desc: a.desc,
      lore: a.lore || null,
      img: a.img ?? `/apps/dota2/images/dota_react/abilities/${key}.png`,
      innate: !!a.is_innate,
      secondary: hidden && !a.is_innate,
      behavior: behavior.filter((b) => b !== "Hidden"),
      targetTeam: list(a.target_team).join(", ") || null,
      damageType: a.dmg_type ?? null,
      piercesImmunity: a.bkbpierce ?? null,
      dispellable: a.dispellable ?? null,
      manaCost: joined(a.mc),
      cooldown: joined(a.cd),
      attributes: (a.attrib ?? [])
        .filter((x) => !x.generated && x.header)
        .map((x) => ({ label: x.header!.replace(/:$/, ""), value: joined(x.value) }))
        .filter((x): x is { label: string; value: string } => x.value !== null),
    });
  }
  // Regular abilities, then innate, then secondary ones.
  const rank = (a: Ability) => (a.secondary ? 2 : a.innate ? 1 : 0);
  abilityList.sort((a, b) => rank(a) - rank(b));

  const talents: Talent[] = ([1, 2, 3, 4] as const).map((tier) => {
    const pair = kit.talents.filter((t) => t.level === tier).map((t) => abilities[t.name]?.dname ?? "—");
    return { level: ([10, 15, 20, 25] as const)[tier - 1], left: pair[1] ?? "—", right: pair[0] ?? "—" };
  });

  return {
    id: h.id,
    short,
    name: h.localized_name,
    attr: h.primary_attr,
    roles: h.roles,
    attackType: h.attack_type,
    lore: lore[short] ?? null,
    stats: {
      baseHealth: h.base_health,
      baseHealthRegen: h.base_health_regen,
      baseMana: h.base_mana,
      baseManaRegen: h.base_mana_regen,
      baseArmor: h.base_armor,
      baseMr: h.base_mr,
      attackMin: h.base_attack_min,
      attackMax: h.base_attack_max,
      str: h.base_str,
      agi: h.base_agi,
      int: h.base_int,
      strGain: h.str_gain,
      agiGain: h.agi_gain,
      intGain: h.int_gain,
      attackRange: h.attack_range,
      projectileSpeed: h.projectile_speed,
      attackRate: h.attack_rate,
      attackPoint: h.attack_point,
      moveSpeed: h.move_speed,
      dayVision: h.day_vision,
      nightVision: h.night_vision,
    },
    abilities: abilityList,
    talents,
  };
}

// ---------- Players ----------

export type PlayerProfile = {
  accountId: number;
  name: string;
  avatar: string | null;
  profileUrl: string | null;
  country: string | null;
  rankTier: number | null;
  leaderboardRank: number | null;
};

type RawPlayer = {
  profile?: {
    account_id: number;
    personaname: string | null;
    avatarfull: string | null;
    profileurl: string | null;
    loccountrycode: string | null;
  };
  rank_tier: number | null;
  leaderboard_rank: number | null;
};

export async function getPlayer(accountId: number): Promise<PlayerProfile | null> {
  "use cache";
  cacheLife("hours");
  const raw = await withStale(`player:${accountId}`, () => od<RawPlayer>(`/players/${accountId}`));
  if (!raw.profile) return null;
  return {
    accountId,
    name: raw.profile.personaname || `Player ${accountId}`,
    avatar: raw.profile.avatarfull,
    profileUrl: raw.profile.profileurl,
    country: raw.profile.loccountrycode,
    rankTier: raw.rank_tier,
    leaderboardRank: raw.leaderboard_rank,
  };
}

/** Compact match row. Short keys keep the payload sent to the browser small. */
export type MatchRow = {
  id: number;
  hero: number;
  t: number; // start time (unix seconds)
  dur: number; // seconds
  win: boolean;
  k: number;
  d: number;
  a: number;
  gpm: number;
  xpm: number;
  lh: number;
  dmg: number;
  mode: number;
  party: number | null;
};

type RawMatch = {
  match_id: number;
  player_slot: number;
  radiant_win: boolean | null;
  start_time: number;
  duration: number;
  game_mode: number;
  hero_id: number;
  kills: number;
  deaths: number;
  assists: number;
  gold_per_min: number | null;
  xp_per_min: number | null;
  last_hits: number | null;
  hero_damage: number | null;
  party_size: number | null;
};

const MATCH_FIELDS = [
  "player_slot",
  "radiant_win",
  "start_time",
  "duration",
  "game_mode",
  "hero_id",
  "kills",
  "deaths",
  "assists",
  "gold_per_min",
  "xp_per_min",
  "last_hits",
  "hero_damage",
  "party_size",
];

/** Matches from roughly the last 13 months; the browser trims them to the year it shows. */
export async function getRecentMatches(accountId: number): Promise<MatchRow[]> {
  "use cache";
  cacheLife("hours");
  const project = MATCH_FIELDS.map((f) => `project=${f}`).join("&");
  return withStale(`matches:${accountId}`, async () => {
    const raw = await od<RawMatch[]>(`/players/${accountId}/matches?date=400&${project}`);
    return toMatchRows(raw);
  });
}

function toMatchRows(raw: RawMatch[]): MatchRow[] {
  return raw
    .filter((m) => m.radiant_win !== null && m.duration > 0)
    .map((m) => ({
      id: m.match_id,
      hero: m.hero_id,
      t: m.start_time,
      dur: m.duration,
      win: m.player_slot < 128 === m.radiant_win,
      k: m.kills ?? 0,
      d: m.deaths ?? 0,
      a: m.assists ?? 0,
      gpm: m.gold_per_min ?? 0,
      xpm: m.xp_per_min ?? 0,
      lh: m.last_hits ?? 0,
      dmg: m.hero_damage ?? 0,
      mode: m.game_mode,
      party: m.party_size,
    }));
}

export type Peer = {
  accountId: number;
  name: string;
  avatar: string | null;
  withGames: number;
  withWins: number;
  lastPlayed: number;
};

type RawPeer = {
  account_id: number;
  personaname: string | null;
  avatarfull: string | null;
  with_games: number;
  with_win: number;
  last_played: number;
};

export async function getPeers(accountId: number): Promise<Peer[]> {
  "use cache";
  cacheLife("hours");
  return withStale(`peers:${accountId}`, async () => {
    const raw = await od<RawPeer[]>(`/players/${accountId}/peers?date=400`);
    return toPeers(raw);
  });
}

function toPeers(raw: RawPeer[]): Peer[] {
  return raw
    .filter((p) => p.with_games > 0)
    .slice(0, 50)
    .map((p) => ({
      accountId: p.account_id,
      name: p.personaname || `Player ${p.account_id}`,
      avatar: p.avatarfull,
      withGames: p.with_games,
      withWins: p.with_win,
      lastPlayed: p.last_played,
    }));
}

export type SearchResult = {
  accountId: number;
  name: string;
  avatar: string | null;
  lastMatch: string | null;
  /** Whole days since the last match, measured when the result was cached. */
  daysSinceMatch: number | null;
};

export async function searchPlayers(query: string): Promise<SearchResult[]> {
  "use cache";
  cacheLife("minutes");
  const raw = await od<
    { account_id: number; personaname: string; avatarfull: string | null; last_match_time?: string }[]
  >(`/search?q=${encodeURIComponent(query)}`);
  // Read the clock here, inside the cache, rather than while rendering the page.
  const now = Date.now();
  return raw.slice(0, 20).map((r) => ({
    accountId: r.account_id,
    name: r.personaname,
    avatar: r.avatarfull,
    lastMatch: r.last_match_time ?? null,
    daysSinceMatch: r.last_match_time
      ? Math.max(0, Math.floor((now - new Date(r.last_match_time).getTime()) / 86_400_000))
      : null,
  }));
}

// ---------- Pro teams ----------

export type ProPlayer = {
  accountId: number;
  name: string;
  avatar: string | null;
  country: string | null;
};

export type ProTeam = {
  id: number;
  name: string;
  tag: string;
  logo: string | null;
  rating: number;
  wins: number;
  losses: number;
  players: ProPlayer[];
};

/**
 * The highest-rated teams that played in the last two months, each with the pros
 * listed on its roster who played in the last month. The raw pro list is several MB,
 * so only this trimmed result is cached.
 */
export async function getTopTeams(limit = 6): Promise<ProTeam[]> {
  "use cache";
  cacheLife("hours");

  const [teams, pros] = await Promise.all([
    od<
      {
        team_id: number;
        name: string;
        tag: string;
        logo_url: string | null;
        rating: number;
        wins: number;
        losses: number;
        last_match_time: number;
      }[]
    >("/teams"),
    od<
      {
        account_id: number;
        name: string | null;
        personaname: string | null;
        avatarmedium: string | null;
        team_id: number;
        is_pro: boolean;
        loccountrycode: string | null;
        country_code: string | null;
        last_match_time: string | null;
      }[]
    >("/proPlayers"),
  ]);

  const now = Date.now();
  const top = teams
    .filter((t) => t.name && t.last_match_time * 1000 > now - 60 * 86_400_000)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, limit);
  const ids = new Set(top.map((t) => t.team_id));

  const roster = new Map<number, ProPlayer[]>();
  for (const p of pros) {
    if (!ids.has(p.team_id) || !p.is_pro || !p.last_match_time) continue;
    if (new Date(p.last_match_time).getTime() < now - 30 * 86_400_000) continue;
    const list = roster.get(p.team_id) ?? [];
    list.push({
      accountId: p.account_id,
      name: p.name || p.personaname || String(p.account_id),
      avatar: p.avatarmedium,
      country: (p.loccountrycode || p.country_code || "").toUpperCase() || null,
    });
    roster.set(p.team_id, list);
  }

  return top.map((t) => ({
    id: t.team_id,
    name: t.name,
    tag: t.tag,
    logo: t.logo_url,
    rating: Math.round(t.rating),
    wins: t.wins,
    losses: t.losses,
    players: (roster.get(t.team_id) ?? []).slice(0, 5),
  }));
}
