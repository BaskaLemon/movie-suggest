import { eraRanges, genreQueries, genreRule, inRanges, matchesGenres, toTvGenres, type GenreRule, type YearRange } from "./genres";
import { fallbackDetail, fallbackList, fallbackMatches, fallbackPeople, fallbackSearch } from "./fallback";
import type { CastMember, ListKind, MediaType, Movie, MovieDetail, Person, PickFilters, Provider, Season, TitleLogo, WatchProviders } from "./types";

// Server-only data access. Every call falls back to the bundled catalogue so the
// site still works without a key or when TMDB is down.

const API = process.env.TMDB_API_URL ?? "https://api.themoviedb.org/3";
const API_KEY = process.env.TMDB_API_KEY;
const ACCESS_TOKEN = process.env.TMDB_ACCESS_TOKEN;

export const hasTmdb = Boolean(API_KEY || ACCESS_TOKEN);

// Movies carry title/release_date; series carry name/first_air_date.
type TmdbTitle = {
  id: number;
  title?: string;
  name?: string;
  overview: string;
  release_date?: string;
  first_air_date?: string;
  vote_average: number;
  vote_count: number;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  poster_path: string | null;
  backdrop_path: string | null;
  adult?: boolean;
  media_type?: string;
};

type TmdbPage = { page: number; total_pages: number; total_results: number; results: TmdbTitle[] };

type TmdbCast = { id: number; name: string; character?: string; profile_path: string | null; roles?: { character: string }[] };

type TmdbDetail = TmdbTitle & {
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_episodes?: number;
  seasons?: { season_number: number; name: string; episode_count: number; air_date: string | null; poster_path: string | null }[];
  last_episode_to_air?: { runtime: number | null } | null;
  tagline: string;
  credits?: { cast: TmdbCast[] };
  aggregate_credits?: { cast: TmdbCast[] };
  videos?: { results: { key: string; site: string; type: string; official: boolean }[] };
  recommendations?: TmdbPage;
  similar?: TmdbPage;
  "watch/providers"?: { results: Record<string, TmdbRegionProviders> };
  images?: TmdbImages;
};

type TmdbImages = { logos?: { file_path: string; aspect_ratio: number; iso_639_1: string | null; vote_average: number }[] };

// The English title logo if there is one, else a language-neutral one; best-voted first.
function bestLogo(images: TmdbImages | undefined): TitleLogo | null {
  const logos = images?.logos ?? [];
  const pick = (lang: string | null) =>
    logos.filter((l) => l.iso_639_1 === lang && l.aspect_ratio > 0).sort((a, b) => b.vote_average - a.vote_average)[0];
  const logo = pick("en") ?? pick(null);
  return logo ? { path: logo.file_path, ratio: logo.aspect_ratio } : null;
}

// Images endpoints take this to return English and language-neutral artwork only.
const IMAGE_LANGUAGES = { include_image_language: "en,null" };

export function getLogo(media: MediaType, id: number): Promise<TitleLogo | null> {
  return withFallback(
    async () => bestLogo(await tmdb<TmdbImages>(`/${media}/${id}/images`, IMAGE_LANGUAGES, 86_400)),
    () => null,
  );
}

type TmdbProvider = { provider_id: number; provider_name: string; logo_path: string | null; display_priority: number };
type TmdbRegionProviders = { link?: string; flatrate?: TmdbProvider[]; free?: TmdbProvider[]; ads?: TmdbProvider[]; rent?: TmdbProvider[]; buy?: TmdbProvider[] };

function toProviders(region: TmdbRegionProviders): WatchProviders {
  const list = (...groups: (TmdbProvider[] | undefined)[]): Provider[] => {
    const seen = new Set<number>();
    return groups
      .flatMap((g) => g ?? [])
      .sort((a, b) => a.display_priority - b.display_priority)
      .filter((p) => !seen.has(p.provider_id) && seen.add(p.provider_id))
      .map((p) => ({ id: p.provider_id, name: p.provider_name, logo: p.logo_path }));
  };
  return {
    link: region.link ?? null,
    stream: list(region.flatrate),
    free: list(region.free, region.ads),
    rent: list(region.rent),
    buy: list(region.buy),
  };
}

async function tmdb<T>(path: string, params: Record<string, string | number | undefined> = {}, revalidate = 3600): Promise<T> {
  const url = new URL(API + path);
  if (API_KEY && !ACCESS_TOKEN) url.searchParams.set("api_key", API_KEY);
  url.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    headers: ACCESS_TOKEN ? { Authorization: `Bearer ${ACCESS_TOKEN}` } : undefined,
    next: { revalidate },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`TMDB ${path} ${res.status}`);
  return res.json() as Promise<T>;
}

