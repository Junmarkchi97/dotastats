import { NextResponse, type NextRequest } from "next/server";

const STEAM64_BASE = BigInt("76561197960265728");

/** Resolve a steamcommunity.com/id/<vanity> link. Needs STEAM_API_KEY in the environment. */
export async function GET(req: NextRequest) {
  const vanity = req.nextUrl.searchParams.get("vanity")?.trim();
  if (!vanity || !/^[\w-]{2,64}$/.test(vanity)) {
    return NextResponse.json({ error: "That doesn't look like a Steam custom URL." }, { status: 400 });
  }

  const key = process.env.STEAM_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "Custom Steam URLs aren't supported here yet. Paste your numeric Friend ID instead." },
      { status: 501 },
    );
  }

  const res = await fetch(
    `https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(key)}&vanityurl=${encodeURIComponent(vanity)}`,
  );
  const data = (await res.json().catch(() => null)) as { response?: { success: number; steamid?: string } } | null;
  const steamid = data?.response?.success === 1 ? data.response.steamid : undefined;
  if (!steamid) {
    return NextResponse.json({ error: `No Steam profile found for "${vanity}".` }, { status: 404 });
  }
  return NextResponse.json({ accountId: Number(BigInt(steamid) - STEAM64_BASE) });
}
