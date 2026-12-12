import type { NextRequest } from "next/server";
import { pickMixed, pickMovies } from "@/lib/catalog";
import { ERAS, MOODS } from "@/lib/genres";

const ids = (v: string | null) =>
  (v ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const media = q.get("media");
  // Several eras arrive comma-separated; unknown ids are ignored.
  const eras = (q.get("eras") ?? q.get("era") ?? "").split(",").filter((id) => ERAS.some((e) => e.id === id));
  const minRating = Number(q.get("minRating") ?? 0);
  const maxRuntime = Number(q.get("maxRuntime") ?? 0);
  const count = Number(q.get("count") ?? 5);
  const filters = {
    genres: ids(q.get("genres")),
    eras,
    actors: ids(q.get("actors")).slice(0, 5),
    mood: MOODS.some((m) => m.id === q.get("mood")) ? q.get("mood") : null,
    minRating: Number.isFinite(minRating) ? Math.min(Math.max(minRating, 0), 9.5) : 0,
    maxRuntime: maxRuntime > 0 ? maxRuntime : null,
  };
  // Movie and series ids overlap on TMDB, so id lists come in pairs. exclude = recently
  // shown (skipped while other matches remain); skip = watched or saved (never suggested).
  const exclude = { movie: ids(q.get("exclude")).slice(-500), tv: ids(q.get("excludeTv")).slice(-500) };
  const skip = { movie: ids(q.get("skip")).slice(-500), tv: ids(q.get("skipTv")).slice(-500) };
  const n = Number.isInteger(count) ? Math.min(Math.max(count, 1), 8) : 5;
  const result =
    media === "all"
      ? await pickMixed(filters, exclude, skip, n)
      : media === "tv"
        ? await pickMovies({ ...filters, media: "tv", exclude: exclude.tv, skip: skip.tv }, n)
        : await pickMovies({ ...filters, media: "movie", exclude: exclude.movie, skip: skip.movie }, n);
  return Response.json(result);
}
