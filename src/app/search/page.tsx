import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { LookupBar } from "@/components/LookupBar";
import { Avatar } from "@/components/Sidebar";
import { searchPlayers } from "@/lib/opendota";
import { PageTransition, Reveal } from "@/components/Transitions";

export const metadata: Metadata = { title: "Players" };

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <PageTransition>
      <>
        <div className="page-head">
          <div>
            <h1>Players</h1>
            <p>Search by Steam name, or paste a Friend ID in the bar below.</p>
          </div>
        </div>
        <Suspense fallback={<Loading label="Searching" />}>
          <Reveal>
            <Results searchParams={props.searchParams} />
          </Reveal>
        </Suspense>
        <LookupBar />
      </>
    </PageTransition>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  if (!query) {
    return <div className="panel empty-state">Type a player name in the sidebar or the bar below.</div>;
  }

  let results;
  try {
    results = await searchPlayers(query);
  } catch {
    return <div className="panel empty-state">Search is unavailable right now. Try again shortly.</div>;
  }

  if (results.length === 0) {
    return (
      <div className="panel empty-state">
        <h2>No players found</h2>
        <p>Nobody matched &ldquo;{query}&rdquo;. A Friend ID always works.</p>
      </div>
    );
  }

  return (
    <>
      <p className="caps muted" style={{ fontSize: 13 }}>
        Results for &ldquo;{query}&rdquo; <span className="blue">({results.length})</span>
      </p>
      <div className="player-list">
        {results.map((r) => (
          <Link key={r.accountId} href={`/wrapped/${r.accountId}`} className="panel player-row">
            <Avatar src={r.avatar} name={r.name} />
            <div className="friend__body">
              <div className="friend__name">{r.name}</div>
              <div className="friend__sub green">
                {r.lastMatch
                  ? `Last match ${new Date(r.lastMatch).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                  : `ID ${r.accountId}`}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
