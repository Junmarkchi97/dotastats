import type { Hero, MatchRow, Peer } from "./opendota";

export type HeroStat = {
  hero: Hero;
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  assists: number;
};

export type Persona = {
  title: string;
  blurb: string;
};

export type WrappedStats = {
  year: number;
  label: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  seconds: number;
  avgDuration: number;
  longest: MatchRow | null;
  heroStats: HeroStat[];
  uniqueHeroes: number;
  totalHeroes: number;
  kills: number;
  deaths: number;
  assists: number;
  lastHits: number;
  damage: number;
  avgGpm: number;
  avgXpm: number;
  bestKills: MatchRow | null;
  bestGpm: MatchRow | null;
  bestDamage: MatchRow | null;
  winStreak: number;
  lossStreak: number;
  byHour: number[];
  byWeekday: number[];
  byMonth: number[];
  peakHour: number;
  peakWeekday: number;
  peakMonth: number;
  nightShare: number;
  turboShare: number;
  partyShare: number;
  attrShare: Record<Hero["attr"], number>;
  topPeer: Peer | null;
  persona: Persona;
};

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function argmax(arr: number[]) {
  let best = 0;
  for (let i = 1; i < arr.length; i++) if (arr[i] > arr[best]) best = i;
  return best;
}

function maxBy<T>(arr: T[], score: (x: T) => number): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const x of arr) {
    const s = score(x);
    if (s > bestScore) {
      best = x;
      bestScore = s;
    }
  }
  return best;
}

/**
 * Pick the year to show: the current calendar year, unless it has barely started
 * (fewer than 10 games), in which case fall back to the trailing 12 months.
 */
export function pickWindow(all: MatchRow[], now: Date) {
  const year = now.getFullYear();
  const start = new Date(year, 0, 1).getTime() / 1000;
  const inYear = all.filter((m) => m.t >= start);
  if (inYear.length >= 10 || all.length < 10) {
    return { year, label: String(year), matches: inYear };
  }
  const since = now.getTime() / 1000 - 365 * 86400;
  return { year, label: "Last 12 months", matches: all.filter((m) => m.t >= since) };
}

function choosePersona(s: Omit<WrappedStats, "persona">): Persona {
  const top = s.heroStats[0];
  const topShare = top ? top.games / s.games : 0;
  const avgKills = s.kills / s.games;
  const avgAssists = s.assists / s.games;

  if (top && topShare >= 0.4 && s.games >= 20) {
    return {
      title: "The One-Trick",
      blurb: `${Math.round(topShare * 100)}% of your games were ${top.hero.name}. Why pick anything else?`,
    };
  }
  if (s.turboShare >= 0.6) {
    return { title: "The Turbo Enjoyer", blurb: "Life is short. Games should be too." };
  }
  if (s.nightShare >= 0.3) {
    return {
      title: "The Night Stalker",
      blurb: `${Math.round(s.nightShare * 100)}% of your games started between midnight and 6 AM.`,
    };
  }
  if (avgKills >= 10) {
    return { title: "The Bloodseeker", blurb: `${avgKills.toFixed(1)} kills a game. You smell blood.` };
  }
  if (avgAssists >= 14 && avgAssists > avgKills * 2) {
    return {
      title: "The Guardian Angel",
      blurb: `${avgAssists.toFixed(1)} assists a game. Your cores owe you a lot.`,
    };
  }
  if (s.avgGpm >= 600) {
    return { title: "The Farming Simulator", blurb: `${s.avgGpm} GPM. The jungle fears you.` };
  }
  if (s.uniqueHeroes >= 60) {
    return {
      title: "The Hero Pool Ocean",
      blurb: `${s.uniqueHeroes} different heroes. Nobody can ban you out.`,
    };
  }
  if (s.games >= 600) {
    return { title: "The Grinder", blurb: `${s.games} matches. Touch grass? Never heard of it.` };
  }
  return { title: "The Steady Ancient", blurb: "Win some, lose some, queue again." };
}

