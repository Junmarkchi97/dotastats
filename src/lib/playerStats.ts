// Pure computations for the player profile. No fetching here: every function
// takes the compact match rows from player.ts and returns what a section shows.

import type { PM } from "./player";

export type WL = { games: number; wins: number };

export const wr = (r: WL) => (r.games ? r.wins / r.games : 0);
export const pct = (r: WL) => `${(wr(r) * 100).toFixed(1)}%`;
export const kdaRatio = (k: number, d: number, a: number) => (k + a) / Math.max(1, d);

// ---------- Labels ----------

export const GAME_MODES: Record<number, string> = {
  0: "Unknown", 1: "All Pick", 2: "Captains Mode", 3: "Random Draft", 4: "Single Draft", 5: "All Random",
  6: "Intro", 7: "Diretide", 8: "Reverse Captains", 9: "Greeviling", 10: "Tutorial", 11: "Mid Only",
  12: "Least Played", 13: "Limited Heroes", 14: "Compendium", 15: "Custom", 16: "Captains Draft",
  17: "Balanced Draft", 18: "Ability Draft", 19: "Event", 20: "All Random Deathmatch", 21: "1v1 Mid",
  22: "All Pick", 23: "Turbo", 24: "Mutation", 25: "Coaches Challenge",
};

export const LOBBIES: Record<number, string> = {
  0: "Normal", 1: "Practice", 2: "Tournament", 3: "Tutorial", 4: "Co-op Bots", 5: "Team Ranked",
  6: "Solo Ranked", 7: "Ranked", 8: "1v1 Mid", 9: "Battle Cup", 12: "Event", 13: "New Player",
};

export const LANES: Record<number, string> = { 1: "Safe lane", 2: "Mid lane", 3: "Off lane", 4: "Jungle" };

export const LEAVER: Record<number, string> = {
  0: "Stayed to the end",
  1: "Disconnected",
  2: "Disconnected too long",
  3: "Abandoned",
  4: "AFK",
  5: "Never connected",
  6: "Never connected (too long)",
};

export type Queue = "ranked" | "normal" | "turbo" | "other";
export const QUEUES: Record<Queue, string> = { ranked: "Ranked", normal: "Unranked", turbo: "Turbo", other: "Other" };

export function queueOf(m: PM): Queue {
  if (m.mode === 23) return "turbo";
  if (m.lobby === 7 || m.lobby === 5 || m.lobby === 6) return "ranked";
  if (m.lobby === 0) return "normal";
  return "other";
}

// ---------- Filters ----------

export const PERIODS = { all: "All time", "365": "Past year", "90": "Past 90 days", "30": "Past 30 days" } as const;
export type Period = keyof typeof PERIODS;

export type MatchFilter = {
  period: Period;
  hero: number | null;
  result: "win" | "loss" | null;
  queue: Queue | null;
  party: "solo" | "party" | null;
  side: "radiant" | "dire" | null;
  lane: number | null;
};

export const NO_FILTER: MatchFilter = {
  period: "all", hero: null, result: null, queue: null, party: null, side: null, lane: null,
};

export function inPeriod(ms: PM[], period: Period, now: number) {
  if (period === "all") return ms;
  const since = now / 1000 - Number(period) * 86400;
  return ms.filter((m) => m.t >= since);
}

export function filterMatches(ms: PM[], f: MatchFilter, now: number) {
  return inPeriod(ms, f.period, now).filter(
    (m) =>
      (f.hero == null || m.hero === f.hero) &&
      (f.result == null || m.win === (f.result === "win")) &&
      (f.queue == null || queueOf(m) === f.queue) &&
      (f.party == null || (f.party === "solo" ? m.party === 1 : (m.party ?? 0) > 1)) &&
      (f.side == null || m.rad === (f.side === "radiant")) &&
      (f.lane == null || m.lane === f.lane),
  );
}

// ---------- Summary ----------

export type Summary = WL & {
  k: number;
  d: number;
  a: number;
  kda: number;
  gpm: number;
  xpm: number;
  lh: number;
  dn: number;
  /** Average hero damage over matches that recorded it, or null. */
  hd: number | null;
  avgDur: number;
  seconds: number;
};

export function summarize(ms: PM[]): Summary {
  const n = ms.length || 1;
  let wins = 0, k = 0, d = 0, a = 0, gpm = 0, xpm = 0, lh = 0, dn = 0, sec = 0, hd = 0, hdN = 0;
  for (const m of ms) {
    if (m.win) wins++;
    k += m.k; d += m.d; a += m.a; gpm += m.gpm; xpm += m.xpm; lh += m.lh; dn += m.dn; sec += m.dur;
    if (m.hd != null) { hd += m.hd; hdN++; }
  }
  return {
    games: ms.length,
    wins,
    k: k / n,
    d: d / n,
    a: a / n,
    kda: kdaRatio(k, d, a),
    gpm: Math.round(gpm / n),
    xpm: Math.round(xpm / n),
    lh: lh / n,
    dn: dn / n,
    hd: hdN ? Math.round(hd / hdN) : null,
    avgDur: sec / n,
    seconds: sec,
  };
}

