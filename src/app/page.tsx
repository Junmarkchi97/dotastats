import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { HeroImg } from "@/components/HeroImg";
import { HeroRenderVideo } from "@/components/HeroRenderVideo";
import { EventTips } from "@/components/EventTips";
import { GlobalChat } from "@/components/GlobalChat";
import { ATTR_LABEL, heroRender } from "@/lib/dota";
import { formatNewsDate, getNews, type NewsItem } from "@/lib/news";
import { getHeroes } from "@/lib/opendota";
import { getPlayerStats, type PlayerStats } from "@/lib/players";
import { PageTransition } from "@/components/Transitions";
import { FACEBOOK_URL, pageMetadata } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  // The root layout's title template only applies to child segments, so set the home title as-is.
  title: "DOTAINFO: Dota 2 News, Patch Notes, Live Tournaments & Wrapped",
  absoluteTitle: true,
  description:
    "DOTAINFO is a free Dota 2 fan site: the latest official Dota 2 news and patch notes, live tournament broadcasts, a guide to every hero, player search and a Wrapped-style recap of your year in Dota.",
  path: "/",
});

async function safeNews(): Promise<NewsItem[]> {
  try {
    return await getNews();
  } catch {
    return [];
  }
}

async function heroOfTheDay() {
  "use cache";
  try {
    const heroes = Object.values(await getHeroes()).sort((a, b) => a.id - b.id);
    const day = Math.floor(Date.now() / 86_400_000);
    cacheLife("days");
    return heroes[(day * 37) % heroes.length] ?? null;
  } catch {
    // Don't pin a failed fetch for days; retry soon.
    cacheLife("minutes");
    return null;
  }
}

async function yearProgress() {
  "use cache";
  cacheLife("hours");
  const now = new Date();
  const year = now.getFullYear();
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  return {
    year,
    daysLeft: Math.ceil((end - now.getTime()) / 86_400_000),
    pct: ((now.getTime() - start) / (end - start)) * 100,
  };
}

const fmt = (n: number | null) => (n == null ? "—" : n.toLocaleString("en-US"));

function PlayerStrip({ stats }: { stats: PlayerStats }) {
  const items = [
    { label: "Playing now", value: fmt(stats.current), live: true },
    { label: "24h peak", value: fmt(stats.peak24h) },
    { label: "Ranked players", value: fmt(stats.rankedPlayers) },
    { label: "Steam rank", value: stats.steamRank ? `#${stats.steamRank}` : "—" },
  ];
  return (
    <section className="pstats" aria-label="Dota 2 player counts">
      {items.map((it) => (
        <div key={it.label} className="pstats__item">
          <div className="pstats__label">
            {it.live && <span className="pstats__dot" aria-hidden />}
            {it.label}
          </div>
          <div className="pstats__value">{it.value}</div>
        </div>
      ))}
    </section>
  );
}

