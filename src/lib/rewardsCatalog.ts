// What points can be spent on, and how fast they are earned. Edit freely:
// each reward is fulfilled by hand from the admin page (/admin/rewards) by
// sending the item as a Steam trade offer, so only list items you actually hold.
//
// `stock` is how many can ever be redeemed (refunded orders give one back).

export type Rarity = "common" | "uncommon" | "rare" | "mythical" | "legendary" | "immortal" | "arcana";

export type Reward = {
  id: string;
  name: string;
  description: string;
  cost: number;
  stock: number;
  rarity: Rarity;
};

export const REWARDS: Reward[] = [
  {
    id: "rare-item",
    name: "Rare cosmetic",
    description: "A random Rare-grade hero item from our stash.",
    // 175 points in the first week, then 40 a day: a perfect streak reaches this on day 30.
    cost: 1080,
    stock: 20,
    rarity: "rare",
  },
  {
    id: "mythical-set",
    name: "Mythical set",
    description: "A full Mythical hero set. Tell us your main hero in your Steam profile and we'll try to match it.",
    // Day 60 on a perfect streak.
    cost: 2280,
    stock: 10,
    rarity: "mythical",
  },
  {
    id: "immortal",
    name: "Immortal item",
    description: "A random Immortal treasure item.",
    // Day 120 on a perfect streak.
    cost: 4680,
    stock: 5,
    rarity: "immortal",
  },
  {
    id: "arcana",
    name: "Arcana",
    description: "An Arcana of your choice, while supplies last.",
    // Day 360 on a perfect streak.
    cost: 14280,
    stock: 1,
    rarity: "arcana",
  },
];

/** Daily login: BASE points, plus STEP per consecutive day, capped after MAX_BONUS_DAYS. */
export const DAILY = { BASE: 10, STEP: 5, MAX_BONUS_DAYS: 6 };

export function dailyAmount(streak: number) {
  return DAILY.BASE + Math.min(Math.max(streak - 1, 0), DAILY.MAX_BONUS_DAYS) * DAILY.STEP;
}

export function findReward(id: string) {
  return REWARDS.find((r) => r.id === id) ?? null;
}
