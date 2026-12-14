export type MediaType = "movie" | "tv";
// The picker can also roll across both.
export type PickMedia = MediaType | "all";

// A movie or a TV series. TMDB ids are only unique within a media type.
export type Movie = {
  id: number;
  mediaType: MediaType;
  title: string;
  overview: string;
  year: number | null;
  rating: number;
  voteCount: number;
  genreIds: number[];
  poster: string | null;
  backdrop: string | null;
  // The official title logo, when it has been looked up (hero items, detail pages).
  logo?: TitleLogo | null;
};

// A film's title artwork from TMDB: image path plus width ÷ height, to size it before it loads.
export type TitleLogo = { path: string; ratio: number };

export type CastMember = {
  id: number;
  name: string;
  character: string;
  photo: string | null;
};

export type Season = {
  number: number;
  name: string;
  episodes: number | null;
  year: number | null;
  poster: string | null;
};

export type MovieDetail = Movie & {
  // Movie runtime, or typical episode length for a series.
  runtime: number | null;
  tagline: string;
  releaseDate: string | null;
  cast: CastMember[];
  trailerKey: string | null;
  similar: Movie[];
  seasons: Season[];
  episodeCount: number | null;
  // Where it streams, rents or sells, by ISO country code (from TMDB, data by JustWatch).
  watchProviders: Record<string, WatchProviders>;
  logo: TitleLogo | null;
};

export type Provider = { id: number; name: string; logo: string | null };

export type WatchProviders = {
  // TMDB's watch page for the title in that country; it links out to each service.
  link: string | null;
  stream: Provider[];
  free: Provider[];
  rent: Provider[];
  buy: Provider[];
};

export type Person = {
  id: number;
  name: string;
  photo: string | null;
  // A couple of well-known titles, to tell people with similar names apart.
  knownFor: string[];
};

export type ListKind = "trending" | "popular" | "recent" | "top";

export type PickFilters = {
  media: MediaType;
  // A title must have every one of these genres.
  genres: number[];
  // A MOODS id, or null: the title must also have at least one of the mood's genres.
  mood: string | null;
  // Era ids from ERAS; a title can only be from one, so any picked era counts. None means any.
  eras: string[];
  // TMDB person ids; every one of them must be in the cast.
  actors: number[];
  minRating: number;
  maxRuntime: number | null;
  // Recently shown: skipped while there are other matches.
  exclude: number[];
  // Watched or saved: never suggested.
  skip: number[];
};

export function titleHref(m: Pick<Movie, "id" | "mediaType">) {
  return `/${m.mediaType === "tv" ? "tv" : "movie"}/${m.id}`;
}

export function asPickMedia(v: string): PickMedia {
  return v === "movie" || v === "tv" ? v : "all";
}
