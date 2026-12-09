import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/Icons";
import { LiveMatchView } from "@/components/LiveMatchView";
import { MatchVideo } from "@/components/MatchVideo";
import { PageTransition } from "@/components/Transitions";
import { getLiveMatches, type LiveMatch } from "@/lib/live";
import { findLiveYouTube } from "@/lib/youtube";
import { hasRealtime, isServerId } from "@/lib/realtime";

type Props = PageProps<"/live/[serverId]">;

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { serverId } = await props.params;
  const game = isServerId(serverId)
    ? (await getLiveMatches().catch(() => [])).find((m) => m.serverId === serverId)
    : undefined;
  const title = game ? `Live: ${game.radiant.name} vs ${game.dire.name}` : "Live game";
  return {
    title,
    description: game ? `${game.leagueName}: live minimap, scoreboard and gold lead.` : "Live Dota 2 game view.",
    // Live games are gone within the hour; keep them out of search results.
    robots: { index: false, follow: true },
  };
}

export default function LiveGamePage(props: Props) {
  return (
    <PageTransition>
      <Suspense fallback={<div className="panel empty-state">Connecting to the game…</div>}>
        <LiveGame params={props.params} />
      </Suspense>
    </PageTransition>
  );
}

async function LiveGame({ params }: { params: Props["params"] }) {
  const { serverId } = await params;
  if (!isServerId(serverId)) notFound();
  const game = (await getLiveMatches().catch(() => [])).find((m) => m.serverId === serverId);

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <Link href="/live" className="caps muted back-link" style={{ fontSize: 13 }}>
          <ArrowLeftIcon /> Live
        </Link>
      </div>
      <div className="page-head">
        <div>
          <h1>{game ? `${game.radiant.name} vs ${game.dire.name}` : "Live game"}</h1>
          <p>{game ? game.leagueName : hasRealtime() ? "Live minimap, scoreboard and gold lead." : "Live Dota 2 game."}</p>
        </div>
      </div>
      {game && (
        <Suspense fallback={<div className="panel match-video match-video--loading">Looking for a live broadcast…</div>}>
          <LiveBroadcast game={game} />
        </Suspense>
      )}
      {hasRealtime() ? (
        <LiveMatchView serverId={serverId} />
      ) : (
        !game && (
          <div className="panel empty-state">
            <h2>Game not found</h2>
            <p>This game may have ended. Head back to Live for the games on now.</p>
          </div>
        )
      )}
    </>
  );
}

/** OpenDota labels unnamed sides "Radiant"/"Dire": those aren't searchable team names. */
function teamName(name: string) {
  return /^(radiant|dire)$/i.test(name) ? null : name;
}

/** The game's broadcast on YouTube, playing above the live map. */
async function LiveBroadcast({ game }: { game: LiveMatch }) {
  const radiant = teamName(game.radiant.name);
  const dire = teamName(game.dire.name);
  const stream = await findLiveYouTube({ league: game.leagueName, radiant, dire });
  const search = [[radiant, dire].filter(Boolean).join(" vs "), game.leagueName, "dota 2 live"]
    .filter(Boolean)
    .join(" ");
  return (
    <div style={{ marginBottom: 16 }}>
      <MatchVideo live vod={null} youtube={stream && { ...stream, start: 0 }} search={search} />
    </div>
  );
}