// ---------- Heroes ----------

export type HeroRow = Summary & { hero: number; last: number; lane: number | null; laneShare: number };

export function heroRows(ms: PM[]): HeroRow[] {
  const by = new Map<number, PM[]>();
  for (const m of ms) {
    const list = by.get(m.hero);
    if (list) list.push(m);
    else by.set(m.hero, [m]);
  }
  return [...by].map(([hero, list]) => {
    const lanes = new Map<number, number>();
    let parsed = 0;
    for (const m of list) {
      if (m.lane) {
        parsed++;
        lanes.set(m.lane, (lanes.get(m.lane) ?? 0) + 1);
      }
    }
    const top = [...lanes].sort((x, y) => y[1] - x[1])[0];
    return {
      hero,
      ...summarize(list),
      last: Math.max(...list.map((m) => m.t)),
      lane: top?.[0] ?? null,
      laneShare: top && parsed ? top[1] / parsed : 0,
    };
  });
}

export const HERO_SORTS = {
  games: (r: HeroRow) => r.games,
  wr: (r: HeroRow) => (r.games >= 5 ? wr(r) : wr(r) - 1),
  kda: (r: HeroRow) => r.kda,
  gpm: (r: HeroRow) => r.gpm,
  xpm: (r: HeroRow) => r.xpm,
  lh: (r: HeroRow) => r.lh,
  dmg: (r: HeroRow) => r.hd ?? -1,
  last: (r: HeroRow) => r.last,
} as const;
export type HeroSort = keyof typeof HERO_SORTS;

// ---------- Generic grouping ----------

export function groupBy<K extends string | number>(ms: PM[], key: (m: PM) => K | null): { key: K; games: number; wins: number }[] {
  const map = new Map<K, WL>();
  for (const m of ms) {
    const k = key(m);
    if (k == null) continue;
    const r = map.get(k) ?? { games: 0, wins: 0 };
    r.games++;
    if (m.win) r.wins++;
    map.set(k, r);
  }
  return [...map].map(([k, r]) => ({ key: k, ...r })).sort((a, b) => b.games - a.games);
}

export const LENGTH_BUCKETS = ["Under 20 min", "20–30 min", "30–40 min", "40–50 min", "50+ min"];
export function lengthBucket(m: PM) {
  const min = m.dur / 60;
  return min < 20 ? 0 : min < 30 ? 1 : min < 40 ? 2 : min < 50 ? 3 : 4;
}

// ---------- Streaks & form ----------

export function streaks(ms: PM[]) {
  // ms is newest first.
  let best = { win: 0, loss: 0 };
  let run = 0;
  let runWin: boolean | null = null;
  for (let i = ms.length - 1; i >= 0; i--) {
    const w = ms[i].win;
    run = w === runWin ? run + 1 : 1;
    runWin = w;
    if (w) best = { ...best, win: Math.max(best.win, run) };
    else best = { ...best, loss: Math.max(best.loss, run) };
  }
  let current = 0;
  for (const m of ms) {
    if (m.win !== ms[0]?.win) break;
    current++;
  }
  return { longestWin: best.win, longestLoss: best.loss, current, currentWin: ms[0]?.win ?? false };
}

// ---------- Records ----------

export type RecordEntry = { label: string; value: string; match: PM; hint?: string };

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
export const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(Math.round(s % 60)).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

/** Event and custom games (e.g. 19 = Event, 15 = Custom), practice lobbies and bot games skew records wildly. */
const RECORD_EXCLUDED_MODES = new Set([7, 9, 10, 15, 19, 21]);
const RECORD_EXCLUDED_LOBBIES = new Set([1, 3, 4, 12]);

