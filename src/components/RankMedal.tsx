import Image from "next/image";
import { rankMedalArt, rankName } from "@/lib/dota";

/**
 * In-game style rank medal: the medal art, its star pips, and for Immortal
 * the leaderboard number on the plaque (top 100 and top 10 get their own art).
 */
export function RankMedal({
  rankTier,
  leaderboardRank,
  size = 64,
}: {
  rankTier: number | null | undefined;
  leaderboardRank?: number | null;
  size?: number;
}) {
  const art = rankMedalArt(rankTier, leaderboardRank);
  const label = rankName(rankTier ?? null, leaderboardRank);
  const layer = { position: "absolute", inset: 0, width: "100%", height: "100%" } as const;
  // Serve the original 256px art untouched: resizing/AVIF re-encoding softens the fine detail.
  const img = { width: 256, height: 256, unoptimized: true, style: layer };

  return (
    <span
      className="rank-medal"
      style={{ width: size, height: size }}
      title={label}
      role="img"
      aria-label={label}
    >
      <Image src={art.medal} alt="" {...img} />
      {art.stars && <Image src={art.stars} alt="" {...img} />}
      {art.number ? (
        <span className="rank-medal__num" style={{ fontSize: Math.max(10, size * 0.13) }}>
          {art.number}
        </span>
      ) : null}
    </span>
  );
}
