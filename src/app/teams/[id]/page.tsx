import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HeroImg } from "@/components/HeroImg";
import { ArrowLeftIcon } from "@/components/Icons";
import { Avatar } from "@/components/Sidebar";
import { TeamSkeleton } from "@/components/Skeletons";
import { PageTransition, Reveal } from "@/components/Transitions";
import { JsonLd, breadcrumbJsonLd } from "@/components/JsonLd";
import { getTeamDetail, type TeamDetail, type TeamMember, type TeamRecord } from "@/lib/teams";
import { clamp, pageMetadata } from "@/lib/site";
// Section headings (.wl-heading) and counters (.pl-count) are shared with the Wrapped and Players pages.
import "../../wrapped/wrapped.css";
import "../../search/players.css";
import "./teams.css";

/** Rows shown before the rest fold into "Show all". */
const FOLD = 12;

function parseId(raw: string) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 && id < 1e10 ? id : null;
}

export async function generateMetadata(props: PageProps<"/teams/[id]">) {
  const id = parseId((await props.params).id);
  const team = id ? await getTeamDetail(id).catch(() => null) : null;
  if (!team) return { title: "Team" };
  return pageMetadata({
    title: `${team.name}: Dota 2 roster, history and results`,
    description: clamp(
      `${team.name} in Dota 2: current roster, former players, tournament history, season-by-season record, most-played heroes and recent matches.`,
    ),
    path: `/teams/${team.id}`,
  });
}

export default function TeamPage(props: PageProps<"/teams/[id]">) {
  return (
    <PageTransition>
      <Suspense fallback={<TeamSkeleton />}>
        <Reveal>
          <Team params={props.params} />
        </Reveal>
      </Suspense>
    </PageTransition>
  );
}

