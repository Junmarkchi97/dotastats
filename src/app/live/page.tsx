import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveSkeleton } from "@/components/Skeletons";
import { AutoRefresh, LiveStreams } from "@/components/LiveStreams";
import { PageTransition, Reveal } from "@/components/Transitions";
import Link from "next/link";
import {
  findMatchVod,
  getEventStreams,
  getLiveMatches,
  getRecentProMatches,
  type LiveMatch,
  type ProMatch,
} from "@/lib/live";
import { findLiveYouTube, hasMatchVideo } from "@/lib/youtube";
import { hasRealtime } from "@/lib/realtime";
import { JsonLd, breadcrumbJsonLd, collectionPageJsonLd } from "@/components/JsonLd";
import { pageMetadata } from "@/lib/site";

const DESCRIPTION =
  "Watch live Dota 2 tournaments: every Dota 2 esports broadcast on air right now (Twitch) with an embedded player, plus live league game scores, refreshed every minute.";

export const metadata: Metadata = pageMetadata({
  title: "Live Dota 2 Tournaments: Streams & League Scores",
  description: DESCRIPTION,
  path: "/live",
});

export default function LivePage() {
  return (
    <PageTransition>
      <>
        <JsonLd
          data={[
            collectionPageJsonLd({ name: "Live Dota 2 Tournaments", description: DESCRIPTION, path: "/live" }),
            breadcrumbJsonLd([{ name: "Live", path: "/live" }]),
          ]}
        />
        <div className="page-head">
          <div>
            <h1>Live</h1>
            <p>Tournament broadcasts on air right now, and the league games being played.</p>
          </div>
        </div>
        <Suspense fallback={<LiveSkeleton />}>
          <Reveal>
            <LiveContent />
          </Reveal>
        </Suspense>
      </>
    </PageTransition>
  );
}

async function LiveContent() {
  const matches = await getLiveMatches().catch(() => null);
  const streams = await getEventStreams(matches ?? []);
  // Most-watched broadcast showing each live game (streams are sorted by viewers).
  const watchFor = new Map<string, string>();
  if (streams.status === "ok") {
    for (const s of streams.streams) {
      if (s.match && !watchFor.has(s.match.matchId)) watchFor.set(s.match.matchId, s.login);
    }
  }

  return (
    <div className="live">
      <AutoRefresh />
      {streams.status === "ok" && <LiveStreams streams={streams.streams} />}

      {streams.status !== "ok" && (
        <div className="panel live-notice">
          <span className="live-notice__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <path d="M4.3 3 3 6.4v13.2h4.5V22h2.6l2.4-2.4h3.6l4.9-4.9V3H4.3Zm14.9 10.8-2.8 2.8h-4.5l-2.4 2.4v-2.4H5.7V4.8h13.5v9Zm-2.8-5.6v4.9h-1.8V8.2h1.8Zm-4.9 0v4.9H9.7V8.2h1.8Z" />
            </svg>
          </span>
          <div className="live-notice__body">
            <h2>Streams not available</h2>
            <p>Event broadcasts can&apos;t be shown right now. Live scores below are still updating.</p>
          </div>
        </div>
      )}

      <section>
        <div className="live__bar">
          <h2 className="live__heading caps">
            League games {matches && <span className="count">{matches.length}</span>}
          </h2>
          <span className="live__note">
            <span className="pstats__dot" aria-hidden /> ~2 min spectator delay · refreshes every minute
          </span>
        </div>
        {matches === null ? (
          <div className="panel empty-state">OpenDota didn&apos;t respond. Try again in a moment.</div>
        ) : matches.length === 0 ? (
          <div className="panel empty-state">No league games are being played right now.</div>
        ) : (
          <div className="match-list">
            {matches.map((m) => (
              <MatchRow key={m.matchId} m={m} watch={watchFor.get(m.matchId) ?? null} />
            ))}
          </div>
        )}
      </section>

      <Suspense fallback={null}>
        <RecentMatches />
      </Suspense>
    </div>
  );
}

const RECENT_LIMIT = 30;

