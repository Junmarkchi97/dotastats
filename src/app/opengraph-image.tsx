import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "DOTAINFO: Dota 2 news, patch notes, live tournaments, heroes and Wrapped";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fontDir = join(process.cwd(), "src/assets/fonts");

const GOLD = "#f2c56a";
const CREAM = "#f6ecd4";
const MUTED = "#b3ada2";

const SECTIONS = ["News & patch notes", "Live tournaments", "Heroes", "Player search", "Wrapped"];

/** Default share image for every page without its own (player Wrapped pages have a stat poster). */
export default async function Image() {
  const [cinzel, tenor, source] = await Promise.all([
    readFile(join(fontDir, "Cinzel-700.ttf")),
    readFile(join(fontDir, "TenorSans-400.ttf")),
    readFile(join(fontDir, "SourceSans3-600.ttf")),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(160deg, #2b2140 0%, #120f1a 55%, #08070b 100%)",
          color: CREAM,
          fontFamily: "Source",
        }}
      >
        <div style={{ display: "flex", fontFamily: "Tenor", fontSize: 26, letterSpacing: 8, color: GOLD }}>
          DOTA 2 FAN SITE
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontFamily: "Cinzel", fontSize: 132, letterSpacing: 10, color: GOLD }}>
            DOTAINFO
          </div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 36, color: CREAM }}>
            News, patch notes, live tournaments, heroes and your year in Dota
          </div>
        </div>
        {/* All five tags must fit the 1056px content width at natural size: chips that shrink let their
            text spill over the border. No letterSpacing: the renderer leaves it out of the box width. */}
        <div style={{ display: "flex", gap: 12 }}>
          {SECTIONS.map((s) => (
            <div
              key={s}
              style={{
                display: "flex",
                alignItems: "center",
                flexShrink: 0,
                height: 48,
                padding: "0 18px",
                border: "1px solid rgba(242,197,106,0.45)",
                borderRadius: 6,
                fontFamily: "Tenor",
                fontSize: 22,
                lineHeight: 1,
                color: MUTED,
              }}
            >
              {s}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Cinzel", data: cinzel, weight: 700, style: "normal" },
        { name: "Tenor", data: tenor, weight: 400, style: "normal" },
        { name: "Source", data: source, weight: 600, style: "normal" },
      ],
    },
  );
}
