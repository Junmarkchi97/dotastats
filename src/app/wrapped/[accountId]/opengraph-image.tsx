import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { heroImage, rankMedalArt } from "@/lib/dota";
import { getPosterData, type PosterData } from "@/lib/poster";
import { isValidAccountId } from "@/lib/steamid";

export const alt = "Dota 2 Wrapped stat poster";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fontDir = join(process.cwd(), "src/assets/fonts");
const fontsPromise = Promise.all([
  readFile(join(fontDir, "Cinzel-700.ttf")),
  readFile(join(fontDir, "TenorSans-400.ttf")),
  readFile(join(fontDir, "SourceSans3-600.ttf")),
]);

const GOLD = "#f2c56a";
const CREAM = "#f6ecd4";
const MUTED = "#a9a49a";
const BRONZE = "#8a6a45";
const GREEN = "#7bd88f";
const RED = "#ef7a6a";
const BG = "#120f1a";

const LEFT_W = 700;

export default async function Image({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  const id = isValidAccountId(accountId);
  const data = id ? await getPosterData(id).catch(() => null) : null;
  const [cinzel, tenor, source] = await fontsPromise;

  return new ImageResponse(data && data.games > 0 ? <Poster d={data} /> : <Fallback d={data} />, {
    ...size,
    fonts: [
      { name: "Cinzel", data: cinzel, weight: 700, style: "normal" },
      { name: "Tenor", data: tenor, weight: 400, style: "normal" },
      { name: "Source", data: source, weight: 600, style: "normal" },
    ],
  });
}

function Frame({ bg, children }: { bg?: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: "linear-gradient(160deg, #2b2140 0%, #120f1a 55%, #08070b 100%)",
        fontFamily: "Source",
        color: CREAM,
      }}
    >
      {bg && (
        <img
          src={bg}
          alt=""
          width={820}
          height={630}
          style={{ position: "absolute", right: 0, top: 0, width: 820, height: 630, objectFit: "cover", opacity: 0.55 }}
        />
      )}
      {/* Fade the hero art into the dark left side, and darken the bottom edge */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          background: `linear-gradient(90deg, ${BG} 0%, rgba(18,15,26,0.96) 40%, rgba(18,15,26,0.55) 68%, rgba(18,15,26,0.35) 100%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          background: "linear-gradient(180deg, rgba(8,7,11,0) 55%, rgba(8,7,11,0.75) 100%)",
        }}
      />
      {/* Bronze double border */}
      <div
        style={{
          position: "absolute",
          top: 14,
          left: 14,
          right: 14,
          bottom: 14,
          display: "flex",
          border: `3px solid ${BRONZE}`,
          boxShadow: "inset 0 0 0 2px rgba(255,210,150,0.18)",
        }}
      />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", width: "100%", padding: "40px 56px 40px" }}>
        {children}
      </div>
    </div>
  );
}

function Header({ label }: { label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
      <div style={{ display: "flex", fontFamily: "Tenor", fontSize: 21, letterSpacing: 6, color: GOLD, textTransform: "uppercase" }}>
        {label}
      </div>
      <div style={{ display: "flex", flex: 1, height: 1, background: `linear-gradient(90deg, ${BRONZE}, rgba(138,106,69,0))` }} />
      <div style={{ display: "flex", fontFamily: "Cinzel", fontSize: 20, letterSpacing: 6, color: GOLD }}>DOTAINFO</div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", fontFamily: "Tenor", fontSize: 15, letterSpacing: 4, color: MUTED, textTransform: "uppercase" }}>
      {children}
    </div>
  );
}

function Avatar({ src, name, size: s }: { src: string | null; name: string; size: number }) {
  return src ? (
    <img
      src={src}
      alt=""
      width={s}
      height={s}
      style={{ width: s, height: s, border: `2px solid ${GOLD}`, boxShadow: "0 0 0 4px rgba(0,0,0,0.6)" }}
    />
  ) : (
    <div
      style={{
        width: s,
        height: s,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "Cinzel",
        fontSize: s / 2,
        background: "#1a1622",
        border: `2px solid ${GOLD}`,
      }}
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

/** The player's rank medal, with star pips and the Immortal leaderboard number, over a gold glow. */
function Medal({ d, size: s }: { d: PosterData; size: number }) {
  const art = rankMedalArt(d.rankTier, d.leaderboardRank);
  const layer = { position: "absolute", top: 0, left: 0, width: s, height: s } as const;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ position: "relative", display: "flex", width: s, height: s }}>
        <div
          style={{
            position: "absolute",
            top: -s * 0.25,
            left: -s * 0.25,
            width: s * 1.5,
            height: s * 1.5,
            display: "flex",
            background: "radial-gradient(circle, rgba(242,197,106,0.35) 0%, rgba(242,197,106,0.08) 42%, rgba(18,15,26,0) 68%)",
          }}
        />
        <img src={art.medal} alt="" width={s} height={s} style={layer} />
        {art.stars && <img src={art.stars} alt="" width={s} height={s} style={layer} />}
        {art.number ? (
          <div
            style={{
              position: "absolute",
              left: 0,
              width: s,
              top: s * 0.73,
              height: s * 0.15,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: Math.round(s * 0.13),
              color: "#f3e7c8",
              textShadow: "0 1px 2px #000, 0 0 4px #000",
            }}
          >
            {String(art.number)}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", marginTop: 4, fontFamily: "Tenor", fontSize: 14, letterSpacing: 5, color: MUTED, textTransform: "uppercase" }}>
        Rank
      </div>
      <div style={{ display: "flex", fontFamily: "Cinzel", fontSize: d.rank.length > 12 ? 30 : 36, color: CREAM, lineHeight: 1.15 }}>
        {d.rank}
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: React.ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: 166,
        padding: "12px 0 10px",
        background: "linear-gradient(180deg, rgba(43,33,64,0.75), rgba(10,10,16,0.8))",
        border: "1px solid rgba(160,124,82,0.6)",
        borderTop: `2px solid ${GOLD}`,
      }}
    >
      <div style={{ display: "flex", fontFamily: "Cinzel", fontSize: 42, color: CREAM, lineHeight: 1.1 }}>{value}</div>
      <div style={{ display: "flex", fontFamily: "Tenor", fontSize: 14, letterSpacing: 3, color: MUTED, textTransform: "uppercase" }}>
        {label}
      </div>
      {sub && <div style={{ display: "flex", gap: 6, marginTop: 2, fontSize: 15 }}>{sub}</div>}
    </div>
  );
}

function Poster({ d }: { d: PosterData }) {
  const top = d.topHeroes[0];
  const name = d.name.length > 24 ? d.name.slice(0, 23) + "…" : d.name;
  return (
    <Frame bg={top ? heroImage(top.short) : undefined}>
      <Header label={`${d.label} Wrapped · Dota 2`} />

      <div style={{ display: "flex", flex: 1, marginTop: 22 }}>
        {/* Left: identity, stats, heroes */}
        <div style={{ display: "flex", flexDirection: "column", width: LEFT_W, justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <Avatar src={d.avatar} name={d.name} size={100} />
            <div style={{ display: "flex", flexDirection: "column", width: LEFT_W - 124 }}>
              <div
                style={{
                  display: "flex",
                  fontFamily: "Cinzel",
                  fontSize: name.length > 16 ? 44 : 60,
                  lineHeight: 1.05,
                  color: CREAM,
                }}
              >
                {name}
              </div>
              {d.persona && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                  <div style={{ display: "flex", width: 8, height: 8, background: GOLD, transform: "rotate(45deg)" }} />
                  <div style={{ display: "flex", fontFamily: "Cinzel", fontSize: 26, color: GOLD }}>{d.persona}</div>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            <Stat label="Matches" value={d.games.toLocaleString("en-US")} />
            <Stat
              label="Win rate"
              value={`${Math.round(d.winRate * 100)}%`}
              sub={
                <>
                  <span style={{ color: GREEN, marginRight: 8 }}>{`${d.wins}W`}</span>
                  <span style={{ color: RED }}>{`${d.games - d.wins}L`}</span>
                </>
              }
            />
            <Stat label="Hours" value={d.hours.toLocaleString("en-US")} />
            <Stat label="KDA" value={d.kda} />
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <SectionLabel>Top heroes</SectionLabel>
            <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
              {d.topHeroes.map((h, i) => (
                <div
                  key={h.short}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    width: 225,
                    padding: 6,
                    background: "rgba(10,10,16,0.7)",
                    border: i === 0 ? `1px solid ${GOLD}` : "1px solid rgba(160,124,82,0.4)",
                  }}
                >
                  <img src={heroImage(h.short)} alt="" width={96} height={54} style={{ width: 96, height: 54 }} />
                  <div style={{ display: "flex", flexDirection: "column", width: 105 }}>
                    <div
                      style={{
                        display: "flex",
                        fontSize: h.name.length > 11 ? 16 : 19,
                        color: CREAM,
                        lineHeight: 1.15,
                      }}
                    >
                      {h.name}
                    </div>
                    <div style={{ display: "flex", fontSize: 15, color: MUTED }}>
                      {`${h.games} games · ${Math.round(h.winRate * 100)}%`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: rank medal */}
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Medal d={d} size={248} />
        </div>
      </div>
    </Frame>
  );
}

function Fallback({ d }: { d: PosterData | null }) {
  return (
    <Frame>
      <Header label="Dota 2 Wrapped" />
      <div style={{ display: "flex", flex: 1, alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", width: LEFT_W, gap: 18 }}>
          {d && <Avatar src={d.avatar} name={d.name} size={110} />}
          <div style={{ display: "flex", fontFamily: "Cinzel", fontSize: 64, color: CREAM }}>
            {d ? d.name : "Your year in Dota"}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: MUTED }}>
            {d ? "No public matches yet this year." : "Top heroes, best games and your playstyle."}
          </div>
        </div>
        {d && (
          <div style={{ display: "flex", flex: 1, justifyContent: "center" }}>
            <Medal d={d} size={220} />
          </div>
        )}
      </div>
    </Frame>
  );
}
