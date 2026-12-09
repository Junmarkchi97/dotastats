// Sections of the match page (server components).

import Link from "next/link";
import { HeroImg } from "@/components/HeroImg";
import { RankMedal } from "@/components/RankMedal";
import { rankName, STEAM_CDN } from "@/lib/dota";
import type { AbilityInfo, Match, MatchEvent, MatchPlayer } from "@/lib/match";
import type { Hero } from "@/lib/opendota";
import type { ItemInfo } from "@/lib/player";
import { kdaRatio } from "@/lib/playerStats";
import { abilityTipKey, itemTipKey } from "@/lib/tips";
import { Panel } from "../../players/[accountId]/ui";

export type MCtx = {
  heroes: Record<number, Hero>;
  items: Record<number, ItemInfo>;
  abilities: Record<number, AbilityInfo>;
  bySlot: Map<number, MatchPlayer>;
};

// ---------- Formatting ----------

const pad = (n: number) => String(n).padStart(2, "0");

/** Game clock: 37:58, 1:16:22, or -1:27 before the horn. */
export function gameTime(s: number) {
  const neg = s < 0;
  const a = Math.abs(Math.round(s));
  const h = Math.floor(a / 3600);
  const m = Math.floor((a % 3600) / 60);
  const body = h ? `${h}:${pad(m)}:${pad(a % 60)}` : `${m}:${pad(a % 60)}`;
  return neg ? `-${body}` : body;
}

export const n0 = (n: number) => Math.round(n).toLocaleString("en-US");

/** 17,612 → 17.6k */
export function short(n: number) {
  const a = Math.abs(n);
  if (a >= 1000) return `${(n / 1000).toFixed(a >= 100000 ? 0 : 1)}k`;
  return String(Math.round(n));
}

function itemImg(name: string) {
  return `${STEAM_CDN}/apps/dota2/images/dota_react/items/${name}.png`;
}

export function playerName(p: MatchPlayer) {
  return p.proName || p.name || "Anonymous";
}

// ---------- Small pieces ----------

function HeroPortrait({ p, ctx, size = 64 }: { p: MatchPlayer; ctx: MCtx; size?: number }) {
  const h = ctx.heroes[p.hero];
  return (
    <span className="mt-portrait" style={{ width: size }}>
      {h ? <HeroImg short={h.short} width={size} alt={h.name} focusable /> : <span className="mt-portrait__blank" />}
      <span className="mt-portrait__lvl" title="Level">
        {p.level}
      </span>
    </span>
  );
}

export function HeroIcon({ id, ctx, size = 40 }: { id: number; ctx: MCtx; size?: number }) {
  const h = ctx.heroes[id];
  if (!h) return <span className="mt-heroicon mt-heroicon--blank" style={{ width: size }} />;
  return (
    <span className="mt-heroicon" style={{ width: size }}>
      <HeroImg short={h.short} width={size} alt={h.name} />
    </span>
  );
}

function PlayerLink({ p, ctx }: { p: MatchPlayer; ctx: MCtx }) {
  const name = playerName(p);
  const hero = ctx.heroes[p.hero]?.name ?? "Unknown hero";
  return (
    <span className="mt-player">
      {p.accountId ? (
        <Link href={`/players/${p.accountId}`} className="mt-player__name" title={name}>
          {name}
        </Link>
      ) : (
        <span className="mt-player__name is-anon">{name}</span>
      )}
      <small>
        {hero}
        {p.rankTier ? ` · ${rankName(p.rankTier)}` : ""}
      </small>
    </span>
  );
}

function Item({ id, ctx, size = "md", label }: { id: number | null; ctx: MCtx; size?: "md" | "sm"; label?: string }) {
  const it = id ? ctx.items[id] : null;
  if (!it) return <span className={`mt-item mt-item--${size} is-empty`} />;
  return (
     
    <img
      className={`mt-item mt-item--${size}`}
      src={itemImg(it.name)}
      alt={label ? `${label}: ${it.dname}` : it.dname}
      data-tip={itemTipKey(it.name)}
      loading="lazy"
    />
  );
}

