// Small building blocks shared by the profile's tabs (server components).

import Link from "next/link";
import { HeroImg } from "@/components/HeroImg";
import { rankName, STEAM_CDN } from "@/lib/dota";
import type { Hero } from "@/lib/opendota";
import type { ItemInfo, PM } from "@/lib/player";
import { clock, GAME_MODES, kdaRatio, LOBBIES, queueOf, QUEUES, wr, type WL } from "@/lib/playerStats";

export type Ctx = {
  accountId: number;
  heroes: Record<number, Hero>;
  items: Record<number, ItemInfo>;
  now: number; // ms
  timeZone: string;
};

export const n0 = (n: number) => Math.round(n).toLocaleString("en-US");
export const n1 = (n: number) => n.toFixed(1);
export const pctText = (r: WL, digits = 1) => `${(wr(r) * 100).toFixed(digits)}%`;

export function ago(t: number, now: number) {
  const s = Math.max(0, now / 1000 - t);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hours ago`;
  const d = Math.round(s / 86400);
  if (d < 31) return `${d} day${d === 1 ? "" : "s"} ago`;
  const mo = Math.round(d / 30.4);
  if (mo < 12) return `${mo} month${mo === 1 ? "" : "s"} ago`;
  const y = Math.round(d / 365);
  return `${y} year${y === 1 ? "" : "s"} ago`;
}

export function fullDate(t: number, timeZone: string) {
  return new Date(t * 1000).toLocaleString("en-US", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function flag(code: string | null) {
  if (!code || !/^[A-Z]{2}$/.test(code)) return null;
  return String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

/** Win rate as a number and a thin bar, colored by which side of 50% it falls. */
export function WinRate({ r, digits = 1 }: { r: WL; digits?: number }) {
  const v = wr(r);
  const tone = r.games === 0 ? "" : v >= 0.5 ? " is-up" : " is-down";
  return (
    <span className={`pp-wr${tone}`}>
      <span className="pp-wr__num">{r.games ? pctText(r, digits) : "–"}</span>
      <span className="pp-wr__bar" aria-hidden>
        <i style={{ width: `${v * 100}%` }} />
      </span>
    </span>
  );
}

/** Share bar for "how much of the total" (neutral gold). */
export function ShareBar({ value }: { value: number }) {
  return (
    <span className="pp-share" aria-hidden>
      <i style={{ width: `${Math.min(100, value * 100)}%` }} />
    </span>
  );
}

export function HeroCell({ id, ctx, sub }: { id: number; ctx: Ctx; sub?: React.ReactNode }) {
  const h = ctx.heroes[id];
  return (
    <span className="pp-herocell">
      {h ? (
        <Link href={`/heroes/${h.short}`} className="pp-herocell__img" tabIndex={-1} aria-hidden>
          <HeroImg short={h.short} width={64} />
        </Link>
      ) : (
        <span className="pp-herocell__img pp-herocell__img--blank" />
      )}
      <span className="pp-herocell__txt">
        {h ? <Link href={`/heroes/${h.short}`}>{h.name}</Link> : <span>Unknown hero</span>}
        {sub && <small>{sub}</small>}
      </span>
    </span>
  );
}

function itemImg(name: string) {
  return `${STEAM_CDN}/apps/dota2/images/dota_react/items/${name}.png`;
}

export function Items({ m, ctx }: { m: PM; ctx: Ctx }) {
  if (!m.items.length) return <span className="pp-items pp-items--none">No item data</span>;
  const neutral = m.nt ? ctx.items[m.nt] : null;
  return (
    <span className="pp-items">
      {m.items.map((id, i) => {
        const it = id ? ctx.items[id] : null;
        return it ? (
          <img key={i} src={itemImg(it.name)} alt={it.dname} title={it.dname} width={33} height={24} loading="lazy" />
        ) : (
          <span key={i} className="pp-items__empty" />
        );
      })}
      {neutral && (
        <img
          className="pp-items__neutral"
          src={itemImg(neutral.name)}
          alt={neutral.dname}
          title={`Neutral: ${neutral.dname}`}
          width={24}
          height={24}
          loading="lazy"
        />
      )}
    </span>
  );
}

export function matchType(m: PM) {
  const q = queueOf(m);
  const mode = GAME_MODES[m.mode] ?? "Unknown";
  if (q === "turbo") return { queue: "Turbo", mode: "Turbo" };
  return { queue: q === "other" ? (LOBBIES[m.lobby] ?? "Other") : QUEUES[q], mode };
}

export const matchUrl = (id: number) => `/matches/${id}`;

/** One row of a match list. `compact` drops the stat columns for narrow panels. */
export function MatchRow({ m, ctx, compact }: { m: PM; ctx: Ctx; compact?: boolean }) {
  const type = matchType(m);
  const abandoned = m.leaver > 0;
  return (
    <tr className={m.win ? "is-win" : "is-loss"}>
      <td>
        <HeroCell id={m.hero} ctx={ctx} sub={m.rank ? rankName(m.rank) : m.lvl ? `Level ${m.lvl}` : undefined} />
      </td>
      <td>
        {/* The ::after of this link stretches over the whole row, so any click on the row opens the match. */}
        <Link className={`pp-result pp-rowlink ${m.win ? "green" : "red"}`} href={matchUrl(m.id)} title="Open match details">
          {m.win ? "Won" : "Lost"}
        </Link>
        <small title={fullDate(m.t, ctx.timeZone)}>{ago(m.t, ctx.now)}</small>
      </td>
      <td>
        <span>{type.queue}</span>
        <small>
          {type.mode}
          {m.party && m.party > 1 ? ` · party of ${m.party}` : m.party === 1 ? " · solo" : ""}
        </small>
      </td>
      <td className="pp-num">
        {clock(m.dur)}
        {abandoned && <small className="red">Left early</small>}
      </td>
      <td className="pp-num">
        <span className="pp-kda">
          {m.k}/<span className="red">{m.d}</span>/{m.a}
        </span>
        <small>{kdaRatio(m.k, m.d, m.a).toFixed(1)} KDA</small>
      </td>
      {!compact && (
        <>
          <td className="pp-num pp-hide-sm">
            {m.gpm}
            <small>{m.xpm} XPM</small>
          </td>
          <td className="pp-num pp-hide-md">
            {m.lh}
            <small>{m.dn} denies</small>
          </td>
          <td className="pp-num pp-hide-md">{m.hd != null ? n0(m.hd) : "–"}</td>
        </>
      )}
      <td className="pp-hide-sm">
        <Items m={m} ctx={ctx} />
      </td>
    </tr>
  );
}

export function MatchTable({ ms, ctx, compact }: { ms: PM[]; ctx: Ctx; compact?: boolean }) {
  return (
    <div className="pp-scroll">
      <table className="pp-table pp-matches">
        <thead>
          <tr>
            <th>Hero</th>
            <th>Result</th>
            <th>Type</th>
            <th className="pp-num">Duration</th>
            <th className="pp-num">K/D/A</th>
            {!compact && (
              <>
                <th className="pp-num pp-hide-sm">GPM</th>
                <th className="pp-num pp-hide-md">Last hits</th>
                <th className="pp-num pp-hide-md">Hero dmg</th>
              </>
            )}
            <th className="pp-hide-sm">Items</th>
          </tr>
        </thead>
        <tbody>
          {ms.map((m) => (
            <MatchRow key={m.id} m={m} ctx={ctx} compact={compact} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Panel({
  title,
  aside,
  children,
  className = "",
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel pp-panel ${className}`}>
      <header className="pp-panel__head">
        <h2>{title}</h2>
        {aside && <div className="pp-panel__aside">{aside}</div>}
      </header>
      {children}
    </section>
  );
}

/** Rows of label · games · win rate, with a share-of-games bar. */
export function TallyList({
  rows,
  total,
  empty = "No data yet.",
}: {
  rows: { label: React.ReactNode; games: number; wins: number; key: string | number }[];
  total?: number;
  empty?: string;
}) {
  if (!rows.length) return <p className="pp-empty">{empty}</p>;
  const sum = total ?? rows.reduce((s, r) => s + r.games, 0);
  return (
    <table className="pp-table pp-tally">
      <thead>
        <tr>
          <th />
          <th className="pp-num">Matches</th>
          <th className="pp-num">Win rate</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td>{r.label}</td>
            <td className="pp-num">
              {n0(r.games)}
              <ShareBar value={sum ? r.games / sum : 0} />
            </td>
            <td className="pp-num">
              <WinRate r={r} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