async function RecentMatches() {
  const recent = await getRecentProMatches().catch(() => null);
  if (!recent) {
    return (
      <section>
        <div className="live__bar">
          <h2 className="live__heading caps">Recent pro matches</h2>
        </div>
        <div className="panel empty-state">Couldn&apos;t load recent matches. Try again in a moment.</div>
      </section>
    );
  }
  const { fetchedAt: now, matches } = recent;
  return (
    <section>
      <div className="live__bar">
        <h2 className="live__heading caps">Recent pro matches</h2>
        <span className="live__note">Finished tournament and league games · newest first</span>
      </div>
      <div className="match-list">
        {matches.slice(0, RECENT_LIMIT).map((m) => (
          <ResultRow key={m.matchId} m={m} now={now} />
        ))}
      </div>
    </section>
  );
}

function ago(seconds: number) {
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  return `${Math.floor(seconds / 86_400)} d ago`;
}

function Trophy() {
  return (
    <svg className="match-row__trophy" viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-label="Winner">
      <path d="M17 3V2H7v1H2v4a5 5 0 0 0 5 5h.3A5 5 0 0 0 11 14.9V18H8v3h8v-3h-3v-3.1a5 5 0 0 0 3.7-2.9h.3a5 5 0 0 0 5-5V3h-5ZM4 7V5h3v5a3 3 0 0 1-3-3Zm16 0a3 3 0 0 1-3 3V5h3v2Z" />
    </svg>
  );
}

function ResultRow({ m, now }: { m: ProMatch; now: number }) {
  const ended = m.startTime + m.duration;
  return (
    <Link href={`/matches/${m.matchId}`} className="panel match-row match-row--done">
      <div className="match-row__info">
        <div className="match-row__league" title={m.leagueName}>
          {m.leagueName}
        </div>
        <div className="match-row__sub">{ago(now - ended)}</div>
      </div>

      <div className="match-row__center">
        <div className="match-row__teams">
          <span className={`match-row__team${m.radiantWin ? " is-ahead" : ""}`} title={m.radiant.name}>
            {m.radiantWin && <Trophy />}
            {m.radiant.name}
          </span>
          <span className="match-row__score">
            <b className="green">{m.radiant.score}</b>
            <span className="match-row__sep">:</span>
            <b className="red">{m.dire.score}</b>
          </span>
          <span className={`match-row__team match-row__team--dire${!m.radiantWin ? " is-ahead" : ""}`} title={m.dire.name}>
            {m.dire.name}
            {!m.radiantWin && <Trophy />}
          </span>
        </div>
      </div>

      <div className="match-row__meta">
        <div className="match-row__lead">
          <Suspense fallback={null}>
            <VideoBadge m={m} />
          </Suspense>
          {clock(m.duration)}
        </div>
        <div className="match-row__sub">Match {m.matchId}</div>
      </div>
    </Link>
  );
}

/** OpenDota labels unnamed sides "Radiant"/"Dire": those aren't searchable team names. */
function teamName(name: string) {
  return /^(radiant|dire)$/i.test(name) ? null : name;
}

/** "Video" tag when a broadcast or upload of the game was found; the match page plays it. */
async function VideoBadge({ m }: { m: ProMatch }) {
  const radiant = teamName(m.radiant.name);
  const dire = teamName(m.dire.name);
  if (!radiant && !dire) return null;
  const [twitch, youtube] = await Promise.all([
    findMatchVod({ start: m.startTime, duration: m.duration, radiant, dire, league: m.leagueName }).catch(() => null),
    hasMatchVideo({
      matchId: m.matchId,
      start: m.startTime,
      duration: m.duration,
      radiant: { name: radiant, id: null },
      dire: { name: dire, id: null },
      league: m.leagueName,
    }).catch(() => false),
  ]);
  if (!twitch && !youtube) return null;
  const where = youtube ? "YouTube" : "Twitch";
  return (
    <span className="match-row__video" title={`Video of this game on ${where}`}>
      <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden>
        <path d="M7 4.5v15l12.5-7.5L7 4.5Z" />
      </svg>
      Video
    </span>
  );
}