const pct = (r: TeamRecord) => (r.games ? Math.round((r.wins / r.games) * 100) : 0);
const date = (unix: number, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
  new Date(unix * 1000).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

async function Team({ params }: { params: PageProps<"/teams/[id]">["params"] }) {
  const id = parseId((await params).id);
  if (!id) notFound();
  let team: TeamDetail | null;
  try {
    team = await getTeamDetail(id);
  } catch {
    return (
      <div className="panel empty-state">
        <h2>Couldn&apos;t load this team</h2>
        <p>OpenDota didn&apos;t respond. Try again in a moment.</p>
      </div>
    );
  }
  if (!team) notFound();

  const overall = { games: team.wins + team.losses, wins: team.wins };

  return (
    <div className="tm">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "SportsTeam",
            name: team.name,
            alternateName: team.tag || undefined,
            sport: "Dota 2",
            logo: team.logo ?? undefined,
            member: team.roster.map((p) => ({ "@type": "Person", name: p.name })),
          },
          breadcrumbJsonLd([
            { name: "Players", path: "/search" },
            { name: team.name, path: `/teams/${team.id}` },
          ]),
        ]}
      />
      <div style={{ marginBottom: -16 }}>
        <Link href="/search" className="caps muted back-link" style={{ fontSize: 13 }}>
          <ArrowLeftIcon /> Back to teams
        </Link>
      </div>

      <section className="frame tm-hero">
        <span className="frame__tab">Pro team</span>
        <div className="tm-hero__id">
          {team.logo ? (
            <img className="tm-hero__logo" src={team.logo} alt="" width={96} height={96} />
          ) : (
            <span className="tm-hero__logo tm-hero__logo--blank">{(team.tag || team.name).slice(0, 2)}</span>
          )}
          <div>
            <h1>{team.name}</h1>
            {team.tag && team.tag !== team.name && <div className="tm-hero__tag">{team.tag}</div>}
          </div>
        </div>
        <dl className="tm-stats">
          <div>
            <dt>Rating</dt>
            <dd>{team.rating.toLocaleString("en-US")}</dd>
          </div>
          <div>
            <dt>Record</dt>
            <dd>
              {team.wins.toLocaleString("en-US")}W {team.losses.toLocaleString("en-US")}L
            </dd>
          </div>
          <div>
            <dt>Win rate</dt>
            <dd>{pct(overall)}%</dd>
          </div>
          {team.firstMatch && (
            <div>
              <dt>First match</dt>
              <dd>{date(team.firstMatch, { month: "short", year: "numeric" })}</dd>
            </div>
          )}
          {team.lastMatch && (
            <div>
              <dt>Last match</dt>
              <dd>{date(team.lastMatch)}</dd>
            </div>
          )}
        </dl>
      </section>

      <section aria-labelledby="tm-roster">
        <h2 id="tm-roster" className="wl-heading">
          Current roster
        </h2>
        {team.roster.length ? (
          <div className="tm-roster">
            {team.roster.map((p) => (
              <Link key={p.accountId} href={`/players/${p.accountId}`} className="tm-player">
                <Avatar src={p.avatar} name={p.name} size="lg" />
                <b>{p.name}</b>
                <small>
                  {p.country && <em>{p.country}</em>}
                  {p.games.toLocaleString("en-US")} games · {pct(p)}% wins
                </small>
              </Link>
            ))}
          </div>
        ) : (
          <div className="panel empty-state">No current roster listed.</div>
        )}
      </section>

      <div className="tm-cols">
        <section aria-labelledby="tm-seasons">
          <h2 id="tm-seasons" className="wl-heading">
            Season by season
          </h2>
          <div className="panel tm-table">
            {team.seasons.map((s) => (
              <div key={s.year} className="tm-season">
                <b>{s.year}</b>
                <span className="tm-bar" aria-hidden>
                  <i style={{ width: `${pct(s)}%` }} />
                </span>
                <span className="tm-num">
                  {s.wins}W {s.games - s.wins}L
                </span>
                <span className="tm-num tm-pct">{pct(s)}%</span>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="tm-rivals">
          <h2 id="tm-rivals" className="wl-heading">
            Most-faced rivals
          </h2>
          <div className="panel tm-table">
            {team.rivals.map((r) => (
              <Link key={r.id} href={`/teams/${r.id}`} className="tm-row">
                <TeamLogo logo={r.logo} name={r.name} />
                <span className="tm-row__name">{r.name}</span>
                <span className="tm-num">
                  {r.wins}W {r.games - r.wins}L
                </span>
                <span className="tm-num tm-pct">{pct(r)}%</span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <section aria-labelledby="tm-tournaments">
        <h2 id="tm-tournaments" className="wl-heading">
          Tournament history <span className="pl-count">{team.tournaments.length}</span>
        </h2>
        <div className="panel tm-table">
          <Folded
            items={team.tournaments}
            label="tournaments"
            render={(t) => (
              <div key={t.id} className="tm-row tm-row--static">
                <span className="tm-row__name">{t.name}</span>
                <span className="tm-row__date">
                  {date(t.first, { month: "short", year: "numeric" })}
                  {date(t.first, { month: "short", year: "numeric" }) !== date(t.last, { month: "short", year: "numeric" }) &&
                    ` – ${date(t.last, { month: "short", year: "numeric" })}`}
                </span>
                <span className="tm-num">
                  {t.wins}W {t.games - t.wins}L
                </span>
                <span className="tm-num tm-pct">{pct(t)}%</span>
              </div>
            )}
          />
        </div>
      </section>

      <section aria-labelledby="tm-recent">
        <h2 id="tm-recent" className="wl-heading">
          Recent matches
        </h2>
        <div className="panel tm-table">
          {team.recent.map((m) => {
            const opponent = (
              <>
                <TeamLogo logo={m.opponent.logo} name={m.opponent.name} />
                <span className="tm-row__name">
                  vs {m.opponent.name}
                  {m.league && <small>{m.league}</small>}
                </span>
              </>
            );
            return (
              <div key={m.id} className={`tm-row tm-match ${m.won ? "is-win" : "is-loss"}`}>
                <span className="tm-result">{m.won ? "Won" : "Lost"}</span>
                {m.opponent.id ? (
                  <Link href={`/teams/${m.opponent.id}`} className="tm-match__opp">
                    {opponent}
                  </Link>
                ) : (
                  <span className="tm-match__opp">{opponent}</span>
                )}
                <span className="tm-num">
                  {m.score[0]}–{m.score[1]} · {minutes(m.duration)}
                </span>
                <span className="tm-row__date">{date(m.date)}</span>
              </div>
            );
          })}
        </div>
      </section>

      {team.heroes.length > 0 && (
        <section aria-labelledby="tm-heroes">
          <h2 id="tm-heroes" className="wl-heading">
            Signature heroes
          </h2>
          <div className="tm-heroes">
            {team.heroes.map((h) => (
              <Link key={h.id} href={`/heroes/${h.short}`} className="tm-hero-card">
                <HeroImg short={h.short} width={160} alt="" />
                <b>{h.name}</b>
                <small>
                  {h.games} games · {pct(h)}%
                </small>
              </Link>
            ))}
          </div>
        </section>
      )}

      {team.formerPlayers.length > 0 && (
        <section aria-labelledby="tm-former">
          <h2 id="tm-former" className="wl-heading">
            Former players <span className="pl-count">{team.formerPlayers.length}</span>
          </h2>
          <div className="panel tm-table">
            <Folded items={team.formerPlayers} label="former players" render={(p) => <FormerRow key={p.accountId} p={p} />} />
          </div>
        </section>
      )}

      <p className="tm-source">
        Match data from OpenDota. Only matches OpenDota recorded with this team&apos;s ID are counted.
      </p>
    </div>
  );
}

function FormerRow({ p }: { p: TeamMember }) {
  return (
    <Link href={`/players/${p.accountId}`} className="tm-row">
      <span className="tm-row__name">{p.name}</span>
      <span className="tm-num">{p.games.toLocaleString("en-US")} games</span>
      <span className="tm-num tm-pct">{pct(p)}%</span>
    </Link>
  );
}

function TeamLogo({ logo, name }: { logo: string | null; name: string }) {
  return logo ? (
    <img className="tm-logo" src={logo} alt="" width={28} height={28} loading="lazy" />
  ) : (
    <span className="tm-logo tm-logo--blank">{name.slice(0, 1)}</span>
  );
}

/** The first rows, with the rest behind a native disclosure. */
function Folded<T>({ items, label, render }: { items: T[]; label: string; render: (item: T) => React.ReactNode }) {
  return (
    <>
      {items.slice(0, FOLD).map(render)}
      {items.length > FOLD && (
        <details className="tm-fold">
          <summary>
            Show all {items.length} {label}
          </summary>
          {items.slice(FOLD).map(render)}
        </details>
      )}
    </>
  );
}
