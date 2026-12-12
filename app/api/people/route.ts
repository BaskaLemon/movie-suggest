import type { NextRequest } from "next/server";
import { searchPeople } from "@/lib/catalog";

// Actor suggestions for the picker's cast box.
export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 100);
  return Response.json({ people: await searchPeople(query) });
}
