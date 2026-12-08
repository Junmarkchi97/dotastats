// One match, for /matches/[id], from OpenDota's /matches endpoint.
//
// The raw response for a parsed match is several MB (per-second logs for every
// player). It's reduced here to what the page shows, and only that is cached.

import { cacheLife } from "next/cache";
import { od, OpenDotaError } from "./opendota";

export type MatchPlayer = {
  slot: number;
  radiant: boolean;
  accountId: number | null;
  name: string | null;
  /** Pro name, when OpenDota knows one. */
  proName: string | null;
  rankTier: number | null;
  hero: number;
  level: number;
  k: number;
  d: number;
  a: number;
  lh: number;
  dn: number;
  nw: number;
  gpm: number;
  xpm: number;
  hd: number;
  td: number;
  hh: number;
  items: number[];
  backpack: number[];
  neutral: number | null;
  enchant: number | null;
  scepter: boolean;
  shard: boolean;
  partyId: number | null;
  partySize: number;
  leaver: number;
  abilities: number[];
  /** Percentile vs. other players of the hero, 0–1, keyed by stat. */
  bench: Record<string, { raw: number; pct: number }> | null;
  // Parsed matches only.
  lane: string | null;
  laneEff: number | null;
  obs: number | null;
  sen: number | null;
  stacks: number | null;
  stuns: number | null;
  tf: number | null;
  apm: number | null;
  runes: number | null;
  buybacks: number | null;
};

export type MatchEvent = {
  t: number;
  kind: "firstblood" | "building" | "roshan" | "aegis" | "courier" | "tormentor";
  /** true if it was good for Radiant. */
  radiant: boolean;
  text: string;
  /** Hero that did it, when known. */
  slot: number | null;
};

export type ChatLine = { t: number; slot: number; text: string };

export type MatchTeam = { name: string; tag: string | null; logo: string | null; id: number | null };

export type Match = {
  id: number;
  start: number;
  duration: number;
  radiantWin: boolean;
  radiantScore: number;
  direScore: number;
  mode: number;
  lobby: number;
  region: number | null;
  patch: number | null;
  firstBlood: number | null;
  league: string | null;
  radiantTeam: MatchTeam | null;
  direTeam: MatchTeam | null;
  parsed: boolean;
  players: MatchPlayer[];
  picksBans: { pick: boolean; hero: number; radiant: boolean; order: number }[];
  goldAdv: number[];
  xpAdv: number[];
  events: MatchEvent[];
  chat: ChatLine[];
  towers: { radiant: number; dire: number };
  barracks: { radiant: number; dire: number };
};

type RawPlayer = {
  player_slot: number;
  account_id?: number | null;
  personaname?: string | null;
  name?: string | null;
  rank_tier?: number | null;
  hero_id: number;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  last_hits: number;
  denies: number;
  net_worth?: number;
  gold_per_min: number;
  xp_per_min: number;
  hero_damage?: number;
  tower_damage?: number;
  hero_healing?: number;
  item_0: number;
  item_1: number;
  item_2: number;
  item_3: number;
  item_4: number;
  item_5: number;
  backpack_0?: number;
  backpack_1?: number;
  backpack_2?: number;
  item_neutral?: number;
  item_neutral2?: number;
  aghanims_scepter?: number;
  aghanims_shard?: number;
  party_id?: number | null;
  party_size?: number | null;
  leaver_status?: number;
  ability_upgrades_arr?: number[] | null;
  benchmarks?: Record<string, { raw: number; pct: number }>;
  lane_role?: number | null;
  is_roaming?: boolean | null;
  lane_efficiency_pct?: number | null;
  obs_placed?: number | null;
  sen_placed?: number | null;
  camps_stacked?: number | null;
  stuns?: number | null;
  teamfight_participation?: number | null;
  actions_per_min?: number | null;
  rune_pickups?: number | null;
  buyback_count?: number | null;
};

type RawTeam = { team_id?: number; name?: string; tag?: string; logo_url?: string | null } | null | undefined;

type RawMatch = {
  match_id: number;
  start_time: number;
  duration: number;
  radiant_win: boolean;
  radiant_score: number;
  dire_score: number;
  game_mode: number;
  lobby_type: number;
  region?: number | null;
  patch?: number | null;
  first_blood_time?: number | null;
  league?: { name?: string } | null;
  radiant_team?: RawTeam;
  dire_team?: RawTeam;
  od_data?: { has_parsed?: boolean };
  players: RawPlayer[];
  picks_bans?: { is_pick: boolean; hero_id: number; team: number; order: number }[] | null;
  radiant_gold_adv?: number[] | null;
  radiant_xp_adv?: number[] | null;
  objectives?: {
    time: number;
    type: string;
    key?: string | number;
    team?: number;
    player_slot?: number;
    unit?: string;
  }[];
  chat?: { time: number; type: string; key: string; player_slot?: number }[];
  tower_status_radiant?: number;
  tower_status_dire?: number;
  barracks_status_radiant?: number;
  barracks_status_dire?: number;
};

