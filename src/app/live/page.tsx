import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveSkeleton } from "@/components/Skeletons";
import { AutoRefresh, LiveStreams } from "@/components/LiveStreams";
import { PageTransition, Reveal } from "@/components/Transitions";
import { getEventStreams, getLiveMatches, type LiveMatch } from "@/lib/live";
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
              <MatchRow key={m.matchId} m={m} />
            ))}
          </div>
        )}
      </section>
    </div>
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

function MatchRow({ m }: { m: LiveMatch }) {
  const lead = m.radiantLead;
  const started = m.gameTime > 0;
  const showLead = started && lead !== 0;
  return (
    <div className="panel match-row">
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
      </div>
    </div>
  );
}
