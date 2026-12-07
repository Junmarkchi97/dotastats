import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { WrappedStory } from "@/components/wrapped/WrappedStory";
import { countryFromHeaders, currencyForCountry } from "@/lib/currency";
import { getInventoryValue, type Stash } from "@/lib/inventory";
import { getHeroes, getPeers, getPlayer, getRecentMatches, OpenDotaError } from "@/lib/opendota";
import { getPosterData, posterDescription } from "@/lib/poster";
import { isValidAccountId } from "@/lib/steamid";
import "../wrapped.css";
import { PageTransition, Reveal } from "@/components/Transitions";

export async function generateMetadata(props: PageProps<"/wrapped/[accountId]">): Promise<Metadata> {
  const { accountId } = await props.params;
  const id = isValidAccountId(accountId);
  const data = id ? await getPosterData(id).catch(() => null) : null;
  if (!data) return { title: "Wrapped" };

  const title = `${data.name}'s ${data.label} Dota Wrapped`;
  const description = posterDescription(data);
  // og:image comes from ./opengraph-image.tsx, which Next.js wires up automatically.
  return {
    title,
    description,
    alternates: { canonical: `/wrapped/${data.accountId}` },
    // Personal recaps: let crawlers follow links but don't index each player's page.
    robots: { index: false, follow: true },
    openGraph: { title, description, url: `/wrapped/${data.accountId}`, type: "website", siteName: "DOTAINFO" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function PlayerWrapped(props: PageProps<"/wrapped/[accountId]">) {
  return (
    <PageTransition>
      <Suspense fallback={<Loading label="Summoning your year" />}>
        <Reveal>
          <WrappedLoader params={props.params} />
        </Reveal>
      </Suspense>
    </PageTransition>
  );
}

function ErrorPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="panel empty-state" style={{ maxWidth: 640, margin: "40px auto" }}>
      <h2>{title}</h2>
      <p>{children}</p>
      <Link href="/wrapped" className="btn btn--ghost">
        Try another player
      </Link>
    </div>
  );
}

async function WrappedLoader({ params }: { params: PageProps<"/wrapped/[accountId]">["params"] }) {
  const { accountId } = await params;
  const id = isValidAccountId(accountId);
  if (!id) notFound();

  // Not awaited: the stash slide streams in when Steam answers, without holding up the story.
  // Prices are cached in USD and shown in the visitor's currency, picked from their IP country.
  const inventory: Promise<Stash> = Promise.all([
    getInventoryValue(id),
    headers().then((h) => currencyForCountry(countryFromHeaders(h))),
  ]).then(([value, currency]) => ({ value, currency }));

  const result = await Promise.all([
    getPlayer(id),
    getRecentMatches(id),
    getHeroes(),
    getPeers(id).catch(() => []),
  ]).catch((err: unknown) => err);

  if (!Array.isArray(result)) {
    const message =
      result instanceof OpenDotaError && result.status === 429
        ? result.message
        : "We couldn't load this player's matches from OpenDota. Try again in a moment.";
    return <ErrorPanel title="The data courier got lost">{message}</ErrorPanel>;
  }

  const [player, matches, heroes, peers] = result;
  if (!player) {
    return (
      <ErrorPanel title="Player not found">
        No Dota profile matches ID {id}. Check the number, or search by name instead.
      </ErrorPanel>
    );
  }

  // Send the browser only what the story uses: heroes this player picked and their top teammate.
  const played: typeof heroes = {};
  for (const m of matches) if (heroes[m.hero]) played[m.hero] = heroes[m.hero];
  const topPeer = [...peers].sort((x, y) => y.withGames - x.withGames).slice(0, 1);

  return (
    <WrappedStory
      player={player}
      matches={matches}
      heroes={played}
      heroCount={Object.keys(heroes).length}
      peers={topPeer}
      inventory={inventory}
    />
  );
}
