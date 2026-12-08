import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HeroCover } from "@/components/HeroCover";
import { ArrowLeftIcon } from "@/components/Icons";
import { LinkedText } from "@/components/LinkedText";
import { ArticleSkeleton } from "@/components/Skeletons";
import { PageTransition, Reveal } from "@/components/Transitions";
import { JsonLd, breadcrumbJsonLd } from "@/components/JsonLd";
import { findFeedItem } from "@/lib/feed";
import { formatNewsDate } from "@/lib/news";
import { clamp, pageMetadata } from "@/lib/site";

const isArticleId = (id: string) => /^[a-f0-9]{12}$/.test(id);

export async function generateMetadata(props: PageProps<"/news/article/[id]">) {
  const { id } = await props.params;
  const item = isArticleId(id) ? await findFeedItem("article", id) : undefined;
  if (!item) return { title: "Article" };
  return pageMetadata({
    title: item.title,
    description: clamp(item.excerpt || `${item.title}, from ${item.source}.`),
    path: item.href,
    image: item.image ? { url: item.image, alt: item.title } : undefined,
  });
}

export default function ArticlePage(props: PageProps<"/news/article/[id]">) {
  return (
    <PageTransition>
      <Suspense fallback={<ArticleSkeleton />}>
        <Reveal>
          <OutsideArticle params={props.params} />
        </Reveal>
      </Suspense>
    </PageTransition>
  );
}

/**
 * An article from another site. Feeds carry only a summary, and the full piece
 * is the publisher's: show the summary and send readers to the original.
 */
async function OutsideArticle({ params }: { params: PageProps<"/news/article/[id]">["params"] }) {
  const { id } = await params;
  const item = isArticleId(id) ? await findFeedItem("article", id) : undefined;
  if (!item) notFound();

  return (
    <article className="article">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "News", path: "/news?tab=articles" },
          { name: item.title, path: item.href },
        ])}
      />
      <div style={{ marginBottom: 16 }}>
        <Link href="/news?tab=articles" className="caps muted back-link" style={{ fontSize: 13 }}>
          <ArrowLeftIcon /> Back to articles
        </Link>
      </div>
      <div className="panel">
        <div className="article__cover">
          {item.image ? (
            <Image src={item.image} alt="" fill sizes="(max-width: 900px) 100vw, 860px" quality={90} preload />
          ) : item.hero ? (
            <HeroCover short={item.hero.short} name={item.hero.name} sizes="(max-width: 900px) 100vw, 860px" preload />
          ) : (
            <div className="news-card__ph" aria-hidden>
              {item.patchVersion ? (
                <>
                  <span>Patch</span>
                  <b>{item.patchVersion}</b>
                </>
              ) : (
                <span>{item.source}</span>
              )}
            </div>
          )}
        </div>
        <div className="article__head">
          <div className="news-card__meta">
            {item.isPatch && <span className="badge">Patch</span>}
            <span className="news-card__src news-card__src--article">{item.source}</span>
            <span>{formatNewsDate(item.date)}</span>
          </div>
          <h1>{item.title}</h1>
          <p className="article__byline">
            {item.author ? (
              <>
                By <b>{item.author}</b> for{" "}
              </>
            ) : (
              "Published by "
            )}
            <a href={item.sourceUrl} target="_blank" rel="noreferrer">
              {item.source}
            </a>
          </p>
        </div>
        {item.text && (
          <div className="prose prose--plain">
            <LinkedText text={item.text} />
          </div>
        )}
        <div style={{ padding: "0 34px 30px" }}>
          <a className="btn btn--ghost" href={item.sourceUrl} target="_blank" rel="noreferrer">
            Read the full article on {item.source}
          </a>
        </div>
      </div>
    </article>
  );
}
