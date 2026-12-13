// The places an artist could reach next: where others of a similar practice, at a similar point of their career, showed lately.
import type { SimilarArtist } from "./match";

/** muestras.json, written by the pipeline's cercania.py: [artist, place, year]; the same place under another id; the first year of each
 *  artist's career; the share of a place's artists based in Argentina. */
export interface Shows { muestras: [string, string, number][]; iguales: Record<string, string>; argentina: Record<string, number>; inicio: Record<string, number> }
/** `cerca` comes from who follows whom: it moves a place up or down and is never said. `here`: the artist lives in Argentina. */
export interface Scene { shows: Shows; similar: Map<string, SimilarArtist>; cerca: Record<string, number>; since: number | null; here: boolean; year: number }
export interface Next { id: string; score: number; reason: string }

/** When a career starts: the first year of the CV or of what was read in their posts. */
export function startOf(years: (string | null | undefined)[], read: number | null | undefined): number | null {
  const all = [...years.map((y) => Number(y?.match(/^(?:19[6-9]|20)\d+/)?.[0].slice(0, 4))), read ?? NaN].filter((y) => y > 1959);
  return all.length ? Math.min(...all) : null;
}

/** How near two careers are, by when they began; not known counts as in between. */
export const stage = (a: number | null, b: number | undefined) => {
  if (!a || !b) return 0.7;
  const apart = Math.abs(a - b);
  return apart <= 5 ? 1 : apart <= 12 ? 0.7 : 0.4;
};
const CROWD = 3;   // so that one show in an unknown place does not weigh more than several in a known one
const FOLLOWS = 0.5;

/** Places the artist has no tie with, best first, each with the public fact behind it. */
export function nextVenues(s: Scene, mine: Set<string>): Next[] {
  const one = (id: string) => s.shows.iguales[id] ?? id;
  const known = new Set([...mine].map(one));
  const everyone = new Map<string, Set<string>>(), alike = new Map<string, Map<string, number>>();
  for (const [artist, place, year] of s.shows.muestras) {
    if (known.has(place) || year > s.year) continue;   // next year's show is announced: nobody showed there yet
    everyone.set(place, (everyone.get(place) ?? new Set()).add(artist));
    if (!s.similar.has(artist)) continue;
    const at = alike.get(place) ?? new Map<string, number>();
    at.set(artist, Math.max(year, at.get(artist) ?? 0));
    alike.set(place, at);
  }
  return [...alike].map(([id, at]) => {
    let sum = 0;
    for (const [artist, year] of at) sum += s.similar.get(artist)!.score * stage(s.since, s.shows.inicio[artist]) * Math.max(0.4, 1 - 0.15 * Math.max(0, s.year - year));
    const local = s.shows.argentina[id], near = local === undefined ? 0.35 : 0.25 + 0.75 * (s.here ? local : 1 - local);
    const years = [...at.values()], from = Math.min(...years), name = s.similar.get([...at.keys()][0])!.name;
    const when = from === Math.max(...years) ? `en ${from}` : `desde ${from}`;
    return { id, score: (sum / Math.sqrt(everyone.get(id)!.size + CROWD) + FOLLOWS * (s.cerca[id] ?? 0)) * near,
      reason: at.size > 1 ? `${at.size} artistas de práctica parecida mostraron acá ${when}` : `${name}, de práctica parecida, mostró acá en ${from}` };
  }).sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
}
