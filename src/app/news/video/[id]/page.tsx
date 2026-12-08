import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/Icons";
import { LinkedText } from "@/components/LinkedText";
import { ArticleSkeleton } from "@/components/Skeletons";
import { PageTransition, Reveal } from "@/components/Transitions";
import { JsonLd, breadcrumbJsonLd } from "@/components/JsonLd";
import { findFeedItem, isVideoId } from "@/lib/feed";
import { formatNewsDate } from "@/lib/news";
import { clamp, pageMetadata } from "@/lib/site";

export async function generateMetadata(props: PageProps<"/news/video/[id]">) {
  const { id } = await props.params;
  const item = isVideoId(id) ? await findFeedItem("video", id) : undefined;
  if (!item) return { title: "Video" };
  return pageMetadata({
    title: item.title,
    description: clamp(item.excerpt || `${item.title}, a Dota 2 video by ${item.source}.`),
    path: item.href,
    image: item.image ? { url: item.image, alt: item.title } : undefined,
  });
}

export default function VideoPage(props: PageProps<"/news/video/[id]">) {
  return (
    <PageTransition>
      <Suspense fallback={<ArticleSkeleton />}>
        <Reveal>
          <Video params={props.params} />
        </Reveal>
      </Suspense>
    </PageTransition>
  );
}

async function Video({ params }: { params: PageProps<"/news/video/[id]">["params"] }) {
  const { id } = await params;
  if (!isVideoId(id)) notFound();
  // Older videos drop out of the feed, but the player only needs the id: keep the page working.
  const item = await findFeedItem("video", id);
  const title = item?.title ?? "Dota 2 video";
  const watchUrl = item?.sourceUrl ?? `https://www.youtube.com/watch?v=${id}`;

  const jsonLd = item
    ? [
        {
          "@context": "https://schema.org",
          "@type": "VideoObject",
          name: clamp(item.title, 110),
          description: item.excerpt || item.title,
          thumbnailUrl: item.image ? [item.image] : undefined,
          uploadDate: new Date(item.date * 1000).toISOString(),
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
          url: watchUrl,
          author: { "@type": "Person", name: item.source },
        },
        breadcrumbJsonLd([
          { name: "News", path: "/news?tab=videos" },
          { name: item.title, path: item.href },
        ]),
      ]
    : null;

  return (
    <article className="article">
      {jsonLd && <JsonLd data={jsonLd} />}
      <div style={{ marginBottom: 16 }}>
        <Link href="/news?tab=videos" className="caps muted back-link" style={{ fontSize: 13 }}>
          <ArrowLeftIcon /> Back to videos
        </Link>
      </div>
      <div className="panel">
        <div className="video-player">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
        <div className="article__head">
          <div className="news-card__meta">
            {item?.isPatch && <span className="badge">Patch</span>}
            {item && <span className="news-card__src news-card__src--video">{item.source}</span>}
            {item && <span>{formatNewsDate(item.date)}</span>}
          </div>
          <h1>{title}</h1>
        </div>
        {item?.text && (
          <div className="prose prose--plain">
            <LinkedText text={item.text} />
          </div>
        )}
        <div style={{ padding: "0 34px 30px" }}>
          <a className="btn btn--ghost" href={watchUrl} target="_blank" rel="noreferrer">
            Watch on YouTube
          </a>
        </div>
      </div>
    </article>
  );
}
