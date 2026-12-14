import { FALLBACK_MOVIES, FALLBACK_SHOWS, type FallbackMovie, type FallbackShow } from "./fallback-data";
import { eraRanges, genreRule, inRanges, matchesGenres, toTvGenres } from "./genres";
import type { ListKind, MediaType, Movie, MovieDetail, Person, PickFilters } from "./types";

const dataset = (media: MediaType): (FallbackMovie | FallbackShow)[] => (media === "tv" ? FALLBACK_SHOWS : FALLBACK_MOVIES);

function toMovie(m: FallbackMovie, mediaType: MediaType): Movie {
  return {
    id: m.id,
    mediaType,
    title: m.title,
    overview: m.overview,
    year: m.year,
    rating: m.rating,
    voteCount: m.votes,
    genreIds: m.genres,
    poster: null,
    backdrop: null,
  };
}

// Stable pseudo-shuffle so "trending" differs from "popular" without changing per request.
function scramble(seed: number) {
  return (m: FallbackMovie) => ((m.id * 2654435761 + seed) >>> 0) % 1000;
}

// `genre` is a movie genre id; series lists translate it to the TV equivalents.
export function fallbackList(kind: ListKind, genre?: number, media: MediaType = "movie"): Movie[] {
  let list = [...dataset(media)];
  if (genre) {
    const wanted = media === "tv" ? toTvGenres([genre]) : [genre];
    list = list.filter((m) => m.genres.some((g) => wanted.includes(g)));
  }
  switch (kind) {
    case "trending": {
      const key = scramble(7);
      list.sort((a, b) => key(a) - key(b));
      break;
    }
    case "popular":
      list.sort((a, b) => b.votes - a.votes);
      break;
    case "recent":
      list.sort((a, b) => b.year - a.year);
      break;
    case "top":
      list.sort((a, b) => b.rating - a.rating);
      break;
  }
  return list.slice(0, 20).map((m) => toMovie(m, media));
}

export function fallbackSearch(query: string): Movie[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hit = (m: FallbackMovie) =>
    m.title.toLowerCase().includes(q) || m.cast.some(([name]) => name.toLowerCase().includes(q));
  return [
    ...FALLBACK_MOVIES.filter(hit).map((m) => toMovie(m, "movie")),
    ...FALLBACK_SHOWS.filter(hit).map((m) => toMovie(m, "tv")),
  ].slice(0, 20);
}

// The demo catalogue only has cast names, so people get a stable id derived from the name,
// kept at 1e9 and above so it can't collide with a real TMDB person id.
export function fallbackPersonId(name: string): number {
  let h = 5381;
  for (const ch of name.toLowerCase()) h = ((h * 33) ^ ch.codePointAt(0)!) >>> 0;
  return 1_000_000_000 + (h % 1_000_000_000);
}

function castIndex(): Map<number, { name: string; titles: string[] }> {
  const people = new Map<number, { name: string; titles: string[] }>();
  for (const m of [...FALLBACK_MOVIES, ...FALLBACK_SHOWS]) {
    for (const [name] of m.cast) {
      const id = fallbackPersonId(name);
      const entry = people.get(id) ?? { name, titles: [] };
      entry.titles.push(m.title);
      people.set(id, entry);
    }
  }
  return people;
}

export function fallbackPeople(query: string): Person[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return [...castIndex()]
    .map(([id, p]) => ({ id, ...p, at: p.name.toLowerCase().indexOf(q) }))
    .filter((p) => p.at >= 0)
    // Names that start with the query (or a word that does) before mid-word matches.
    .sort((a, b) => Number(b.at === 0) - Number(a.at === 0) || a.at - b.at || b.titles.length - a.titles.length)
    .slice(0, 8)
    .map(({ id, name, titles }) => ({ id, name, photo: null, knownFor: titles.slice(0, 2) }));
}

export function fallbackMatches(f: PickFilters): Movie[] {
  const ranges = eraRanges(f.eras);
  // Null when a picked genre has no TV equivalent: nothing can match.
  const rule = genreRule(f.genres, f.mood, f.media === "tv");
  if (!rule) return [];
  return dataset(f.media)
    .filter(
      (m) =>
        matchesGenres(m.genres, rule) &&
        inRanges(m.year, ranges) &&
        // Every picked actor must be in the cast.
        f.actors.every((id) => m.cast.some(([name]) => fallbackPersonId(name) === id)) &&
        m.rating >= f.minRating &&
        (f.media === "tv" || f.maxRuntime === null || m.runtime <= f.maxRuntime),
    )
    .map((m) => toMovie(m, f.media));
}

export function fallbackDetail(media: MediaType, id: number): MovieDetail | null {
  const items = dataset(media);
  const m = items.find((x) => x.id === id);
  if (!m) return null;
  const similar = items
    .filter((x) => x.id !== id)
    .map((x) => ({ x, score: x.genres.filter((g) => m.genres.includes(g)).length }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.x.rating - a.x.rating)
    .slice(0, 12)
    .map(({ x }) => toMovie(x, media));
  const show = "seasons" in m ? m : null;
  return {
    ...toMovie(m, media),
    runtime: m.runtime,
    tagline: m.tagline,
    releaseDate: null,
    cast: m.cast.map(([name, character], i) => ({ id: m.id * 100 + i, name, character, photo: null })),
    trailerKey: null,
    similar,
    seasons: show
      ? Array.from({ length: show.seasons }, (_, i) => ({ number: i + 1, name: `Season ${i + 1}`, episodes: null, year: null, poster: null }))
      : [],
    episodeCount: show?.episodes ?? null,
    watchProviders: {},
    logo: null,
  };
}
