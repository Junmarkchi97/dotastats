import { cacheLife } from "next/cache";
import { getHeroDetail, od, type Hero } from "./opendota";

/** Compact hero summary for the hover popover; fetched lazily from /api/hero/<short>. */
export type HeroCardAbility = {
  key: string;
  name: string;
  desc: string;
  innate: boolean;
  /** Granted by Scepter/Shard or an alternate form; not in the default kit. */
  secondary: boolean;
  manaCost: string | null;
  cooldown: string | null;
  scepter: string | null;
  shard: string | null;
};

export type HeroCardUpgrade = { skill: string; desc: string; newSkill: boolean };

export type HeroCard = {
  short: string;
  name: string;
  attr: Hero["attr"];
  attackType: string;
  roles: string[];
  stats: {
    health: number;
    mana: number;
    armor: number;
    attackMin: number;
    attackMax: number;
    attackRange: number;
    attackRate: number;
    moveSpeed: number;
    str: number;
    agi: number;
    int: number;
    strGain: number;
    agiGain: number;
    intGain: number;
  };
  abilities: HeroCardAbility[];
  scepter: HeroCardUpgrade | null;
  shard: HeroCardUpgrade | null;
};

export type HeroCardResult = { ok: true; card: HeroCard } | { ok: false; status: number };

type RawAghs = {
  hero_name: string;
  has_scepter: boolean;
  scepter_desc: string;
  scepter_skill_name: string;
  scepter_new_skill: boolean;
  has_shard: boolean;
  shard_desc: string;
  shard_skill_name: string;
  shard_new_skill: boolean;
};

async function getAghsConstants() {
  "use cache";
  cacheLife("days");
  return od<RawAghs[]>("/constants/aghs_desc");
}

export const isHeroShort = (s: string) => /^[a-z_]{2,40}$/.test(s);

/**
 * One hero's popover data. Successes are cached for days; failures only for a
 * minute, so a rate-limit or outage doesn't stick.
 */
export async function getHeroCard(short: string): Promise<HeroCardResult> {
  "use cache";
  try {
    const [detail, aghs] = await Promise.all([
      getHeroDetail(short),
      // Upgrade text is a nice-to-have: the card still works without it.
      getAghsConstants().catch(() => [] as RawAghs[]),
    ]);
    if (!detail) {
      cacheLife("hours");
      return { ok: false, status: 404 };
    }
    cacheLife("days");

    const a = aghs.find((x) => x.hero_name === `npc_dota_hero_${short}`);
    const scepter = a?.has_scepter && a.scepter_desc ? { skill: a.scepter_skill_name, desc: a.scepter_desc, newSkill: a.scepter_new_skill } : null;
    const shard = a?.has_shard && a.shard_desc ? { skill: a.shard_skill_name, desc: a.shard_desc, newSkill: a.shard_new_skill } : null;

    const s = detail.stats;
    // Level 1 values, same formulas as the hero page.
    const primary =
      detail.attr === "all" ? (s.str + s.agi + s.int) * 0.45 : { str: s.str, agi: s.agi, int: s.int }[detail.attr];
    return {
      ok: true,
      card: {
        short,
        name: detail.name,
        attr: detail.attr,
        attackType: detail.attackType,
        roles: detail.roles,
        stats: {
          // OpenDota's base values leave out the HP/mana that base attributes add.
          health: Math.round(s.baseHealth + s.str * 22),
          mana: Math.round(s.baseMana + s.int * 12),
          armor: Math.round((s.baseArmor + s.agi / 6) * 10) / 10,
          attackMin: Math.round(s.attackMin + primary),
          attackMax: Math.round(s.attackMax + primary),
          attackRange: s.attackRange,
          attackRate: s.attackRate,
          moveSpeed: s.moveSpeed,
          str: s.str,
          agi: s.agi,
          int: s.int,
          strGain: s.strGain,
          agiGain: s.agiGain,
          intGain: s.intGain,
        },
        abilities: detail.abilities.map((ab) => ({
          key: ab.key,
          name: ab.name,
          desc: ab.desc,
          innate: ab.innate,
          secondary: ab.secondary,
          manaCost: ab.manaCost,
          cooldown: ab.cooldown,
          scepter: scepter && scepter.skill === ab.name ? scepter.desc : null,
          shard: shard && shard.skill === ab.name ? shard.desc : null,
        })),
        scepter,
        shard,
      },
    };
  } catch {
    cacheLife({ stale: 30, revalidate: 60, expire: 120 });
    return { ok: false, status: 502 };
  }
}
