// The profile's tabs. Each takes the player's full match list (newest first)
// plus shared context, and computes only what it shows.

import Link from "next/link";
import { Suspense } from "react";
import { HeroImg } from "@/components/HeroImg";
import { Avatar } from "@/components/Sidebar";
import { Filters, type FilterField } from "@/components/player/Filters";
import { getHeroMatchups, getMates, getPlayerExtras, type Mate, type PM } from "@/lib/player";
import {
  calendar,
  filterMatches,
  groupBy,
  HERO_SORTS,
  heroRows,
  inPeriod,
  insights,
  LANES,
  LEAVER,
  LENGTH_BUCKETS,
  lengthBucket,
  monthly,
  PERIODS,
  queueOf,
  QUEUES,
  records,
  streaks,
  summarize,
  weekHourGrid,
  wr,
  yearly,
  type Clock,
  type HeroSort,
  type MatchFilter,
  type Period,
  type Queue,
} from "@/lib/playerStats";
import { GAME_MODES, LOBBIES } from "@/lib/playerStats";
import {
  ago,
  flag,
  fullDate,
  HeroCell,
  matchUrl,
  MatchTable,
  n0,
  n1,
  Panel,
  pctText,
  ShareBar,
  TallyList,
  WinRate,
  type Ctx,
} from "./ui";
import { clock } from "@/lib/playerStats";

export type Query = MatchFilter & { sort: HeroSort; page: number };

export const TABS = {
  overview: "Overview",
  matches: "Matches",
  heroes: "Heroes",
  records: "Records",
  trends: "Trends",
  teammates: "Teammates",
  breakdown: "Breakdown",
} as const;
export type Tab = keyof typeof TABS;

const PAGE_SIZE = 50;

const periodField: FilterField = {
  name: "period",
  label: "Period",
  options: Object.entries(PERIODS).map(([value, label]) => ({ value: value === "all" ? "" : value, label })),
};

function heroField(ms: PM[], ctx: Ctx): FilterField {
  const played = [...new Set(ms.map((m) => m.hero))]
    .filter((id) => ctx.heroes[id])
    .sort((a, b) => ctx.heroes[a].name.localeCompare(ctx.heroes[b].name));
  return {
    name: "hero",
    label: "Hero",
    options: [{ value: "", label: "Any hero" }, ...played.map((id) => ({ value: String(id), label: ctx.heroes[id].name }))],
  };
}

const matchFields: FilterField[] = [
  {
    name: "result",
    label: "Result",
    options: [
      { value: "", label: "Any result" },
      { value: "win", label: "Wins" },
      { value: "loss", label: "Losses" },
    ],
  },
  {
    name: "queue",
    label: "Queue",
    options: [{ value: "", label: "Any queue" }, ...Object.entries(QUEUES).map(([value, label]) => ({ value, label }))],
  },
  {
    name: "party",
    label: "Party",
    options: [
      { value: "", label: "Solo or party" },
      { value: "solo", label: "Solo" },
      { value: "party", label: "Party" },
    ],
  },
  {
    name: "side",
    label: "Side",
    options: [
      { value: "", label: "Either side" },
      { value: "radiant", label: "Radiant" },
      { value: "dire", label: "Dire" },
    ],
  },
  {
    name: "lane",
    label: "Lane",
    options: [{ value: "", label: "Any lane" }, ...Object.entries(LANES).map(([value, label]) => ({ value, label }))],
  },
];

function href(ctx: Ctx, params: Record<string, string | number | null | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "" && v !== "all") q.set(k, String(v));
  const s = q.toString();
  return `/players/${ctx.accountId}${s ? `?${s}` : ""}`;
}

/** The period dropdown, with a note on how many matches it covers. */
function PeriodBar({ count, note }: { count: number; note?: string }) {
  return (
    <div className="pp-toolbar">
      <Filters fields={[periodField]} />
      <span className="pp-toolbar__note">
        {n0(count)} matches{note ? ` · ${note}` : ""}
      </span>
    </div>
  );
}

// ======================================================================
// Overview
// ======================================================================

