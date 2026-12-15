"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, use, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { attrIcon, ATTR_LABEL, formatDuration, formatNumber, heroImage, rankName } from "@/lib/dota";
import type { Stash } from "@/lib/inventory";
import { formatMoney, USD } from "@/lib/money";
import type { Hero, MatchRow, Peer, PlayerProfile } from "@/lib/opendota";
import { postChat } from "@/lib/chatClient";
import { addRecent } from "@/lib/recents";
import { computeWrapped, hourLabel, MONTHS, WEEKDAYS, type WrappedStats } from "@/lib/wrapped";
import { HeroImg } from "../HeroImg";
import { ArrowLeftIcon, ArrowRightIcon } from "../Icons";
import { Avatar } from "../Sidebar";
import { Loading } from "../Loading";
import { RankMedal } from "../RankMedal";

const SLIDE_MS = 8000;

// Captured once in the browser. Doubles as a "mounted" flag: the server snapshot is null,
// so stats (which depend on the viewer's timezone) are only computed client-side.
let clientNow: Date | null = null;
const getNow = () => (clientNow ??= new Date());
const noop = () => () => {};

type Props = {
  player: PlayerProfile;
  matches: MatchRow[];
  heroes: Record<number, Hero>;
  peers: Peer[];
  heroCount: number;
};

export function WrappedStory({ player, matches, heroes, peers, heroCount }: Props) {
  const now = useSyncExternalStore(noop, getNow, () => null);
  const stats = useMemo(
    () => (now ? computeWrapped(matches, heroes, peers, now, heroCount) : null),
    [now, matches, heroes, peers, heroCount],
  );

  useEffect(() => {
    const top = stats?.heroStats[0]?.hero;
    addRecent({
      accountId: player.accountId,
      name: player.name,
      avatar: player.avatar,
      topHero: top?.short,
      topHeroName: top?.name,
      games: stats?.games,
      rankTier: player.rankTier,
      leaderboardRank: player.leaderboardRank,
    });
  }, [player, stats]);

  if (!now) return <Loading label="Summoning your year" continued />;
  if (!stats) return <NoMatches player={player} />;
  return <Story player={player} stats={stats} />;
}

function NoMatches({ player }: { player: PlayerProfile }) {
  return (
    <div className="panel empty-state">
      <Avatar src={player.avatar} name={player.name} size="lg" />
      <h2>{player.name} has no public matches this year</h2>
      <p>
        If this is you, open the game, go to Settings → Options → Social and turn on{" "}
        <b className="gold">Expose Public Match Data</b>. Then play a match and check back.
      </p>
    </div>
  );
}

type Slide = { key: string; bg?: string; render: () => React.ReactNode };

