/**
 * Dark Carnival Act II co-op mode, "Midway of Madness": event tips and the Antique recipe sheet.
 * Hand-maintained: recipes, prices and effects are the event's own (patch 7.42a), which differ
 * from regular Dota items, so they can't come from OpenDota. Remove this file and
 * <EventTips /> when the event ends.
 */
import { itemImgPath, type Tip } from "./tips";

export const MIDWAY_PATCH = "7.42a";
export const MIDWAY_URL = "https://www.dota2.com/cosmicchaos";

export type EventTip = { title: string; text: string };

export const MIDWAY_TIPS: EventTip[] = [
  {
    title: "Check your hero's Antiques first",
    text: "Each hero can only build certain Antiques. Look at the list before you start buying parts.",
  },
  {
    title: "Get out before Roshan arrives",
    text: "Fight for gold and XP until the timer ends, then go backstage through the exit before Roshan forces you out.",
  },
  {
    title: "Break the box to save a friend",
    text: "When Cogliacci boxes up a teammate, destroy the box to revive them.",
  },
  {
    title: "Use big spells on bosses",
    text: "Cooldowns are refreshed after every boss round, so don't hold your ultimate back.",
  },
  {
    title: "Climb for more Cogs",
    text: "Beating Cogliacci unlocks the next difficulty. Each level above the first adds 10% Cogs, and level 5 unlocks the maximum rewards.",
  },
  {
    title: "Bring a party",
    text: "Every extra party member adds 5% Cogs. Spend Cogs on new heroes and upgrade points. Solo queue works too.",
  },
];

export type EventBug = {
  title: string;
  text: string;
  /** When the fix went live. Leave out until a fix is confirmed. */
  patched?: string;
};

/** Sources: Valve's update notes and in-game change log, Valve's Dota2-Gameplay bug tracker, player reports. */
export const MIDWAY_BUGS: EventBug[] = [
  {
    title: "Invoker's endless stats",
    text: "Moving an item with an orb-level augment in and out of the backpack kept its bonus every time, so his health and damage grew without limit.",
    patched: "Dec 14",
  },
  {
    title: "Several Wraith Bands from one shop",
    text: "Players report buying more than one Wraith Band from the same shop without refreshing it.",
  },
  {
    title: "Free shop rerolls",
    text: "Buy one part of an item, lock it from combining, then buy the rest. A new item takes the slot, and selling the parts gets your gold back.",
  },
  {
    title: "Dark Seer copies the gold chicken",
    text: "Wall of Replica and Normal Punch can clone the bonus chicken. The copies drop gold when enemy creeps hit them.",
  },
  {
    title: "Invoker returns to cleared areas",
    text: "The Sun Strike teleport souvenir can take him back to finished stages, which can leave the team stuck waiting for him.",
  },
  {
    title: "Tome of Aghanim can block the run",
    text: "One team gave Rubick the Tome before everyone was backstage, and the final buttons stopped working. Wait for all four players first.",
  },
  {
    title: "Explosive Boots mines do nothing",
    text: "With augments that shorten the distance between mines, they can disappear without dealing damage.",
  },
  {
    title: "Second Bracer can't be bought",
    text: "If you already own a normal Bracer, the shop may refuse to sell you one with a negative Eldritch augment.",
  },
  {
    title: "Echo Sabre with no cooldown",
    text: "The +1 item charge augment made the double strike trigger on every attack.",
    patched: "Dec 16",
  },
  {
    title: "Troll Warlord's nonstop axes",
    text: "Aghanim's Scepter plus cooldown augments took Whirling Axes down to zero cooldown. The Scepter now halves it instead.",
    patched: "Dec 15",
  },
  {
    title: "Bosses couldn't see Invoker",
    text: "Ghost Walk let him attack bosses freely. They now see invisible heroes within 3,500 range.",
    patched: "Dec 14",
  },
  {
    title: "Dropping bad augments",
    text: "Putting an item on the ground removed its negative augment. Those items can no longer be dropped.",
    patched: "Dec 15",
  },
  {
    title: "Recipe sold twice",
    text: "The shop let you buy the same recipe again when one of its parts was locked from combining.",
    patched: "Dec 7",
  },
  {
    title: "Heroes deleted for good",
    text: "A hero held by Primal Beast or Roshan when the round ended was gone for the rest of the run.",
    patched: "Dec 7",
  },
];

