import { NextResponse } from "next/server";
import { getItemTip, isItemName } from "@/lib/tips";

/** Popover data for one item by internal name: /api/item/<name>, e.g. /api/item/blink */
export async function GET(_req: Request, ctx: RouteContext<"/api/item/[name]">) {
  const { name } = await ctx.params;
  if (!isItemName(name)) return NextResponse.json({ error: "Bad item name." }, { status: 400 });

  const res = await getItemTip(name);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.status === 404 ? "Unknown item." : "OpenDota didn't respond." },
      { status: res.status, headers: { "Cache-Control": res.status === 404 ? "public, s-maxage=3600" : "no-store" } },
    );
  }
  return NextResponse.json(res.tip, {
    headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
