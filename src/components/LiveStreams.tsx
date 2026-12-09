"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { LiveStream } from "@/lib/live";

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const languages = new Intl.DisplayNames(["en"], { type: "language" });

function languageName(code: string) {
  try {
    return code === "other" ? "Other" : (languages.of(code) ?? code);
  } catch {
    return code;
  }
}

/** Twitch embeds must name the page's own hostname as their `parent`. */
function useHostname() {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.hostname,
    () => null,
  );
}

/** Re-runs the server components every minute so viewer counts and scores stay current. */
export function AutoRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}

export function LiveStreams({ streams }: { streams: LiveStream[] }) {
  const host = useHostname();
  const [picked, setPicked] = useState<string | null>(null);
  const [lang, setLang] = useState("all");

  // "Watch live" on a league game links to #watch-<login>: play that channel up top.
  useEffect(() => {
    const pick = () => {
      const m = /^#watch-(.+)$/.exec(window.location.hash);
      if (!m) return;
      setPicked(decodeURIComponent(m[1]));
      setLang("all");
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, []);

  const langs = [...new Set(streams.map((s) => s.language))];
  const shown = lang === "all" ? streams : streams.filter((s) => s.language === lang);
  // Keep the chosen channel on screen across refreshes; fall back to the most watched.
  const featured = streams.find((s) => s.login === picked) ?? shown[0] ?? null;

  if (streams.length === 0) {
    return (
      <div className="panel empty-state">
        <h2>No events on air</h2>
        <p>No tournament broadcasts are live on Twitch right now. Check back later.</p>
      </div>
    );
  }

  return (
    <>
      {featured && (
        <section className="live-stage">
          <div className="live-stage__player panel">
            {host ? (
              <iframe
                key={featured.login}
                src={`https://player.twitch.tv/?channel=${encodeURIComponent(featured.login)}&parent=${host}&muted=true`}
                title={`${featured.channel} on Twitch`}
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="live-stage__ph" />
            )}
          </div>
          <div className="live-stage__info">
            <div className="live-badge">
              <span className="pstats__dot" aria-hidden /> Live
            </div>
            <h2>{featured.title}</h2>
            <div className="live-stage__meta">
              <b>{featured.channel}</b>
              <span>{compact.format(featured.viewers)} viewers</span>
              <span>{languageName(featured.language)}</span>
            </div>
            {featured.match && (
              <div className="live-stage__match">
                <span className="caps">{featured.match.leagueName}</span>
                <span>
                  {featured.match.radiant.name} <b className="green">{featured.match.radiant.score}</b> –{" "}
                  <b className="red">{featured.match.dire.score}</b> {featured.match.dire.name}
                </span>
              </div>
            )}
            <a
              className="live-stage__out"
              href={`https://www.twitch.tv/${featured.login}`}
              target="_blank"
              rel="noreferrer"
            >
              Open on Twitch with chat ↗
            </a>
          </div>
        </section>
      )}

      <section>
        <div className="live__bar">
          <h2 className="live__heading caps">
            Event streams <span className="count">({shown.length})</span>
          </h2>
          {langs.length > 1 && (
            <div className="tabs">
              <button className={lang === "all" ? "is-active" : ""} onClick={() => setLang("all")}>
                All
              </button>
              {langs.map((l) => (
                <button key={l} className={lang === l ? "is-active" : ""} onClick={() => setLang(l)}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="stream-grid">
          {shown.map((s) => (
            <button
              key={s.login}
              className={`panel stream-card${s.login === featured?.login ? " is-playing" : ""}`}
              onClick={() => {
                setPicked(s.login);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <div className="stream-card__img">
                <img src={s.thumbnail} alt="" loading="lazy" />
                <span className="stream-card__live">Live</span>
                <span className="stream-card__viewers">{compact.format(s.viewers)} viewers</span>
                {s.login === featured?.login && <span className="stream-card__now caps">Now playing</span>}
              </div>
              <div className="stream-card__body">
                <div className="stream-card__channel">
                  {s.channel}
                  <span>{languageName(s.language)}</span>
                </div>
                <div className="stream-card__title">{s.title}</div>
                {s.match && (
                  <div className="stream-card__match">
                    {s.match.radiant.name} {s.match.radiant.score}–{s.match.dire.score} {s.match.dire.name}
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