export const HERO_ITEMS_SOURCE = "https://statsdota.com/en/events/balagan-bezumiya";
export const HERO_ITEMS_DATE = "Dec 21-22";

/** Regular Dota items named in HERO_ITEMS, by internal name. */
export const FINAL_ITEMS = {
  berserkers_sabatons: "Sabatons of Mordiggian",
  bfury: "Battle Fury",
  greater_crit: "Daedalus",
  guardian_greaves: "Guardian Greaves",
  hydras_breath: "Hydra's Breath",
  kaya_and_sange: "Kaya and Sange",
  mjollnir: "Mjollnir",
  octarine_core: "Octarine Core",
  ristuls_devotion: "Ristul's Devotion",
  sange_and_yasha: "Sange and Yasha",
  satanic: "Satanic",
  ultimate_scepter: "Aghanim's Scepter",
  wind_waker: "Wind Waker",
} as const;

export type FinalItem = keyof typeof FINAL_ITEMS;

export type HeroItems = {
  hero: string;
  /** Valve's internal hero name, for the portrait and popover. */
  short: string;
  /** Share of runs won with this hero on the team, in percent. */
  wins: number;
  /** Finished items players most often end a run with: internal names, or an Antique's display name. */
  items: string[];
  /** Index in `items` of the one with the best win rate, and that rate in percent. */
  best: number;
  bestWins: number;
};