export default async function Home() {
  const [news, hero, progress, players] = await Promise.all([
    safeNews(),
    heroOfTheDay(),
    yearProgress(),
    getPlayerStats(),
  ]);
  const featured = news[0];
  const latestPatch = news.find((n) => n.isPatch);
  const tiles = news.filter((n) => n !== featured).slice(0, 3);

  return (
    <PageTransition>
      <>
        <PlayerStrip stats={players} />
        <div className="home">
          <section className="event">
            <div>
              <div className="acts">
                <span className="is-on">LATEST</span>
                <span>{latestPatch?.patchVersion ? `PATCH ${latestPatch.patchVersion}` : "PATCHES"}</span>
              </div>
            </div>

            {featured ? (
              <Link
                href={`/news/${featured.id}`}
                className={!featured.image && hero ? "featured featured--render" : "featured"}
              >
                {!featured.image && hero && (
                  // Radiant vs Dire panorama from the official site, dimmed behind the hero.
                  <Image
                    className="featured__scene"
                    src="https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/home/radiant_dire5.jpg"
                    alt=""
                    fill
                    sizes="(max-width: 1080px) 100vw, 1400px"
                    quality={70}
                  />
                )}
                {!featured.image && hero && (
                  // Small bug-fix posts come without cover art: stand in today's hero render
                  // (transparent 1100×1100 PNG) over a warm glow so the banner isn't a blank slab.
                  // The animated clip below replaces it once it can play.
                  <Image
                    className="featured__render"
                    src={heroRender(hero.short, "png")}
                    alt=""
                    width={1100}
                    height={1100}
                    sizes="(max-width: 1080px) 100vw, 1100px"
                    quality={90}
                    preload
                    fetchPriority="high"
                  />
                )}
                {!featured.image && hero && (
                  <HeroRenderVideo
                    className="featured__render featured__render--video"
                    src={heroRender(hero.short, "webm")}
                  />
                )}
                {featured.image && (
                  <>
                    {/* Steam cover art is only 800×450: show it sharp at its own aspect ratio
                        and fill the rest of the wide banner with a blurred copy. */}
                    <Image className="featured__backdrop" src={featured.image} alt="" fill sizes="256px" quality={50} />
                    <Image
                      className="featured__img"
                      src={featured.image}
                      alt=""
                      width={800}
                      height={450}
                      sizes="(max-width: 1080px) 100vw, 800px"
                      quality={90}
                      preload
                      fetchPriority="high"
                    />
                  </>
                )}
                <div className="featured__body">
                  <div className="featured__kicker">Featured · {formatNewsDate(featured.date)}</div>
                  <h1 className="featured__title">{featured.title}</h1>
                  <p className="featured__excerpt">{featured.excerpt}</p>
                </div>
              </Link>
            ) : (
              <div className="featured panel">
                <div className="featured__body">
                  <h1 className="featured__title">News is taking a nap</h1>
                  <p className="featured__excerpt">We couldn&apos;t reach Steam just now. Try again shortly.</p>
                </div>
              </div>
            )}

            <EventTips />

            <div className="countdown">
              <div className="countdown__top">
                <b>{progress.daysLeft} days</b> left in {progress.year}
              </div>
              <div className="countdown__title">Your {progress.year} Wrapped</div>
              <div className="progress">
                <div className="progress__fill" style={{ width: `${progress.pct.toFixed(1)}%` }} />
              </div>
            </div>

            <div className="event-row">
              <Link href={latestPatch ? `/news/${latestPatch.id}` : "/news"} className="frame event-card">
                <span className="frame__tab">Latest patch</span>
                <div className="event-card__big">{latestPatch?.patchVersion ?? "News"}</div>
                <div className="event-card__line">{latestPatch?.title ?? "Read the latest updates"}</div>
                <div className="event-card__sub">Read the notes</div>
              </Link>

              <Link href="/wrapped" className="frame event-card">
                <span className="frame__tab">Wrapped</span>
                <div className="event-card__big">{progress.year}</div>
                <div className="event-card__line">Your top heroes, best games and duo partner</div>
                <div className="event-card__sub">Open your recap</div>
              </Link>

              <Link href={hero ? `/heroes/${hero.short}` : "/heroes"} className="frame event-card">
                <span className="frame__tab">Hero of the day</span>
                {hero ? (
                  <>
                    <HeroImg className="heroimg" short={hero.short} width={120} alt={hero.name} />
                    <div className="event-card__line">{hero.name}</div>
                    <div className="event-card__sub">
                      {ATTR_LABEL[hero.attr]} · {hero.attackType}
                    </div>
                  </>
                ) : (
                  <div className="event-card__line">Browse every hero</div>
                )}
              </Link>
            </div>

            <div className="cta-row">
              <Link href="/news" className="btn btn--plain">
                All news
              </Link>
              <Link href="/wrapped" className="btn btn--ghost">
                View Wrapped
              </Link>
            </div>
          </section>

          <aside className="rail">
            {tiles.map((n) => (
              <Link key={n.id} href={`/news/${n.id}`} className={n.image ? "tile" : "tile tile--empty"}>
                {n.image ? (
                  // The 16:9 art is cover-cropped into a ~300×230 tile, so it renders ~410px wide.
                  <Image src={n.image} alt="" fill sizes="410px" quality={75} />
                ) : (
                  <span className="tile__badge" aria-hidden>
                    {n.patchVersion ?? "News"}
                  </span>
                )}
                <div className="tile__title">{n.title}</div>
                <div className="tile__desc">
                  {n.excerpt.slice(0, 90)}
                  {n.excerpt.length > 90 ? "…" : ""}
                  <small>{formatNewsDate(n.date)}</small>
                </div>
              </Link>
            ))}
            {tiles.length === 0 && (
              <div className="tile tile--empty">
                <div className="tile__title">No news loaded</div>
              </div>
            )}

            <div className="rail__actions">
              <Link href="/news?tab=patches" className="btn btn--danger">
                Patch notes <span className="x">✕</span>
              </Link>
              <Link href="/wrapped" className="btn btn--play">
                Open Wrapped
              </Link>
            </div>
          </aside>
        </div>

        <section className="seo-intro" aria-labelledby="about-dotainfo">
          <h2 id="about-dotainfo">About DOTAINFO</h2>
          <p>
            DOTAINFO is a free Dota 2 fan site. Read official <Link href="/news">Dota 2 news and patch notes</Link>,
            watch <Link href="/live">live Dota 2 tournament broadcasts</Link> with live league scores, browse every{" "}
            <Link href="/heroes">Dota 2 hero</Link> with abilities, talents and stats,{" "}
            <Link href="/search">find players</Link> by Steam name, and get a{" "}
            <Link href="/wrapped">Wrapped-style recap of your year in Dota</Link>.
          </p>
        </section>
        <p className="footer-note">
          Fan site. Not affiliated with or endorsed by Valve. Match data from OpenDota; news from Steam. Follow us on{" "}
          <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">
            Facebook
          </a>
          .
        </p>
        <GlobalChat />
      </>
    </PageTransition>
  );
}
