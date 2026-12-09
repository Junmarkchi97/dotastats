"use client";

import { useEffect, useState } from "react";
import { STEAM_CDN } from "@/lib/dota";
import type { RealtimePlayer, RealtimeState, RealtimeTeam } from "@/lib/realtime";

const POLL_MS = 4000;

type Status = { kind: "loading" } | { kind: "ok"; state: RealtimeState } | { kind: "error"; message: string; over: boolean };

const heroIcon = (short: string) => `${STEAM_CDN}/apps/dota2/images/dota_react/heroes/icons/${short}.png`;
const itemIcon = (name: string) => `${STEAM_CDN}/apps/dota2/images/dota_react/items/${name}.png`;

function clock(s: number) {
  if (s < 0) return "Draft";
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

function k(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);
}

/**
 * A live game drawn from Valve's realtime stats: hero positions on a minimap,
 * buildings, the scoreboard and the gold lead. Polls every few seconds while the
 * tab is visible and stops once the game is over.
 */
export function LiveMatchView({ serverId }: { serverId: string }) {
  const [status, setStatus] = useState<Status>({ kind: "loading" });

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let first = true;

    const tick = async () => {
      // Always load the first frame; after that, only poll while the tab is in view.
      if (first || document.visibilityState === "visible") {
        first = false;
        try {
          const res = await fetch(`/api/live/${serverId}`);
          const body = await res.json();
          if (stop) return;
          if (res.ok) {
            setStatus({ kind: "ok", state: body as RealtimeState });
          } else {
            const over = res.status === 404;
            // Keep showing the last frame through a blip; replace it only when the game is over.
            setStatus((prev) =>
              prev.kind === "ok" && !over ? prev : { kind: "error", message: body.error ?? "Couldn't load.", over },
            );
            if (over || res.status === 503 || res.status === 400) return;
          }
        } catch {
          /* network blip: try again on the next tick */
        }
      }
      if (!stop) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [serverId]);

  if (status.kind === "loading") {
    return <div className="panel empty-state">Connecting to the game…</div>;
  }
  if (status.kind === "error") {
    return (
      <div className="panel empty-state">
        <h2>{status.over ? "Game over" : "Live view unavailable"}</h2>
        <p>{status.message}</p>
      </div>
    );
  }

  const s = status.state;
  const lead = s.radiant.netWorth - s.dire.netWorth;
  return (
    <div className="lmv">
      <div className="panel lmv__score">
        <TeamName team={s.radiant} side="radiant" />
        <div className="lmv__mid">
          <div className="lmv__kills">
            <b className="green">{s.radiant.score}</b>
            <span>{clock(s.gameTime)}</span>
            <b className="red">{s.dire.score}</b>
          </div>
          <div className={`lmv__lead ${lead > 0 ? "green" : lead < 0 ? "red" : ""}`}>
            {lead === 0 ? "Even" : `${lead > 0 ? s.radiant.name : s.dire.name} +${k(Math.abs(lead))} net worth`}
          </div>
        </div>
        <TeamName team={s.dire} side="dire" />
      </div>

      <div className="lmv__body">
        <div className="panel lmv__map-wrap">
          <Minimap state={s} />
          <p className="lmv__note">
            <span className="pstats__dot" aria-hidden /> Live · updates every few seconds, on the spectator delay
          </p>
        </div>
        <div className="lmv__boards">
          <Board team={s.radiant} side="radiant" />
          <Board team={s.dire} side="dire" />
          {s.goldLead.length > 1 && <LeadGraph values={s.goldLead} />}
        </div>
      </div>
    </div>
  );
}

function TeamName({ team, side }: { team: RealtimeTeam; side: "radiant" | "dire" }) {
  return (
    <div className={`lmv__team lmv__team--${side}`}>
      <span className="lmv__team-name">{team.name}</span>
      <span className="caps">{side}</span>
    </div>
  );
}

