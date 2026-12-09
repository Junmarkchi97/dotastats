"use client";

import { useState, useSyncExternalStore } from "react";
import type { MatchVod } from "@/lib/live";
import type { YouTubeVod } from "@/lib/youtube";

/** Twitch embeds must name the page's own hostname as their `parent`. */
function useHostname() {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.hostname,
    () => null,
  );
}

function twitchTime(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h${m}m${s % 60}s`;
}

type Source =
  | { kind: "twitch"; vod: MatchVod }
  | { kind: "youtube"; vod: YouTubeVod };

/**
 * The match's broadcast: a YouTube upload of the game, or a Twitch VOD cued to it,
 * else a link out to search for it. The player loads only on click so the page stays light.
 */
export function MatchVideo({
  vod,
  youtube,
  search,
  live = false,
}: {
  vod: MatchVod | null;
  youtube: YouTubeVod | null;
  search: string;
  /** A broadcast on air now rather than a recording of a finished game */
  live?: boolean;
}) {
  const host = useHostname();
  const sources: Source[] = [
    ...(youtube ? [{ kind: "youtube" as const, vod: youtube }] : []),
    ...(vod ? [{ kind: "twitch" as const, vod }] : []),
  ];
  const [picked, setPicked] = useState(0);
  // A live broadcast starts right away: the visitor clicked a live game to get here.
  const [play, setPlay] = useState(live);
  const source = sources[picked] ?? null;
  const youtubeSearch = `https://www.youtube.com/results?search_query=${encodeURIComponent(search)}`;

  return (
    <section className="panel match-video" id={live ? "stream" : undefined}>
      <div className="match-video__head">
        <h2 className="caps">{live ? "Watch live" : "Watch the game"}</h2>
        <div className="match-video__links">
          {sources.length > 1 &&
            sources.map((s, i) => (
              <button
                key={s.kind}
                className={`match-video__tab${i === picked ? " is-active" : ""}`}
                onClick={() => {
                  setPicked(i);
                  setPlay(false);
                }}
              >
                {s.kind === "youtube" ? "YouTube" : "Twitch"}
              </button>
            ))}
          <a href={youtubeSearch} target="_blank" rel="noreferrer" className="match-video__alt">
            Search YouTube ↗
          </a>
        </div>
      </div>

      {source ? (
        <>
          <div className="match-video__player">
            {play && (source.kind === "youtube" || host) ? (
              source.kind === "youtube" ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${source.vod.videoId}?autoplay=1&rel=0${source.vod.start ? `&start=${source.vod.start}` : ""}`}
                  title={source.vod.title}
                  allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : (
                <iframe
                  src={`https://player.twitch.tv/?video=v${source.vod.videoId}&time=${twitchTime(source.vod.offset)}&parent=${host}&autoplay=true`}
                  title={`${source.vod.channel} broadcast on Twitch`}
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                />
              )
            ) : (
              <button
                className="match-video__start"
                onClick={() => setPlay(true)}
                style={
                  source.kind === "youtube"
                    ? {
                        backgroundImage: `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), url(https://i.ytimg.com/vi/${source.vod.videoId}/hqdefault.jpg)`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }
                    : undefined
                }
              >
                <span className="match-video__play" aria-hidden>
                  ▶
                </span>
                <span className="match-video__label">
                  {live ? "Play the live broadcast" : `Play ${source.kind === "youtube" ? "video" : "broadcast"} of this game`}
                </span>
              </button>
            )}
          </div>
          <p className="match-video__meta">
            <b>{source.vod.channel}</b> · {source.vod.title} ·{" "}
            {source.kind === "youtube" ? (
              <a
                href={`https://www.youtube.com/watch?v=${source.vod.videoId}${source.vod.start ? `&t=${source.vod.start}s` : ""}`}
                target="_blank"
                rel="noreferrer"
              >
                Open on YouTube ↗
              </a>
            ) : (
              <a
                href={`https://www.twitch.tv/videos/${source.vod.videoId}?t=${twitchTime(source.vod.offset)}`}
                target="_blank"
                rel="noreferrer"
              >
                Open on Twitch ↗
              </a>
            )}
          </p>
        </>
      ) : (
        <p className="match-video__none">
          {live
            ? "No live broadcast of this game was found on YouTube. Try the search link, or follow the game on the live view below."
            : "No video of this game was found yet. Tournament uploads often appear a few hours after the game."}
        </p>
      )}
    </section>
  );
}