export function Overview({ ms, ctx, clockFn }: { ms: PM[]; ctx: Ctx; clockFn: Clock }) {
  const all = summarize(ms);
  const s = streaks(ms);
  const last20 = ms.slice(0, 20);
  const heroes = heroRows(ms).sort((a, b) => b.games - a.games);
  const notes = insights(ms, (id) => ctx.heroes[id]?.name ?? "Unknown", clockFn);
  const cal = calendar(ms, ctx.now, clockFn);
  const calGames = cal.flat().reduce((n, d) => n + d.games, 0);
  const lanes = groupBy(ms, (m) => m.lane);
  const laneTotal = lanes.reduce((n, l) => n + l.games, 0);
  const queues = groupBy(ms, queueOf);
  const recent90 = inPeriod(ms, "90", ctx.now);

  return (
    <div className="pp-stack">
      <div className="pp-tiles">
        <Tile label="Avg KDA" value={all.kda.toFixed(2)} sub={`${n1(all.k)} / ${n1(all.d)} / ${n1(all.a)}`} />
        <Tile label="Avg GPM / XPM" value={`${all.gpm} / ${all.xpm}`} sub={`${n1(all.lh)} last hits a game`} />
        <Tile label="Avg match" value={clock(all.avgDur)} sub={`${n0(all.seconds / 3600)} hours in total`} />
        <Tile
          label="Hero pool"
          value={`${heroes.length} / ${Object.keys(ctx.heroes).length}`}
          sub={heroes[0] ? `Most: ${ctx.heroes[heroes[0].hero]?.name ?? "—"}` : undefined}
        />
        <Tile
          label="Current streak"
          value={`${s.current} ${s.currentWin ? "W" : "L"}`}
          tone={s.currentWin ? "good" : "bad"}
          sub={`Best ${s.longestWin} W · worst ${s.longestLoss} L`}
        />
        <Tile
          label="Last 90 days"
          value={recent90.length ? pctText(summarize(recent90)) : "–"}
          sub={`${n0(recent90.length)} matches`}
          tone={recent90.length ? (wr(summarize(recent90)) >= 0.5 ? "good" : "bad") : undefined}
        />
      </div>

      <div className="pp-cols">
        <Panel
          title="Most played heroes"
          aside={
            <Link href={href(ctx, { tab: "heroes" })} className="pp-more">
              All {heroes.length} heroes →
            </Link>
          }
        >
          <HeroTable rows={heroes.slice(0, 10)} ctx={ctx} compact />
        </Panel>

        <div className="pp-stack">
          <Panel title="Activity" aside={<span className="pp-muted">{calGames} matches in 18 weeks</span>}>
            <Calendar cols={cal} />
          </Panel>
          <Panel title="Form" aside={<span className="pp-muted">last {last20.length}, newest first</span>}>
            <div className="pp-form">
              {last20.map((m) => (
                <a
                  key={m.id}
                  href={matchUrl(m.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={m.win ? "is-win" : "is-loss"}
                  title={`${m.win ? "Won" : "Lost"} as ${ctx.heroes[m.hero]?.name ?? "?"}, ${m.k}/${m.d}/${m.a}, ${ago(m.t, ctx.now)}`}
                >
                  {m.win ? "W" : "L"}
                </a>
              ))}
            </div>
          </Panel>
          {notes.length > 0 && (
            <Panel title="Insights">
              <ul className="pp-insights">
                {notes.map((n) => (
                  <li key={n.text} className={`is-${n.tone}`}>
                    {n.text}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>

      <Panel
        title="Latest matches"
        aside={
          <Link href={href(ctx, { tab: "matches" })} className="pp-more">
            All {n0(ms.length)} matches →
          </Link>
        }
      >
        <MatchTable ms={ms.slice(0, 12)} ctx={ctx} />
      </Panel>

      <div className="pp-cols pp-cols--even">
        <Panel
          title="Top teammates"
          aside={
            <Link href={href(ctx, { tab: "teammates" })} className="pp-more">
              All teammates →
            </Link>
          }
        >
          <Suspense fallback={<PanelLoading />}>
            <MatesTable ctx={ctx} limit={8} compact />
          </Suspense>
        </Panel>
        <div className="pp-stack">
          <Panel title="Queues">
            <TallyList rows={queues.map((q) => ({ ...q, label: QUEUES[q.key] }))} />
          </Panel>
          <Panel title="Lanes" aside={<span className="pp-muted">{n0(laneTotal)} analysed matches</span>}>
            <TallyList
              rows={lanes.map((l) => ({ ...l, label: LANES[l.key] ?? `Lane ${l.key}` }))}
              empty="No analysed matches yet. Lanes are known only for matches OpenDota has parsed."
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" }) {
  return (
    <div className={`pp-tile${tone ? ` is-${tone}` : ""}`}>
      <span className="pp-tile__label">{label}</span>
      <b className="pp-tile__value">{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function Calendar({ cols }: { cols: ReturnType<typeof calendar> }) {
  const max = Math.max(1, ...cols.flat().map((d) => d.games));
  return (
    <div className="pp-cal">
      <div className="pp-cal__days" aria-hidden>
        <span />
        {WEEKDAY_SHORT.map((d, i) => (
          <span key={d}>{i % 2 ? d : ""}</span>
        ))}
      </div>
      <div className="pp-cal__grid" role="img" aria-label="Matches played per day over the last 18 weeks">
        {cols.map((col, w) => {
          const first = col[0].day;
          const label = w === 0 || first.slice(8) <= "07" ? MONTH_SHORT[Number(first.slice(5, 7)) - 1] : "";
          return (
            <div key={first} className="pp-cal__col">
              <span className="pp-cal__month">{label}</span>
              {col.map((d) => {
                const losses = d.games - d.wins;
                const tone = !d.games ? "" : d.wins > losses ? " is-win" : d.wins < losses ? " is-loss" : " is-even";
                const date = new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC",
                });
                return (
                  <span
                    key={d.day}
                    className={`pp-cal__cell${tone}${d.future ? " is-future" : ""}`}
                    style={d.games ? { opacity: 0.45 + 0.55 * (d.games / max) } : undefined}
                    title={d.future ? undefined : `${date}: ${d.games ? `${d.games} matches, ${d.wins}W ${losses}L` : "no matches"}`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="pp-legend">
        <span>
          <i className="pp-cal__cell is-win" /> More wins
        </span>
        <span>
          <i className="pp-cal__cell is-loss" /> More losses
        </span>
        <span>
          <i className="pp-cal__cell is-even" /> Even
        </span>
        <span className="pp-muted">Brighter = more matches</span>
      </div>
    </div>
  );
}

function PanelLoading() {
  return (
    <div className="pp-loading" aria-busy>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className="skel" style={{ height: 14, width: `${60 + ((i * 17) % 35)}%` }} />
      ))}
    </div>
  );
}

// ======================================================================
// Matches
// ======================================================================

export function Matches({ ms, ctx, q }: { ms: PM[]; ctx: Ctx; q: Query }) {
  const list = filterMatches(ms, q, ctx.now);
  const sum = summarize(list);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(q.page, pages);
  const shown = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const base = {
    tab: "matches",
    period: q.period,
    hero: q.hero,
    result: q.result,
    queue: q.queue,
    party: q.party,
    side: q.side,
    lane: q.lane,
  };

  return (
    <div className="pp-stack">
      <Filters fields={[periodField, heroField(ms, ctx), ...matchFields]} />
      <div className="pp-tiles pp-tiles--sm">
        <Tile label="Matches" value={n0(sum.games)} sub={`${n0(sum.wins)} W · ${n0(sum.games - sum.wins)} L`} />
        <Tile label="Win rate" value={sum.games ? pctText(sum) : "–"} tone={sum.games ? (wr(sum) >= 0.5 ? "good" : "bad") : undefined} />
        <Tile label="KDA" value={sum.kda.toFixed(2)} sub={`${n1(sum.k)} / ${n1(sum.d)} / ${n1(sum.a)}`} />
        <Tile label="GPM / XPM" value={`${sum.gpm} / ${sum.xpm}`} />
        <Tile label="Avg duration" value={clock(sum.avgDur)} />
      </div>
      {list.length ? (
        <div className="panel pp-panel">
          <MatchTable ms={shown} ctx={ctx} />
          {pages > 1 && (
            <nav className="pp-pager" aria-label="Pages">
              {page > 1 ? (
                <Link href={href(ctx, { ...base, page: page - 1 })} scroll={false}>
                  ← Newer
                </Link>
              ) : (
                <span />
              )}
              <span>
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={href(ctx, { ...base, page: page + 1 })} scroll={false}>
                  Older →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </div>
      ) : (
        <div className="panel empty-state">No matches fit these filters.</div>
      )}
    </div>
  );
}

// ======================================================================
// Heroes
// ======================================================================

const SORT_COLS: { key: HeroSort; label: string; cls?: string }[] = [
  { key: "games", label: "Matches" },
  { key: "wr", label: "Win rate" },
  { key: "kda", label: "KDA" },
  { key: "gpm", label: "GPM", cls: "pp-hide-sm" },
  { key: "xpm", label: "XPM", cls: "pp-hide-md" },
  { key: "lh", label: "Last hits", cls: "pp-hide-md" },
  { key: "dmg", label: "Hero dmg", cls: "pp-hide-md" },
  { key: "last", label: "Last played", cls: "pp-hide-sm" },
];

function HeroTable({
  rows,
  ctx,
  compact,
  sort,
  period,
}: {
  rows: ReturnType<typeof heroRows>;
  ctx: Ctx;
  compact?: boolean;
  sort?: HeroSort;
  period?: Period;
}) {
  const max = Math.max(1, ...rows.map((r) => r.games));
  const cols = compact ? SORT_COLS.filter((c) => ["games", "wr", "kda", "last"].includes(c.key)) : SORT_COLS;
  return (
    <div className="pp-scroll">
      <table className="pp-table pp-heroes">
        <thead>
          <tr>
            <th>Hero</th>
            {cols.map((c) => (
              <th key={c.key} className={`pp-num ${c.cls ?? ""}`} aria-sort={sort === c.key ? "descending" : undefined}>
                {compact ? (
                  c.label
                ) : (
                  <Link
                    href={href(ctx, { tab: "heroes", period, sort: c.key === "games" ? null : c.key })}
                    scroll={false}
                    className={sort === c.key ? "is-sorted" : ""}
                  >
                    {c.label}
                    {sort === c.key ? " ▾" : ""}
                  </Link>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.hero}>
              <td>
                <HeroCell
                  id={r.hero}
                  ctx={ctx}
                  sub={r.lane && r.laneShare >= 0.5 ? `${LANES[r.lane]} mostly` : `${n1(r.k)} / ${n1(r.d)} / ${n1(r.a)}`}
                />
              </td>
              {cols.map((c) => (
                <td key={c.key} className={`pp-num ${c.cls ?? ""}`}>
                  {c.key === "games" && (
                    <>
                      {n0(r.games)}
                      <ShareBar value={r.games / max} />
                    </>
                  )}
                  {c.key === "wr" && <WinRate r={r} digits={1} />}
                  {c.key === "kda" && (
                    <>
                      {r.kda.toFixed(2)}
                      {!compact && <small>{`${n1(r.k)} / ${n1(r.d)} / ${n1(r.a)}`}</small>}
                    </>
                  )}
                  {c.key === "gpm" && r.gpm}
                  {c.key === "xpm" && r.xpm}
                  {c.key === "lh" && n1(r.lh)}
                  {c.key === "dmg" && (r.hd != null ? n0(r.hd) : "–")}
                  {c.key === "last" && <span title={fullDate(r.last, ctx.timeZone)}>{ago(r.last, ctx.now)}</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Heroes({ ms, ctx, q }: { ms: PM[]; ctx: Ctx; q: Query }) {
  const list = inPeriod(ms, q.period, ctx.now);
  const rows = heroRows(list).sort((a, b) => HERO_SORTS[q.sort](b) - HERO_SORTS[q.sort](a) || b.games - a.games);
  const played = new Set(rows.map((r) => r.hero));
  const unplayed = Object.values(ctx.heroes)
    .filter((h) => !played.has(h.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="pp-stack">
      <PeriodBar count={list.length} note={`${rows.length} heroes played`} />
      {rows.length ? (
        <div className="panel pp-panel">
          <HeroTable rows={rows} ctx={ctx} sort={q.sort} period={q.period} />
        </div>
      ) : (
        <div className="panel empty-state">No matches in this period.</div>
      )}

      <Suspense fallback={<PanelLoading />}>
        <Matchups ctx={ctx} />
      </Suspense>

      {unplayed.length > 0 && (
        <Panel title={`Never played (${unplayed.length})`} aside={<span className="pp-muted">{PERIODS[q.period].toLowerCase()}</span>}>
          <div className="pp-unplayed">
            {unplayed.map((h) => (
              <Link key={h.id} href={`/heroes/${h.short}`} title={h.name}>
                <HeroImg short={h.short} width={64} alt={h.name} />
              </Link>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}

async function Matchups({ ctx }: { ctx: Ctx }) {
  const rows = await getHeroMatchups(ctx.accountId).catch(() => []);
  const MIN = 15;
  const withs = rows.filter((r) => r.withGames >= MIN && ctx.heroes[r.hero]);
  const vs = rows.filter((r) => r.againstGames >= MIN && ctx.heroes[r.hero]);
  if (!withs.length && !vs.length) return null;
  const w = (r: (typeof rows)[number]) => ({ games: r.withGames, wins: r.withWins });
  const a = (r: (typeof rows)[number]) => ({ games: r.againstGames, wins: r.againstWins });
  const list = (items: typeof rows, pick: typeof w, dir: 1 | -1) =>
    [...items].sort((x, y) => dir * (wr(pick(y)) - wr(pick(x)))).slice(0, 6);

  const block = (title: string, items: typeof rows, pick: typeof w, note: string) => (
    <Panel title={title} aside={<span className="pp-muted">{note}</span>}>
      <table className="pp-table pp-tally">
        <tbody>
          {items.map((r) => (
            <tr key={r.hero}>
              <td>
                <HeroCell id={r.hero} ctx={ctx} />
              </td>
              <td className="pp-num">{n0(pick(r).games)}</td>
              <td className="pp-num">
                <WinRate r={pick(r)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );

  return (
    <>
      <h2 className="wl-heading">Hero matchups · all time</h2>
      <div className="pp-cols pp-cols--even">
        {withs.length > 0 && block("Best teammate heroes", list(withs, w, 1), w, `with you, ${MIN}+ games`)}
        {withs.length > 0 && block("Worst teammate heroes", list(withs, w, -1), w, `with you, ${MIN}+ games`)}
        {vs.length > 0 && block("Easiest opponents", list(vs, a, 1), a, `your win rate against`)}
        {vs.length > 0 && block("Hardest opponents", list(vs, a, -1), a, `your win rate against`)}
      </div>
    </>
  );
}

// ======================================================================
// Records
// ======================================================================

export function Records({ ms, ctx, q }: { ms: PM[]; ctx: Ctx; q: Query }) {
  const list = inPeriod(ms, q.period, ctx.now);
  const recs = records(list);
  const s = streaks(list);
  const hero = (id: number) => ctx.heroes[id];

  return (
    <div className="pp-stack">
      <PeriodBar count={list.length} />
      <div className="pp-tiles pp-tiles--sm">
        <Tile label="Longest win streak" value={String(s.longestWin)} tone="good" />
        <Tile label="Longest loss streak" value={String(s.longestLoss)} tone="bad" />
        <Tile label="Most matches in a day" value={String(maxPerDay(list))} />
        <Tile label="Perfect games" value={n0(list.filter((m) => m.d === 0 && m.win && m.k + m.a >= 10).length)} sub="Won with 0 deaths, 10+ K+A" />
      </div>
      {recs.length ? (
        <div className="pp-records">
          {recs.map((r) => {
            const h = hero(r.match.hero);
            return (
              <a key={r.label} className="pp-record" href={matchUrl(r.match.id)} target="_blank" rel="noopener noreferrer">
                {h && <HeroImg short={h.short} width={320} className="pp-record__bg" />}
                <span className="pp-record__label" title={r.hint}>
                  {r.label}
                </span>
                <b className="pp-record__value">{r.value}</b>
                <small>
                  {h?.name ?? "Unknown"} · <span className={r.match.win ? "green" : "red"}>{r.match.win ? "Won" : "Lost"}</span>
                  <br />
                  {r.match.k}/{r.match.d}/{r.match.a} · {fullDate(r.match.t, ctx.timeZone)}
                </small>
              </a>
            );
          })}
        </div>
      ) : (
        <div className="panel empty-state">No matches in this period.</div>
      )}
    </div>
  );
}

function maxPerDay(ms: PM[]) {
  const by = new Map<number, number>();
  let best = 0;
  for (const m of ms) {
    const d = Math.floor(m.t / 86400);
    const n = (by.get(d) ?? 0) + 1;
    by.set(d, n);
    best = Math.max(best, n);
  }
  return best;
}

// ======================================================================
// Trends
// ======================================================================

export function Trends({ ms, ctx, clockFn }: { ms: PM[]; ctx: Ctx; clockFn: Clock }) {
  const months = monthly(ms, clockFn);
  const max = Math.max(1, ...months.map((m) => m.games));
  const years = yearly(ms, clockFn);
  const grid = weekHourGrid(ms, clockFn);
  const gridMax = Math.max(1, ...grid.flat().map((c) => c.games));
  const byWeekday = grid.map((row, i) => ({
    key: i,
    label: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i],
    games: row.reduce((n, c) => n + c.games, 0),
    wins: row.reduce((n, c) => n + c.wins, 0),
  }));
  const lengths = groupBy(ms, lengthBucket).sort((a, b) => a.key - b.key);

  if (!ms.length) return <div className="panel empty-state">No matches yet.</div>;

  return (
    <div className="pp-stack">
      <Panel title="Matches per month" aside={<span className="pp-muted">whole career · hover for details</span>}>
        <div className="pp-months" role="list" aria-label="Matches played per month">
          {months.map((m, i) => {
            const [y, mo] = m.key.split("-");
            const label = `${MONTH_SHORT[Number(mo) - 1]} ${y}`;
            // Keep popovers near the chart's edges inside the panel.
            const edge = i < months.length * 0.12 ? " is-start" : i > months.length * 0.88 ? " is-end" : "";
            return (
              <span
                key={m.key}
                className={`pp-months__bar${edge}`}
                role="listitem"
                tabIndex={0}
                aria-label={`${label}: ${m.games} matches${m.games ? `, ${pctText(m)} won` : ""}`}
              >
                <i style={{ height: `${(m.games / max) * 100}%` }}>
                  <span className="pp-months__tip" aria-hidden>
                    <b>{label}</b>
                    <span>
                      {n0(m.games)} {m.games === 1 ? "match" : "matches"}
                    </span>
                    {m.games > 0 && (
                      <span>
                        <span className={wr(m) >= 0.5 ? "green" : "red"}>{pctText(m)}</span> won ·{" "}
                        <span className="green">{n0(m.wins)}</span>–<span className="red">{n0(m.games - m.wins)}</span>
                      </span>
                    )}
                  </span>
                </i>
              </span>
            );
          })}
        </div>
        <div className="pp-months__axis">
          <span>{months[0]?.key.slice(0, 4)}</span>
          <span>{months[months.length - 1]?.key.slice(0, 4)}</span>
        </div>
      </Panel>

      <Panel title="Year by year">
        <div className="pp-scroll">
          <table className="pp-table">
            <thead>
              <tr>
                <th>Year</th>
                <th className="pp-num">Matches</th>
                <th className="pp-num">Win rate</th>
                <th className="pp-num">KDA</th>
                <th className="pp-num pp-hide-sm">GPM / XPM</th>
                <th className="pp-num pp-hide-md">Avg match</th>
                <th className="pp-num pp-hide-md">Heroes</th>
                <th className="pp-hide-sm">Top hero</th>
              </tr>
            </thead>
            <tbody>
              {years.map((y) => (
                <tr key={y.year}>
                  <td className="pp-year">{y.year}</td>
                  <td className="pp-num">{n0(y.games)}</td>
                  <td className="pp-num">
                    <WinRate r={y} />
                  </td>
                  <td className="pp-num">{y.kda.toFixed(2)}</td>
                  <td className="pp-num pp-hide-sm">
                    {y.gpm} / {y.xpm}
                  </td>
                  <td className="pp-num pp-hide-md">{clock(y.avgDur)}</td>
                  <td className="pp-num pp-hide-md">{y.heroCount}</td>
                  <td className="pp-hide-sm">{y.topHero != null && <HeroCell id={y.topHero} ctx={ctx} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="When you play" aside={<span className="pp-muted">your time zone: {ctx.timeZone}</span>}>
        <div className="pp-heat" role="img" aria-label="Heatmap of matches by weekday and hour">
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="pp-heat__hr">
              {h % 3 === 0 ? h : ""}
            </span>
          ))}
          {grid.map((row, wd) => (
            <Row key={wd} label={WEEKDAY_SHORT[wd]}>
              {row.map((c, h) => (
                <span
                  key={h}
                  className="pp-heat__cell"
                  style={{ opacity: c.games ? 0.12 + 0.88 * (c.games / gridMax) : 0.04 }}
                  title={`${WEEKDAY_SHORT[wd]} ${String(h).padStart(2, "0")}:00: ${c.games} matches${c.games ? `, ${pctText(c)} won` : ""}`}
                />
              ))}
            </Row>
          ))}
        </div>
      </Panel>

      <div className="pp-cols pp-cols--even">
        <Panel title="By weekday">
          <TallyList rows={byWeekday} />
        </Panel>
        <Panel title="By match length">
          <TallyList rows={lengths.map((l) => ({ ...l, label: LENGTH_BUCKETS[l.key] }))} />
        </Panel>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="pp-heat__day">{label}</span>
      {children}
    </>
  );
}

// ======================================================================
// Teammates
// ======================================================================

async function MatesTable({ ctx, limit, compact, pros }: { ctx: Ctx; limit?: number; compact?: boolean; pros?: boolean }) {
  const data = await getMates(ctx.accountId).catch(() => null);
  const list = (pros ? data?.pros : data?.peers) ?? [];
  if (!list.length) {
    return (
      <p className="pp-empty">
        {pros ? "No known pro players in this player's matches." : "No regular teammates found."}
      </p>
    );
  }
  const rows = list.slice(0, limit ?? list.length);
  return (
    <div className="pp-scroll">
      <table className="pp-table">
        <thead>
          <tr>
            <th>Player</th>
            <th className="pp-num">With</th>
            <th className="pp-num">Win rate with</th>
            {!compact && (
              <>
                <th className="pp-num pp-hide-sm">Against</th>
                <th className="pp-num pp-hide-sm">Win rate against</th>
                <th className="pp-num pp-hide-md">Last played</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <MateRow key={p.accountId} p={p} ctx={ctx} compact={compact} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MateRow({ p, ctx, compact }: { p: Mate; ctx: Ctx; compact?: boolean }) {
  return (
    <tr>
      <td>
        <Link href={`/players/${p.accountId}`} className="pp-mate">
          <Avatar src={p.avatar} name={p.name} size="sm" />
          <span>
            <b>{p.name}</b>
            {(p.team || p.country) && (
              <small>
                {flag(p.country ?? null)} {p.team}
              </small>
            )}
          </span>
        </Link>
      </td>
      <td className="pp-num">{n0(p.withGames)}</td>
      <td className="pp-num">
        <WinRate r={{ games: p.withGames, wins: p.withWins }} />
      </td>
      {!compact && (
        <>
          <td className="pp-num pp-hide-sm">{n0(p.againstGames)}</td>
          <td className="pp-num pp-hide-sm">
            <WinRate r={{ games: p.againstGames, wins: p.againstWins }} />
          </td>
          <td className="pp-num pp-hide-md">{ago(p.lastPlayed, ctx.now)}</td>
        </>
      )}
    </tr>
  );
}

export function Teammates({ ctx }: { ctx: Ctx }) {
  return (
    <div className="pp-stack">
      <Panel title="Teammates" aside={<span className="pp-muted">all time, most games first</span>}>
        <Suspense fallback={<PanelLoading />}>
          <MatesTable ctx={ctx} />
        </Suspense>
      </Panel>
      <Panel title="Pro players met" aside={<span className="pp-muted">as teammates or opponents</span>}>
        <Suspense fallback={<PanelLoading />}>
          <MatesTable ctx={ctx} pros />
        </Suspense>
      </Panel>
    </div>
  );
}

// ======================================================================
// Breakdown
// ======================================================================

export function Breakdown({ ms, ctx, q }: { ms: PM[]; ctx: Ctx; q: Query }) {
  const list = inPeriod(ms, q.period, ctx.now);
  const queues = groupBy(list, queueOf);
  const modes = groupBy(list, (m) => m.mode);
  const lobbies = groupBy(list, (m) => m.lobby);
  const sides = groupBy(list, (m) => (m.rad ? "Radiant" : "Dire"));
  const party = groupBy(list, (m) => (m.party == null ? null : m.party === 1 ? "Solo" : `Party of ${m.party}`));
  const lanes = groupBy(list, (m) => m.lane);
  const leaver = groupBy(list, (m) => m.leaver);
  const ranks = groupBy(list, (m) => (m.rank ? Math.floor(m.rank / 10) : null)).sort((a, b) => b.key - a.key);
  const MEDALS = ["Herald", "Guardian", "Crusader", "Archon", "Legend", "Ancient", "Divine", "Immortal"];

  return (
    <div className="pp-stack">
      <PeriodBar count={list.length} />
      <div className="pp-grid3">
        <Panel title="Queue">
          <TallyList rows={queues.map((r) => ({ ...r, label: QUEUES[r.key as Queue] }))} />
        </Panel>
        <Panel title="Game mode">
          <TallyList rows={modes.map((r) => ({ ...r, label: GAME_MODES[r.key] ?? `Mode ${r.key}` }))} />
        </Panel>
        <Panel title="Lobby">
          <TallyList rows={lobbies.map((r) => ({ ...r, label: LOBBIES[r.key] ?? `Lobby ${r.key}` }))} />
        </Panel>
        <Panel title="Side">
          <TallyList rows={sides.map((r) => ({ ...r, label: r.key }))} />
        </Panel>
        <Panel title="Party size">
          <TallyList rows={party.map((r) => ({ ...r, label: r.key }))} empty="Party size isn't recorded for these matches." />
        </Panel>
        <Panel title="Lane">
          <TallyList
            rows={lanes.map((r) => ({ ...r, label: LANES[r.key] ?? `Lane ${r.key}` }))}
            empty="Lanes are known only for matches OpenDota has parsed."
          />
        </Panel>
        <Panel title="Match skill" aside={<span className="pp-muted">average rank in the match</span>}>
          <TallyList
            rows={ranks.map((r) => ({ ...r, label: MEDALS[r.key - 1] ?? "Unknown" }))}
            empty="Average rank isn't recorded for these matches."
          />
        </Panel>
        <Panel title="Leaver status">
          <TallyList rows={leaver.map((r) => ({ ...r, label: LEAVER[r.key] ?? `Status ${r.key}` }))} />
        </Panel>
        <Panel title="Match length">
          <TallyList
            rows={groupBy(list, lengthBucket)
              .sort((a, b) => a.key - b.key)
              .map((r) => ({ ...r, label: LENGTH_BUCKETS[r.key] }))}
          />
        </Panel>
      </div>

      <h2 className="wl-heading">All time</h2>
      <Suspense fallback={<PanelLoading />}>
        <Extras ctx={ctx} />
      </Suspense>
    </div>
  );
}

const TOTAL_ROWS: { field: string; label: string; avg?: boolean; digits?: number; hint?: string }[] = [
  { field: "actions_per_min", label: "Actions per minute", avg: true },
  { field: "lane_efficiency_pct", label: "Lane efficiency", avg: true, hint: "% of max possible gold in the first 10 minutes" },
  { field: "stuns", label: "Stun seconds dealt", avg: true, digits: 1 },
  { field: "hero_healing", label: "Healing", avg: true },
  { field: "tower_damage", label: "Tower damage", avg: true },
  { field: "denies", label: "Denies", avg: true, digits: 1 },
  { field: "neutral_kills", label: "Neutral creeps killed", avg: true, digits: 1 },
  { field: "purchase_ward_observer", label: "Observer wards bought", avg: true, digits: 1 },
  { field: "purchase_ward_sentry", label: "Sentry wards bought", avg: true, digits: 1 },
  { field: "purchase_tpscroll", label: "TP scrolls bought", avg: true, digits: 1 },
  { field: "pings", label: "Map pings", avg: true, digits: 1 },
  { field: "tower_kills", label: "Towers destroyed", avg: true, digits: 2 },
  { field: "courier_kills", label: "Couriers killed", digits: 0 },
  { field: "purchase_gem", label: "Gems bought", digits: 0 },
  { field: "purchase_rapier", label: "Divine Rapiers bought", digits: 0 },
];

async function Extras({ ctx }: { ctx: Ctx }) {
  const ex = await getPlayerExtras(ctx.accountId).catch(() => null);
  if (!ex) return <div className="panel empty-state">Couldn&apos;t load lifetime stats right now.</div>;
  const totals = TOTAL_ROWS.filter((r) => ex.totals[r.field]?.n);
  return (
    <div className="pp-grid3">
      {totals.length > 0 && (
        <Panel title="Per-match averages" aside={<span className="pp-muted">analysed matches</span>}>
          <table className="pp-table pp-tally">
            <tbody>
              {totals.map((r) => {
                const t = ex.totals[r.field];
                const v = r.avg ? t.sum / t.n : t.sum;
                return (
                  <tr key={r.field}>
                    <td title={r.hint}>
                      {r.label}
                      {!r.avg && <small> (total)</small>}
                    </td>
                    <td className="pp-num">
                      {r.digits != null ? v.toLocaleString("en-US", { maximumFractionDigits: r.digits }) : n0(v)}
                      {r.field === "lane_efficiency_pct" ? "%" : ""}
                    </td>
                    <td className="pp-num pp-muted">{n0(t.n)} games</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}
      <Panel title="Regions">
        <TallyList rows={ex.regions.map((r) => ({ ...r, label: r.key }))} />
      </Panel>
      <Panel title="Patches" aside={<span className="pp-muted">newest first</span>}>
        <div className="pp-tall">
          <TallyList rows={ex.patches.map((r) => ({ ...r, label: r.key }))} />
        </div>
      </Panel>
      {ex.words.length > 0 && (
        <Panel title="Most typed in chat" className="pp-span2">
          <div className="pp-words">
            {ex.words.map((w, i) => (
              <span key={w.word} style={{ fontSize: `${Math.max(12, 26 - i * 0.6)}px` }} title={`${w.count} times`}>
                {w.word}
                <small>{n0(w.count)}</small>
              </span>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