function clock(seconds: number) {
  if (seconds <= 0) return "Draft";
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function gold(n: number) {
  const k = Math.abs(n) / 1000;
  return `${k >= 10 ? k.toFixed(0) : k.toFixed(1)}k`;
}

/** Width of the lead bar's fill, as a share of one half of the track. Caps at 20k. */
function leadShare(n: number) {
  return Math.min(Math.abs(n) / 20000, 1) * 100;
}

/** "▶ Watch live" when the game is being broadcast on YouTube: opens the game page's player. */
async function YouTubeLive({ m }: { m: LiveMatch }) {
  const stream = await findLiveYouTube({
    league: m.leagueName,
    radiant: teamName(m.radiant.name),
    dire: teamName(m.dire.name),
  });
  if (!stream) return null;
  const play = (
    <>
      <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden>
        <path d="M7 4.5v15l12.5-7.5L7 4.5Z" />
      </svg>
      Watch live
    </>
  );
  return m.serverId ? (
    <Link href={`/live/${m.serverId}#stream`} className="match-row__watch match-row__watch--yt" title={stream.title}>
      {play}
    </Link>
  ) : (
    <a
      href={`https://www.youtube.com/watch?v=${stream.videoId}`}
      target="_blank"
      rel="noreferrer"
      className="match-row__watch match-row__watch--yt"
      title={stream.title}
    >
      {play}
    </a>
  );
}

function MatchRow({ m, watch }: { m: LiveMatch; watch: string | null }) {
  const lead = m.radiantLead;
  const started = m.gameTime > 0;
  const showLead = started && lead !== 0;
  return (
    <div className={`panel match-row${m.serverId ? " match-row--link" : ""}`}>
      {m.serverId && (
        // Covers the whole row so any click opens the game; the buttons sit above it.
        <Link
          href={`/live/${m.serverId}`}
          className="match-row__cover"
          aria-label={`Watch ${m.radiant.name} vs ${m.dire.name} live`}
        />
      )}
      <div className="match-row__info">
        <div className="match-row__league" title={m.leagueName}>
          {m.leagueName}
        </div>
        <div className="match-row__clock">
          <span className="pstats__dot" aria-hidden />
          {started ? clock(m.gameTime) : "Drafting"}
        </div>
      </div>

      <div className="match-row__center">
        <div className="match-row__teams">
          <span className={`match-row__team${lead > 0 ? " is-ahead" : ""}`} title={m.radiant.name}>
            {m.radiant.name}
          </span>
          <span className="match-row__score">
            <b className="green">{m.radiant.score}</b>
            <span className="match-row__sep">:</span>
            <b className="red">{m.dire.score}</b>
          </span>
          <span className={`match-row__team match-row__team--dire${lead < 0 ? " is-ahead" : ""}`} title={m.dire.name}>
            {m.dire.name}
          </span>
        </div>
        <div className="match-row__bar" aria-hidden>
          <span className="match-row__half match-row__half--radiant">
            {lead > 0 && started && <i style={{ width: `${leadShare(lead)}%` }} />}
          </span>
          <span className="match-row__half match-row__half--dire">
            {lead < 0 && started && <i style={{ width: `${leadShare(lead)}%` }} />}
          </span>
        </div>
      </div>

      <div className="match-row__meta">
        <div className={`match-row__lead ${showLead ? (lead > 0 ? "green" : "red") : ""}`}>
          {showLead ? `+${gold(lead)}` : "—"}
        </div>
        <div className="match-row__sub">
          {showLead ? `${lead > 0 ? m.radiant.name : m.dire.name} lead · ` : ""}
          {m.spectators.toLocaleString()} watching
        </div>
        <div className="match-row__actions">
            <Suspense fallback={null}>
              <YouTubeLive m={m} />
            </Suspense>
            {m.serverId && hasRealtime() && (
              <Link href={`/live/${m.serverId}`} className="match-row__watch match-row__watch--map">
                Live view
              </Link>
            )}
            {watch && (
              <a href={`#watch-${encodeURIComponent(watch)}`} className="match-row__watch">
                ▶ Twitch
              </a>
            )}
          </div>
      </div>
    </div>
  );
}