const LANE_ROLE: Record<number, string> = { 1: "Safe lane", 2: "Mid lane", 3: "Off lane", 4: "Jungle" };

/** Valid account ids: OpenDota uses 4294967295 for anonymous players. */
function account(id: number | null | undefined) {
  return id && id > 0 && id < 4294967295 ? id : null;
}

function team(t: RawTeam): MatchTeam | null {
  if (!t?.name) return null;
  return { name: t.name, tag: t.tag || null, logo: t.logo_url || null, id: t.team_id ?? null };
}

/** "npc_dota_badguys_tower1_mid" → "Dire tier 1 mid tower". */
function buildingName(key: string) {
  const m = /npc_dota_(goodguys|badguys)_(.+)/.exec(key);
  if (!m) return null;
  const side = m[1] === "goodguys" ? "Radiant" : "Dire";
  const rest = m[2];
  const lane = (s: string) => ({ top: "top", mid: "mid", bot: "bottom" })[s] ?? s;
  let t = /^tower(\d)_(top|mid|bot)$/.exec(rest);
  if (t) return { side, label: `${side} tier ${t[1]} ${lane(t[2])} tower` };
  t = /^tower4/.exec(rest);
  if (t) return { side, label: `${side} tier 4 tower` };
  t = /^(melee|range)_rax_(top|mid|bot)$/.exec(rest);
  if (t) return { side, label: `${side} ${lane(t[2])} ${t[1] === "melee" ? "melee" : "ranged"} barracks` };
  if (rest === "fort") return { side, label: `${side} Ancient` };
  return null;
}

