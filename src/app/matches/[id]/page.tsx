import type { Metadata } from "next";
import { io } from "next/cache";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/Icons";
import { JsonLd, breadcrumbJsonLd } from "@/components/JsonLd";
import { MatchSkeleton } from "@/components/Skeletons";
import { PageTransition, Reveal } from "@/components/Transitions";
import { getAbilities, getMatch, getPatches, getRegions, type Match } from "@/lib/match";
import { getHeroes, OpenDotaError } from "@/lib/opendota";
import { getItemNames } from "@/lib/player";
import { getTips } from "@/lib/tips";
import { GameTips } from "@/components/GameTips";
import { MatchVideo } from "@/components/MatchVideo";
import { findMatchVod } from "@/lib/live";
import { findYouTubeVod } from "@/lib/youtube";
import { GAME_MODES, LOBBIES } from "@/lib/playerStats";
import { clamp } from "@/lib/site";
import { ago, fullDate } from "../../players/[accountId]/ui";
import {
  AdvantageGraph,
  Benchmarks,
  Chat,
  Draft,
  Highlights,
  Laning,
  MatchHeader,
  partyColors,
  Scoreboard,
  SkillBuilds,
  StatBars,
  Timeline,
  short,
  type MCtx,
} from "./parts";
// Panels, tables and record cards are shared with the player profile.
import "../../players/[accountId]/profile.css";
import "./match.css";

type Props = PageProps<"/matches/[id]">;

function parseId(raw: string) {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function winnerName(m: Match) {
  return m.radiantWin ? (m.radiantTeam?.name ?? "Radiant") : (m.direTeam?.name ?? "Dire");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const id = parseId((await props.params).id);
  const m = id ? await getMatch(id).catch(() => null) : null;
  if (!m) return { title: "Match" };
  const title = `Match ${m.id}: ${winnerName(m)} victory, ${m.radiantScore}–${m.direScore}`;
  const description = clamp(
    `Dota 2 match ${m.id}: ${winnerName(m)} won ${m.radiantScore}–${m.direScore}. Full scoreboard, items, draft, skill builds, benchmarks${m.parsed ? ", gold graph and objectives" : ""}.`,
  );
  return {
    title,
    description,
    alternates: { canonical: `/matches/${m.id}` },
    // Millions of matches: let crawlers follow links but don't index each one.
    robots: { index: false, follow: true },
    openGraph: { title, description, url: `/matches/${m.id}`, siteName: "DOTAINFO" },
    twitter: { card: "summary", title, description },
  };
}

export default function MatchPage(props: Props) {
  return (
    <PageTransition>
      <Suspense fallback={<MatchSkeleton />}>
        <Reveal>
          <MatchView params={props.params} />
        </Reveal>
      </Suspense>
    </PageTransition>
  );
}

/** io() keeps the clock read out of prerendering, so "x ago" is per request. */
async function requestTime() {
  await io();
  return Date.now();
}

function validTimeZone(tz: string | null) {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

function ErrorPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="panel empty-state" style={{ maxWidth: 640, margin: "40px auto" }}>
      <h2>{title}</h2>
      <p>{children}</p>
      <Link href="/search" className="btn btn--ghost">
        Search players
      </Link>
    </div>
  );
}

/** League games only: pub matches are never broadcast. */
async function MatchVideoPanel({ m }: { m: Match }) {
  const radiant = m.radiantTeam?.name ?? null;
  const dire = m.direTeam?.name ?? null;
  const [vod, youtube] = await Promise.all([
    findMatchVod({ start: m.start, duration: m.duration, radiant, dire, league: m.league }),
    findYouTubeVod({
      matchId: m.id,
      start: m.start,
      duration: m.duration,
      radiant: { name: radiant, id: m.radiantTeam?.id ?? null },
      dire: { name: dire, id: m.direTeam?.id ?? null },
      league: m.league,
    }).catch(() => null),
  ]);
  const search = [radiant && dire ? `${radiant} vs ${dire}` : null, m.league, "dota 2"].filter(Boolean).join(" ");
  return <MatchVideo vod={vod} youtube={youtube} search={search} />;
}