const yearOf = (date?: string | null) => (date ? Number(date.slice(0, 4)) || null : null);

function toMovie(m: TmdbTitle, mediaType: MediaType): Movie {
  return {
    id: m.id,
    mediaType,
    title: m.title ?? m.name ?? "Untitled",
    overview: m.overview,
    year: yearOf(m.release_date ?? m.first_air_date),
    rating: Math.round(m.vote_average * 10) / 10,
    voteCount: m.vote_count,
    genreIds: m.genre_ids ?? m.genres?.map((g) => g.id) ?? [],
    poster: m.poster_path,
    backdrop: m.backdrop_path,
  };
}

const usable = (m: TmdbTitle) => !m.adult && Boolean(m.poster_path);

async function withFallback<T>(live: () => Promise<T>, offline: () => T): Promise<T> {
  if (!hasTmdb) return offline();
  try {
    return await live();
  } catch (err) {
    console.error("[catalog] TMDB request failed, serving fallback data:", err);
    return offline();
  }
}

const today = () => new Date().toISOString().slice(0, 10);

// Discover uses different date fields per media type.
const dateField = (media: MediaType) => (media === "tv" ? "first_air_date" : "primary_release_date");

// `genre` is a movie genre id; series lists translate it to the TV equivalents.
export function getList(kind: ListKind, genre?: number, media: MediaType = "movie"): Promise<Movie[]> {
  return withFallback(
    async () => {
      let page: TmdbPage;
      if (genre) {
        const date = dateField(media);
        const sort = { trending: "popularity.desc", popular: "vote_count.desc", recent: `${date}.desc`, top: "vote_average.desc" }[kind];
        const genres = media === "tv" ? toTvGenres([genre]) : [genre];
        if (!genres.length) return [];
        page = await tmdb<TmdbPage>(`/discover/${media}`, {
          with_genres: genres.join("|"),
          sort_by: sort,
          include_adult: "false",
          "vote_count.gte": kind === "top" ? (media === "tv" ? 300 : 1000) : kind === "recent" ? 40 : 100,
          [`${date}.lte`]: today(),
        });
      } else {
        const paths = {
          movie: { trending: "/trending/movie/week", popular: "/movie/popular", recent: "/movie/now_playing", top: "/movie/top_rated" },
          tv: { trending: "/trending/tv/week", popular: "/tv/popular", recent: "/tv/on_the_air", top: "/tv/top_rated" },
        };
        page = await tmdb<TmdbPage>(paths[media][kind]);
      }
      return page.results.filter(usable).map((m) => toMovie(m, media));
    },
    () => fallbackList(kind, genre, media),
  );
}

// Searches movies and series together; people in the results are dropped.
export function searchMovies(query: string): Promise<Movie[]> {
  const q = query.trim();
  if (!q) return Promise.resolve([]);
  return withFallback(
    async () => {
      const page = await tmdb<TmdbPage>("/search/multi", { query: q, include_adult: "false" }, 600);
      return page.results
        .filter((m) => (m.media_type === "movie" || m.media_type === "tv") && usable(m))
        .map((m) => toMovie(m, m.media_type as MediaType));
    },
    () => fallbackSearch(q),
  );
}