/** Strongest heroes first. Counted by StatsDota from a day of real runs (HERO_ITEMS_DATE). */
export const HERO_ITEMS: HeroItems[] = [
  { hero: "Legion Commander", short: "legion_commander", wins: 48.3, items: ["greater_crit", "berserkers_sabatons", "ristuls_devotion", "Watcher's Gaze"], best: 3, bestWins: 74 },
  { hero: "Marci", short: "marci", wins: 46.9, items: ["greater_crit", "ultimate_scepter", "satanic", "berserkers_sabatons"], best: 2, bestWins: 66 },
  { hero: "Kez", short: "kez", wins: 45, items: ["greater_crit", "satanic", "Watcher's Gaze", "Trident"], best: 3, bestWins: 75.3 },
  { hero: "Arc Warden", short: "arc_warden", wins: 44.8, items: ["greater_crit", "hydras_breath", "mjollnir", "Trident"], best: 3, bestWins: 74.6 },
  { hero: "Largo", short: "largo", wins: 44.8, items: ["ultimate_scepter", "ristuls_devotion", "guardian_greaves", "Arcanist's Armor"], best: 3, bestWins: 73.8 },
  { hero: "Windranger", short: "windrunner", wins: 44.6, items: ["greater_crit", "hydras_breath", "satanic", "Ballista"], best: 3, bestWins: 74.6 },
  { hero: "Oracle", short: "oracle", wins: 44.5, items: ["octarine_core", "wind_waker", "guardian_greaves", "Arcanist's Armor"], best: 3, bestWins: 81 },
  { hero: "Mirana", short: "mirana", wins: 43.8, items: ["greater_crit", "hydras_breath", "mjollnir", "satanic"], best: 3, bestWins: 73.7 },
  { hero: "Void Spirit", short: "void_spirit", wins: 43.3, items: ["greater_crit", "Trident", "ultimate_scepter", "satanic"], best: 3, bestWins: 68 },
  { hero: "Keeper of the Light", short: "keeper_of_the_light", wins: 43, items: ["octarine_core", "wind_waker", "ultimate_scepter", "Spell Prism"], best: 3, bestWins: 69.6 },
  { hero: "Mars", short: "mars", wins: 43, items: ["ultimate_scepter", "ristuls_devotion", "berserkers_sabatons", "Arcanist's Armor"], best: 3, bestWins: 69.6 },
  { hero: "Troll Warlord", short: "troll_warlord", wins: 42.9, items: ["greater_crit", "satanic", "Watcher's Gaze", "sange_and_yasha"], best: 2, bestWins: 69.7 },
  { hero: "Timbersaw", short: "shredder", wins: 42.7, items: ["guardian_greaves", "kaya_and_sange", "octarine_core", "Arcanist's Armor"], best: 3, bestWins: 72.7 },
  { hero: "Dark Seer", short: "dark_seer", wins: 42.6, items: ["ultimate_scepter", "ristuls_devotion", "octarine_core", "wind_waker"], best: 3, bestWins: 64.7 },
  { hero: "Dawnbreaker", short: "dawnbreaker", wins: 42.2, items: ["greater_crit", "ristuls_devotion", "berserkers_sabatons", "Watcher's Gaze"], best: 3, bestWins: 67.7 },
  { hero: "Techies", short: "techies", wins: 42.1, items: ["octarine_core", "wind_waker", "Spell Prism", "Trident"], best: 2, bestWins: 69.4 },
  { hero: "Dazzle", short: "dazzle", wins: 41.8, items: ["octarine_core", "ultimate_scepter", "wind_waker", "Trident"], best: 3, bestWins: 70.3 },
  { hero: "Snapfire", short: "snapfire", wins: 41.8, items: ["greater_crit", "hydras_breath", "satanic", "Ballista"], best: 3, bestWins: 66.8 },
  { hero: "Venomancer", short: "venomancer", wins: 41.6, items: ["octarine_core", "ultimate_scepter", "wind_waker", "Trident"], best: 3, bestWins: 64.8 },
  { hero: "Axe", short: "axe", wins: 41.1, items: ["ultimate_scepter", "ristuls_devotion", "berserkers_sabatons", "Arcanist's Armor"], best: 3, bestWins: 67.8 },
  { hero: "Hoodwink", short: "hoodwink", wins: 41, items: ["greater_crit", "hydras_breath", "mjollnir", "Ballista"], best: 3, bestWins: 68.2 },
  { hero: "Kunkka", short: "kunkka", wins: 40.2, items: ["ultimate_scepter", "greater_crit", "ristuls_devotion", "wind_waker"], best: 3, bestWins: 61.5 },
  { hero: "Ursa", short: "ursa", wins: 40, items: ["greater_crit", "satanic", "bfury", "Watcher's Gaze"], best: 3, bestWins: 70.9 },
  { hero: "Sniper", short: "sniper", wins: 39.4, items: ["greater_crit", "hydras_breath", "mjollnir", "Ballista"], best: 3, bestWins: 65.7 },
  { hero: "Muerta", short: "muerta", wins: 39.1, items: ["greater_crit", "hydras_breath", "mjollnir", "Ballista"], best: 3, bestWins: 72.7 },
  { hero: "Bex & Bogg", short: "bex", wins: 38.5, items: ["ultimate_scepter", "octarine_core", "wind_waker", "Spell Prism"], best: 3, bestWins: 65.3 },
  { hero: "Crystal Maiden", short: "crystal_maiden", wins: 38.3, items: ["ultimate_scepter", "octarine_core", "wind_waker", "Spell Prism"], best: 3, bestWins: 62.9 },
  { hero: "Gyrocopter", short: "gyrocopter", wins: 37.3, items: ["greater_crit", "hydras_breath", "satanic", "ultimate_scepter"], best: 3, bestWins: 61 },
  { hero: "Lina", short: "lina", wins: 37.2, items: ["greater_crit", "hydras_breath", "ultimate_scepter", "satanic"], best: 3, bestWins: 60.9 },
  { hero: "Invoker", short: "invoker", wins: 36.4, items: ["octarine_core", "ultimate_scepter", "Trident", "Spell Prism"], best: 3, bestWins: 65.7 },
  { hero: "Spirit Breaker", short: "spirit_breaker", wins: 34, items: ["ultimate_scepter", "Trident", "octarine_core", "wind_waker"], best: 3, bestWins: 58.1 },
];

