// How close two artists' practices are. One answer for every page that compares artists: calls, Discover, invitations.
import { DISCIPLINES } from "./disciplines";

export interface Practice { disciplines: string[]; themes: string[]; venues: string[]; city: string | null }
export interface Similarity { score: number; disciplines: string[]; themes: string[]; venues: string[]; city: boolean }
export type Rarity = (discipline: string) => number;

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// the weights add up to 1. Themes are nearly all unique and read by a model, so they only break ties
const WEIGHT = { disciplines: 0.6, venues: 0.2, city: 0.1, themes: 0.1 };
const ENOUGH_VENUES = 2, ENOUGH_WORDS = 2;
export const MAX_DISCIPLINES = 3;   // a reading's first ones are what the account is mostly about (see career.ts)
const NO_THEME = new Set("sobre entre desde hasta como para artista artistas artistico artistica artisticas practica practicas trabajo obras relacion relaciones".split(" "));

/** How little a discipline is shared, among the artists we have read: installation says less than bio art. */
export function rarityOf(pool: Practice[]): Rarity {
  const n = new Map<string, number>();
  for (const p of pool) for (const d of new Set(p.disciplines)) n.set(d, (n.get(d) ?? 0) + 1);
  return (d) => Math.log(1 + pool.length / (n.get(d) ?? 1));
}

const words = (themes: string[]) => new Set(themes.flatMap((t) => fold(t).split(" ")).filter((w) => w.length >= 4 && !NO_THEME.has(w)));
const shared = <T,>(a: Iterable<T>, b: Iterable<T>) => { const other = new Set(b); return [...new Set(a)].filter((x) => other.has(x)); };

/** 0 to 1. What either of them does not state adds nothing; it is never read as a difference. */
export function similarity(a: Practice, b: Practice, rarity: Rarity): Similarity {
  const sum = (ds: Iterable<string>) => [...ds].reduce((t, d) => t + rarity(d), 0);
  const disciplines = shared(a.disciplines, b.disciplines), venues = shared(a.venues, b.venues);
  const wa = words(a.themes), wb = words(b.themes), themes = shared(wa, wb);
  const city = !!a.city && !!b.city && fold(a.city) === fold(b.city);
  const score = (disciplines.length ? WEIGHT.disciplines * sum(disciplines) / sum(new Set([...a.disciplines, ...b.disciplines])) : 0)
    + WEIGHT.venues * Math.min(1, venues.length / ENOUGH_VENUES) + WEIGHT.themes * Math.min(1, themes.length / ENOUGH_WORDS) + (city ? WEIGHT.city : 0);
  return { score, disciplines, themes, venues, city };
}

/** How unlikely it is to find `found` similar artists among `read` by chance, when a share `usual` of all artists is similar:
 *  0 when anybody would find that many, near 1 when hardly anybody would. */
export function unusual(found: number, read: number, usual: number): number {
  let chance = (1 - usual) ** read, fewer = 0;   // binomial, from zero up
  for (let i = 0; i < found; i++) { fewer += chance; chance *= ((read - i) / (i + 1)) * (usual / (1 - usual)); }
  return usual >= 1 ? 0 : Math.min(1, fewer);
}

const ALSO: Record<string, string> = { textil: "arte_textil", textiles: "arte_textil", textile: "arte_textil", videoarte: "video", mural: "muralismo", murales: "muralismo", digital: "arte_digital",
  "nuevos medios": "arte_digital", "new media": "arte_digital", tecnologia: "arte_y_tecnologia", technology: "arte_y_tecnologia", sonoro: "arte_sonoro", sound: "arte_sonoro", objeto: "arte_objeto", objetos: "arte_objeto", photo: "fotografia", foto: "fotografia" };
const TECHNIQUES: Record<string, string> = { oleo: "pintura", acrilico: "pintura", acuarela: "pintura", oil: "pintura", watercolor: "pintura", xilografia: "grabado", serigrafia: "grabado", litografia: "grabado", aguafuerte: "grabado",
  bordado: "arte_textil", tejido: "arte_textil", tapiz: "arte_textil", embroidery: "arte_textil", weaving: "arte_textil", porcelana: "ceramica" };
const NAMES: [string, string][] = [...Object.entries(DISCIPLINES).flatMap(([k, labels]) => labels.map((l): [string, string] => [fold(l), k])), ...Object.entries(ALSO), ...Object.entries(TECHNIQUES)];
// plurals, in two ways because of "instalaciones" and "sculptures": each is tried on the text and on the names
const SINGULAR = [(s: string) => s.replace(/s(?= |$)/g, ""), (s: string) => s.replace(/(?<=[nlr])es(?= |$)/g, "")];

/** The disciplines named in free text ("fotografía analógica", "óleos", "ceramics"), in the order written. */
export function disciplineKeys(texts: string[]): string[] {
  return [...new Set(texts.flatMap((t) => NAMES.filter(([name]) => SINGULAR.some((one) => ` ${one(fold(t))} `.includes(` ${one(name)} `))).map(([, k]) => k)))];
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** A map entry's practice, from what was read in its own posts (extra.lectura). Venues come from its ties. */
export function practiceOf(reading: { disciplinas?: unknown; temas?: unknown; base?: unknown } | null | undefined, venues: string[] = [], most = MAX_DISCIPLINES): Practice {
  const base = reading?.base as { ciudad?: unknown; evidencia?: unknown } | null | undefined;
  return {
    disciplines: strings(reading?.disciplinas).filter((d) => Object.hasOwn(DISCIPLINES, d)).slice(0, most),
    themes: strings(reading?.temas), venues,
    city: base?.evidencia === "perfil" && typeof base.ciudad === "string" && base.ciudad.trim() ? base.ciudad.trim() : null,   // a city inferred from posts is often where a show was
  };
}

/** From here on, two practices are called alike on a page. Looked at for 20 artists on 2026-12-12: just below are pairs
 *  that share only drawing and installation, or one discipline of five. */
const ALIKE = 0.35;
/** The read artists whose practice is like this one's, by id. Without a shared discipline nobody is, however many places they share. */
export function similarArtists(me: Practice, pool: (Practice & { id: string; name: string })[], self: (string | null)[]): Map<string, { id: string; name: string; score: number; disciplines: string[] }> {
  const rarity = rarityOf(pool);
  return new Map(me.disciplines.length ? pool.flatMap((a) => {
    const s = self.includes(a.id) ? null : similarity(me, a, rarity);
    return s && s.disciplines.length && s.score >= ALIKE ? [[a.id, { id: a.id, name: a.name, score: s.score, disciplines: s.disciplines }] as const] : [];
  }) : []);
}