export function getTitle(media: MediaType, id: number): Promise<MovieDetail | null> {
  return withFallback(
    async () => {
      let d: TmdbDetail;
      try {
        const credits = media === "tv" ? "aggregate_credits" : "credits";
        d = await tmdb<TmdbDetail>(`/${media}/${id}`, {
          append_to_response: `${credits},videos,recommendations,similar,watch/providers,images`,
          ...IMAGE_LANGUAGES,
        });
      } catch (err) {
        if (err instanceof Error && err.message.endsWith(" 404")) return null;
        throw err;
      }
      const videos = d.videos?.results.filter((v) => v.site === "YouTube") ?? [];
      const trailer =
        videos.find((v) => v.type === "Trailer" && v.official) ?? videos.find((v) => v.type === "Trailer") ?? videos[0];
      const castSource = (media === "tv" ? d.aggregate_credits?.cast : d.credits?.cast) ?? [];
      const cast: CastMember[] = castSource.slice(0, 12).map((c) => ({
        id: c.id,
        name: c.name,
        character: c.character ?? c.roles?.[0]?.character ?? "",
        photo: c.profile_path,
      }));
      const related = d.recommendations?.results.length ? d.recommendations.results : (d.similar?.results ?? []);
      const seasons: Season[] = (d.seasons ?? [])
        .filter((s) => s.season_number > 0)
        .map((s) => ({ number: s.season_number, name: s.name, episodes: s.episode_count, year: yearOf(s.air_date), poster: s.poster_path }));
      return {
        ...toMovie(d, media),
        runtime: media === "tv" ? (d.episode_run_time?.[0] ?? d.last_episode_to_air?.runtime ?? null) : (d.runtime ?? null),
        tagline: d.tagline,
        releaseDate: (media === "tv" ? d.first_air_date : d.release_date) || null,
        cast,
        trailerKey: trailer?.key ?? null,
        similar: related.filter(usable).slice(0, 12).map((m) => toMovie(m, media)),
        seasons,
        episodeCount: d.number_of_episodes ?? null,
        logo: bestLogo(d.images),
        watchProviders: Object.fromEntries(
          Object.entries(d["watch/providers"]?.results ?? {}).map(([country, region]) => [country, toProviders(region)]),
        ),
      };
    },
    () => fallbackDetail(media, id),
  );
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Fill up to `count` from each source in order, skipping duplicates.
function takeDistinct<T extends { id: number }>(count: number, ...sources: T[][]): T[] {
  const out: T[] = [];
  const ids = new Set<number>();
  for (const source of sources) {
    for (const item of source) {
      if (out.length === count) return out;
      if (ids.has(item.id)) continue;
      ids.add(item.id);
      out.push(item);
    }
  }
  return out;
}

type Pick = { movies: Movie[]; pool: number };

const avoid = (f: PickFilters) => new Set([...f.exclude, ...f.skip]);

// One discover query: one year range and one all-of genre combination.
async function discoverPick(f: PickFilters, range: YearRange, withGenres: string, count: number): Promise<Pick> {
  const tv = f.media === "tv";
  const date = dateField(f.media);
  const params = {
    with_genres: withGenres,
    // Comma means every actor must be in the cast. Movies only: TMDB's series discover has
    // no cast filter (see tvPickByActors).
    with_cast: !tv && f.actors.length ? f.actors.join(",") : undefined,
    sort_by: "popularity.desc",
    include_adult: "false",
    // An actor's filmography is small, so accept less-voted titles when filtering by cast.
    "vote_count.gte": f.actors.length ? 50 : tv ? 100 : 150,
    "vote_average.gte": f.minRating || undefined,
    // Runtime filters episode length on TV, which isn't what "Length" means, so skip it.
    "with_runtime.lte": tv ? undefined : (f.maxRuntime ?? undefined),
    "with_runtime.gte": !tv && f.maxRuntime ? 60 : undefined,
    [`${date}.gte`]: range.from ? `${range.from}-01-01` : undefined,
    [`${date}.lte`]: range.to ? `${range.to}-12-31` : today(),
  };
  const path = `/discover/${f.media}`;
  const first = await tmdb<TmdbPage>(path, params, 3600);
  // Popularity-sorted pages stay recognisable; cap depth so picks aren't obscure.
  const pages = Math.min(first.total_pages, 15);
  const pageNo = 1 + Math.floor(Math.random() * pages);
  const page = pageNo === 1 ? first : await tmdb<TmdbPage>(path, { ...params, page: pageNo }, 3600);
  const excluded = avoid(f);
  const fresh = (p: TmdbPage) => shuffle(p.results.filter((m) => usable(m) && !excluded.has(m.id)));
  const picks = takeDistinct(count, fresh(page), fresh(first));
  return { movies: picks.map((m) => toMovie(m, f.media)), pool: first.total_results };
}

type TmdbCredit = TmdbTitle & { character?: string };
// News, reality and talk shows, where actors mostly turn up as guests.
const NOT_ACTING_TV = new Set([10763, 10764, 10767]);

// Series with every picked actor, built from their TV credits and filtered here.
async function tvPickByActors(f: PickFilters, rule: GenreRule, ranges: YearRange[], count: number): Promise<Pick> {
  const credits = await Promise.all(
    f.actors.map((id) => tmdb<{ cast: TmdbCredit[] }>(`/person/${id}/tv_credits`, {}, 86_400)),
  );
  const acting = (c: TmdbCredit) =>
    !(c.genre_ids ?? []).some((g) => NOT_ACTING_TV.has(g)) && !/\b(self|himself|herself|themselves)\b/i.test(c.character ?? "");
  // Shows every actor acted in.
  const [firstActor, ...others] = credits.map((c) => new Map(c.cast.filter(acting).map((m) => [m.id, m])));
  const pool = [...(firstActor ?? new Map<number, TmdbCredit>()).values()].filter(
    (m) =>
      others.every((o) => o.has(m.id)) &&
      usable(m) &&
      m.vote_count >= 20 &&
      m.vote_average >= f.minRating &&
      matchesGenres(m.genre_ids ?? [], rule) &&
      inRanges(toMovie(m, "tv").year, ranges),
  );
  const excluded = avoid(f);
  const picks = takeDistinct(count, shuffle(pool.filter((m) => !excluded.has(m.id))));
  return { movies: picks.map((m) => toMovie(m, "tv")), pool: pool.length };
}

// Most TMDB requests one roll may make (genre combinations × separate eras).
const MAX_QUERIES = 8;

export function pickMovies(f: PickFilters, count: number): Promise<Pick> {
  return withFallback(
    async () => {
      const tv = f.media === "tv";
      const rule = genreRule(f.genres, f.mood, tv);
      if (!rule) return { movies: [], pool: 0 };
      const ranges = eraRanges(f.eras);
      if (tv && f.actors.length) return tvPickByActors(f, rule, ranges, count);
      // TMDB takes one date range and one all-of genre list per query, so separate eras and
      // TV genre translations become several queries whose results are mixed.
      const jobs = genreQueries(rule)
        .flatMap((g) => (ranges.length ? ranges : [{ from: null, to: null }]).map((r) => ({ g, r })))
        .slice(0, MAX_QUERIES);
      const parts = await Promise.all(jobs.map(({ g, r }) => discoverPick(f, r, g, count)));
      if (parts.length === 1) return parts[0];
      return {
        movies: takeDistinct(count, shuffle(parts.flatMap((p) => p.movies))),
        pool: parts.reduce((sum, p) => sum + p.pool, 0),
      };
    },
    () => {
      const skip = new Set(f.skip);
      const all = fallbackMatches(f).filter((m) => !skip.has(m.id));
      const shown = new Set(f.exclude);
      // The demo catalogue is small, so top up with recently shown titles (never watched or
      // saved ones) rather than return a short list.
      const picks = takeDistinct(
        count,
        shuffle(all.filter((m) => !shown.has(m.id))),
        shuffle(all.filter((m) => shown.has(m.id))),
      );
      return { movies: picks, pool: fallbackMatches(f).length };
    },
  );
}

type TmdbPerson = {
  id: number;
  name: string;
  profile_path: string | null;
  known_for_department?: string;
  known_for?: { title?: string; name?: string }[];
};

// Actors for the picker's cast box, best-known first (TMDB orders by popularity).
export function searchPeople(query: string): Promise<Person[]> {
  const q = query.trim();
  if (q.length < 2) return Promise.resolve([]);
  return withFallback(
    async () => {
      const page = await tmdb<{ results: TmdbPerson[] }>("/search/person", { query: q, include_adult: "false" }, 86_400);
      return page.results
        .filter((p) => !p.known_for_department || p.known_for_department === "Acting")
        .slice(0, 8)
        .map((p) => ({
          id: p.id,
          name: p.name,
          photo: p.profile_path,
          knownFor: (p.known_for ?? []).map((k) => k.title ?? k.name ?? "").filter(Boolean).slice(0, 2),
        }));
    },
    () => fallbackPeople(q),
  );
}

// Rolls movies and series separately, then interleaves them so a shortlist mixes both.
// Each side asks for the full count so one side can fill in when the other runs short.
export async function pickMixed(
  f: Omit<PickFilters, "media" | "exclude" | "skip">,
  exclude: Record<MediaType, number[]>,
  skip: Record<MediaType, number[]>,
  count: number,
): Promise<{ movies: Movie[]; pool: number }> {
  const [movies, series] = await Promise.all([
    pickMovies({ ...f, media: "movie", exclude: exclude.movie, skip: skip.movie }, count),
    pickMovies({ ...f, media: "tv", exclude: exclude.tv, skip: skip.tv }, count),
  ]);
  const [first, second] = Math.random() < 0.5 ? [movies.movies, series.movies] : [series.movies, movies.movies];
  const mixed: Movie[] = [];
  for (let i = 0; mixed.length < count && (i < first.length || i < second.length); i++) {
    if (i < first.length) mixed.push(first[i]);
    if (i < second.length && mixed.length < count) mixed.push(second[i]);
  }
  return { movies: mixed, pool: movies.pool + series.pool };
}
