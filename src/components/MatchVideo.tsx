"use client";

import { useState, useSyncExternalStore } from "react";
import type { MatchVod } from "@/lib/live";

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

/**
 * The match's broadcast: a Twitch VOD cued to the game when one was found, else a
 * link out to search for it. The player loads only on click so the page stays light.
 */
export function MatchVideo({ vod, search }: { vod: MatchVod | null; search: string }) {
  const host = useHostname();
  const [play, setPlay] = useState(false);
  const youtube = `https://www.youtube.com/results?search_query=${encodeURIComponent(search)}`;

  return (
    <section className="panel match-video">
      <div className="match-video__head">
        <h2 className="caps">Watch the game</h2>
        <a href={youtube} target="_blank" rel="noreferrer" className="match-video__alt">
          Search YouTube ↗
        </a>
      </div>
      {vod ? (
        <>
          <div className="match-video__player">
            {play && host ? (
              <iframe
                src={`https://player.twitch.tv/?video=v${vod.videoId}&time=${twitchTime(vod.offset)}&parent=${host}&autoplay=true`}
                title={`${vod.channel} broadcast on Twitch`}
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <button className="match-video__start" onClick={() => setPlay(true)}>
                <span aria-hidden>▶</span> Play broadcast from this game
              </button>
            )}
          </div>
          <p className="match-video__meta">
            <b>{vod.channel}</b> · {vod.title} ·{" "}
            <a
              href={`https://www.twitch.tv/videos/${vod.videoId}?t=${twitchTime(vod.offset)}`}
              target="_blank"
              rel="noreferrer"
            >
              Open on Twitch ↗
            </a>
          </p>
        </>
      ) : (
        <p className="match-video__none">
          No Twitch broadcast of this game was found. Tournament VODs are often on YouTube.
        </p>
      )}
    </section>
  );
}