/** Component name by the item's internal name (also its icon file on the Steam CDN). */
export const PARTS = {
  aether_lens: "Aether Lens",
  boots: "Boots of Speed",
  bracer: "Bracer",
  broadsword: "Broadsword",
  broom_handle: "Broom Handle",
  buckler: "Buckler",
  chasm_stone: "Chasm Stone",
  consecrated_wraps: "Consecrated Wraps",
  crimson_guard: "Crimson Guard",
  dagon_5: "Dagon (level 5)",
  demon_edge: "Demon Edge",
  desolator: "Desolator",
  dragon_lance: "Dragon Lance",
  enchanted_quiver: "Enchanted Quiver",
  fairys_trinket: "Fairy's Trinket",
  falcon_blade: "Falcon Blade",
  fluffy_hat: "Fluffy Hat",
  force_staff: "Force Staff",
  glimmer_cape: "Glimmer Cape",
  helm_of_iron_will: "Helm of Iron Will",
  hyperstone: "Hyperstone",
  kaya: "Kaya",
  keen_optic: "Keen Optic",
  lesser_crit: "Crystalys",
  mage_slayer: "Mage Slayer",
  mantle: "Mantle of Intelligence",
  mask_of_madness: "Mask of Madness",
  lifesteal: "Morbid Mask",
  mithril_hammer: "Mithril Hammer",
  mystic_staff: "Mystic Staff",
  necronomicon_3: "Necronomicon (level 3)",
  ogre_axe: "Ogre Axe",
  pelt_of_the_old_wolf: "Pelt of the Old Wolf",
  pers: "Perseverance",
  phase_boots: "Phase Boots",
  phylactery: "Phylactery",
  pipe: "Pipe of Insight",
  power_treads: "Power Treads",
  quelling_blade: "Quelling Blade",
  quickening_charm: "Quickening Charm",
  radiance: "Radiance",
  reaver: "Reaver",
  relic: "Sacred Relic",
  ring_of_health: "Ring of Health",
  ring_of_protection: "Ring of Protection",
  sange: "Sange",
  sobi_mask: "Sage's Mask",
  solar_crest: "Solar Crest",
  staff_of_wizardry: "Staff of Wizardry",
  talisman_of_evasion: "Talisman of Evasion",
  ultimate_orb: "Ultimate Orb",
  vambrace: "Vambrace",
  vampire_fangs: "Vampire Fangs",
  vanguard: "Vanguard",
  voodoo_mask: "Voodoo Mask",
  wind_lace: "Wind Lace",
  yasha: "Yasha",
} as const;

export type Part = keyof typeof PARTS;

export type Antique = {
  name: string;
  /** Icon name on the Steam CDN, or a path in /public for art Valve only ships in the game. */
  icon: string;
  cost: number;
  parts: Part[];
  /** Recipe scroll price, 0 when the parts combine on their own. */
  scroll: number;
  effect: string;
  /** Other ways to build it. */
  alt?: string;
};

