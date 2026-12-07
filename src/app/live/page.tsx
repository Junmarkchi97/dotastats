import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { AutoRefresh, LiveStreams } from "@/components/LiveStreams";
import { PageTransition, Reveal } from "@/components/Transitions";
import { getEventStreams, getLiveMatches, type LiveMatch } from "@/lib/live";

export const metadata: Metadata = {
  title: "Live",
  description: "Every Dota 2 tournament broadcast that's on air right now, plus live league scores.",
};

export default function LivePage() {
  return (
    <PageTransition>
      <>
        <div className="page-head">
          <div>
            <h1>Live</h1>
            <p>Tournament broadcasts on air right now, and the league games being played.</p>
          </div>
        </div>
        <Suspense fallback={<Loading label="Finding live events" />}>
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

      {streams.status === "unconfigured" && (
        <div className="panel empty-state">
          <h2>Streams need a Twitch key</h2>
          <p>
            Create an app at dev.twitch.tv, then set <code>TWITCH_CLIENT_ID</code> and{" "}
            <code>TWITCH_CLIENT_SECRET</code> to list every broadcast on air. Live scores below work without it.
          </p>
        </div>
      )}

      {streams.status === "error" && (
        <div className="panel empty-state">
          <h2>Couldn&apos;t reach Twitch</h2>
          <p>{streams.message}</p>
        </div>
      )}

      <section>
        <h2 className="live__heading caps">
          League games {matches && <span className="count">({matches.length})</span>}
        </h2>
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
        <p className="live__note">Spectator games run on a delay of about two minutes or more. Refreshes every minute.</p>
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

function MatchRow({ m }: { m: LiveMatch }) {
  const lead = m.radiantLead;
  return (
    <div className="panel match-row">
      <div className="match-row__league">{m.leagueName}</div>
      <div className="match-row__teams">
        <span className={`match-row__team${lead > 0 ? " is-ahead" : ""}`}>{m.radiant.name}</span>
        <span className="match-row__score">
          <b className="green">{m.radiant.score}</b>
          <span>–</span>
          <b className="red">{m.dire.score}</b>
        </span>
        <span className={`match-row__team match-row__team--dire${lead < 0 ? " is-ahead" : ""}`}>{m.dire.name}</span>
      </div>
      <div className="match-row__meta">
        <span>{clock(m.gameTime)}</span>
        {lead !== 0 && m.gameTime > 0 && (
          <span className={lead > 0 ? "green" : "red"}>
            {lead > 0 ? m.radiant.name : m.dire.name} +{gold(lead)}
          </span>
        )}
        <span>{m.spectators.toLocaleString()} watching</span>
      </div>
    </div>
  );
}
