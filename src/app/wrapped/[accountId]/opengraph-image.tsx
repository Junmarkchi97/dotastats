import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { heroImage } from "@/lib/dota";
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
          width={760}
          height={428}
          style={{ position: "absolute", right: 0, top: 0, width: 760, height: 630, objectFit: "cover", opacity: 0.5 }}
        />
      )}
      {/* Fade the hero art into the dark left side */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          background:
            "linear-gradient(90deg, #120f1a 0%, rgba(18,15,26,0.97) 42%, rgba(18,15,26,0.55) 70%, rgba(18,15,26,0.25) 100%)",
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
      <div style={{ position: "relative", display: "flex", flexDirection: "column", width: "100%", padding: "46px 56px" }}>
        {children}
      </div>
    </div>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", fontFamily: "Tenor", fontSize: 22, letterSpacing: 6, color: GOLD, textTransform: "uppercase" }}>
      {children}
    </div>
  );
}

function Avatar({ src, name, size: s }: { src: string | null; name: string; size: number }) {
  return src ? (
    <img src={src} alt="" width={s} height={s} style={{ width: s, height: s, border: `2px solid ${BRONZE}` }} />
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
        border: `2px solid ${BRONZE}`,
      }}
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: 158,
        padding: "12px 0 10px",
        background: "rgba(10,10,16,0.7)",
        border: "1px solid rgba(160,124,82,0.55)",
      }}
    >
      <div style={{ display: "flex", fontFamily: "Cinzel", fontSize: 44, color: CREAM, lineHeight: 1.1 }}>{value}</div>
      <div style={{ display: "flex", fontFamily: "Tenor", fontSize: 15, letterSpacing: 3, color: MUTED, textTransform: "uppercase" }}>
        {label}
      </div>
    </div>
  );
}

function Poster({ d }: { d: PosterData }) {
  const top = d.topHeroes[0];
  return (
    <Frame bg={top ? heroImage(top.short) : undefined}>
      <Kicker>{`${d.label} Wrapped · Dota 2`}</Kicker>

      <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: 22 }}>
        <Avatar src={d.avatar} name={d.name} size={104} />
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 560 }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Cinzel",
              fontSize: d.name.length > 16 ? 44 : 58,
              lineHeight: 1.05,
              color: CREAM,
            }}
          >
            {d.name.length > 26 ? d.name.slice(0, 25) + "…" : d.name}
          </div>
          <div style={{ display: "flex", gap: 14, marginTop: 6, fontSize: 26 }}>
            {d.persona && <span style={{ color: GOLD }}>{d.persona}</span>}
            <span style={{ color: MUTED }}>{d.rank}</span>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 14, marginTop: 34 }}>
        <Stat label="Matches" value={d.games.toLocaleString("en-US")} />
        <Stat label="Win rate" value={`${Math.round(d.winRate * 100)}%`} />
        <Stat label="Hours" value={d.hours.toLocaleString("en-US")} />
        <Stat label="KDA" value={d.kda} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
        <div style={{ display: "flex", fontFamily: "Tenor", fontSize: 16, letterSpacing: 4, color: MUTED, textTransform: "uppercase" }}>
          Top heroes
        </div>
        <div style={{ display: "flex", gap: 18, marginTop: 10 }}>
          {d.topHeroes.map((h, i) => (
            <div key={h.short} style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <img
                src={heroImage(h.short)}
                alt=""
                width={112}
                height={63}
                style={{ width: 112, height: 63, border: i === 0 ? `2px solid ${GOLD}` : "1px solid #000" }}
              />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", fontSize: 21, color: CREAM }}>{h.name}</div>
                <div style={{ display: "flex", fontSize: 17, color: MUTED }}>
                  {`${h.games} games · ${Math.round(h.winRate * 100)}%`}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          right: 56,
          bottom: 42,
          display: "flex",
          fontFamily: "Tenor",
          fontSize: 20,
          letterSpacing: 6,
          color: GOLD,
        }}
      >
        DOTAINFO
      </div>
    </Frame>
  );
}

function Fallback({ d }: { d: PosterData | null }) {
  return (
    <Frame>
      <Kicker>Dota 2 Wrapped</Kicker>
      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center", gap: 18 }}>
        {d && <Avatar src={d.avatar} name={d.name} size={110} />}
        <div style={{ display: "flex", fontFamily: "Cinzel", fontSize: 64, color: CREAM }}>
          {d ? d.name : "Your year in Dota"}
        </div>
        <div style={{ display: "flex", fontSize: 30, color: MUTED }}>
          {d ? "No public matches yet this year." : "Top heroes, best games and your playstyle."}
        </div>
      </div>
      <div style={{ display: "flex", fontFamily: "Tenor", fontSize: 20, letterSpacing: 6, color: GOLD }}>DOTAINFO</div>
    </Frame>
  );
}
