import Image from "next/image";
import { rankName } from "@/lib/dota";

const RANK_CDN = "https://www.opendota.com/assets/images/dota2/rank_icons";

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
  const medal = rankTier ? Math.floor(rankTier / 10) : 0;
  const stars = rankTier ? rankTier % 10 : 0;
  const immortal = medal === 8;

  let base = `rank_icon_${medal}.png`;
  if (immortal && leaderboardRank) {
    if (leaderboardRank <= 10) base = "rank_icon_8c.png";
    else if (leaderboardRank <= 100) base = "rank_icon_8b.png";
  }

  const label = rankName(rankTier ?? null, leaderboardRank);
  const layer = { position: "absolute", inset: 0, width: "100%", height: "100%" } as const;
  // Serve the original 256px art untouched: resizing/AVIF re-encoding softens the fine detail.
  const art = { width: 256, height: 256, unoptimized: true, style: layer };

  return (
    <span
      className="rank-medal"
      style={{ width: size, height: size }}
      title={label}
      role="img"
      aria-label={label}
    >
      <Image src={`${RANK_CDN}/${base}`} alt="" {...art} />
      {!immortal && stars > 0 && (
        <Image src={`${RANK_CDN}/rank_star_${Math.min(stars, 5)}.png`} alt="" {...art} />
      )}
      {immortal && leaderboardRank ? (
        <span className="rank-medal__num" style={{ fontSize: Math.max(10, size * 0.13) }}>
          {leaderboardRank}
        </span>
      ) : null}
    </span>
  );
}