function Items({ p, ctx }: { p: MatchPlayer; ctx: MCtx }) {
  const hasBackpack = p.backpack.some(Boolean);
  return (
    <div className="mt-items">
      <div className="mt-items__main">
        {p.items.map((id, i) => (
          <Item key={i} id={id} ctx={ctx} />
        ))}
        <span className="mt-items__neutral">
          <Item id={p.neutral} ctx={ctx} label="Neutral" />
          {p.enchant && <Item id={p.enchant} ctx={ctx} size="sm" label="Enchantment" />}
        </span>
        <span className="mt-items__buffs">
          { }
          <img
            src={itemImg("ultimate_scepter")}
            alt={p.scepter ? "Aghanim's Scepter upgrade" : "No Aghanim's Scepter"}
            data-tip={itemTipKey("ultimate_scepter")}
            className={p.scepter ? "is-on" : ""}
            loading="lazy"
          />
          { }
          <img
            src={itemImg("aghanims_shard")}
            alt={p.shard ? "Aghanim's Shard upgrade" : "No Aghanim's Shard"}
            data-tip={itemTipKey("aghanims_shard")}
            className={p.shard ? "is-on" : ""}
            loading="lazy"
          />
        </span>
      </div>
      {hasBackpack && (
        <div className="mt-items__backpack" title="Backpack">
          {p.backpack.map((id, i) => (
            <Item key={i} id={id || null} ctx={ctx} size="sm" label="Backpack" />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Header ----------

/** Set bits in a tower/barracks status mask = buildings still standing. */
const standing = (mask: number) => mask.toString(2).replace(/0/g, "").length;

function averageRank(players: MatchPlayer[]) {
  const ranked = players.filter((p) => p.rankTier && p.rankTier >= 11);
  if (!ranked.length) return null;
  // Medal × 5 + stars, so Divine 5 sits just below Immortal.
  const lin = ranked.reduce((s, p) => s + Math.floor(p.rankTier! / 10) * 5 + Math.min(5, p.rankTier! % 10 || 5), 0) / ranked.length;
  const medal = Math.min(8, Math.floor((lin - 1) / 5));
  const star = Math.max(1, Math.round(lin - medal * 5));
  return medal >= 8 ? 80 : medal * 10 + Math.min(5, star);
}

function Side({ m, radiant }: { m: Match; radiant: boolean }) {
  const t = radiant ? m.radiantTeam : m.direTeam;
  const won = radiant === m.radiantWin;
  const towers = standing(radiant ? m.towers.radiant : m.towers.dire);
  const rax = standing(radiant ? m.barracks.radiant : m.barracks.dire);
  const label = radiant ? "Radiant" : "Dire";
  const inner = (
    <>
      {t?.logo && (
         
        <img className="mt-side__logo" src={t.logo} alt="" loading="lazy" />
      )}
      <span className="mt-side__team">{t?.name ?? label}</span>
      {t && <span className="mt-side__label">{label}</span>}
      <span className={`mt-side__result ${won ? "green" : "red"}`}>{won ? "Victory" : "Defeat"}</span>
      <span className="mt-side__buildings" title="Buildings still standing at the end">
        {towers}/11 towers · {rax}/6 barracks
      </span>
    </>
  );
  return (
    <div className={`mt-side mt-side--${radiant ? "radiant" : "dire"}${won ? " is-win" : ""}`}>
      {t?.id ? (
        <Link href={`/teams/${t.id}`} className="mt-side__link">
          {inner}
        </Link>
      ) : (
        inner
      )}
    </div>
  );
}

export function MatchHeader({
  m,
  modeName,
  lobbyName,
  region,
  patch,
  when,
  ago,
}: {
  m: Match;
  modeName: string;
  lobbyName: string;
  region: string | null;
  patch: string | null;
  when: string;
  ago: string;
}) {
  const avg = averageRank(m.players);
  return (
    <header className="frame mt-head">
      <span className="frame__tab">Match</span>
      <div className={`mt-banner ${m.radiantWin ? "is-radiant" : "is-dire"}`}>
        {m.radiantWin ? m.radiantTeam?.name ?? "Radiant" : m.direTeam?.name ?? "Dire"} Victory
      </div>

      <div className="mt-score">
        <Side m={m} radiant />
        <div className="mt-center">
          <span className="mt-center__mode">{modeName}</span>
          <div className="mt-center__nums">
            <b className="mt-center__k is-radiant">{m.radiantScore}</b>
            <span className="mt-center__dur">{gameTime(m.duration)}</span>
            <b className="mt-center__k is-dire">{m.direScore}</b>
          </div>
          <span className="mt-center__when" title={when}>
            Ended {ago}
          </span>
        </div>
        <Side m={m} radiant={false} />
      </div>

      <dl className="mt-meta">
        <div>
          <dt>Match ID</dt>
          <dd>{m.id}</dd>
        </div>
        <div>
          <dt>Lobby</dt>
          <dd>{lobbyName}</dd>
        </div>
        {region && (
          <div>
            <dt>Region</dt>
            <dd>{region}</dd>
          </div>
        )}
        {patch && (
          <div>
            <dt>Patch</dt>
            <dd>{patch}</dd>
          </div>
        )}
        {m.firstBlood != null && m.firstBlood > 0 && (
          <div>
            <dt>First blood</dt>
            <dd>{gameTime(m.firstBlood)}</dd>
          </div>
        )}
        <div>
          <dt>Played</dt>
          <dd>{when}</dd>
        </div>
        {m.league && (
          <div>
            <dt>League</dt>
            <dd>{m.league}</dd>
          </div>
        )}
        {avg && (
          <div className="mt-meta__rank">
            <dt>Avg rank</dt>
            <dd>
              <RankMedal rankTier={avg} size={34} />
              {rankName(avg)}
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-head__foot">
        {!m.parsed ? (
          <p className="mt-note">
            This replay hasn&apos;t been parsed, so graphs, laning, vision and the timeline aren&apos;t available.{" "}
            <a href={`https://www.opendota.com/matches/${m.id}`} target="_blank" rel="noopener noreferrer">
              Request a parse on OpenDota
            </a>
            , then check back in a few minutes.
          </p>
        ) : (
          <span />
        )}
        <nav className="pp-ext" aria-label="This match elsewhere">
          <a href={`https://www.opendota.com/matches/${m.id}`} target="_blank" rel="noopener noreferrer">
            OpenDota
          </a>
          <a href={`https://www.dotabuff.com/matches/${m.id}`} target="_blank" rel="noopener noreferrer">
            Dotabuff
          </a>
          <a href={`https://stratz.com/matches/${m.id}`} target="_blank" rel="noopener noreferrer">
            STRATZ
          </a>
        </nav>
      </div>
    </header>
  );
}

// ---------- Highlights ----------

export function Highlights({ m, ctx }: { m: Match; ctx: MCtx }) {
  const best = (label: string, value: (p: MatchPlayer) => number, fmt: (v: number) => string = n0) => {
    const p = [...m.players].sort((a, b) => value(b) - value(a))[0];
    return p && value(p) > 0 ? { label, p, value: fmt(value(p)) } : null;
  };
  const cards = [
    best("Most kills", (p) => p.k),
    best("Most assists", (p) => p.a),
    best("Best KDA", (p) => kdaRatio(p.k, p.d, p.a), (v) => v.toFixed(1)),
    best("Highest net worth", (p) => p.nw),
    best("Most hero damage", (p) => p.hd),
    best("Most tower damage", (p) => p.td),
    best("Most healing", (p) => p.hh),
    best("Most last hits", (p) => p.lh),
  ].filter((c) => c != null);

  return (
    <div className="pp-records mt-highlights">
      {cards.map((c) => {
        const h = ctx.heroes[c.p.hero];
        return (
          <div key={c.label} className={`pp-record mt-highlight ${c.p.radiant ? "is-radiant" : "is-dire"}`}>
            {h && <HeroImg short={h.short} width={320} className="pp-record__bg" popover={false} />}
            <span className="pp-record__label">{c.label}</span>
            <b className="pp-record__value">{c.value}</b>
            <small>
              {h?.name ?? "Unknown"} · {playerName(c.p)}
            </small>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Scoreboard ----------

const PARTY_COLORS = ["#d7b45e", "#74b3ea", "#c77dff", "#6cbf47", "#e0855b"];

/** Party id → color, for groups of 2+ queued together. */
export function partyColors(players: MatchPlayer[]) {
  const counts = new Map<number, number>();
  for (const p of players) if (p.partyId != null) counts.set(p.partyId, (counts.get(p.partyId) ?? 0) + 1);
  const out = new Map<number, string>();
  let i = 0;
  for (const p of players) {
    if (p.partyId == null || (counts.get(p.partyId) ?? 0) < 2 || out.has(p.partyId)) continue;
    out.set(p.partyId, PARTY_COLORS[i++ % PARTY_COLORS.length]);
  }
  return out;
}

const LEAVER: Record<number, string> = { 2: "Disconnected too long", 3: "Abandoned", 4: "AFK", 5: "Never connected", 6: "Never connected" };

type Col = { key: string; label: string; title: string; get: (p: MatchPlayer) => number; fmt?: (v: number) => string; low?: boolean; cls?: string };

const COLS: Col[] = [
  { key: "k", label: "K", title: "Kills", get: (p) => p.k },
  { key: "d", label: "D", title: "Deaths", get: (p) => p.d, low: true },
  { key: "a", label: "A", title: "Assists", get: (p) => p.a },
  { key: "lh", label: "LH", title: "Last hits", get: (p) => p.lh },
  { key: "dn", label: "DN", title: "Denies", get: (p) => p.dn, cls: "pp-hide-md" },
  { key: "nw", label: "Net", title: "Net worth", get: (p) => p.nw, fmt: short },
  { key: "gpm", label: "GPM", title: "Gold per minute", get: (p) => p.gpm },
  { key: "xpm", label: "XPM", title: "Experience per minute", get: (p) => p.xpm, cls: "pp-hide-md" },
  { key: "hd", label: "HD", title: "Hero damage", get: (p) => p.hd, fmt: short },
  { key: "td", label: "TD", title: "Tower damage", get: (p) => p.td, fmt: short, cls: "pp-hide-md" },
  { key: "hh", label: "HH", title: "Hero healing", get: (p) => p.hh, fmt: short, cls: "pp-hide-md" },
];

export function Scoreboard({ m, radiant, ctx, parties }: { m: Match; radiant: boolean; ctx: MCtx; parties: Map<number, string> }) {
  const team = m.players.filter((p) => p.radiant === radiant);
  const won = radiant === m.radiantWin;
  const name = (radiant ? m.radiantTeam?.name : m.direTeam?.name) ?? (radiant ? "Radiant" : "Dire");
  // Best value in the whole match for each column, to highlight.
  const top = Object.fromEntries(
    COLS.map((c) => {
      const vals = m.players.map(c.get);
      return [c.key, c.low ? Math.min(...vals) : Math.max(...vals)];
    }),
  );
  const sum = (f: (p: MatchPlayer) => number) => team.reduce((s, p) => s + f(p), 0);

  return (
    <Panel
      title={name}
      className={`mt-board mt-board--${radiant ? "radiant" : "dire"}`}
      aside={won ? <span className="mt-winner">Winner</span> : <span className="pp-muted">{radiant ? "Radiant" : "Dire"}</span>}
    >
      <div className="pp-scroll">
        <table className="pp-table mt-table">
          <thead>
            <tr>
              <th>Player</th>
              {COLS.map((c) => (
                <th key={c.key} className={`pp-num ${c.cls ?? ""}`} title={c.title}>
                  {c.label}
                </th>
              ))}
              <th>Items</th>
            </tr>
          </thead>
          <tbody>
            {team.map((p) => {
              const party = p.partyId != null ? parties.get(p.partyId) : undefined;
              return (
                <tr key={p.slot} style={party ? ({ "--party": party } as React.CSSProperties) : undefined} className={party ? "has-party" : ""}>
                  <td>
                    <span className="mt-who">
                      <HeroPortrait p={p} ctx={ctx} />
                      <PlayerLink p={p} ctx={ctx} />
                      {p.rankTier ? (
                        <span className="mt-who__rank pp-hide-sm">
                          <RankMedal rankTier={p.rankTier} size={30} />
                        </span>
                      ) : null}
                    </span>
                    {LEAVER[p.leaver] && <small className="red mt-leaver">{LEAVER[p.leaver]}</small>}
                  </td>
                  {COLS.map((c) => {
                    const v = c.get(p);
                    const isTop = v === top[c.key] && (c.low || v > 0);
                    return (
                      <td
                        key={c.key}
                        className={`pp-num mt-stat-${c.key} ${c.cls ?? ""}${isTop ? " is-top" : ""}`}
                        title={`${c.title}: ${n0(v)}${isTop ? " (best in the match)" : ""}`}
                      >
                        {c.fmt ? c.fmt(v) : n0(v)}
                      </td>
                    );
                  })}
                  <td>
                    <Items p={p} ctx={ctx} />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td className="pp-muted">Team total</td>
              {COLS.map((c) => (
                <td key={c.key} className={`pp-num ${c.cls ?? ""}`}>
                  {c.fmt ? c.fmt(sum(c.get)) : n0(sum(c.get))}
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </Panel>
  );
}

// ---------- Advantage graph ----------

function niceMax(v: number) {
  const steps = [1000, 2000, 5000, 10000, 15000, 20000, 30000, 40000, 60000, 80000, 100000];
  return steps.find((s) => s >= v) ?? Math.ceil(v / 20000) * 20000;
}

export function AdvantageGraph({ m }: { m: Match }) {
  const gold = m.goldAdv;
  const xp = m.xpAdv;
  const n = gold.length;
  if (n < 2) return null;
  const W = 1000;
  const H = 260;
  const mid = H / 2;
  const max = niceMax(Math.max(1, ...gold.map(Math.abs), ...xp.map(Math.abs)));
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => mid - (v / max) * mid;
  const line = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const area = `M0,${mid}` + gold.map((v, i) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("") + `L${W},${mid}Z`;
  const ticks = Array.from({ length: Math.floor((n - 1) / 10) + 1 }, (_, i) => i * 10);
  const final = gold[n - 1];

  return (
    <Panel
      title="Gold & experience advantage"
      aside={
        <span className="mt-legend">
          <span className="mt-legend__gold">Gold</span>
          <span className="mt-legend__xp">Experience</span>
        </span>
      }
    >
      <div className="mt-graph">
        <div className="mt-graph__y" aria-hidden>
          <span className="green">+{short(max)}</span>
          <span>0</span>
          <span className="red">+{short(max)}</span>
        </div>
        <div className="mt-graph__plot">
          <span className="mt-graph__side mt-graph__side--top">Radiant ahead</span>
          <span className="mt-graph__side mt-graph__side--bottom">Dire ahead</span>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Gold advantage over time. Final: ${final >= 0 ? "Radiant" : "Dire"} +${n0(Math.abs(final))} gold.`}>
            <defs>
              <clipPath id="mt-top">
                <rect x="0" y="0" width={W} height={mid} />
              </clipPath>
              <clipPath id="mt-bottom">
                <rect x="0" y={mid} width={W} height={mid} />
              </clipPath>
            </defs>
            {ticks.map((t) => (
              <line key={t} x1={x(t)} x2={x(t)} y1={0} y2={H} className="mt-graph__grid" />
            ))}
            <line x1={0} x2={W} y1={mid} y2={mid} className="mt-graph__zero" />
            <path d={area} clipPath="url(#mt-top)" className="mt-graph__area is-radiant" />
            <path d={area} clipPath="url(#mt-bottom)" className="mt-graph__area is-dire" />
            {xp.length > 1 && <path d={line(xp)} className="mt-graph__xp" />}
            <path d={line(gold)} className="mt-graph__gold" />
          </svg>
          <div className="mt-graph__hover">
            {gold.map((g, i) => {
              const e = xp[i] ?? 0;
              const edge = i < n * 0.15 ? " is-start" : i > n * 0.85 ? " is-end" : "";
              return (
                <span key={i} className={`mt-graph__col${edge}`} tabIndex={0} aria-label={`Minute ${i}: gold ${g}, experience ${e}`}>
                  <span className="mt-graph__dot" style={{ top: `${(y(g) / H) * 100}%` }} />
                  <span className="mt-tip" aria-hidden>
                    <b>{i}:00</b>
                    <span>
                      Gold: <span className={g >= 0 ? "green" : "red"}>{g >= 0 ? "Radiant" : "Dire"} +{n0(Math.abs(g))}</span>
                    </span>
                    <span>
                      XP: <span className={e >= 0 ? "green" : "red"}>{e >= 0 ? "Radiant" : "Dire"} +{n0(Math.abs(e))}</span>
                    </span>
                  </span>
                </span>
              );
            })}
          </div>
        </div>
        <div className="mt-graph__x" aria-hidden>
          {ticks.map((t) => (
            <span key={t} style={{ left: `${(t / (n - 1)) * 100}%` }}>
              {t}:00
            </span>
          ))}
        </div>
      </div>
    </Panel>
  );
}

// ---------- Bars ----------

export function StatBars({ m, ctx, title, get, fmt = n0 }: { m: Match; ctx: MCtx; title: string; get: (p: MatchPlayer) => number; fmt?: (v: number) => string }) {
  const rows = [...m.players].sort((a, b) => get(b) - get(a));
  const max = Math.max(1, ...rows.map(get));
  const total = (r: boolean) => m.players.filter((p) => p.radiant === r).reduce((s, p) => s + get(p), 0);
  const rad = total(true);
  const dire = total(false);
  return (
    <Panel title={title}>
      <div className="mt-split" title={`Radiant ${n0(rad)} · Dire ${n0(dire)}`}>
        <span className="mt-split__r" style={{ flexGrow: rad || 1 }}>
          {fmt(rad)}
        </span>
        <span className="mt-split__d" style={{ flexGrow: dire || 1 }}>
          {fmt(dire)}
        </span>
      </div>
      <ul className="mt-bars">
        {rows.map((p) => (
          <li key={p.slot} className={p.radiant ? "is-radiant" : "is-dire"}>
            <HeroIcon id={p.hero} ctx={ctx} size={44} />
            <span className="mt-bars__track">
              <i style={{ width: `${(get(p) / max) * 100}%` }} />
            </span>
            <b>{fmt(get(p))}</b>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ---------- Draft ----------

export function Draft({ m, ctx }: { m: Match; ctx: MCtx }) {
  if (!m.picksBans.length) return null;
  const picks = m.picksBans.filter((p) => p.pick).length;
  return (
    <Panel title="Draft" aside={<span className="pp-muted">{picks} picks · {m.picksBans.length - picks} bans, in order</span>}>
      <div className="pp-scroll">
        <div className="mt-draft" style={{ gridTemplateColumns: `90px repeat(${m.picksBans.length}, minmax(46px, 1fr))` }}>
          <span className="mt-draft__team is-radiant" style={{ gridRow: 1 }}>
            Radiant
          </span>
          <span className="mt-draft__team is-dire" style={{ gridRow: 2 }}>
            Dire
          </span>
          {m.picksBans.map((d, i) => (
            <span
              key={i}
              className={`mt-draft__cell ${d.pick ? "is-pick" : "is-ban"}`}
              style={{ gridColumn: i + 2, gridRow: d.radiant ? 1 : 2 }}
              title={`${i + 1}. ${d.radiant ? "Radiant" : "Dire"} ${d.pick ? "picked" : "banned"} ${ctx.heroes[d.hero]?.name ?? "a hero"}`}
            >
              <HeroIcon id={d.hero} ctx={ctx} size={46} />
              <small>
                {i + 1} · {d.pick ? "Pick" : "Ban"}
              </small>
            </span>
          ))}
        </div>
      </div>
    </Panel>
  );
}

// ---------- Skill builds ----------

export function SkillBuilds({ m, ctx }: { m: Match; ctx: MCtx }) {
  const players = m.players.filter((p) => p.abilities.length);
  if (!players.length) return null;
  const levels = Math.max(...players.map((p) => p.abilities.length));
  return (
    <Panel title="Skill builds" aside={<span className="pp-muted">order of ability points · T = talent · + = attribute bonus</span>}>
      <div className="pp-scroll">
        <table className="pp-table mt-skills">
          <thead>
            <tr>
              <th>Hero</th>
              {Array.from({ length: levels }, (_, i) => (
                <th key={i} className="mt-skills__lvl">
                  {i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.slot} className={p.radiant ? "is-radiant" : "is-dire"}>
                <td>
                  <span className="mt-skills__hero">
                    <HeroIcon id={p.hero} ctx={ctx} size={48} />
                    <span>{playerName(p)}</span>
                  </span>
                </td>
                {Array.from({ length: levels }, (_, i) => {
                  const id = p.abilities[i];
                  const a = id != null ? ctx.abilities[id] : undefined;
                  return (
                    <td key={i} className="mt-skills__cell">
                      {a ? (
                        a.attr ? (
                          <span className="mt-talent is-attr" title={`Level ${i + 1}: attribute bonus`}>
                            +
                          </span>
                        ) : a.talent ? (
                          <span className="mt-talent" data-tip={abilityTipKey(id!)} aria-label={`Level ${i + 1} talent: ${a.dname}`}>
                            T
                          </span>
                        ) : (
                           
                          <img src={`${STEAM_CDN}${a.img}`} alt={`Level ${i + 1}: ${a.dname}`} data-tip={abilityTipKey(id!)} loading="lazy" />
                        )
                      ) : id != null ? (
                        <span className="mt-talent is-unknown" title="Unknown ability">
                          ?
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ---------- Benchmarks ----------

const BENCH: { key: string; label: string; fmt: (v: number) => string }[] = [
  { key: "gold_per_min", label: "GPM", fmt: n0 },
  { key: "xp_per_min", label: "XPM", fmt: n0 },
  { key: "kills_per_min", label: "Kills/min", fmt: (v) => v.toFixed(2) },
  { key: "last_hits_per_min", label: "LH/min", fmt: (v) => v.toFixed(1) },
  { key: "hero_damage_per_min", label: "Dmg/min", fmt: n0 },
  { key: "hero_healing_per_min", label: "Heal/min", fmt: n0 },
  { key: "tower_damage", label: "Tower dmg", fmt: n0 },
];

export function Benchmarks({ m, ctx }: { m: Match; ctx: MCtx }) {
  const players = m.players.filter((p) => p.bench);
  if (!players.length) return null;
  return (
    <Panel title="Benchmarks" aside={<span className="pp-muted">percentile vs. everyone else on the same hero</span>}>
      <div className="pp-scroll">
        <table className="pp-table mt-bench">
          <thead>
            <tr>
              <th>Hero</th>
              {BENCH.map((b) => (
                <th key={b.key} className="pp-num">
                  {b.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.slot} className={p.radiant ? "is-radiant" : "is-dire"}>
                <td>
                  <span className="mt-skills__hero">
                    <HeroIcon id={p.hero} ctx={ctx} size={48} />
                    <span>{playerName(p)}</span>
                  </span>
                </td>
                {BENCH.map((b) => {
                  const v = p.bench?.[b.key];
                  if (!v) return <td key={b.key} className="pp-num pp-muted">–</td>;
                  const pct = Math.round(v.pct * 100);
                  const tone = pct >= 70 ? "is-up" : pct < 30 ? "is-down" : "";
                  return (
                    <td key={b.key} className="pp-num" title={`${b.label}: ${b.fmt(v.raw)}, better than ${pct}% of players on this hero`}>
                      <span className={`mt-pct ${tone}`}>
                        <span className="mt-pct__num">{pct}%</span>
                        <span className="mt-pct__bar">
                          <i style={{ width: `${pct}%` }} />
                        </span>
                        <small>{b.fmt(v.raw)}</small>
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ---------- Laning & support (parsed only) ----------

export function Laning({ m, ctx }: { m: Match; ctx: MCtx }) {
  if (!m.players.some((p) => p.lane || p.obs != null)) return null;
  const dash = (v: number | null, f: (v: number) => string = n0) => (v == null ? "–" : f(v));
  return (
    <Panel title="Laning, vision & support">
      <div className="pp-scroll">
        <table className="pp-table mt-lane">
          <thead>
            <tr>
              <th>Hero</th>
              <th>Lane</th>
              <th className="pp-num" title="Share of the lane's available gold the player collected in the first 10 minutes">
                Lane eff.
              </th>
              <th className="pp-num">Obs / Sen</th>
              <th className="pp-num">Stacks</th>
              <th className="pp-num">Stuns</th>
              <th className="pp-num" title="Share of the team's kills the player took part in">
                Teamfight
              </th>
              <th className="pp-num pp-hide-md">Runes</th>
              <th className="pp-num pp-hide-md">APM</th>
              <th className="pp-num pp-hide-md">Buybacks</th>
            </tr>
          </thead>
          <tbody>
            {m.players.map((p) => (
              <tr key={p.slot} className={p.radiant ? "is-radiant" : "is-dire"}>
                <td>
                  <span className="mt-skills__hero">
                    <HeroIcon id={p.hero} ctx={ctx} size={48} />
                    <span>{playerName(p)}</span>
                  </span>
                </td>
                <td>{p.lane ?? "–"}</td>
                <td className="pp-num">{dash(p.laneEff, (v) => `${Math.round(v)}%`)}</td>
                <td className="pp-num">
                  {dash(p.obs)} / {dash(p.sen)}
                </td>
                <td className="pp-num">{dash(p.stacks)}</td>
                <td className="pp-num">{dash(p.stuns, (v) => `${v.toFixed(1)}s`)}</td>
                <td className="pp-num">{dash(p.tf, (v) => `${Math.round(v * 100)}%`)}</td>
                <td className="pp-num pp-hide-md">{dash(p.runes)}</td>
                <td className="pp-num pp-hide-md">{dash(p.apm)}</td>
                <td className="pp-num pp-hide-md">{dash(p.buybacks)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ---------- Timeline & chat (parsed only) ----------

const EVENT_LABEL: Record<MatchEvent["kind"], string> = {
  firstblood: "First blood",
  building: "Building",
  roshan: "Roshan",
  aegis: "Aegis",
  courier: "Courier",
  tormentor: "Tormentor",
};

export function Timeline({ m, ctx }: { m: Match; ctx: MCtx }) {
  if (!m.events.length) return null;
  return (
    <Panel title="Objectives" aside={<span className="pp-muted">{m.events.length} events</span>}>
      <ol className="mt-timeline">
        {m.events.map((e, i) => {
          const p = e.slot != null ? ctx.bySlot.get(e.slot) : undefined;
          return (
            <li key={i} className={e.radiant ? "is-radiant" : "is-dire"}>
              <time>{gameTime(e.t)}</time>
              <span className={`mt-badge mt-badge--${e.kind}`}>{EVENT_LABEL[e.kind]}</span>
              {p ? <HeroIcon id={p.hero} ctx={ctx} size={36} /> : <span className="mt-timeline__nohero" />}
              <span className="mt-timeline__text">
                {e.text}
                {p && <small>{playerName(p)}</small>}
              </span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

export function Chat({ m, ctx }: { m: Match; ctx: MCtx }) {
  if (!m.chat.length) return null;
  return (
    <Panel title="All chat" aside={<span className="pp-muted">{m.chat.length} messages</span>}>
      <ol className="mt-chat">
        {m.chat.map((c, i) => {
          const p = ctx.bySlot.get(c.slot);
          return (
            <li key={i} className={c.slot < 128 ? "is-radiant" : "is-dire"}>
              <time>{gameTime(c.t)}</time>
              {p ? <HeroIcon id={p.hero} ctx={ctx} size={32} /> : <span className="mt-timeline__nohero" />}
              <span className="mt-chat__who">{p ? playerName(p) : "Unknown"}</span>
              <span className="mt-chat__text">{c.text}</span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
