import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { NewsSkeleton } from "@/components/Skeletons";
import { getFeed, type FeedItem } from "@/lib/feed";
import { formatNewsDate } from "@/lib/news";
import { PageTransition, Reveal } from "@/components/Transitions";
import { JsonLd, breadcrumbJsonLd, collectionPageJsonLd, itemListJsonLd } from "@/components/JsonLd";
import { pageMetadata } from "@/lib/site";

const DESCRIPTION =
  "The latest official Dota 2 news and patch notes from Steam's announcements feed, readable in-site, plus new Dota videos and articles from YouTube channels and news sites.";

export const metadata: Metadata = pageMetadata({
  title: "Dota 2 News & Patch Notes",
  description: DESCRIPTION,
  path: "/news",
});

const TABS = [
  { key: "all", label: "All", match: () => true },
  { key: "patches", label: "Patches", match: (n: FeedItem) => n.isPatch },
  { key: "videos", label: "Videos", match: (n: FeedItem) => n.kind === "video" },
  { key: "articles", label: "Articles", match: (n: FeedItem) => n.kind === "article" },
] as const;

export default function NewsPage(props: PageProps<"/news">) {
  return (
    <PageTransition>
      <>
        <Suspense fallback={<NewsSkeleton />}>
          <Reveal>
            <NewsList searchParams={props.searchParams} />
          </Reveal>
        </Suspense>
      </>
    </PageTransition>
  );
}

async function NewsList({ searchParams }: { searchParams: PageProps<"/news">["searchParams"] }) {
  const { tab } = await searchParams;
  const active = TABS.find((t) => t.key === tab) ?? TABS[0];

  let feed;
  try {
    feed = await getFeed();
  } catch {
    return (
      <div className="panel empty-state">
        <h2>Couldn&apos;t reach Steam</h2>
        <p>The news feed didn&apos;t respond. Try again in a moment.</p>
      </div>
    );
  }
  const items = feed.filter(active.match);
  // Only on the default tab, so the filtered tabs don't repeat the same list markup.
  // The list holds only Steam posts: they're the ones with a page on this site.
  const jsonLd =
    active.key !== "all"
      ? null
      : [
          collectionPageJsonLd({ name: "Dota 2 News & Patch Notes", description: DESCRIPTION, path: "/news" }),
          breadcrumbJsonLd([{ name: "News", path: "/news" }]),
          itemListJsonLd(
            "Dota 2 news",
            items.filter((n) => !n.external).map((n) => ({ name: n.title, path: n.href })),
          ),
        ];

  return (
    <>
      {jsonLd && <JsonLd data={jsonLd} />}
      <div className="page-head">
        <div>
          <h1>News</h1>
          <p>Steam announcements and patch notes, plus the latest Dota videos and articles from around the web.</p>
        </div>
        <div className="tabs">
          {TABS.map((t) => (
            <Link key={t.key} href={t.key === "all" ? "/news" : `/news?tab=${t.key}`} className={t === active ? "is-active" : ""}>
              {t.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="news-grid">
        {items.map((n, i) => (
          <NewsCard key={n.id} item={n} preload={i < 3} />
        ))}
      </div>
      {items.length === 0 && <div className="panel empty-state">Nothing here yet.</div>}
    </>
  );
}

function NewsCard({ item: n, preload }: { item: FeedItem; preload: boolean }) {
  const body = (
    <>
      <div className="news-card__img">
        {n.image ? (
          <Image
            src={n.image}
            alt=""
            fill
            quality={90}
            sizes="(max-width: 760px) 100vw, (max-width: 1200px) 50vw, 480px"
            preload={preload}
          />
        ) : (
          <div className="news-card__ph" aria-hidden>
            {n.patchVersion ? (
              <>
                <span>Patch</span>
                <b>{n.patchVersion}</b>
              </>
            ) : (
              <span>{n.kind === "steam" ? "Dota 2" : n.source}</span>
            )}
          </div>
        )}
        {n.kind === "video" && <span className="news-card__play" aria-hidden />}
      </div>
      <div className="news-card__body">
        <div className="news-card__meta">
          {n.isPatch && <span className="badge">Patch</span>}
          <span className={`news-card__src news-card__src--${n.kind}`}>{n.source}</span>
          <span>{formatNewsDate(n.date)}</span>
        </div>
        <h2>{n.title}</h2>
        {n.excerpt && <p>{n.excerpt}</p>}
      </div>
    </>
  );

  return n.external ? (
    <a
      href={n.href}
      target="_blank"
      rel="noreferrer"
      className="panel news-card"
      aria-label={`${n.title} (${n.kind === "video" ? "video" : "article"} on ${n.source}, opens in a new tab)`}
    >
      {body}
    </a>
  ) : (
    <Link href={n.href} className="panel news-card">
      {body}
    </Link>
  );
}
