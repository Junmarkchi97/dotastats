import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/Icons";
import { ArticleSkeleton } from "@/components/Skeletons";
import { formatNewsDate, getNews } from "@/lib/news";
import { PageTransition, Reveal } from "@/components/Transitions";

export async function generateMetadata(props: PageProps<"/news/[id]">) {
  const { id } = await props.params;
  const item = (await getNews().catch(() => [])).find((n) => n.id === id);
  return { title: item?.title ?? "News" };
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
  const item = (await getNews().catch(() => [])).find((n) => n.id === id);
  if (!item) notFound();

  return (
    <article className="article">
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
