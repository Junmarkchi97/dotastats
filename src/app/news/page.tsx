import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewsGrid } from "@/components/NewsGrid";
import { NewsSkeleton } from "@/components/Skeletons";
import { FEED_PAGE_SIZE, FEED_TABS, feedTab, getFeed, toCard } from "@/lib/feed";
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
  const active = feedTab(tab);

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
  const jsonLd =
    active.key !== "all"
      ? null
      : [
          collectionPageJsonLd({ name: "Dota 2 News & Patch Notes", description: DESCRIPTION, path: "/news" }),
          breadcrumbJsonLd([{ name: "News", path: "/news" }]),
          itemListJsonLd(
            "Dota 2 news",
            items.map((n) => ({ name: n.title, path: n.href })),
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
          {FEED_TABS.map((t) => (
            <Link key={t.key} href={t.key === "all" ? "/news" : `/news?tab=${t.key}`} className={t === active ? "is-active" : ""}>
              {t.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Only the first page is sent; NewsGrid loads the rest from /api/news as the reader scrolls. */}
      <NewsGrid
        key={active.key}
        tab={active.key}
        initial={{
          items: items.slice(0, FEED_PAGE_SIZE).map(toCard),
          nextOffset: items.length > FEED_PAGE_SIZE ? FEED_PAGE_SIZE : null,
        }}
      />
    </>
  );
}
