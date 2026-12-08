import type { Metadata } from "next";
import { io } from "next/cache";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/Icons";
import { JsonLd, breadcrumbJsonLd } from "@/components/JsonLd";
import { RankMedal } from "@/components/RankMedal";
import { Avatar } from "@/components/Sidebar";
import { PlayerProfileSkeleton } from "@/components/Skeletons";
import { PageTransition, Reveal } from "@/components/Transitions";
import { ProfileTabs } from "@/components/player/ProfileTabs";
import { RecordVisit } from "@/components/player/RecordVisit";
import { rankName } from "@/lib/dota";
import { getHeroes, OpenDotaError } from "@/lib/opendota";
import { getFullProfile, getItemNames, getOnlineStatus, getPlayerMatches } from "@/lib/player";
import {
  HERO_SORTS,
  heroRows,
  LANES,
  makeClock,
  PERIODS,
  QUEUES,
  summarize,
  wr,
  type HeroSort,
  type Period,
  type Queue,
} from "@/lib/playerStats";
import { isValidAccountId, toSteam64 } from "@/lib/steamid";
import { clamp } from "@/lib/site";
import { Breakdown, Heroes, Matches, Overview, Records, TABS, Teammates, Trends, type Query, type Tab } from "./sections";
import { ago, fullDate, n0, pctText, type Ctx } from "./ui";
import { Flag, countryName } from "@/components/Flag";
// Section headings (.wl-heading) are shared with the Wrapped pages.
import "../../wrapped/wrapped.css";
import "./profile.css";

type Props = PageProps<"/players/[accountId]">;

export async function generateMetadata(props: Props): Promise<Metadata> {
  const id = isValidAccountId((await props.params).accountId);
  const p = id ? await getFullProfile(id).catch(() => null) : null;
  if (!p) return { title: "Player" };
  const title = `${p.name}: Dota 2 player stats, matches and heroes`;
  const description = clamp(
    `${p.name}'s Dota 2 profile: ${rankName(p.rankTier, p.leaderboardRank)}. Full match history, hero stats, records, trends, teammates and more.`,
  );
  return {
    title,
    description,
    alternates: { canonical: `/players/${id}` },
    // One page per player: let crawlers follow links but don't index each profile.
    robots: { index: false, follow: true },
    openGraph: { title, description, url: `/players/${id}`, type: "profile", siteName: "DOTAINFO" },
    twitter: { card: "summary", title, description },
  };
}

export default function PlayerPage(props: Props) {
  return (
    <PageTransition>
      <Suspense fallback={<PlayerProfileSkeleton />}>
        <Reveal>
          <Profile params={props.params} searchParams={props.searchParams} />
        </Reveal>
      </Suspense>
    </PageTransition>
  );
}

function one(v: string | string[] | undefined) {
  return typeof v === "string" ? v : undefined;
}

function parseQuery(sp: Awaited<Props["searchParams"]>): { tab: Tab; q: Query } {
  const tab = (one(sp.tab) ?? "overview") as Tab;
  const period = one(sp.period) as Period | undefined;
  const sort = one(sp.sort) as HeroSort | undefined;
  const result = one(sp.result);
  const queue = one(sp.queue) as Queue | undefined;
  const party = one(sp.party);
  const side = one(sp.side);
  const hero = Number(one(sp.hero));
  const lane = Number(one(sp.lane));
  const page = Number(one(sp.page));
  return {
    tab: tab in TABS ? tab : "overview",
    q: {
      period: period && period in PERIODS ? period : "all",
      sort: sort && sort in HERO_SORTS ? sort : "games",
      hero: Number.isInteger(hero) && hero > 0 ? hero : null,
      result: result === "win" || result === "loss" ? result : null,
      queue: queue && queue in QUEUES ? queue : null,
      party: party === "solo" || party === "party" ? party : null,
      side: side === "radiant" || side === "dire" ? side : null,
      lane: lane in LANES ? lane : null,
      page: Number.isInteger(page) && page > 0 ? page : 1,
    },
  };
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
        Search another player
      </Link>
    </div>
  );
}