export function computeWrapped(
  all: MatchRow[],
  heroes: Record<number, Hero>,
  peers: Peer[],
  now: Date,
  /** Size of the full roster, when `heroes` has been trimmed to the ones played. */
  heroCount: number = Object.keys(heroes).length,
): WrappedStats | null {
  const { year, label, matches } = pickWindow(all, now);
  if (matches.length === 0) return null;

  const games = matches.length;
  const wins = matches.filter((m) => m.win).length;

  const heroMap = new Map<number, HeroStat>();
  const byHour = new Array(24).fill(0);
  const byWeekday = new Array(7).fill(0);
  const byMonth = new Array(12).fill(0);
  const attrCount: Record<Hero["attr"], number> = { str: 0, agi: 0, int: 0, all: 0 };
  let seconds = 0,
    kills = 0,
    deaths = 0,
    assists = 0,
    lastHits = 0,
    damage = 0,
    gpm = 0,
    xpm = 0,
    night = 0,
    turbo = 0,
    party = 0,
    partyKnown = 0;

  for (const m of matches) {
    const hero = heroes[m.hero];
    if (hero) {
      const h = heroMap.get(m.hero) ?? { hero, games: 0, wins: 0, kills: 0, deaths: 0, assists: 0 };
      h.games++;
      if (m.win) h.wins++;
      h.kills += m.k;
      h.deaths += m.d;
      h.assists += m.a;
      heroMap.set(m.hero, h);
      attrCount[hero.attr]++;
    }
    const d = new Date(m.t * 1000);
    byHour[d.getHours()]++;
    byWeekday[d.getDay()]++;
    byMonth[d.getMonth()]++;
    if (d.getHours() < 6) night++;
    if (m.mode === 23) turbo++;
    if (m.party != null) {
      partyKnown++;
      if (m.party > 1) party++;
    }
    seconds += m.dur;
    kills += m.k;
    deaths += m.d;
    assists += m.a;
    lastHits += m.lh;
    damage += m.dmg;
    gpm += m.gpm;
    xpm += m.xpm;
  }

  // Streaks, oldest match first.
  let winStreak = 0,
    lossStreak = 0,
    curW = 0,
    curL = 0;
  for (const m of [...matches].sort((a, b) => a.t - b.t)) {
    if (m.win) {
      curW++;
      curL = 0;
    } else {
      curL++;
      curW = 0;
    }
    winStreak = Math.max(winStreak, curW);
    lossStreak = Math.max(lossStreak, curL);
  }

  const heroStats = [...heroMap.values()].sort((a, b) => b.games - a.games || b.wins - a.wins);
  const attrTotal = Object.values(attrCount).reduce((a, b) => a + b, 0) || 1;

  const base: Omit<WrappedStats, "persona"> = {
    year,
    label,
    games,
    wins,
    losses: games - wins,
    winRate: wins / games,
    seconds,
    avgDuration: seconds / games,
    longest: maxBy(matches, (m) => m.dur),
    heroStats,
    uniqueHeroes: heroStats.length,
    totalHeroes: heroCount,
    kills,
    deaths,
    assists,
    lastHits,
    damage,
    avgGpm: Math.round(gpm / games),
    avgXpm: Math.round(xpm / games),
    bestKills: maxBy(matches, (m) => m.k * 1000 + m.a - m.d),
    bestGpm: maxBy(matches, (m) => m.gpm),
    bestDamage: maxBy(matches, (m) => m.dmg),
    winStreak,
    lossStreak,
    byHour,
    byWeekday,
    byMonth,
    peakHour: argmax(byHour),
    peakWeekday: argmax(byWeekday),
    peakMonth: argmax(byMonth),
    nightShare: night / games,
    turboShare: turbo / games,
    partyShare: partyKnown ? party / partyKnown : 0,
    attrShare: {
      str: attrCount.str / attrTotal,
      agi: attrCount.agi / attrTotal,
      int: attrCount.int / attrTotal,
      all: attrCount.all / attrTotal,
    },
    topPeer: peers.length ? [...peers].sort((a, b) => b.withGames - a.withGames)[0] : null,
  };

  return { ...base, persona: choosePersona(base) };
}

export function hourLabel(h: number) {
  const suffix = h < 12 ? "AM" : "PM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr} ${suffix}`;
}
