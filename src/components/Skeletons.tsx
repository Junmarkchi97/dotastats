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

/** Placeholder pro-team cards, in the same grid as the real ones. */
export function TopTeamsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <Shell label="Loading top pro teams">
      <div className="pl-teams">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="pl-team">
            <div className="pl-team__head">
              <span className="pl-team__rank">{i + 1}</span>
              <span className="skel" style={{ width: 40, height: 40, flex: "none" }} />
              <div className="skel-lines" style={{ flex: 1 }}>
                <Bar w={`${45 + ((i * 19) % 35)}%`} h={16} />
                <Bar w="60%" h={10} />
              </div>
            </div>
            <div className="pl-roster">
              {Array.from({ length: 5 }, (_, j) => (
                <div key={j} className="pl-roster__skel">
                  <span className="skel" style={{ width: 36, height: 36, flex: "none" }} />
                  <Bar w={`${35 + (((i + 1) * (j + 3) * 11) % 40)}%`} h={12} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** Team details page: header, roster and a couple of list panels. */
export function TeamSkeleton() {
  return (
    <Shell label="Loading team">
      <div style={{ maxWidth: 1040, margin: "0 auto", display: "flex", flexDirection: "column", gap: 34 }}>
        <Bar w={140} h={12} />
        <div className="frame" style={{ display: "flex", alignItems: "center", gap: 22, padding: "40px 36px 30px" }}>
          <span className="skel" style={{ width: 96, height: 96, flex: "none" }} />
          <div className="skel-lines" style={{ flex: 1 }}>
            <Bar w="45%" h={34} />
            <Bar w="25%" h={12} />
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="pl-team" style={{ alignItems: "center", gap: 10, padding: "20px 12px 16px" }}>
              <span className="skel skel--avatar" style={{ width: 84, height: 84 }} />
              <Bar w="60%" h={14} />
              <Bar w="75%" h={10} />
            </div>
          ))}
        </div>
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 18 }}>
            {Array.from({ length: 6 }, (_, j) => (
              <Bar key={j} w={`${60 + ((i + j * 7) % 35)}%`} h={14} />
            ))}
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** Player profile: header frame, tab bar, stat tiles and two panels. */
export function PlayerProfileSkeleton() {
  return (
    <Shell label="Loading player">
      <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
        <Bar w={90} h={12} />
        <div className="frame" style={{ display: "flex", alignItems: "center", gap: 22, padding: "36px 32px 28px" }}>
          <span className="skel skel--avatar" style={{ width: 84, height: 84, flex: "none" }} />
          <div className="skel-lines" style={{ flex: 1 }}>
            <Bar w="35%" h={30} />
            <Bar w="22%" h={12} />
          </div>
          <span className="skel skel--avatar" style={{ width: 84, height: 84, flex: "none" }} />
        </div>
        <div style={{ display: "flex", gap: 18 }}>
          {Array.from({ length: 7 }, (_, i) => (
            <Bar key={i} w={80} h={14} />
          ))}
        </div>
        <TabBody />
      </div>
    </Shell>
  );
}

/** Match page: scoreline header, highlight cards and two team scoreboards. */
export function MatchSkeleton() {
  return (
    <Shell label="Loading match">
      <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
        <Bar w={90} h={12} />
        <div className="frame" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, padding: "40px 32px 28px" }}>
          <Bar w={260} h={30} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: 20 }}>
            <Bar w="22%" h={40} />
            <Bar w={200} h={56} />
            <Bar w="22%" h={40} />
          </div>
          <Bar w="70%" h={14} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10, height: 140 }}>
              <Bar w="50%" h={10} />
              <Bar w="40%" h={30} />
              <Bar w="70%" h={10} />
            </div>
          ))}
        </div>
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
            <Bar w={140} h={13} />
            {Array.from({ length: 5 }, (_, j) => (
              <div key={j} style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span className="skel" style={{ width: 64, height: 36, flex: "none" }} />
                <Bar w={`${30 + ((i * 7 + j * 11) % 25)}%`} h={14} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** Stat tiles and two panels: the rough shape of any profile tab. */
function TabBody() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
            <Bar w="50%" h={10} />
            <Bar w="70%" h={22} />
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 18 }}>
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 18 }}>
            {Array.from({ length: 8 }, (_, j) => (
              <Bar key={j} w={`${55 + ((i * 11 + j * 7) % 40)}%`} h={14} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Player profile tab content, shown while a newly clicked tab renders. */
export function PlayerTabSkeleton() {
  return (
    <div className="skel-wrap" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading section</span>
      <div aria-hidden>
        <TabBody />
      </div>
    </div>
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

/** Ranked leaderboard: heading and a run of rows (styles in leaderboard.css). */
export function LeaderboardSkeleton() {
  return (
    <Shell label="Loading leaderboard">
      <div className="page-head lb-head">
        <div>
          <h1>Leaderboard</h1>
          <p>The top ranked players in each region, from Valve&apos;s official leaderboard.</p>
        </div>
      </div>
      <div className="lb-bar">
        <Bar w={420} h={38} />
      </div>
      <div className="lb-list">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="lb-row">
            <Bar w={24} h={16} className="lb-row__rank" />
            <span className="skel" style={{ width: 40, height: 40 }} />
            <Bar w={`${30 + ((i * 17) % 35)}%`} h={14} />
            <Bar w={50} h={14} />
            <span />
          </div>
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
