// TMDB movie genre ids are stable, so they live here instead of costing a request.
export const GENRES: { id: number; name: string }[] = [
  { id: 28, name: "Action" },
  { id: 12, name: "Adventure" },
  { id: 16, name: "Animation" },
  { id: 35, name: "Comedy" },
  { id: 80, name: "Crime" },
  { id: 99, name: "Documentary" },
  { id: 18, name: "Drama" },
  { id: 10751, name: "Family" },
  { id: 14, name: "Fantasy" },
  { id: 36, name: "History" },
  { id: 27, name: "Horror" },
  { id: 10402, name: "Music" },
  { id: 9648, name: "Mystery" },
  { id: 10749, name: "Romance" },
  { id: 878, name: "Sci-Fi" },
  { id: 53, name: "Thriller" },
  { id: 10752, name: "War" },
  { id: 37, name: "Western" },
];

// TMDB uses a separate genre list for TV. The picker and browse chips stay on the
// movie list and translate through this map; an empty entry means no TV equivalent.
const TV_GENRE_MAP: Record<number, number[]> = {
  28: [10759],
  12: [10759],
  16: [16],
  35: [35],
  80: [80],
  99: [99],
  18: [18],
  10751: [10751, 10762],
  14: [10765],
  36: [10768],
  27: [9648],
  10402: [],
  9648: [9648],
  10749: [],
  878: [10765],
  53: [80, 9648],
  10752: [10768],
  37: [37],
};

export const TV_GENRES = GENRES.filter((g) => TV_GENRE_MAP[g.id]?.length);

export function toTvGenres(ids: number[]): number[] {
  return [...new Set(ids.flatMap((id) => TV_GENRE_MAP[id] ?? []))];
}

const byId = new Map<number, string>([
  ...GENRES.map((g): [number, string] => [g.id, g.name]),
  [10759, "Action & Adventure"],
  [10762, "Kids"],
  [10763, "News"],
  [10764, "Reality"],
  [10765, "Sci-Fi & Fantasy"],
  [10766, "Soap"],
  [10767, "Talk"],
  [10768, "War & Politics"],
]);

export function genreNames(ids: number[], limit = 3): string[] {
  return ids.map((id) => byId.get(id)).filter((n): n is string => Boolean(n)).slice(0, limit);
}

// A mood is a preset that selects a set of genres in the picker.
export const MOODS = [
  { id: "adrenaline", label: "Adrenaline", genres: [28, 12, 53] },
  { id: "laugh", label: "Laugh out loud", genres: [35] },
  { id: "mind", label: "Mind-bending", genres: [878, 9648] },
  { id: "feelgood", label: "Feel-good", genres: [10751, 16, 35] },
  { id: "heartfelt", label: "Heartfelt", genres: [18, 10749] },
  { id: "spooky", label: "Spooky", genres: [27] },
  { id: "epic", label: "Epic", genres: [14, 36, 10752] },
] as const;

// What the picked genres and mood require of a title. Every picked genre must be present
// (all of). On TV one movie genre can stand for several TV genres (Thriller → Crime or
// Mystery), and any of those counts. A mood adds "and at least one of the mood's genres".
export type GenreRule = { groups: number[][]; mood: number[] };

// Null when nothing can match: a picked genre (or the mood) has no TV equivalent.
export function genreRule(genres: readonly number[], moodId: string | null, tv: boolean): GenreRule | null {
  const translate = (g: number) => (tv ? (TV_GENRE_MAP[g] ?? []) : [g]);
  const groups = genres.map(translate);
  if (groups.some((g) => !g.length)) return null;
  const moodDef = MOODS.find((m) => m.id === moodId);
  const mood = moodDef ? [...new Set(moodDef.genres.flatMap(translate))] : [];
  if (moodDef && !mood.length) return null;
  return { groups, mood };
}

export function matchesGenres(ids: readonly number[], rule: GenreRule): boolean {
  return rule.groups.every((g) => g.some((id) => ids.includes(id))) && (!rule.mood.length || rule.mood.some((id) => ids.includes(id)));
}

// The rule as TMDB with_genres values. One TMDB query can require all of a list (comma) or
// any of it (pipe) but not both, so each combination becomes its own all-of query and the
// results are merged. "" means no genre filter.
export function genreQueries(rule: GenreRule, max = 6): string[] {
  let combos: number[][] = [[]];
  for (const group of rule.groups) combos = combos.flatMap((c) => group.map((g) => [...c, g]));
  if (rule.mood.length) combos = combos.flatMap((c) => rule.mood.map((m) => [...c, m]));
  const keys = combos.map((c) => [...new Set(c)].sort((a, b) => a - b).join(","));
  return [...new Set(keys)].slice(0, max);
}

export const ERAS = [
  { id: "any", label: "Any era", from: null, to: null },
  { id: "classic", label: "Pre-1980", from: null, to: 1979 },
  { id: "8090", label: "80s & 90s", from: 1980, to: 1999 },
  { id: "2000s", label: "2000s", from: 2000, to: 2009 },
  { id: "2010s", label: "2010s", from: 2010, to: 2019 },
  { id: "2020s", label: "2020s", from: 2020, to: null },
] as const;

export const RUNTIMES = [
  { label: "Any length", value: null },
  { label: "Under 1h 40", value: 100 },
  { label: "Under 2h 10", value: 130 },
] as const;

export type YearRange = { from: number | null; to: number | null };

// The picked eras as the fewest year ranges: neighbours merge (2000s + 2010s → 2000–2019),
// gaps stay separate. No eras, "any", or every era means no limit, returned as [].
export function eraRanges(ids: readonly string[]): YearRange[] {
  if (ids.includes("any")) return [];
  const picked = ERAS.filter((e) => e.id !== "any" && ids.includes(e.id))
    .map((e): YearRange => ({ from: e.from, to: e.to }))
    .sort((a, b) => (a.from ?? -Infinity) - (b.from ?? -Infinity));
  const merged: YearRange[] = [];
  for (const r of picked) {
    const last = merged[merged.length - 1];
    if (last && last.to !== null && r.from !== null && r.from <= last.to + 1) last.to = r.to;
    else merged.push({ ...r });
  }
  return merged.length === 1 && merged[0].from === null && merged[0].to === null ? [] : merged;
}

export function inRanges(year: number | null, ranges: readonly YearRange[]): boolean {
  if (!ranges.length) return true;
  return year !== null && ranges.some((r) => (r.from === null || year >= r.from) && (r.to === null || year <= r.to));
}
