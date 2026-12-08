import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlayerListSkeleton, TopTeamsSkeleton } from "@/components/Skeletons";
import { Avatar } from "@/components/Sidebar";
import { ArrowRightIcon } from "@/components/Icons";
import { LookupForm } from "@/components/wrapped/LookupForm";
import { WrappedRecents } from "@/components/wrapped/WrappedRecents";
import { getTopTeams, searchPlayers, type ProTeam, type SearchResult } from "@/lib/opendota";
import { PageTransition, Reveal } from "@/components/Transitions";
// Shared landing styles (.wl-*) live with the Wrapped page.
import "../wrapped/wrapped.css";
import "./players.css";

import { JsonLd, breadcrumbJsonLd } from "@/components/JsonLd";
import { pageMetadata } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: "Dota 2 Player Search & Top Pro Teams",
  description:
    "Search for any Dota 2 player by Steam name, Friend ID or profile link and open their full profile: match history, hero stats, records, trends and teammates. Also see the top Dota 2 pro teams and their rosters.",
  path: "/search",
});

type SearchParams = PageProps<"/search">["searchParams"];

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <PageTransition>
      <div className="wl">
        <JsonLd data={breadcrumbJsonLd([{ name: "Players", path: "/search" }])} />
        <section className="frame wl-hero pl-hero">
          <span className="frame__tab">Players</span>
          <div className="ws__kicker">Player lookup</div>
          <h1 className="ws__title wl-hero__title">
            Find any <span className="gold">player</span>
          </h1>
          <p className="ws__lead wl-hero__lead">
            Search by Steam name, or paste a Friend ID or profile link to open their full profile: matches, heroes, records and more.
          </p>
          <div className="wl-hero__form">
            <Suspense fallback={<LookupForm autoFocus={false} />}>
              <SearchBox searchParams={props.searchParams} />
            </Suspense>
          </div>
        </section>

        <Suspense fallback={<PlayerListSkeleton />}>
          <Reveal>
            <Results searchParams={props.searchParams} />
          </Reveal>
        </Suspense>

        <WrappedRecents title="Recently viewed" />

        {/* The section and heading show right away; only the cards wait for data. */}
        <section aria-labelledby="pl-teams-title">
          <h2 id="pl-teams-title" className="wl-heading">
            Top pro teams
          </h2>
          <Suspense fallback={<TopTeamsSkeleton />}>
            <Reveal>
              <TopTeams searchParams={props.searchParams} />
            </Reveal>
          </Suspense>
        </section>
      </div>
    </PageTransition>
  );
}

async function readQuery(searchParams: SearchParams) {
  const { q } = await searchParams;
  return typeof q === "string" ? q.trim() : "";
}

/** The search box, prefilled with the current query so it can be refined. */
async function SearchBox({ searchParams }: { searchParams: SearchParams }) {
  const query = await readQuery(searchParams);
  // Keyed by query so navigating to a new search resets the field.
  return <LookupForm key={query} defaultValue={query} autoFocus={!query} />;
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const query = await readQuery(searchParams);
  if (!query) return null;

  let results: SearchResult[];
  try {
    results = await searchPlayers(query);
  } catch {
    return <div className="panel empty-state">Search is unavailable right now. Try again shortly.</div>;
  }

  if (results.length === 0) {
    return (
      <div className="panel empty-state pl-empty">
        <h2>No players found</h2>
        <p>
          Nobody matched &ldquo;{query}&rdquo;. Steam names change often, so a <b className="gold">Friend ID</b>{" "}
          or profile link is the surest way.
        </p>
      </div>
    );
  }

  return (
    <section aria-labelledby="pl-results-title">
      <h2 id="pl-results-title" className="wl-heading">
        Results for &ldquo;{query}&rdquo; <span className="pl-count">{results.length}</span>
      </h2>
      <div className="pl-grid">
        {results.map((r) => (
          <PlayerCard key={r.accountId} r={r} />
        ))}
      </div>
    </section>
  );
}

function lastSeen(iso: string | null, days: number | null) {
  if (!iso || days == null) return null;
  const t = new Date(iso).getTime();
  if (days < 1) return { text: "Played today", active: true };
  if (days < 30) return { text: `Played ${days} day${days === 1 ? "" : "s"} ago`, active: true };
  return {
    text: `Last match ${new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric" })}`,
    active: false,
  };
}

function PlayerCard({ r }: { r: SearchResult }) {
  const seen = lastSeen(r.lastMatch, r.daysSinceMatch);
  return (
    <Link href={`/players/${r.accountId}`} className="pl-card">
      <Avatar src={r.avatar} name={r.name} />
      <div className="pl-card__body">
        <b>{r.name}</b>
        <small>
          {seen ? (
            <>
              <i className={`pl-dot${seen.active ? " is-on" : ""}`} aria-hidden />
              {seen.text}
            </>
          ) : (
            "No public matches"
          )}
        </small>
        <small className="pl-card__id">ID {r.accountId}</small>
      </div>
      <span className="pl-card__cta" aria-hidden>
        <ArrowRightIcon />
      </span>
    </Link>
  );
}

const TEAMS_STEP = 6;
const TEAMS_MAX = 48;

async function TopTeams({ searchParams }: { searchParams: SearchParams }) {
  const { q, teams: teamsParam } = await searchParams;
  const requested = Number(typeof teamsParam === "string" ? teamsParam : NaN);
  const shown = Number.isFinite(requested)
    ? Math.min(TEAMS_MAX, Math.max(TEAMS_STEP, Math.floor(requested)))
    : TEAMS_STEP;

  let all: ProTeam[];
  try {
    // Always fetch the full list so every "show more" step shares one cache entry.
    all = await getTopTeams(TEAMS_MAX);
  } catch {
    all = [];
  }
  if (!all.length) {
    return <div className="panel empty-state">Pro team rankings are unavailable right now. Try again shortly.</div>;
  }
  const teams = all.slice(0, shown);

  const more = new URLSearchParams();
  if (typeof q === "string" && q.trim()) more.set("q", q.trim());
  more.set("teams", String(shown + TEAMS_STEP));

  return (
    <>
      <div className="pl-teams">
        {teams.map((t, i) => (
          <article key={t.id} className="pl-team">
            <Link href={`/teams/${t.id}`} className="pl-team__head" title={`${t.name}: roster, history and results`}>
              <span className="pl-team__rank">{i + 1}</span>
              {t.logo ? (
                <img className="pl-team__logo" src={t.logo} alt="" width={40} height={40} loading="lazy" />
              ) : (
                <span className="pl-team__logo pl-team__logo--blank">{t.tag.slice(0, 2)}</span>
              )}
              <div className="pl-team__id">
                <b>{t.name}</b>
                <small>
                  Rating {t.rating.toLocaleString("en-US")} · {t.wins}W {t.losses}L
                </small>
              </div>
              <span className="pl-team__go" aria-hidden>
                <ArrowRightIcon />
              </span>
            </Link>
            {t.players.length ? (
              <ul className="pl-roster">
                {t.players.map((p) => (
                  <li key={p.accountId}>
                    <Link href={`/players/${p.accountId}`} title={`${p.name}'s profile`}>
                      <Avatar src={p.avatar} name={p.name} size="sm" />
                      <span>{p.name}</span>
                      {p.country && <em>{p.country}</em>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pl-team__none">No active roster listed.</p>
            )}
          </article>
        ))}
      </div>
      {all.length > shown && (
        <div className="pl-more">
          <Link href={`/search?${more}`} scroll={false} className="pl-more__btn">
            Show more teams
          </Link>
        </div>
      )}
    </>
  );
}
