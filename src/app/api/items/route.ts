import { NextResponse } from "next/server";
import { getAllItemTips } from "@/lib/tips";

/** Every item's popover data by internal name, preloaded by <ItemTipsRoot> so hovers open at once. */
export async function GET() {
  const tips = await getAllItemTips();
  if (!tips) {
    return NextResponse.json({ error: "OpenDota didn't respond." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(tips, {
    headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
