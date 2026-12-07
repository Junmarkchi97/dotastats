// Helpers safe to use on both server and client.
import type { Hero } from "./opendota";

export const STEAM_CDN = "https://cdn.cloudflare.steamstatic.com";

export function heroImage(short: string) {
  return `${STEAM_CDN}/apps/dota2/images/dota_react/heroes/${short}.png`;
}

/** Larger hero art (400×250, transparent background) for big placements. */
export function heroCrop(short: string) {
  return `${STEAM_CDN}/apps/dota2/images/dota_react/heroes/crops/${short}.png`;
}

export function heroIcon(short: string) {
  return `${STEAM_CDN}/apps/dota2/images/dota_react/heroes/icons/${short}.png`;
}

/** Looping ability preview clip, as on dota2.com hero pages. */
export function abilityVideo(heroShort: string, abilityKey: string, ext: "webm" | "mp4") {
  return `${STEAM_CDN}/apps/dota2/videos/dota_react/abilities/${heroShort}/${abilityKey}.${ext}`;
}

/** Animated hero render (webm with alpha) and its still fallback. */
export function heroRender(short: string, ext: "webm" | "png") {
  return `${STEAM_CDN}/apps/dota2/videos/dota_react/heroes/renders/${short}.${ext}`;
}

export function attrIcon(attr: Hero["attr"]) {
  const file = { str: "strength", agi: "agility", int: "intelligence", all: "universal" }[attr];
  return `${STEAM_CDN}/apps/dota2/images/dota_react/icons/hero_${file}.png`;
}

export const ATTR_LABEL: Record<Hero["attr"], string> = {
  str: "Strength",
  agi: "Agility",
  int: "Intelligence",
  all: "Universal",
};

const MEDALS = ["Herald", "Guardian", "Crusader", "Archon", "Legend", "Ancient", "Divine", "Immortal"];

export function rankName(rankTier: number | null, leaderboard?: number | null) {
  if (!rankTier) return "Uncalibrated";
  const medal = MEDALS[Math.floor(rankTier / 10) - 1] ?? "Unknown";
  if (medal === "Immortal") return leaderboard ? `Immortal #${leaderboard}` : "Immortal";
  const stars = rankTier % 10;
  return stars ? `${medal} ${stars}` : medal;
}

export const GAME_MODES: Record<number, string> = {
  1: "All Pick",
  2: "Captains Mode",
  3: "Random Draft",
  4: "Single Draft",
  5: "All Random",
  16: "Captains Draft",
  18: "Ability Draft",
  22: "All Pick",
  23: "Turbo",
};

export function formatNumber(n: number) {
  return n.toLocaleString("en-US");
}

export function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
