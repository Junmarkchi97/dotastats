import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/Icons";
import { ArticleSkeleton } from "@/components/Skeletons";
import { formatNewsDate, getNews } from "@/lib/news";
import { PageTransition, Reveal } from "@/components/Transitions";
import { JsonLd, ORG_ID, WEBSITE_ID, breadcrumbJsonLd } from "@/components/JsonLd";
import { clamp, pageMetadata, SITE_NAME, absoluteUrl, DEFAULT_OG_IMAGE } from "@/lib/site";

async function findArticle(id: string) {
  return (await getNews().catch(() => [])).find((n) => n.id === id);
}

export async function generateMetadata(props: PageProps<"/news/[id]">) {
  const { id } = await props.params;
  const item = await findArticle(id);
  if (!item) return { title: "News" };
  return pageMetadata({
    title: item.title,
    description: clamp(
      item.excerpt || `${item.title}: official Dota 2 ${item.isPatch ? "patch notes" : "news"} on ${SITE_NAME}.`,
    ),
    path: `/news/${item.id}`,
    type: "article",
    publishedTime: new Date(item.date * 1000).toISOString(),
    // Use the post's Steam cover art when it has one; otherwise the site share image.
    image: item.image ? { url: item.image, alt: item.title } : { url: DEFAULT_OG_IMAGE.url, alt: SITE_NAME },
  });
}

export default function ArticlePage(props: PageProps<"/news/[id]">) {
  return (
    <PageTransition>
      <Suspense fallback={<ArticleSkeleton />}>
        <Reveal>
          <Article params={props.params} />
        </Reveal>
      </Suspense>
    </PageTransition>
  );
}

async function Article({ params }: { params: PageProps<"/news/[id]">["params"] }) {
  const { id } = await params;
  const item = await findArticle(id);
  if (!item) notFound();

  const published = new Date(item.date * 1000).toISOString();
  const url = absoluteUrl(`/news/${item.id}`);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: clamp(item.title, 110),
      description: item.excerpt || undefined,
      image: item.image ? [item.image] : [absoluteUrl(DEFAULT_OG_IMAGE.url)],
      datePublished: published,
      dateModified: published,
      author: { "@type": "Organization", name: "Valve", url: "https://www.dota2.com/" },
      publisher: { "@id": ORG_ID },
      isPartOf: { "@id": WEBSITE_ID },
      mainEntityOfPage: url,
      url,
      // The original post on Steam.
      isBasedOn: item.url,
      inLanguage: "en",
      articleSection: item.isPatch ? "Patch notes" : "News",
    },
    breadcrumbJsonLd([
      { name: "News", path: "/news" },
      { name: item.title, path: `/news/${item.id}` },
    ]),
  ];

  return (
    <article className="article">
      <JsonLd data={jsonLd} />
      <div style={{ marginBottom: 16 }}>
        <Link href="/news" className="caps muted back-link" style={{ fontSize: 13 }}>
          <ArrowLeftIcon /> Back to news
        </Link>
      </div>
      <div className="panel">
        <div className="article__head">
          <div className="news-card__meta">
            {item.isPatch && <span className="badge">Patch</span>}
            <span>{formatNewsDate(item.date)}</span>
            {item.author && <span>by {item.author}</span>}
          </div>
          <h1>{item.title}</h1>
        </div>
        {/* HTML built by bbcodeToHtml from escaped text; only whitelisted tags are emitted. */}
        <div className="prose" dangerouslySetInnerHTML={{ __html: item.html }} />
        <div style={{ padding: "0 34px 30px" }}>
          <a className="btn btn--ghost" href={item.url} target="_blank" rel="noreferrer">
            View on Steam
          </a>
        </div>
      </div>
    </article>
  );
}