async function MatchView({ params }: { params: Props["params"] }) {
  const id = parseId((await params).id);
  if (!id) notFound();
  const h = await headers();
  const timeZone = validTimeZone(h.get("x-vercel-ip-timezone"));

  let data;
  try {
    data = await Promise.all([
      getMatch(id),
      getHeroes(),
      getItemNames().catch(() => ({})),
      getAbilities().catch(() => ({})),
      getRegions().catch(() => ({}) as Record<number, string>),
      getPatches().catch(() => ({}) as Record<number, string>),
    ]);
  } catch (err) {
    return (
      <ErrorPanel title="The data courier got lost">
        {err instanceof OpenDotaError && err.status === 429
          ? err.message
          : "We couldn't load this match from OpenDota. Try again in a moment."}
      </ErrorPanel>
    );
  }
  const [m, heroes, items, abilities, regions, patches] = data;
  if (!m) notFound();

  // Popover data for just the items and abilities this match shows.
  const itemMap: MCtx["items"] = items;
  const abilityMap: MCtx["abilities"] = abilities;
  const itemNames = m.players.flatMap((p) =>
    [...p.items, ...p.backpack, p.neutral, p.enchant].flatMap((i) => (i && itemMap[i] ? [itemMap[i].name] : [])),
  );
  const abilityNames: Record<number, string> = {};
  for (const id of m.players.flatMap((p) => p.abilities)) {
    const a = id != null ? abilityMap[id] : undefined;
    if (a && !a.attr) abilityNames[id] = a.name;
  }
  const [now, tips] = await Promise.all([
    requestTime(),
    getTips([...itemNames, "ultimate_scepter", "aghanims_shard"], abilityNames).catch(() => ({})),
  ]);

  const ctx: MCtx = { heroes, items, abilities, bySlot: new Map(m.players.map((p) => [p.slot, p])) };
  const parties = partyColors(m.players);
  // League games are reached from the Live page's pro match list; pubs from player pages.
  const back = m.league ? { name: "Live", path: "/live" } : { name: "Players", path: "/search" };

  return (
    <div className="pp mt">
      <GameTips tips={tips} />
      <JsonLd
        data={breadcrumbJsonLd([
          back,
          { name: `Match ${m.id}`, path: `/matches/${m.id}` },
        ])}
      />
      <div style={{ marginBottom: -12 }}>
        <Link href={back.path} className="caps muted back-link" style={{ fontSize: 13 }}>
          <ArrowLeftIcon /> {back.name}
        </Link>
      </div>

      <MatchHeader
        m={m}
        modeName={GAME_MODES[m.mode] ?? "Unknown mode"}
        lobbyName={LOBBIES[m.lobby] ?? "Other"}
        region={m.region != null ? (regions[m.region] ?? null) : null}
        patch={m.patch != null ? (patches[m.patch] ?? null) : null}
        when={fullDate(m.start + m.duration, timeZone)}
        ago={ago(m.start + m.duration, now)}
      />

      {m.league && (
        <Suspense fallback={null}>
          <MatchVideoPanel m={m} />
        </Suspense>
      )}

      <Highlights m={m} ctx={ctx} />

      <Scoreboard m={m} radiant ctx={ctx} parties={parties} />
      <Scoreboard m={m} radiant={false} ctx={ctx} parties={parties} />
      {parties.size > 0 && <p className="mt-hint">Coloured bars on the left mark players who queued together.</p>}

      <AdvantageGraph m={m} />

      <div className="mt-grid2">
        <StatBars m={m} ctx={ctx} title="Net worth" get={(p) => p.nw} fmt={short} />
        <StatBars m={m} ctx={ctx} title="Hero damage" get={(p) => p.hd} fmt={short} />
      </div>

      <Draft m={m} ctx={ctx} />
      <SkillBuilds m={m} ctx={ctx} />
      <Benchmarks m={m} ctx={ctx} />
      <Laning m={m} ctx={ctx} />

      {(m.events.length > 0 || m.chat.length > 0) && (
        <div className="mt-grid2">
          <Timeline m={m} ctx={ctx} />
          <Chat m={m} ctx={ctx} />
        </div>
      )}

      <p className="pp-source">
        Match data from OpenDota{m.parsed ? "" : ". The replay isn't parsed yet, so some sections are missing"}. Times are
        shown in {timeZone}.
      </p>
    </div>
  );
}
