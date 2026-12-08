"use client";

import Link from "next/link";
import { useRecents } from "@/lib/recents";
import { RankMedal } from "../RankMedal";
import { Avatar } from "../Sidebar";

/** Players opened on this device (profile or Wrapped), for one-click return. */
export function WrappedRecents({ title = "Jump back in" }: { title?: string }) {
  const recents = useRecents();
  if (!recents.length) return null;

  return (
    <section className="wl-recents" aria-labelledby="wl-recents-title">
      <h2 id="wl-recents-title" className="wl-heading">
        {title}
      </h2>
      <div className="wl-recents__list">
        {recents.slice(0, 6).map((r) => (
          <Link key={r.accountId} href={`/players/${r.accountId}`} className="wl-recent">
            <Avatar src={r.avatar} name={r.name} size="sm" />
            <span className="wl-recent__body">
              <b>{r.name}</b>
              <small>{r.topHeroName ? `Mostly ${r.topHeroName}` : "View profile"}</small>
            </span>
            {r.rankTier ? <RankMedal rankTier={r.rankTier} leaderboardRank={r.leaderboardRank} size={40} /> : null}
          </Link>
        ))}
      </div>
    </section>
  );
}
