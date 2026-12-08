import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Avatar } from "@/components/Sidebar";
import { Flag } from "@/components/Flag";
import { RankMedal } from "@/components/RankMedal";
import { LeaderboardSkeleton } from "@/components/Skeletons";
import { PageTransition, Reveal } from "@/components/Transitions";
import { JsonLd, breadcrumbJsonLd, collectionPageJsonLd } from "@/components/JsonLd";
import { REGIONS, getLeaderboard, leaderboardRegion, type Leaderboard } from "@/lib/leaderboard";
import { pageMetadata } from "@/lib/site";
import "./leaderboard.css";

const DESCRIPTION =
  "The official Dota 2 ranked leaderboards for the Americas, Europe, SE Asia and China: the top Immortal players in each region, with their teams and countries, updated hourly.";

export const metadata: Metadata = pageMetadata({
  title: "Dota 2 Ranked Leaderboard",
  description: DESCRIPTION,
  path: "/leaderboard",
});

const PAGE_SIZE = 100;

type SearchParams = PageProps<"/leaderboard">["searchParams"];

export default function LeaderboardPage(props: PageProps<"/leaderboard">) {
  return (
    <PageTransition>
      <>
        <JsonLd
          data={[
            collectionPageJsonLd({ name: "Dota 2 Ranked Leaderboard", description: DESCRIPTION, path: "/leaderboard" }),
            breadcrumbJsonLd([{ name: "Leaderboard", path: "/leaderboard" }]),
          ]}
        />
        <Suspense fallback={<LeaderboardSkeleton />}>
          <Reveal>
            <Board searchParams={props.searchParams} />
          </Reveal>
        </Suspense>
      </>
    </PageTransition>
  );
}

function str(v: string | string[] | undefined) {
  return typeof v === "string" ? v.trim() : "";
}

function ago(unix: number) {
  const mins = Math.max(0, Math.round((Date.now() / 1000 - unix) / 60));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  return `${hours} hour${hours === 1 ? "" : "s"} ago`;
}

async function Board({ searchParams }: { searchParams: SearchParams }) {
  // "Updated N min ago" reads the clock, so this only renders at request time.
  await connection();
  const params = await searchParams;
  const region = leaderboardRegion(params.region);
  const query = str(params.q);

  const href = (over: { region?: string; q?: string; page?: number }) => {
    const p = new URLSearchParams();
    const r = over.region ?? region.key;
    if (r !== REGIONS[1].key) p.set("region", r);
    const q = over.q ?? query;
    if (q) p.set("q", q);
    if (over.page && over.page > 1) p.set("page", String(over.page));
    const s = p.toString();
    return s ? `/leaderboard?${s}` : "/leaderboard";
  };

  const head = (
    <div className="page-head lb-head">
      <div>
        <h1>Leaderboard</h1>
        <p>The top ranked players in each region, from Valve&apos;s official leaderboard.</p>
      </div>
      <div className="tabs">
        {REGIONS.map((r) => (
          <Link key={r.key} href={href({ region: r.key, q: "" })} className={r === region ? "is-active" : ""}>
            {r.label}
          </Link>
        ))}
      </div>
    </div>
  );

  let board: Leaderboard;
  try {
    board = await getLeaderboard(region.key);
  } catch {
    return (
      <>
        {head}
        <div className="panel empty-state">
          <h2>Couldn&apos;t reach Valve</h2>
          <p>The {region.label} leaderboard didn&apos;t respond. Try again in a moment.</p>
        </div>
      </>
    );
  }

  const needle = query.toLowerCase();
  const matches = needle ? board.rows.filter((r) => r.name.toLowerCase().includes(needle)) : board.rows;
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const requested = Math.floor(Number(str(params.page)) || 1);
  const page = Math.min(pages, Math.max(1, requested));
  const rows = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      {head}

      <div className="lb-bar">
        <Form action="/leaderboard" className="lb-filter" scroll={false}>
          {region.key !== REGIONS[1].key && <input type="hidden" name="region" value={region.key} />}
          <input
            key={`${region.key}:${query}`}
            type="search"
            name="q"
            defaultValue={query}
            placeholder={`Find a player in ${region.label}`}
            aria-label="Filter by player name"
          />
          <button type="submit">Filter</button>
        </Form>
        <small className="lb-meta">
          {board.rows.length.toLocaleString("en-US")} players · updated {ago(board.postedAt)}
        </small>
      </div>

      {rows.length === 0 ? (
        <div className="panel empty-state">
          <h2>No players found</h2>
          <p>
            Nobody on the {region.label} leaderboard matches &ldquo;{query}&rdquo;.{" "}
            <Link href={href({ q: "" })} className="gold">
              Clear the filter
            </Link>
          </p>
        </div>
      ) : (
        <ol className="lb-list">
          {rows.map((r, i) => (
            <li key={`${r.rank}:${r.name}:${i}`} className={`lb-row${r.rank <= 10 ? " is-top" : ""}`}>
              <span className="lb-row__rank">{r.rank}</span>
              <RankMedal rankTier={80} leaderboardRank={r.rank} size={44} />
              <span className="lb-row__player">
                {r.accountId ? (
                  <Link href={`/players/${r.accountId}`} className="lb-row__name is-link" title={`${r.name}'s profile`}>
                    <Avatar src={r.avatar} name={r.name} size="sm" />
                    <b>{r.name}</b>
                  </Link>
                ) : (
                  // Valve's rows carry no account id: search the name and let the reader pick.
                  <Link
                    href={`/search?q=${encodeURIComponent(r.name)}`}
                    className="lb-row__name is-link"
                    title={`Find ${r.name}'s profile`}
                  >
                    <b>{r.name}</b>
                  </Link>
                )}
              </span>
              {r.team ? (
                <Link href={`/teams/${r.team.id}`} className="lb-row__team" title="Team page">
                  {r.team.tag}
                </Link>
              ) : (
                <span className="lb-row__team is-none" />
              )}
              <span className="lb-row__country">
                <Flag code={r.country} height={18} />
              </span>
            </li>
          ))}
        </ol>
      )}

      {pages > 1 && (
        <nav className="lb-pages" aria-label="Leaderboard pages">
          {page > 1 ? <Link href={href({ page: page - 1 })}>Previous</Link> : <span />}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages ? <Link href={href({ page: page + 1 })}>Next</Link> : <span />}
        </nav>
      )}
    </>
  );
}