export function records(all: PM[]): RecordEntry[] {
  const ms = all.filter((m) => !RECORD_EXCLUDED_MODES.has(m.mode) && !RECORD_EXCLUDED_LOBBIES.has(m.lobby));
  if (!ms.length) return [];
  const top = (score: (m: PM) => number | null, pool = ms) => {
    let best: PM | null = null;
    let bestScore = -Infinity;
    for (const m of pool) {
      const s = score(m);
      if (s != null && s > bestScore) {
        best = m;
        bestScore = s;
      }
    }
    return best;
  };
  const out: RecordEntry[] = [];
  const add = (label: string, m: PM | null, value: (m: PM) => string, hint?: string) => {
    if (m) out.push({ label, value: value(m), match: m, hint });
  };
  add("Most kills", top((m) => m.k), (m) => fmt(m.k));
  add("Most assists", top((m) => m.a), (m) => fmt(m.a));
  add("Most deaths", top((m) => m.d), (m) => fmt(m.d));
  add("Best KDA", top((m) => kdaRatio(m.k, m.d, m.a)), (m) => kdaRatio(m.k, m.d, m.a).toFixed(1), "(kills + assists) ÷ deaths");
  add("Highest GPM", top((m) => m.gpm), (m) => fmt(m.gpm));
  add("Highest XPM", top((m) => m.xpm), (m) => fmt(m.xpm));
  add("Most last hits", top((m) => m.lh), (m) => fmt(m.lh));
  add("Most denies", top((m) => m.dn), (m) => fmt(m.dn));
  add("Most hero damage", top((m) => m.hd), (m) => fmt(m.hd ?? 0));
  add("Most tower damage", top((m) => m.td), (m) => fmt(m.td ?? 0));
  add("Most healing", top((m) => m.heal), (m) => fmt(m.heal ?? 0));
  add("Longest match", top((m) => m.dur), (m) => clock(m.dur));
  add("Fastest win", top((m) => -m.dur, ms.filter((m) => m.win && m.leaver === 0 && m.dur > 600)), (m) => clock(m.dur), "Wins over 10 minutes");
  add("Most kills in a loss", top((m) => m.k, ms.filter((m) => !m.win)), (m) => fmt(m.k));
  return out;
}

// ---------- Time ----------

export type Clock = (t: number) => { day: string; wd: number; hr: number; y: number; mo: number };

/** Calendar fields for unix seconds, in the given IANA time zone. */
export function makeClock(timeZone: string): Clock {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return (t) => {
    const p: Record<string, string> = {};
    for (const part of f.formatToParts(t * 1000)) p[part.type] = part.value;
    return {
      day: `${p.year}-${p.month}-${p.day}`,
      wd: WD[p.weekday] ?? 0,
      hr: Number(p.hour) % 24,
      y: Number(p.year),
      mo: Number(p.month) - 1,
    };
  };
}

export type CalendarDay = { day: string; games: number; wins: number; future: boolean };

/** The last `weeks` weeks as columns of Sunday→Saturday, ending with the current week. */
export function calendar(ms: PM[], now: number, clockFn: Clock, weeks = 18): CalendarDay[][] {
  const byDay = new Map<string, WL>();
  const since = now / 1000 - (weeks * 7 + 7) * 86400;
  for (const m of ms) {
    if (m.t < since) break; // newest first
    const { day } = clockFn(m.t);
    const r = byDay.get(day) ?? { games: 0, wins: 0 };
    r.games++;
    if (m.win) r.wins++;
    byDay.set(day, r);
  }
  const today = clockFn(now / 1000);
  // Start on the Sunday `weeks - 1` weeks before this week's Sunday. Noon UTC avoids DST edges.
  const [y, mo, d] = today.day.split("-").map(Number);
  const start = Date.UTC(y, mo - 1, d, 12) - (today.wd + (weeks - 1) * 7) * 86_400_000;
  const cols: CalendarDay[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: CalendarDay[] = [];
    for (let i = 0; i < 7; i++) {
      const day = new Date(start + (w * 7 + i) * 86_400_000).toISOString().slice(0, 10);
      const r = byDay.get(day) ?? { games: 0, wins: 0 };
      col.push({ day, ...r, future: day > today.day });
    }
    cols.push(col);
  }
  return cols;
}

export function monthly(ms: PM[], clockFn: Clock) {
  const map = new Map<string, WL>();
  for (const m of ms) {
    const { y, mo } = clockFn(m.t);
    const key = `${y}-${String(mo + 1).padStart(2, "0")}`;
    const r = map.get(key) ?? { games: 0, wins: 0 };
    r.games++;
    if (m.win) r.wins++;
    map.set(key, r);
  }
  if (!map.size) return [];
  // Fill empty months so gaps in play show as gaps.
  const keys = [...map.keys()].sort();
  const [y0, m0] = keys[0].split("-").map(Number);
  const [y1, m1] = keys[keys.length - 1].split("-").map(Number);
  const out: (WL & { key: string })[] = [];
  for (let y = y0, mo = m0; y < y1 || (y === y1 && mo <= m1); mo === 12 ? (y++, (mo = 1)) : mo++) {
    const key = `${y}-${String(mo).padStart(2, "0")}`;
    out.push({ key, ...(map.get(key) ?? { games: 0, wins: 0 }) });
  }
  return out;
}

