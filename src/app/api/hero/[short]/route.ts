import { NextResponse } from "next/server";
import { getHeroCard, isHeroShort } from "@/lib/heroCard";

/** Popover data for one hero: /api/hero/<short>, e.g. /api/hero/antimage */
export async function GET(_req: Request, ctx: RouteContext<"/api/hero/[short]">) {
  const { short } = await ctx.params;
  if (!isHeroShort(short)) return NextResponse.json({ error: "Bad hero name." }, { status: 400 });

  const res = await getHeroCard(short);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.status === 404 ? "Unknown hero." : "OpenDota didn't respond." },
      { status: res.status, headers: { "Cache-Control": res.status === 404 ? "public, s-maxage=3600" : "no-store" } },
    );
  }
  return NextResponse.json(res.card, {
    headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