/** Stylised map: river, lanes and bases, with buildings and heroes on top. */
function Minimap({ state }: { state: RealtimeState }) {
  const heroes = [
    ...state.radiant.players.map((p) => ({ p, radiant: true })),
    ...state.dire.players.map((p) => ({ p, radiant: false })),
  ].filter(({ p }) => p.x != null && p.y != null);

  // SVG y grows downward; the game's y grows upward.
  const X = (v: number) => v * 100;
  const Y = (v: number) => (1 - v) * 100;

  return (
    <svg className="lmv__map" viewBox="0 0 100 100" role="img" aria-label="Live minimap">
      <defs>
        <radialGradient id="lmv-rad" cx="0" cy="1" r="0.75">
          <stop offset="0" stopColor="#2c4a22" />
          <stop offset="1" stopColor="#14201a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lmv-dire" cx="1" cy="0" r="0.75">
          <stop offset="0" stopColor="#4a2218" />
          <stop offset="1" stopColor="#201414" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill="#101511" />
      <rect width="100" height="100" fill="url(#lmv-rad)" />
      <rect width="100" height="100" fill="url(#lmv-dire)" />
      {/* River */}
      <path d="M0 30 C 30 38, 38 55, 45 55 S 62 62, 70 100" fill="none" stroke="#1d3a4a" strokeWidth="4" opacity="0.7" />
      {/* Lanes */}
      <g fill="none" stroke="#3a352a" strokeWidth="1.6" strokeLinecap="round" opacity="0.9">
        <path d="M10 88 L10 12 L88 10" />
        <path d="M12 90 L90 12" />
        <path d="M12 90 L88 90 L90 12" />
      </g>
      {state.buildings.map((b, i) => (
        <rect
          key={i}
          x={X(b.x) - (b.kind === "ancient" ? 2.2 : 1.2)}
          y={Y(b.y) - (b.kind === "ancient" ? 2.2 : 1.2)}
          width={b.kind === "ancient" ? 4.4 : 2.4}
          height={b.kind === "ancient" ? 4.4 : 2.4}
          className={`lmv__bld ${b.radiant ? "is-radiant" : "is-dire"}${b.destroyed ? " is-down" : ""}`}
        />
      ))}
      {heroes.map(({ p, radiant }) => (
        <g
          key={`${radiant}-${p.accountId}-${p.heroId}`}
          className="lmv__hero"
          style={{ transform: `translate(${X(p.x!)}px, ${Y(p.y!)}px)` }}
        >
          <title>{`${p.name} · level ${p.level}`}</title>
          <circle r="3.6" className={radiant ? "is-radiant" : "is-dire"} />
          {p.hero && (
            <image data-hero={p.hero} href={heroIcon(p.hero)} x="-2.8" y="-2.8" width="5.6" height="5.6" clipPath="circle(2.8px)" />
          )}
        </g>
      ))}
    </svg>
  );
}

function Board({ team, side }: { team: RealtimeTeam; side: "radiant" | "dire" }) {
  const players = [...team.players].sort((a, b) => b.netWorth - a.netWorth);
  return (
    <div className={`panel lmv__board lmv__board--${side}`}>
      <div className="lmv__board-head">
        <span className="caps">{team.name}</span>
        <span>{k(team.netWorth)} net worth</span>
      </div>
      <div className="lmv__table" role="table">
        <div className="lmv__row lmv__row--head" role="row">
          <span role="columnheader">Player</span>
          <span role="columnheader">K/D/A</span>
          <span role="columnheader">LH/DN</span>
          <span role="columnheader">NW</span>
          <span role="columnheader" className="lmv__items-col">Items</span>
        </div>
        {players.map((p) => (
          <PlayerRow key={`${p.accountId}-${p.heroId}`} p={p} />
        ))}
      </div>
    </div>
  );
}

function PlayerRow({ p }: { p: RealtimePlayer }) {
  return (
    <div className="lmv__row" role="row">
      <span className="lmv__player" role="cell">
        {p.hero && <img src={heroIcon(p.hero)} alt="" width={22} height={22} data-hero={p.hero} tabIndex={0} />}
        <span className="lmv__lvl">{p.level}</span>
        <span className="lmv__pname" title={p.name}>
          {p.name}
        </span>
      </span>
      <span role="cell">
        {p.kills}/{p.deaths}/{p.assists}
      </span>
      <span role="cell">
        {p.lastHits}/{p.denies}
      </span>
      <span role="cell" className="gold">
        {k(p.netWorth)}
      </span>
      <span role="cell" className="lmv__items lmv__items-col">
        {p.items.map((it, i) => (
          <img key={i} src={itemIcon(it)} alt={it.replace(/_/g, " ")} data-item={it} width={26} height={19} />
        ))}
      </span>
    </div>
  );
}

function LeadGraph({ values }: { values: number[] }) {
  const max = Math.max(1000, ...values.map(Math.abs));
  const w = 100;
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(2)},${(20 - (v / max) * 18).toFixed(2)}`).join(" ");
  const last = values[values.length - 1];
  return (
    <div className="panel lmv__graph">
      <div className="lmv__board-head">
        <span className="caps">Gold lead</span>
        <span className={last > 0 ? "green" : last < 0 ? "red" : ""}>
          {last === 0 ? "Even" : `${last > 0 ? "Radiant" : "Dire"} +${k(Math.abs(last))}`}
        </span>
      </div>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden>
        <line x1="0" y1="20" x2="100" y2="20" stroke="rgba(255,255,255,0.15)" strokeWidth="0.4" />
        <polyline points={pts} fill="none" stroke="var(--gold)" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}
