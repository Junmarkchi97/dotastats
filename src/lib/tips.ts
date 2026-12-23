// Hover popovers for item and ability icons (see components/GameTips.tsx).
//
// The item and ability constants are ~1.6 MB together, so a page asks only for the
// entries it shows and sends just those to the browser.

import { cacheLife } from "next/cache";
import { getAbilityConstants, joined, list, od } from "./opendota";

export type RecipePart = {
  name: string;
  /** Path on the Steam CDN. */
  img: string;
  cost: number | null;
  /** What this part is itself built from, e.g. Necronomicon level 1 inside level 2. */
  parts?: RecipePart[];
};

export const itemImgPath = (name: string) => `/apps/dota2/images/dota_react/items/${name}.png`;

export type Tip = {
  kind: "item" | "ability" | "talent";
  name: string;
  /** Path on the Steam CDN. */
  img: string | null;
  cost: number | null;
  /** Behavior, targets, damage type and the like. */
  tags: string[];
  cooldown: string | null;
  mana: string | null;
  /** Item stat lines, e.g. "+ 10 Strength". */
  bonuses: string[];
  /** An ability's description, or each active/passive of an item. */
  sections: { label: string | null; title: string | null; text: string }[];
  attributes: { label: string; value: string }[];
  /** Display names of the parts an item is built from. */
  components: string[];
  /** The same parts with icons and prices, plus the recipe scroll. */
  recipe?: RecipePart[];
  lore: string | null;
};

/** Keys for <GameTips>: items by internal name, abilities by id. */
export const itemTipKey = (name: string) => `i:${name}`;
export const abilityTipKey = (id: number) => `a:${id}`;

type RawItem = {
  id: number;
  dname?: string;
  img?: string;
  cost?: number | null;
  qual?: string;
  behavior?: string | string[];
  target_team?: string | string[];
  dmg_type?: string;
  bkbpierce?: string;
  mc?: number | false;
  cd?: number | false;
  lore?: string;
  components?: string[] | null;
  attrib?: { key: string; display?: string; value: string }[];
  abilities?: { type: string; title: string; description: string }[];
};

async function getItemConstants() {
  "use cache";
  cacheLife("days");
  return od<Record<string, RawItem>>("/constants/items");
}

const clean = (s: string | undefined | null) => s?.replace(/\r/g, "").trim() || null;

function itemRecipe(name: string, all: Record<string, RawItem>, depth = 0): RecipePart[] {
  if (depth > 6) return []; // no real recipe is this deep; guards against a loop in the data
  let parts = (all[name]?.components ?? []).filter(Boolean);
  let scroll = `recipe_${name}`;
  // Higher Dagon levels list no parts: each is the level below plus another Dagon recipe.
  const level = Number(/^dagon_(\d)$/.exec(name)?.[1]);
  if (!parts.length && level) {
    parts = [level === 2 ? "dagon" : `dagon_${level - 1}`];
    scroll = "recipe_dagon";
  }
  if (!parts.length) return [];
  if (all[scroll] && !parts.includes(scroll)) parts = [...parts, scroll];
  return parts.map((p) => {
    const isScroll = p.startsWith("recipe_");
    const tier = /_(\d)$/.exec(p)?.[1] ?? (all[`${p}_2`] ? "1" : undefined);
    const label = all[p]?.dname ?? p.replace(/_/g, " ");
    const sub = isScroll ? [] : itemRecipe(p, all, depth + 1);
    return {
      name: isScroll ? "Recipe" : tier ? `${label} (level ${tier})` : label,
      img: itemImgPath(isScroll ? "recipe" : p),
      cost: all[p]?.cost || null,
      ...(sub.length && { parts: sub }),
    };
  });
}

