import { ViewTransition } from "react";

/**
 * Placeholder layouts shown behind Suspense while a page's data streams in.
 * Each mirrors the real page's structure so nothing jumps when content lands.
 */

function Shell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    // Fades out when the real content arrives (paired with <Reveal>).
    <ViewTransition exit="loading-out" default="none">
      <div className="skel-wrap" role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">{label}</span>
        <div aria-hidden>{children}</div>
      </div>
    </ViewTransition>
  );
}

function Bar({ w, h = 12, className = "" }: { w?: number | string; h?: number; className?: string }) {
  return <span className={`skel ${className}`} style={{ width: w, height: h }} />;
}

export function PlayerListSkeleton() {
  return (
    <Shell label="Searching players">
      <Bar w={180} h={13} className="skel--gap" />
      <div className="pl-grid">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="pl-card skel-row">
            <span className="skel skel--avatar" />
            <div className="skel-lines">
              <Bar w={`${55 + ((i * 17) % 35)}%`} h={14} />
              <Bar w="40%" h={11} />
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

function NewsCardSkeleton({ i }: { i: number }) {
  return (
    <div className="panel news-card skel-card">
      <div className="news-card__img skel skel--block" />
      <div className="news-card__body">
        <Bar w={110} h={10} />
        <Bar w={`${70 + ((i * 13) % 25)}%`} h={20} />
        <Bar w="100%" />
        <Bar w="85%" />
      </div>
    </div>
  );
}

export function NewsSkeleton() {
  return (
    <Shell label="Fetching news">
      <div className="page-head">
        <div>
          <h1>News</h1>
          <p>Steam announcements and patch notes, plus the latest Dota videos and articles from around the web.</p>
        </div>
      </div>
      <div className="news-grid">
        {Array.from({ length: 6 }, (_, i) => (
          <NewsCardSkeleton key={i} i={i} />
        ))}
      </div>
    </Shell>
  );
}

export function ArticleSkeleton() {
  return (
    <Shell label="Opening article">
      <div className="article">
        <div style={{ marginBottom: 16 }}>
          <Bar w={110} h={12} />
        </div>
        <div className="panel">
          <div className="article__head skel-lines">
            <Bar w={160} h={10} />
            <Bar w="80%" h={34} />
          </div>
          <div className="prose skel-lines skel-lines--loose">
            <div className="skel skel--block" style={{ aspectRatio: "16 / 9" }} />
            {[100, 96, 92, 98, 60, 100, 94, 72].map((w, i) => (
              <Bar key={i} w={`${w}%`} h={14} />
            ))}
          </div>
        </div>
      </div>
    </Shell>
  );
}

export function HeroSkeleton() {
  return (
    <Shell label="Summoning hero">
      <div className="hero-page">
        <div className="hero-page__nav">
          <Bar w={90} h={12} />
          <Bar w={260} h={36} />
        </div>
        <div className="hero-hero">
          <div className="hero-hero__text skel-lines skel-lines--loose">
            <Bar w={130} h={14} />
            <Bar w="70%" h={56} />
            <Bar w="50%" h={12} />
            <Bar w="90%" />
            <Bar w="80%" />
          </div>
          <div className="hero-hero__render skel-glow" />
        </div>
        <section className="hero-section">
          <div className="skel-tiles">
            {Array.from({ length: 4 }, (_, i) => (
              <span key={i} className="skel skel--tile" />
            ))}
          </div>
        </section>
        <section className="hero-section">
          <div className="panel skel skel--block" style={{ height: 220 }} />
        </section>
      </div>
    </Shell>
  );
}

export function LiveSkeleton() {
  return (
    <Shell label="Finding live events">
      <div className="live">
        <div className="skel skel--block" style={{ height: 72 }} />
        <div>
          <Bar w={160} h={14} className="skel--gap" />
          <div className="match-list">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="panel match-row">
                <div className="match-row__info">
                  <Bar w="70%" h={11} />
                  <Bar w={50} h={11} />
                </div>
                <div className="match-row__center">
                  <div className="match-row__teams">
                    <Bar w="80%" h={14} className="skel--end" />
                    <Bar w={70} h={24} />
                    <Bar w="70%" h={14} />
                  </div>
                </div>
                <div className="match-row__meta">
                  <Bar w={50} h={14} />
                  <Bar w={120} h={11} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Shell>
  );
}