export function weekHourGrid(ms: PM[], clockFn: Clock) {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ games: 0, wins: 0 })));
  for (const m of ms) {
    const { wd, hr } = clockFn(m.t);
    grid[wd][hr].games++;
    if (m.win) grid[wd][hr].wins++;
  }
  return grid;
}

export function yearly(ms: PM[], clockFn: Clock) {
  const by = new Map<number, PM[]>();
  for (const m of ms) {
    const { y } = clockFn(m.t);
    const list = by.get(y);
    if (list) list.push(m);
    else by.set(y, [m]);
  }
  return [...by]
    .sort((a, b) => b[0] - a[0])
    .map(([year, list]) => {
      const heroes = groupBy(list, (m) => m.hero);
      return { year, ...summarize(list), topHero: heroes[0]?.key ?? null, heroCount: heroes.length };
    });
}

// ---------- Insights ----------

export type Insight = { tone: "good" | "bad" | "info"; text: string };

/**
 * Short plain-language observations, each backed by enough games to mean
 * something. `name` resolves a hero id to its display name.
 */
export function insights(ms: PM[], name: (hero: number) => string, clockFn: Clock): Insight[] {
  if (ms.length < 30) return [];
  const out: Insight[] = [];
  const career = wr(summarize(ms));
  const pp = (x: number) => `${(x * 100).toFixed(0)}%`;

  const recent = ms.slice(0, 50);
  const recentWr = wr(summarize(recent));
  if (ms.length >= 150 && Math.abs(recentWr - career) >= 0.05) {
    out.push({
      tone: recentWr > career ? "good" : "bad",
      text: `${recentWr > career ? "On the rise" : "In a slump"}: ${pp(recentWr)} wins in the last 50 games, against ${pp(career)} overall.`,
    });
  }

  const heroes = heroRows(ms).filter((h) => h.games >= Math.max(15, ms.length * 0.01));
  const best = [...heroes].sort((a, b) => wr(b) - wr(a))[0];
  const worst = [...heroes].sort((a, b) => wr(a) - wr(b))[0];
  if (best && wr(best) > career + 0.03) {
    out.push({ tone: "good", text: `Best hero: ${name(best.hero)}, ${pct(best)} over ${best.games} games.` });
  }
  if (worst && worst !== best && wr(worst) < career - 0.05) {
    out.push({ tone: "bad", text: `Toughest hero: ${name(worst.hero)}, ${pct(worst)} over ${worst.games} games.` });
  }

  const solo = summarize(ms.filter((m) => m.party === 1));
  const party = summarize(ms.filter((m) => (m.party ?? 0) > 1));
  if (solo.games >= 20 && party.games >= 20 && Math.abs(wr(solo) - wr(party)) >= 0.03) {
    const better = wr(party) > wr(solo) ? "in a party" : "solo";
    out.push({
      tone: "info",
      text: `Wins more ${better}: ${pp(wr(party))} in a party, ${pp(wr(solo))} solo.`,
    });
  }

  const side = groupBy(ms, (m) => (m.rad ? "Radiant" : "Dire"));
  if (side.length === 2 && Math.abs(wr(side[0]) - wr(side[1])) >= 0.03) {
    const [hi, lo] = wr(side[0]) > wr(side[1]) ? side : [side[1], side[0]];
    out.push({ tone: "info", text: `Prefers ${hi.key}: ${pct(hi)} there, ${pct(lo)} as ${lo.key}.` });
  }

  const len = groupBy(ms, lengthBucket).filter((b) => b.games >= 20);
  const bestLen = [...len].sort((a, b) => wr(b) - wr(a))[0];
  if (bestLen && wr(bestLen) > career + 0.04) {
    out.push({ tone: "info", text: `Strongest in ${LENGTH_BUCKETS[bestLen.key].toLowerCase()} games: ${pct(bestLen)}.` });
  }

  const hours = groupBy(ms, (m) => {
    const h = clockFn(m.t).hr;
    return h < 6 ? "night" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
  }).filter((b) => b.games >= 25);
  const bestTime = [...hours].sort((a, b) => wr(b) - wr(a))[0];
  if (bestTime && wr(bestTime) > career + 0.03) {
    out.push({ tone: "info", text: `Plays best in the ${bestTime.key}: ${pct(bestTime)} over ${bestTime.games} games.` });
  }

  const s = streaks(ms);
  if (s.current >= 3) {
    out.push({
      tone: s.currentWin ? "good" : "bad",
      text: `On a ${s.current}-game ${s.currentWin ? "win" : "losing"} streak right now.`,
    });
  }
  return out.slice(0, 6);
}
