import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { formatNewsDate, getNews } from "@/lib/news";
import { PageTransition, Reveal } from "@/components/Transitions";

export const metadata: Metadata = { title: "News" };

export default function NewsPage(props: PageProps<"/news">) {
  return (
    <PageTransition>
      <>
        <Suspense fallback={<Loading label="Fetching news" />}>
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
  const patchesOnly = tab === "patches";

  let news;
  try {
    news = await getNews();
  } catch {
    return (
      <div className="panel empty-state">
        <h2>Couldn&apos;t reach Steam</h2>
        <p>The news feed didn&apos;t respond. Try again in a moment.</p>
      </div>
    );
  }
  const items = patchesOnly ? news.filter((n) => n.isPatch) : news;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>News</h1>
          <p>Official announcements and patch notes, straight from the Steam feed.</p>
        </div>
        <div className="tabs">
          <Link href="/news" className={patchesOnly ? "" : "is-active"}>
            All
          </Link>
          <Link href="/news?tab=patches" className={patchesOnly ? "is-active" : ""}>
            Patches
          </Link>
        </div>
      </div>

      <div className="news-grid">
        {items.map((n, i) => (
          <Link key={n.id} href={`/news/${n.id}`} className="panel news-card">
            <div className="news-card__img">
              {n.image ? (
                <Image
                  src={n.image}
                  alt=""
                  fill
                  quality={90}
                  sizes="(max-width: 760px) 100vw, (max-width: 1200px) 50vw, 480px"
                  preload={i < 3}
                />
              ) : (
                <div className="news-card__ph" aria-hidden>
                  {n.patchVersion ? (
                    <>
                      <span>Patch</span>
                      <b>{n.patchVersion}</b>
                    </>
                  ) : (
                    <span>Dota 2</span>
                  )}
                </div>
              )}
            </div>
            <div className="news-card__body">
              <div className="news-card__meta">
                {n.isPatch && <span className="badge">Patch</span>}
                <span>{formatNewsDate(n.date)}</span>
              </div>
              <h2>{n.title}</h2>
              <p>{n.excerpt}</p>
            </div>
          </Link>
        ))}
      </div>
      {items.length === 0 && <div className="panel empty-state">Nothing here yet.</div>}
    </>
  );
}
