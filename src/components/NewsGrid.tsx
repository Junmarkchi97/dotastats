"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FeedItem, FeedPage, FeedTab } from "@/lib/feed";
import { HeroCover } from "./HeroCover";

// Fixed time zone: this renders on the server and again in the browser, and both must agree.
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const formatNewsDate = (unix: number) => dateFormat.format(unix * 1000);

/**
 * The News page's card grid. The server renders the first page; later pages
 * load from /api/news as the reader nears the bottom (or presses Load more).
 * Remount it with a new `key` when the tab changes.
 */
export function NewsGrid({ tab, initial }: { tab: FeedTab; initial: FeedPage }) {
  const [items, setItems] = useState(initial.items);
  const [nextOffset, setNextOffset] = useState(initial.nextOffset);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const loading = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (loading.current || nextOffset == null) return;
    loading.current = true;
    setState("loading");
    try {
      const res = await fetch(`/api/news?tab=${tab}&offset=${nextOffset}`);
      if (!res.ok) throw new Error(String(res.status));
      const page = (await res.json()) as FeedPage;
      setItems((prev) => {
        const seen = new Set(prev.map((n) => n.id));
        return [...prev, ...page.items.filter((n) => !seen.has(n.id))];
      });
      setNextOffset(page.nextOffset);
      setState("idle");
    } catch {
      setState("error");
    } finally {
      loading.current = false;
    }
  }, [tab, nextOffset]);

  // Load the next page a little before the reader reaches the end of the grid.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || nextOffset == null || state === "error") return;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), {
      rootMargin: "600px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, nextOffset, state]);

  if (items.length === 0) return <div className="panel empty-state">Nothing here yet.</div>;

  return (
    <>
      <div className="news-grid">
        {items.map((n, i) => (
          <NewsCard key={n.id} item={n} preload={i < 3} />
        ))}
      </div>
      {nextOffset != null && (
        <div ref={sentinel} className="news-more">
          {state === "error" ? (
            <>
              <span>Couldn&apos;t load more news.</span>
              <button type="button" className="btn btn--ghost" onClick={loadMore}>
                Try again
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={loadMore} disabled={state === "loading"}>
              {state === "loading" ? "Loading…" : "Load more"}
            </button>
          )}
        </div>
      )}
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
        ) : n.hero ? (
          <HeroCover
            short={n.hero.short}
            name={n.hero.name}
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

  return (
    <Link href={n.href} className="panel news-card">
      {body}
    </Link>
  );
}