function itemTip(name: string, it: RawItem, all: Record<string, RawItem>): Tip {
  return {
    kind: "item",
    name: it.dname || name.replace(/_/g, " "),
    img: it.img?.replace(/\?.*$/, "") ?? itemImgPath(name),
    cost: it.cost || null,
    tags: [...list(it.behavior), ...list(it.target_team), it.dmg_type ? `${it.dmg_type} damage` : ""].filter(
      (t) => t && t !== "Hidden",
    ),
    cooldown: it.cd ? String(it.cd) : null,
    mana: it.mc ? String(it.mc) : null,
    bonuses: (it.attrib ?? []).filter((a) => a.display).map((a) => a.display!.replace("{value}", a.value)),
    sections: (it.abilities ?? []).map((a) => ({
      label: a.type ? a.type[0].toUpperCase() + a.type.slice(1) : null,
      title: a.title || null,
      text: clean(a.description) ?? "",
    })),
    attributes: [],
    components: (it.components ?? []).map((c) => all[c]?.dname ?? c.replace(/_/g, " ")),
    recipe: itemRecipe(name, all),
    lore: clean(it.lore),
  };
}

export const isItemName = (s: string) => /^[a-z0-9_]{2,60}$/.test(s);

/** Every item's popover by internal name (recipe scrolls left out), or null when OpenDota fails. */
export async function getAllItemTips(): Promise<Record<string, Tip> | null> {
  "use cache";
  try {
    const all = await getItemConstants();
    cacheLife("days");
    return Object.fromEntries(
      Object.entries(all)
        .filter(([name]) => !name.startsWith("recipe_"))
        .map(([name, it]) => [name, itemTip(name, it, all)]),
    );
  } catch {
    cacheLife({ stale: 30, revalidate: 60, expire: 120 });
    return null;
  }
}

/**
 * One item's popover through /api/item/<name>: the fallback for when the preloaded
 * set (getAllItemTips) is missing it.
 * Successes are cached for days; failures only for a minute.
 */
export async function getItemTip(name: string): Promise<{ ok: true; tip: Tip } | { ok: false; status: number }> {
  "use cache";
  try {
    const all = await getItemConstants();
    const it = all[name];
    if (!it) {
      cacheLife("hours");
      return { ok: false, status: 404 };
    }
    cacheLife("days");
    return { ok: true, tip: itemTip(name, it, all) };
  } catch {
    cacheLife({ stale: 30, revalidate: 60, expire: 120 });
    return { ok: false, status: 502 };
  }
}

/**
 * Popover data for the given items (internal names) and abilities (internal names,
 * keyed by ability id). Unknown entries are left out.
 */
export async function getTips(items: string[], abilities: Record<number, string>): Promise<Record<string, Tip>> {
  const [rawItems, rawAbilities] = await Promise.all([
    items.length ? getItemConstants().catch(() => ({}) as Record<string, RawItem>) : {},
    Object.keys(abilities).length ? getAbilityConstants().catch(() => ({})) : {},
  ]);
  const out: Record<string, Tip> = {};

  for (const name of new Set(items)) {
    const it = (rawItems as Record<string, RawItem>)[name];
    if (it) out[itemTipKey(name)] = itemTip(name, it, rawItems as Record<string, RawItem>);
  }

  for (const [id, key] of Object.entries(abilities)) {
    const a = (rawAbilities as Awaited<ReturnType<typeof getAbilityConstants>>)[key];
    if (!a?.dname) continue;
    const talent = key.startsWith("special_bonus");
    out[abilityTipKey(Number(id))] = {
      kind: talent ? "talent" : "ability",
      name: a.dname,
      img: talent ? null : (a.img ?? `/apps/dota2/images/dota_react/abilities/${key}.png`),
      cost: null,
      tags: [
        ...list(a.behavior),
        ...list(a.target_team),
        a.dmg_type ? `${a.dmg_type} damage` : "",
        a.bkbpierce === "Yes" ? "Pierces debuff immunity" : "",
      ].filter((t) => t && t !== "Hidden"),
      cooldown: joined(a.cd),
      mana: joined(a.mc),
      bonuses: [],
      sections: clean(a.desc) ? [{ label: null, title: null, text: clean(a.desc)! }] : [],
      attributes: (a.attrib ?? [])
        .filter((x) => !x.generated && x.header)
        .map((x) => ({ label: x.header!.replace(/:$/, ""), value: joined(x.value) }))
        .filter((x): x is { label: string; value: string } => x.value !== null),
      components: [],
      lore: clean(a.lore),
    };
  }
  return out;
}