const PRESENCE_LABEL = { "in-dota": "In Dota 2", online: "Online", away: "Away", busy: "Busy", offline: "Offline" };

/** Steam online status. Streams in after the header so a slow Steam call never holds the page. */
async function Presence({ steam64 }: { steam64: string }) {
  const s = await getOnlineStatus(steam64);
  if (!s) return null;
  const label = s.state === "in-game" ? `Playing ${s.game}` : PRESENCE_LABEL[s.state];
  return (
    <span className={`pp-presence pp-presence--${s.state}`} title="Steam status">
      {label}
    </span>
  );
}

/** Everything the header and tabs need, plus the time it was read (for "x days ago"). */
async function load(id: number) {
  return Promise.all([
    getFullProfile(id),
    getPlayerMatches(id),
    getHeroes(),
    getItemNames().catch(() => ({})),
  ])
    // io() keeps the clock read out of prerendering, so "x days ago" is per request.
    .then(async ([p, ms, heroes, items]) => {
      await io();
      return [p, ms, heroes, items, Date.now()] as const;
    })
    .catch((err: unknown) => err);
}

async function Profile({ params, searchParams }: { params: Props["params"]; searchParams: Props["searchParams"] }) {
  const id = isValidAccountId((await params).accountId);
  if (!id) notFound();
  const [{ tab, q }, h] = await Promise.all([searchParams.then(parseQuery), headers()]);
  // Vercel tells us the visitor's time zone, so activity charts line up with their day.
  const timeZone = validTimeZone(h.get("x-vercel-ip-timezone"));

  const result = await load(id);

  if (!Array.isArray(result)) {
    const message =
      result instanceof OpenDotaError && result.status === 429
        ? result.message
        : "We couldn't load this player from OpenDota. Try again in a moment.";
    return <ErrorPanel title="The data courier got lost">{message}</ErrorPanel>;
  }
  const [profile, ms, heroes, items, now] = result;
  if (!profile) {
    return (
      <ErrorPanel title="Player not found">
        No Dota profile matches ID {id}. Check the number, or search by name instead.
      </ErrorPanel>
    );
  }

  const ctx: Ctx = { accountId: id, heroes, items, now, timeZone };
  const clockFn = makeClock(timeZone);
  const all = summarize(ms);
  const first = ms[ms.length - 1];
  const last = ms[0];
  const top = heroRows(ms).sort((a, b) => b.games - a.games)[0];
  const topHero = top ? heroes[top.hero] : undefined;

  return (
    <div className="pp">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "ProfilePage",
            mainEntity: { "@type": "Person", name: profile.name, identifier: String(id) },
          },
          breadcrumbJsonLd([
            { name: "Players", path: "/search" },
            { name: profile.name, path: `/players/${id}` },
          ]),
        ]}
      />
      <RecordVisit
        entry={{
          accountId: id,
          name: profile.name,
          avatar: profile.avatar,
          topHero: topHero?.short,
          topHeroName: topHero?.name,
          games: ms.length,
          rankTier: profile.rankTier,
          leaderboardRank: profile.leaderboardRank,
        }}
      />

      <div style={{ marginBottom: -12 }}>
        <Link href="/search" className="caps muted back-link" style={{ fontSize: 13 }}>
          <ArrowLeftIcon /> Players
        </Link>
      </div>

      <header className="frame pp-head">
        <span className="frame__tab">Player</span>
        <div className="pp-head__id">
          <Avatar src={profile.avatar} name={profile.name} size="lg" />
          <div className="pp-head__name">
            <h1>
              {profile.name}
              {profile.plus && (
                <span className="pp-badge" title="Dota Plus subscriber">
                  Plus
                </span>
              )}
            </h1>
            <div className="pp-head__meta">
              <Suspense fallback={null}>
                <Presence steam64={toSteam64(id)} />
              </Suspense>
              {profile.country && (
                <span title={countryName(profile.country)}>
                  <Flag code={profile.country} /> {profile.country}
                </span>
              )}
              <span>ID {id}</span>
              {first && <span title={fullDate(first.t, timeZone)}>Playing since {new Date(first.t * 1000).getFullYear()}</span>}
            </div>
            {profile.aliases.length > 0 && (
              <div className="pp-head__aliases" title="Earlier Steam names">
                Also known as {profile.aliases.join(", ")}
              </div>
            )}
          </div>
        </div>

        <div className="pp-head__rank">
          <RankMedal rankTier={profile.rankTier} leaderboardRank={profile.leaderboardRank} size={84} />
          <span>{rankName(profile.rankTier, profile.leaderboardRank)}</span>
        </div>

        <dl className="pp-head__stats">
          <div>
            <dt>Last match</dt>
            <dd title={last ? fullDate(last.t, timeZone) : undefined}>{last ? ago(last.t, now) : "–"}</dd>
          </div>
          <div>
            <dt>Record</dt>
            <dd>
              <span className="green">{n0(all.wins)}</span> – <span className="red">{n0(all.games - all.wins)}</span>
            </dd>
          </div>
          <div>
            <dt>Win rate</dt>
            <dd className={all.games ? (wr(all) >= 0.5 ? "green" : "red") : ""}>{all.games ? pctText(all, 2) : "–"}</dd>
          </div>
          <div>
            <dt>Matches</dt>
            <dd>{n0(all.games)}</dd>
          </div>
          <div>
            <dt>Time played</dt>
            <dd>{n0(all.seconds / 3600)} h</dd>
          </div>
        </dl>

        <div className="pp-head__actions">
          <Link href={`/wrapped/${id}`} className="btn btn--play pp-head__wrapped">
            Open Wrapped
          </Link>
          <nav className="pp-ext" aria-label="This player elsewhere">
            {profile.profileUrl && (
              <a href={profile.profileUrl} target="_blank" rel="noopener noreferrer">
                Steam
              </a>
            )}
            <a href={`https://www.opendota.com/players/${id}`} target="_blank" rel="noopener noreferrer">
              OpenDota
            </a>
            <a href={`https://www.dotabuff.com/players/${id}`} target="_blank" rel="noopener noreferrer">
              Dotabuff
            </a>
            <a href={`https://stratz.com/players/${id}`} target="_blank" rel="noopener noreferrer">
              STRATZ
            </a>
            <a href={`https://steamcommunity.com/profiles/${toSteam64(id)}`} target="_blank" rel="noopener noreferrer" className="pp-hide-sm">
              Steam ID
            </a>
          </nav>
        </div>
      </header>

      <ProfileTabs accountId={id} tabs={TABS} active={tab}>
        {ms.length === 0 ? (
          <div className="panel empty-state">
            <h2>No public matches</h2>
            <p>
              OpenDota has no matches for this player. They may need to turn on{" "}
              <b className="gold">Expose Public Match Data</b> in Dota 2&apos;s settings, then play a match.
            </p>
          </div>
        ) : (
          <>
            {tab === "overview" && <Overview ms={ms} ctx={ctx} clockFn={clockFn} />}
            {tab === "matches" && <Matches ms={ms} ctx={ctx} q={q} />}
            {tab === "heroes" && <Heroes ms={ms} ctx={ctx} q={q} />}
            {tab === "records" && <Records ms={ms} ctx={ctx} q={q} />}
            {tab === "trends" && <Trends ms={ms} ctx={ctx} clockFn={clockFn} />}
            {tab === "teammates" && <Teammates ctx={ctx} />}
            {tab === "breakdown" && <Breakdown ms={ms} ctx={ctx} q={q} />}
          </>
        )}
      </ProfileTabs>

      <p className="pp-source">
        Match data from OpenDota. Lanes, wards, stuns and similar stats exist only for matches OpenDota has analysed.
        Times are shown in {timeZone}.
      </p>
    </div>
  );
}