export const ANTIQUES: Antique[] = [
  { name: "Apex", icon: "apex", cost: 7800, parts: ["vambrace", "reaver"], scroll: 3000, effect: "+75 to your primary attribute, or +40 to all for Universal heroes.", alt: "Mystic Staff or Eaglesong can replace Reaver." },
  { name: "Arcanist's Armor", icon: "force_field", cost: 8250, parts: ["consecrated_wraps", "pipe", "buckler"], scroll: 1500, effect: "Active: nearby allies get a 425-damage barrier for 8s that reflects 25% of damage taken." },
  { name: "Ballista", icon: "ballista", cost: 6500, parts: ["enchanted_quiver", "dragon_lance"], scroll: 1800, effect: "+400 attack range (ranged only). Attacks knock back, and an empowered attack adds 250 magical damage with True Strike." },
  { name: "Book of the Dead", icon: "demonicon", cost: 6450, parts: ["necronomicon_3"], scroll: 1250, effect: "Active: summons 2 Warriors and 2 Archers for 65s." },
  { name: "Devil's Will", icon: "/items/devils_will.png", cost: 8500, parts: ["dagon_5"], scroll: 1100, effect: "Active: 900 magical damage to one enemy. Killing Captains with it permanently adds damage and cast range." },
  { name: "Elven Tunic", icon: "elven_tunic", cost: 5500, parts: ["pelt_of_the_old_wolf", "hyperstone", "talisman_of_evasion"], scroll: 500, effect: "+60 attack speed, +30% evasion, +30 movement speed and +6 armor." },
  { name: "Force Boots", icon: "force_boots", cost: 4800, parts: ["boots", "force_staff", "aether_lens"], scroll: 0, effect: "Active: pushes the target 750 units and dispels allies. Also +200 cast range." },
  { name: "Giant's Ring", icon: "giants_ring", cost: 5700, parts: ["ring_of_health", "reaver", "ogre_axe"], scroll: 1200, effect: "Grow larger and walk over units, dealing 100% of your Strength per second to enemies under you." },
  { name: "Havoc Hammer", icon: "havoc_hammer", cost: 5300, parts: ["reaver", "chasm_stone", "mithril_hammer"], scroll: 0, effect: "Active: pulls in enemies within 400, slows them 55% for 3s and deals 195 + 1.65x Strength." },
  { name: "Khanda", icon: "angels_demise", cost: 4600, parts: ["phylactery", "lesser_crit"], scroll: 0, effect: "Single-target damage spells deal an extra 150 + 60% of your attack damage, which can crit." },
  { name: "Minotaur Horn", icon: "minotaur_horn", cost: 3925, parts: ["sange", "vanguard", "wind_lace"], scroll: 0, effect: "Active: charge an enemy and stun it for 1.5s. Debuff immune during the charge and for 3s after." },
  { name: "Paladin Sword", icon: "paladin_sword", cost: 4950, parts: ["sange", "vampire_fangs"], scroll: 1000, effect: "+45 damage, +20 Strength, 20% lifesteal and 10% spell lifesteal." },
  { name: "Penta-Edged Sword", icon: "penta_edged_sword", cost: 6500, parts: ["broom_handle", "broadsword", "relic"], scroll: 1500, effect: "+87 damage and +100 melee range. An empowered attack crits for 185% and slows for 3s." },
  { name: "Prince's Knife", icon: "princes_knife", cost: 4700, parts: ["falcon_blade", "mage_slayer"], scroll: 750, effect: "Your next attack hexes everything it hits for 1.5s. Enemies that can't be disabled take 200 damage instead." },
  { name: "Slippers of the Abyss", icon: "slippers_of_the_abyss", cost: 5800, parts: ["phase_boots", "mask_of_madness", "talisman_of_evasion"], scroll: 1150, effect: "Active: phase through units with +30% movement speed (15% ranged) and +110 attack speed for 4s." },
  { name: "Spell Prism", icon: "spell_prism", cost: 5400, parts: ["quickening_charm", "ultimate_orb"], scroll: 600, effect: "20% cooldown reduction on spells and items, stacking with Octarine Core. +15 all attributes." },
  { name: "Telescope", icon: "telescope", cost: 5675, parts: ["keen_optic", "aether_lens", "ultimate_orb"], scroll: 0, effect: "Aura: allies within 1200 get +150 cast range, and ranged allies +150 attack range." },
  { name: "Timeless Relic", icon: "timeless_relic", cost: 4650, parts: ["fairys_trinket", "mystic_staff"], scroll: 1000, effect: "+35 Intelligence, +15% spell damage and 15% longer debuffs." },
  { name: "Treads of Ermacor", icon: "treads_of_ermacor", cost: 5400, parts: ["power_treads", "vambrace"], scroll: 2000, effect: "Active: switch +30 between Strength, Agility and Intelligence. The other two get +12." },
  { name: "Trickster Cloak", icon: "trickster_cloak", cost: 5925, parts: ["solar_crest", "glimmer_cape"], scroll: 1200, effect: "Active: you and an ally get a 550-damage barrier, armor and speed for 7s, then turn invisible." },
  { name: "Trident", icon: "trident", cost: 7000, parts: ["kaya", "sange", "yasha"], scroll: 1000, effect: "+30 all attributes, +30 damage, +30 attack speed, 30% status resistance and +15% spell damage." },
  { name: "Vermillion Robe", icon: "/items/vermillion_robe.png", cost: 9425, parts: ["radiance", "crimson_guard"], scroll: 1000, effect: "Active: allies block 70 + 2% of your max HP per hit for 7s, and you erupt for 200 + 10% of your max HP." },
  { name: "Vindicator's Axe", icon: "vindicators_axe", cost: 6250, parts: ["mask_of_madness", "demon_edge", "yasha"], scroll: 250, effect: "Active: +100 attack speed for 6s but silences you. +30 damage while silenced, +20 armor while stunned." },
  { name: "Wand of the Brine", icon: "wand_of_the_brine", cost: 5500, parts: ["mystic_staff", "kaya"], scroll: 600, effect: "Active: an ally becomes invulnerable for 3s and heals 130 per second." },
  { name: "Watcher's Gaze", icon: "watchers_gaze", cost: 5975, parts: ["desolator", "helm_of_iron_will"], scroll: 1500, effect: "Active: turns enemies in front of you to stone for 4s, taking 25% more physical damage. Attacks cut armor by 8." },
];

