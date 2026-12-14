import type { NextRequest } from "next/server";
import { getLogo } from "@/lib/catalog";

// Title logo for one film, for the picker's featured pick (looked up as it's shown).
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const id = Number(q.get("id"));
  if (!Number.isInteger(id) || id <= 0) return Response.json({ logo: null }, { status: 400 });
  const logo = await getLogo(q.get("media") === "tv" ? "tv" : "movie", id);
  return Response.json({ logo }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