function Story({ player, stats }: { player: PlayerProfile; stats: WrappedStats }) {
  const slides = useMemo(() => buildSlides(player, stats), [player, stats]);
  // dir drives which side the next card slides in from.
  const [{ index, dir }, setPos] = useState({ index: 0, dir: 1 });
  const [paused, setPaused] = useState(false);
  const last = slides.length - 1;
  const slide = slides[index];

  const goTo = (target: number) =>
    setPos((p) => {
      const i = Math.max(0, Math.min(target, last));
      return i === p.index ? p : { index: i, dir: i > p.index ? 1 : -1 };
    });
  const step = (delta: number) =>
    setPos((p) => {
      const i = Math.max(0, Math.min(p.index + delta, last));
      return i === p.index ? p : { index: i, dir: delta };
    });
  const next = () => step(1);
  const prev = () => step(-1);

  // Every distinct background, rendered once and crossfaded by opacity.
  const backgrounds = useMemo(
    () => [...new Set(slides.map((s) => s.bg).filter((b): b is string => Boolean(b)))],
    [slides],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // step only uses the functional setState form, so it never goes stale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);

  return (
    <div className="story-wrap">
      <div className={`story${paused ? " is-paused" : ""}`}>
        <div className="story__bg" aria-hidden>
          {backgrounds.map((bg) => (
            <div key={bg} className={`story__bg-layer${bg === slide.bg ? " is-on" : ""}`}>
              {/* Heavily blurred, so a tiny source image is enough */}
              <Image src={bg} alt="" width={64} height={36} quality={50} />
            </div>
          ))}
        </div>

        <div className="story__bars">
          {slides.map((s, i) => (
            <button
              key={s.key}
              className="story__bar"
              onClick={() => goTo(i)}
              aria-label={`Go to slide ${i + 1}`}
            >
              <span
                className={i < index ? "done" : i === index && i !== last ? "run" : i === index ? "done" : ""}
                style={i === index ? { animationDuration: `${SLIDE_MS}ms` } : undefined}
                onAnimationEnd={i === index ? next : undefined}
              />
            </button>
          ))}
        </div>

        <div className="story__top">
          <Avatar src={player.avatar} name={player.name} size="sm" />
          <span>{player.name}</span>
          <span className="muted">· {stats.label}</span>
          <button className="story__pause" onClick={() => setPaused((p) => !p)}>
            {paused ? "▶ Play" : "❚❚ Pause"}
          </button>
        </div>

        {/* Tap zones: left third goes back, the rest goes forward */}
        {index !== last && (
          <>
            <button className="story__tap story__tap--prev" onClick={prev} aria-label="Previous" />
            <button className="story__tap story__tap--next" onClick={next} aria-label="Next" />
          </>
        )}

        <div className={`story__slide ${dir > 0 ? "from-right" : "from-left"}`} key={slide.key}>
          {slide.render()}
        </div>

        <div className="story__nav">
          <button className="btn btn--plain" onClick={prev} disabled={index === 0}>
            <ArrowLeftIcon /> Back
          </button>
          <span className="caps muted" style={{ fontSize: 12 }}>
            {index + 1} / {slides.length}
          </span>
          {index === last ? (
            <button className="btn btn--plain" onClick={() => goTo(0)}>
              Replay ↺
            </button>
          ) : (
            <button className="btn btn--plain" onClick={next}>
              Next <ArrowRightIcon />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Slides
// ---------------------------------------------------------------------------

const ATTR_ORDER: Hero["attr"][] = ["agi", "str", "int", "all"];
const ATTR_COLOR: Record<Hero["attr"], string> = {
  agi: "#4fb85a",
  str: "#e0533d",
  int: "#4a9be8",
  all: "#c4922c",
};

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function kda(k: number, d: number, a: number) {
  return ((k + a) / Math.max(d, 1)).toFixed(2);
}

function matchDate(t: number) {
  return new Date(t * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

function Bars({
  values,
  labels,
  tip,
  highlight,
}: {
  values: number[];
  labels: (string | null)[];
  tip: (i: number) => string;
  highlight: number;
}) {
  const max = Math.max(...values, 1);
  return (
    <div className="wbars" role="img" aria-label={values.map((_, i) => tip(i)).join(", ")}>
      {values.map((v, i) => (
        <div key={i} className="wbars__col" data-tip={tip(i)}>
          <div
            className={`wbars__bar${i === highlight ? " is-peak" : ""}`}
            style={{ height: `${Math.max((v / max) * 100, v ? 3 : 0)}%` }}
          />
          <span className="wbars__label">{labels[i] ?? ""}</span>
        </div>
      ))}
    </div>
  );
}

function buildSlides(player: PlayerProfile, s: WrappedStats): Slide[] {
  const top = s.heroStats[0];
  const top5 = s.heroStats.slice(0, 5);
  const hours = s.seconds / 3600;
  const best = s.bestKills;
  const bestHero = best ? s.heroStats.find((h) => h.hero.id === best.hero)?.hero : undefined;
  const slides: Slide[] = [];

  slides.push({
    key: "intro",
    bg: top ? heroImage(top.hero.short) : undefined,
    render: () => (
      <div className="ws ws--center">
        <div className="ws__kicker">{s.label} · Wrapped</div>
        <Avatar src={player.avatar} name={player.name} size="lg" />
        <h1 className="ws__title">{player.name}</h1>
        <p className="ws__lead">
          Your year on the battlefield, one card at a time.
        </p>
        {player.rankTier ? (
          <RankMedal rankTier={player.rankTier} leaderboardRank={player.leaderboardRank} size={110} />
        ) : null}
        <div className="ws__chip">{rankName(player.rankTier, player.leaderboardRank)}</div>
        <p className="ws__hint">Tap, click or use ← → keys</p>
      </div>
    ),
  });

  slides.push({
    key: "games",
    render: () => (
      <div className="ws">
        <div className="ws__kicker">You queued up</div>
        <div className="ws__huge">{formatNumber(s.games)}</div>
        <div className="ws__unit">matches</div>
        <p className="ws__lead">
          That&apos;s <b>{formatNumber(Math.round(hours))} hours</b> in game, or{" "}
          <b>{(hours / 24).toFixed(1)} full days</b>. Average game: {formatDuration(s.avgDuration)}.
        </p>
        <div className="ws__panel">
          <div className="ws__panel-title">
            Games per month · busiest was <b>{MONTHS[s.peakMonth]}</b>
          </div>
          <Bars
            values={s.byMonth}
            labels={MONTHS.map((m) => m[0])}
            tip={(i) => `${MONTHS[i]}: ${s.byMonth[i]} games`}
            highlight={s.peakMonth}
          />
        </div>
      </div>
    ),
  });

  slides.push({
    key: "winrate",
    render: () => (
      <div className="ws ws--center">
        <div className="ws__kicker">Your record</div>
        <div className="ring" style={{ ["--p" as string]: s.winRate * 100 }}>
          <div className="ring__inner">
            <div className="ws__big">{(s.winRate * 100).toFixed(1)}%</div>
            <div className="ws__unit">win rate</div>
          </div>
        </div>
        <div className="ws__row">
          <div className="statbox">
            <b className="green">{formatNumber(s.wins)}</b>
            <span>Wins</span>
          </div>
          <div className="statbox">
            <b className="red">{formatNumber(s.losses)}</b>
            <span>Losses</span>
          </div>
          <div className="statbox">
            <b>{s.winStreak}</b>
            <span>Best win streak</span>
          </div>
          <div className="statbox">
            <b>{s.lossStreak}</b>
            <span>Worst skid</span>
          </div>
        </div>
        <p className="ws__lead">
          {s.winRate >= 0.55
            ? "Your teammates are lucky to have you."
            : s.winRate >= 0.48
              ? "Right on the edge. Every game counts."
              : `${s.lossStreak} losses in a row at one point, and you still queued again. Respect.`}
        </p>
      </div>
    ),
  });

  if (top) {
    slides.push({
      key: "tophero",
      bg: heroImage(top.hero.short),
      render: () => (
        <div className="ws ws--center">
          <div className="ws__kicker">Your #1 hero</div>
          <HeroImg className="ws__portrait" short={top.hero.short} width={256} preload />
          <h1 className="ws__title">{top.hero.name}</h1>
          <div className="ws__row">
            <div className="statbox">
              <b>{top.games}</b>
              <span>Games</span>
            </div>
            <div className="statbox">
              <b>{pct(top.wins / top.games)}</b>
              <span>Win rate</span>
            </div>
            <div className="statbox">
              <b>{kda(top.kills, top.deaths, top.assists)}</b>
              <span>KDA</span>
            </div>
          </div>
          <p className="ws__lead">
            {pct(top.games / s.games)} of your matches. {top.hero.roles.slice(0, 2).join(" and ")} at heart.
          </p>
        </div>
      ),
    });

    slides.push({
      key: "top5",
      render: () => (
        <div className="ws">
          <div className="ws__kicker">Your top heroes</div>
          <ol className="toplist">
            {top5.map((h, i) => (
              <li key={h.hero.id} style={{ animationDelay: `${i * 120}ms` }}>
                <span className="toplist__n">{i + 1}</span>
                <HeroImg short={h.hero.short} width={88} />
                <div className="toplist__body">
                  <div className="toplist__name">{h.hero.name}</div>
                  <div
                    className="toplist__bar"
                    data-tip={`${h.games} games, ${pct(h.wins / h.games)} won`}
                  >
                    <span style={{ width: `${(h.games / top5[0].games) * 100}%` }} />
                  </div>
                </div>
                <div className="toplist__val">
                  <b>{h.games}</b>
                  <small>{pct(h.wins / h.games)} WR</small>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ),
    });

    slides.push({
      key: "pool",
      render: () => (
        <div className="ws ws--center">
          <div className="ws__kicker">Your hero pool</div>
          <div className="ws__huge">{s.uniqueHeroes}</div>
          <div className="ws__unit">of {s.totalHeroes} heroes played</div>
          <div className="ws__panel" style={{ width: "100%" }}>
            <div className="ws__panel-title">Picks by primary attribute</div>
            <div className="split" role="img" aria-label={ATTR_ORDER.map((a) => `${ATTR_LABEL[a]} ${pct(s.attrShare[a])}`).join(", ")}>
              {ATTR_ORDER.filter((a) => s.attrShare[a] > 0).map((a) => (
                <span
                  key={a}
                  style={{ flexGrow: s.attrShare[a], background: ATTR_COLOR[a] }}
                  data-tip={`${ATTR_LABEL[a]}: ${pct(s.attrShare[a])}`}
                />
              ))}
            </div>
            <div className="split__legend">
              {ATTR_ORDER.map((a) => (
                <span key={a}>
                  <i style={{ background: ATTR_COLOR[a] }} />
                  <img src={attrIcon(a)} alt="" width={16} height={16} />
                  {ATTR_LABEL[a]} <b>{pct(s.attrShare[a])}</b>
                </span>
              ))}
            </div>
          </div>
          <p className="ws__lead">
            {s.uniqueHeroes >= 50
              ? "A true generalist. Good luck banning you out."
              : s.uniqueHeroes >= 20
                ? "A healthy pool with a few clear favourites."
                : "Small pool, deep mastery."}
          </p>
        </div>
      ),
    });
  }

  slides.push({
    key: "combat",
    render: () => (
      <div className="ws">
        <div className="ws__kicker">Carnage report</div>
        <div className="ws__grid">
          <div className="statbox statbox--xl">
            <b className="green">{formatNumber(s.kills)}</b>
            <span>Kills</span>
          </div>
          <div className="statbox statbox--xl">
            <b className="red">{formatNumber(s.deaths)}</b>
            <span>Deaths</span>
          </div>
          <div className="statbox statbox--xl">
            <b className="blue">{formatNumber(s.assists)}</b>
            <span>Assists</span>
          </div>
          <div className="statbox">
            <b>{kda(s.kills, s.deaths, s.assists)}</b>
            <span>Average KDA</span>
          </div>
          <div className="statbox">
            <b>{formatNumber(s.lastHits)}</b>
            <span>Last hits</span>
          </div>
          <div className="statbox">
            <b>{formatNumber(Math.round(s.damage / 1000))}k</b>
            <span>Hero damage</span>
          </div>
          <div className="statbox">
            <b>{s.avgGpm}</b>
            <span>Avg GPM</span>
          </div>
          <div className="statbox">
            <b>{s.avgXpm}</b>
            <span>Avg XPM</span>
          </div>
        </div>
      </div>
    ),
  });

  if (best && bestHero) {
    slides.push({
      key: "best",
      bg: heroImage(bestHero.short),
      render: () => (
        <div className="ws ws--center">
          <div className="ws__kicker">Your best game</div>
          <HeroImg className="ws__portrait" short={bestHero.short} width={256} />
          <h1 className="ws__title">
            {best.k} / {best.d} / {best.a}
          </h1>
          <p className="ws__lead">
            On <b>{bestHero.name}</b>, {matchDate(best.t)}. {best.win ? "And you won it." : "You still lost. Classic."}
          </p>
          <div className="ws__row">
            <div className="statbox">
              <b>{best.gpm}</b>
              <span>GPM</span>
            </div>
            <div className="statbox">
              <b>{formatNumber(best.dmg)}</b>
              <span>Hero damage</span>
            </div>
            <div className="statbox">
              <b>{formatDuration(best.dur)}</b>
              <span>Duration</span>
            </div>
          </div>
          <Link className="btn btn--ghost story__link" href={`/matches/${best.id}`}>
            Open match
          </Link>
        </div>
      ),
    });
  }

  slides.push({
    key: "time",
    render: () => (
      <div className="ws">
        <div className="ws__kicker">When you play</div>
        <h1 className="ws__title">
          {hourLabel(s.peakHour)} on {WEEKDAYS[s.peakWeekday]}s
        </h1>
        <p className="ws__lead">
          is when the queue button sees you most.{" "}
          {s.nightShare >= 0.2 && <>{pct(s.nightShare)} of your games started after midnight.</>}
        </p>
        <div className="ws__panel">
          <div className="ws__panel-title">Games by hour of day (your local time)</div>
          <Bars
            values={s.byHour}
            labels={s.byHour.map((_, h) => (h % 6 === 0 ? hourLabel(h) : null))}
            tip={(h) => `${hourLabel(h)}: ${s.byHour[h]} games`}
            highlight={s.peakHour}
          />
        </div>
        <div className="ws__panel">
          <div className="ws__panel-title">Games by day of week</div>
          <Bars
            values={s.byWeekday}
            labels={WEEKDAYS.map((d) => d.slice(0, 3))}
            tip={(d) => `${WEEKDAYS[d]}: ${s.byWeekday[d]} games`}
            highlight={s.peakWeekday}
          />
        </div>
      </div>
    ),
  });

  const peer = s.topPeer;
  if (peer) {
    slides.push({
      key: "duo",
      render: () => (
        <div className="ws ws--center">
          <div className="ws__kicker">Your most frequent teammate</div>
          <Avatar src={peer.avatar} name={peer.name} size="lg" />
          <h1 className="ws__title">{peer.name}</h1>
          <div className="ws__row">
            <div className="statbox">
              <b>{peer.withGames}</b>
              <span>Games together</span>
            </div>
            <div className="statbox">
              <b>{pct(peer.withWins / peer.withGames)}</b>
              <span>Win rate together</span>
            </div>
          </div>
          <p className="ws__lead">Over the last 12 months. Send them this, they deserve to know.</p>
          <Link className="btn btn--ghost story__link" href={`/wrapped/${peer.accountId}`}>
            See their Wrapped
          </Link>
        </div>
      ),
    });
  }

  slides.push({
    key: "stash",
    render: () => (
      <Suspense
        fallback={
          <div className="ws ws--center">
            <div className="ws__kicker">Your stash today</div>
            <Loading label="Checking the market" />
          </div>
        }
      >
        <StashSlide accountId={player.accountId} />
      </Suspense>
    ),
  });

  slides.push({
    key: "persona",
    bg: top ? heroImage(top.hero.short) : undefined,
    render: () => (
      <div className="ws ws--center">
        <div className="ws__kicker">Your {s.label} playstyle</div>
        <div className="persona">{s.persona.title}</div>
        <p className="ws__lead">{s.persona.blurb}</p>
      </div>
    ),
  });

  slides.push({
    key: "summary",
    render: () => <Summary player={player} s={s} />,
  });

  return slides;
}

// The stash is only fetched once someone reaches its slide: every lookup costs a
// Steam inventory call, and Steam throttles them hard. Crawlers never run this.
// Kept per page load so flipping back to the slide doesn't fetch again, and so a
// suspended first render reuses the same promise instead of starting another.
const stashRequests = new Map<number, Promise<Stash>>();

function fetchStash(accountId: number): Promise<Stash> {
  const req = fetch(`/api/stash/${accountId}`, { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<Stash>) : null))
    .catch(() => null)
    .then((s) => s ?? { value: { status: "error" as const }, currency: USD });
  stashRequests.set(accountId, req);
  return req;
}

/** What the player's Dota items would fetch on the Steam Market right now. */
function StashSlide({ accountId }: { accountId: number }) {
  // A retry swaps in a fresh request; while it's pending the slide shows the Suspense fallback.
  const [request, setRequest] = useState(() => stashRequests.get(accountId) ?? fetchStash(accountId));
  const { value: inv, currency } = use(request);
  const retry = () => setRequest(fetchStash(accountId));
  const money = (cents: number) => formatMoney(cents, currency);

  if (inv.status !== "ok") {
    return (
      <div className="ws ws--center">
        <div className="ws__kicker">Your stash today</div>
        {inv.status === "private" ? (
          <>
            <h1 className="ws__title">Locked away</h1>
            <p className="ws__lead">
              This Steam inventory is private, so we can&apos;t price it. If it&apos;s yours, set{" "}
              <b>Steam Profile → Edit Profile → Privacy Settings → Inventory</b> to Public and check back.
            </p>
          </>
        ) : inv.status === "empty" ? (
          <>
            <h1 className="ws__title">Not a single cosmetic</h1>
            <p className="ws__lead">Default skins only. Pure skill, no drip.</p>
          </>
        ) : (
          <>
            <h1 className="ws__title">The market is closed</h1>
            <p className="ws__lead">Steam is busy and didn&apos;t answer this time. Give it a moment and try again.</p>
            <button type="button" className="btn btn--ghost ws__retry" onClick={retry}>
              Try again
            </button>
          </>
        )}
      </div>
    );
  }

  const complete = inv.priced >= inv.marketable;
  const counts = (
    <>
      {formatNumber(inv.items)} items, {inv.marketable ? formatNumber(inv.marketable) : "none"} of them sellable
      on the market.
    </>
  );

  if (inv.marketable === 0 || inv.total === 0) {
    return (
      <div className="ws ws--center">
        <div className="ws__kicker">Your stash today</div>
        <h1 className="ws__title">{inv.marketable === 0 ? "Priceless, technically" : "Still appraising"}</h1>
        <p className="ws__lead">
          {counts}{" "}
          {inv.marketable === 0
            ? "Nothing here can be sold, so it's worth exactly what it means to you."
            : "Steam's market is busy right now. Come back in a few minutes and the prices will be in."}
        </p>
        {inv.marketable > 0 && <StashProgress priced={inv.priced} of={inv.marketable} />}
      </div>
    );
  }

  return (
    <div className="ws">
      <div className="ws__kicker">{complete ? "Your stash today is worth" : "Your stash is worth at least"}</div>
      <div className="ws__huge">{money(inv.total)}</div>
      <div className="ws__unit">on the Steam Market</div>
      <p className="ws__lead">
        {counts}{" "}
        {!complete
          ? "Still pricing the rest, rarest items first."
          : inv.total >= 100_000
            ? "That's a lot of hats."
            : inv.total >= 10_000
              ? "A respectable collection."
              : "Frugal. The Ancient doesn't care what you wear."}
      </p>
      {inv.top.length > 0 && (
        <ol className="toplist">
          {inv.top.map((item, i) => (
            <li key={item.name} style={{ animationDelay: `${i * 120}ms` }}>
              <span className="toplist__n">{i + 1}</span>
              <img className="stash__icon" src={item.icon} alt="" width={64} height={64} loading="lazy" />
              <div className="toplist__body">
                <div className="toplist__name" style={item.color ? { color: item.color } : undefined}>
                  {item.name}
                </div>
                {item.rarity && <small className="muted">{item.rarity}</small>}
              </div>
              <div className="toplist__val">
                <b>{money(item.price)}</b>
                {item.count > 1 && <small>×{item.count}</small>}
              </div>
            </li>
          ))}
        </ol>
      )}
      {!complete && <StashProgress priced={inv.priced} of={inv.marketable} />}
      <p className="stash__note">Based on recent median sale prices.</p>
    </div>
  );
}

function StashProgress({ priced, of }: { priced: number; of: number }) {
  return (
    <div className="ws__panel stash__progress">
      <div className="ws__panel-title">
        <b>{formatNumber(priced)}</b> of {formatNumber(of)} items priced so far
      </div>
      <div className="toplist__bar">
        <span style={{ width: `${Math.max((priced / of) * 100, 2)}%` }} />
      </div>
    </div>
  );
}

const SHARE_TARGETS = [
  {
    name: "X",
    href: (url: string, text: string) =>
      `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
  },
  {
    name: "Facebook",
    href: (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  {
    name: "Threads",
    href: (url: string, text: string) =>
      `https://www.threads.net/intent/post?text=${encodeURIComponent(`${text} ${url}`)}`,
  },
];

/**
 * Phones get the native share sheet (any installed app). Desktop gets a menu of
 * networks. Every network renders this player's stat poster from opengraph-image.tsx.
 */
function ShareButton({ player, s }: { player: PlayerProfile; s: WrappedStats }) {
  const [open, setOpen] = useState(false);
  const shareText = `My ${s.label} Dota Wrapped: ${s.games} matches, ${pct(s.winRate)} win rate${
    s.heroStats[0] ? `, mostly ${s.heroStats[0].hero.name}` : ""
  }.`;
  const shareUrl = () => `${window.location.origin}/wrapped/${player.accountId}`;

  return (
    <div className="share">
      <button
        className="btn btn--play"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={async () => {
          const url = shareUrl();
          if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
            try {
              await navigator.share({ title: `${player.name}'s Dota Wrapped`, text: shareText, url });
              return;
            } catch (err) {
              if ((err as Error).name === "AbortError") return; // user closed the sheet
            }
          }
          setOpen((o) => !o);
        }}
      >
        Share
      </button>
      {open && (
        <div className="share__menu" role="menu" onMouseLeave={() => setOpen(false)}>
          {SHARE_TARGETS.map((t) => (
            <button
              key={t.name}
              role="menuitem"
              onClick={() => {
                window.open(t.href(shareUrl(), shareText), "share", "width=640,height=600");
                setOpen(false);
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Posts this Wrapped as a card in the site's global chat (shown on the home page). */
function ChatShareButton({ accountId }: { accountId: number }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "done") {
    return (
      <Link className="btn btn--ghost" href="/">
        Posted · view chat
      </Link>
    );
  }
  return (
    <span className="chat-share">
      <button
        className="btn btn--ghost"
        disabled={state === "sending"}
        aria-busy={state === "sending"}
        onClick={async () => {
          setState("sending");
          setError(null);
          const result = await postChat({ share: { accountId } });
          if ("message" in result) {
            setState("done");
          } else {
            setState("idle");
            setError(result.error);
          }
        }}
      >
        {state === "sending" ? "Posting…" : "Post to chat"}
      </button>
      {error && (
        <span className="chat-share__error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

function Summary({ player, s }: { player: PlayerProfile; s: WrappedStats }) {
  const [copied, setCopied] = useState(false);
  const top = s.heroStats[0];
  const posterUrl = `/wrapped/${player.accountId}/opengraph-image`;
  return (
    <div className="summary">
      <div className="summary__card">
        {top && (
          <div className="summary__art" aria-hidden>
            <HeroImg short={top.hero.short} width={256} />
          </div>
        )}
        <div className="summary__top">
          <span>{s.label} Wrapped · Dota 2</span>
          <i />
          <span className="summary__brand">DOTAINFO</span>
        </div>
        <div className="summary__head">
          <Avatar src={player.avatar} name={player.name} size="lg" />
          <div className="summary__id">
            <div className="summary__name">{player.name}</div>
            <div className="summary__persona">{s.persona.title}</div>
          </div>
          <div className="summary__rank">
            <RankMedal rankTier={player.rankTier} leaderboardRank={player.leaderboardRank} size={92} />
            <span>{rankName(player.rankTier, player.leaderboardRank)}</span>
          </div>
        </div>
        <div className="summary__tiles">
          <div>
            <b>{formatNumber(s.games)}</b>
            <span>Matches</span>
          </div>
          <div>
            <b>{pct(s.winRate)}</b>
            <span>
              <em className="green">{s.wins}W</em> <em className="red">{s.losses}L</em>
            </span>
          </div>
          <div>
            <b>{formatNumber(Math.round(s.seconds / 3600))}</b>
            <span>Hours</span>
          </div>
          <div>
            <b>{kda(s.kills, s.deaths, s.assists)}</b>
            <span>KDA</span>
          </div>
          <div>
            <b>{s.uniqueHeroes}</b>
            <span>Heroes</span>
          </div>
          <div>
            <b>{s.winStreak}</b>
            <span>Win streak</span>
          </div>
        </div>
        <div className="summary__label">Top heroes</div>
        <ol className="summary__heroes">
          {s.heroStats.slice(0, 3).map((h) => (
            <li key={h.hero.id}>
              <HeroImg short={h.hero.short} width={88} />
              <div>
                <b>{h.hero.name}</b>
                <small>
                  {h.games} games · {pct(h.wins / h.games)}
                </small>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="summary__actions">
        <ShareButton player={player} s={s} />
        <a className="btn btn--ghost" href={posterUrl} download={`dota-wrapped-${s.label}.png`}>
          Download poster
        </a>
        <button
          className="btn btn--ghost"
          onClick={() => {
            const url = `${window.location.origin}/wrapped/${player.accountId}`;
            navigator.clipboard.writeText(url).then(() => setCopied(true));
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <ChatShareButton accountId={player.accountId} />
      </div>
    </div>
  );
}