/** Antiques that are only a step towards the ones above. */
export const ANTIQUE_PARTS: Antique[] = [
  { name: "Enchanted Quiver", icon: "enchanted_quiver", cost: 2700, parts: ["broadsword", "staff_of_wizardry"], scroll: 700, effect: "Builds into Ballista." },
  { name: "Fairy's Trinket", icon: "fairys_trinket", cost: 850, parts: ["fluffy_hat", "mantle"], scroll: 460, effect: "Builds into Timeless Relic." },
  { name: "Keen Optic", icon: "keen_optic", cost: 600, parts: ["sobi_mask", "mantle"], scroll: 200, effect: "Builds into Telescope." },
  { name: "Pelt of the Old Wolf", icon: "pelt_of_the_old_wolf", cost: 1700, parts: ["wind_lace", "ring_of_protection", "talisman_of_evasion"], scroll: 0, effect: "Builds into Elven Tunic." },
  { name: "Quickening Charm", icon: "quickening_charm", cost: 2000, parts: ["pers"], scroll: 600, effect: "Builds into Spell Prism." },
  { name: "Vambrace", icon: "vambrace", cost: 2000, parts: ["bracer", "bracer"], scroll: 990, effect: "Builds into Apex and Treads of Ermacor.", alt: "Two Null Talismans or two Wraith Bands also work." },
];

/** Parts whose recipe here differs from regular Dota (see the event's npc_items_custom.txt); only shown in popovers. */
const CRAFTED_PARTS: Antique[] = [
  { name: "Buckler", icon: "buckler", cost: 425, parts: [], scroll: 0, effect: "+2 armor, and +1 armor to allies within 1200. Can't be crafted in this mode, so buy it whole.", alt: "Builds into Arcanist's Armor and Crimson Guard." },
  { name: "Broom Handle", icon: "broom_handle", cost: 600, parts: ["ring_of_protection", "quelling_blade"], scroll: 325, effect: "Builds into Penta-Edged Sword." },
  { name: "Vampire Fangs", icon: "vampire_fangs", cost: 1850, parts: ["lifesteal", "voodoo_mask"], scroll: 300, effect: "Builds into Paladin Sword." },
];

export const antiqueImgPath = (a: Antique) => (a.icon.startsWith("/") ? a.icon : itemImgPath(a.icon));

/** Popovers for items whose recipe is specific to this mode, by display name (see <GameTips>). */
export const MIDWAY_ITEM_TIPS: Record<string, Tip> = Object.fromEntries(
  [...ANTIQUES, ...ANTIQUE_PARTS, ...CRAFTED_PARTS].map((a) => [
    a.name,
    {
      kind: "item",
      name: a.name,
      img: antiqueImgPath(a),
      cost: a.cost,
      tags: [],
      cooldown: null,
      mana: null,
      bonuses: [],
      sections: [a.effect, a.alt].filter((t) => t !== undefined).map((text) => ({ label: null, title: null, text })),
      attributes: [],
      components: [],
      recipe: [
        ...a.parts.map((p) => ({ name: PARTS[p], img: itemImgPath(p), cost: null })),
        ...(a.scroll ? [{ name: "Recipe", img: itemImgPath("recipe"), cost: a.scroll }] : []),
      ],
      lore: null,
    } satisfies Tip,
  ]),
);