function events(raw: RawMatch, slotOf: (playerSlot: number | undefined) => number | null): MatchEvent[] {
  const out: MatchEvent[] = [];
  for (const o of raw.objectives ?? []) {
    const slot = slotOf(o.player_slot);
    const fromRadiant = o.player_slot != null ? o.player_slot < 128 : null;
    switch (o.type) {
      case "CHAT_MESSAGE_FIRSTBLOOD":
        if (fromRadiant != null) out.push({ t: o.time, kind: "firstblood", radiant: fromRadiant, text: "First blood", slot });
        break;
      case "building_kill": {
        const b = buildingName(String(o.key ?? ""));
        if (!b) break;
        // A building is a win for the side that didn't own it.
        out.push({ t: o.time, kind: "building", radiant: b.side === "Dire", text: `${b.label} destroyed`, slot });
        break;
      }
      case "CHAT_MESSAGE_ROSHAN_KILL":
        out.push({ t: o.time, kind: "roshan", radiant: o.team === 2, text: `${o.team === 2 ? "Radiant" : "Dire"} killed Roshan`, slot: null });
        break;
      case "CHAT_MESSAGE_AEGIS":
        if (fromRadiant != null) out.push({ t: o.time, kind: "aegis", radiant: fromRadiant, text: "Picked up the Aegis", slot });
        break;
      case "CHAT_MESSAGE_AEGIS_STOLEN":
        if (fromRadiant != null) out.push({ t: o.time, kind: "aegis", radiant: fromRadiant, text: "Stole the Aegis", slot });
        break;
      case "CHAT_MESSAGE_DENIED_AEGIS":
        if (fromRadiant != null) out.push({ t: o.time, kind: "aegis", radiant: fromRadiant, text: "Denied the Aegis", slot });
        break;
      case "CHAT_MESSAGE_COURIER_LOST":
        // `team` is the side that lost its courier.
        out.push({ t: o.time, kind: "courier", radiant: o.team === 3, text: `${o.team === 2 ? "Radiant" : "Dire"} courier killed`, slot: null });
        break;
      case "CHAT_MESSAGE_MINIBOSS_KILL":
        out.push({ t: o.time, kind: "tormentor", radiant: o.team === 2, text: `${o.team === 2 ? "Radiant" : "Dire"} killed a Tormentor`, slot: null });
        break;
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

/** A match, or null if OpenDota has no match with that id. */
export async function getMatch(id: number): Promise<Match | null> {
  "use cache";
  // Finished matches don't change, but a parse can land later and add detail.
  cacheLife("hours");
  let raw: RawMatch;
  try {
    raw = await od<RawMatch>(`/matches/${id}`);
  } catch (err) {
    if (err instanceof OpenDotaError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
  if (!raw?.players?.length) return null;

  const players: MatchPlayer[] = [...raw.players]
    .sort((a, b) => a.player_slot - b.player_slot)
    .map((p) => {
      const parsed = p.obs_placed != null || p.lane_role != null;
      return {
        slot: p.player_slot,
        radiant: p.player_slot < 128,
        accountId: account(p.account_id),
        name: p.personaname || null,
        proName: p.name || null,
        rankTier: p.rank_tier ?? null,
        hero: p.hero_id,
        level: p.level,
        k: p.kills,
        d: p.deaths,
        a: p.assists,
        lh: p.last_hits,
        dn: p.denies,
        nw: p.net_worth ?? 0,
        gpm: p.gold_per_min,
        xpm: p.xp_per_min,
        hd: p.hero_damage ?? 0,
        td: p.tower_damage ?? 0,
        hh: p.hero_healing ?? 0,
        items: [p.item_0, p.item_1, p.item_2, p.item_3, p.item_4, p.item_5],
        backpack: [p.backpack_0 ?? 0, p.backpack_1 ?? 0, p.backpack_2 ?? 0],
        neutral: p.item_neutral || null,
        enchant: p.item_neutral2 || null,
        scepter: !!p.aghanims_scepter,
        shard: !!p.aghanims_shard,
        partyId: p.party_id ?? null,
        partySize: p.party_size ?? 0,
        leaver: p.leaver_status ?? 0,
        abilities: p.ability_upgrades_arr ?? [],
        bench: p.benchmarks && Object.keys(p.benchmarks).length ? p.benchmarks : null,
        lane: parsed ? (p.is_roaming ? "Roaming" : (LANE_ROLE[p.lane_role ?? 0] ?? null)) : null,
        laneEff: p.lane_efficiency_pct ?? null,
        obs: p.obs_placed ?? null,
        sen: p.sen_placed ?? null,
        stacks: p.camps_stacked ?? null,
        stuns: p.stuns ?? null,
        tf: p.teamfight_participation ?? null,
        apm: p.actions_per_min ?? null,
        runes: p.rune_pickups ?? null,
        buybacks: p.buyback_count ?? null,
      };
    });

  const slotOf = (ps: number | undefined) => {
    if (ps == null) return null;
    return players.some((p) => p.slot === ps) ? ps : null;
  };

  return {
    id: raw.match_id,
    start: raw.start_time,
    duration: raw.duration,
    radiantWin: raw.radiant_win,
    radiantScore: raw.radiant_score,
    direScore: raw.dire_score,
    mode: raw.game_mode,
    lobby: raw.lobby_type,
    region: raw.region ?? null,
    patch: raw.patch ?? null,
    firstBlood: raw.first_blood_time ?? null,
    league: raw.league?.name || null,
    radiantTeam: team(raw.radiant_team),
    direTeam: team(raw.dire_team),
    parsed: !!raw.od_data?.has_parsed || !!raw.radiant_gold_adv?.length,
    players,
    picksBans: (raw.picks_bans ?? [])
      .map((p) => ({ pick: p.is_pick, hero: p.hero_id, radiant: p.team === 0, order: p.order }))
      .sort((a, b) => a.order - b.order),
    goldAdv: raw.radiant_gold_adv ?? [],
    xpAdv: raw.radiant_xp_adv ?? [],
    events: events(raw, slotOf),
    chat: (raw.chat ?? [])
      .filter((c) => c.type === "chat" && c.player_slot != null && c.key)
      .map((c) => ({ t: c.time, slot: c.player_slot!, text: c.key.slice(0, 300) })),
    towers: { radiant: raw.tower_status_radiant ?? 0, dire: raw.tower_status_dire ?? 0 },
    barracks: { radiant: raw.barracks_status_radiant ?? 0, dire: raw.barracks_status_dire ?? 0 },
  };
}

// ---------- Constants ----------

export type AbilityInfo = { name: string; dname: string; img: string | null; talent: boolean; attr?: boolean };

/** Ability id → name, display name and icon path, for skill builds. */
export async function getAbilities(): Promise<Record<number, AbilityInfo>> {
  "use cache";
  cacheLife("days");
  const [ids, abilities] = await Promise.all([
    od<Record<string, string>>("/constants/ability_ids"),
    od<Record<string, { dname?: string; img?: string }>>("/constants/abilities"),
  ]);
  const out: Record<number, AbilityInfo> = {};
  for (const [id, name] of Object.entries(ids)) {
    // Attribute bonus points (+2 all stats) have no display name in the constants.
    if (name === "special_bonus_attributes") {
      out[Number(id)] = { name, dname: "Attribute bonus", img: null, talent: true, attr: true };
      continue;
    }
    const a = abilities[name];
    const talent = name.startsWith("special_bonus");
    // Only keep entries the page can show: real abilities with art, and talents.
    if (!a?.dname || (!talent && !a.img)) continue;
    out[Number(id)] = { name, dname: a.dname, img: a.img ?? null, talent };
  }
  return out;
}

/** Region id → display name ("SINGAPORE" → "Singapore"). */
export async function getRegions(): Promise<Record<number, string>> {
  "use cache";
  cacheLife("days");
  const raw = await od<Record<string, string>>("/constants/region");
  const out: Record<number, string> = {};
  for (const [id, name] of Object.entries(raw)) {
    out[Number(id)] = name
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/^Us /, "US ")
      .replace(/^Pw /, "Perfect World ")
      .replace("Southafrica", "South Africa");
  }
  return out;
}

/** Patch id → version name ("7.37"). */
export async function getPatches(): Promise<Record<number, string>> {
  "use cache";
  cacheLife("days");
  const raw = await od<{ id: number; name: string }[]>("/constants/patch");
  return Object.fromEntries(raw.map((p) => [p.id, p.name]));
}
