import "server-only";
import { supabase } from "@/lib/supabase";
import { escapeLike } from "./guards";
import { DISCIPLINES } from "./disciplines";
import { cityLabel, PUBLIC_CATEGORIES, SEARCH_CAP } from "./escena";
import type { Lang } from "./i18n";
import { readR2 } from "./r2";

export type Row = { id: string; nombre: string; cluster: string | null; categoria: string | null; disciplinas?: string[]; ciudad?: string | null; pais?: string | null };
// the last three only where a reading found them (escena-arte, publicar_r2.py fila_indice)
type IndexRow = [string, string, string | null, string | null, string[]?, (string | null)?, (string | null)?];
export type Filters = { disciplina?: string; ciudad?: string };
/** [value, label, how many], most common first. */
export type Options = { disciplinas: [string, string, number][]; ciudades: [string, string, number][] };

const SPACES = ["galeria", "museo", "espacio", "centro_cultural", "fundacion", "institucion"];
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const cityKey = (city: string, code?: string | null) => (code && code !== "AR" ? `${city}|${code}` : city);

function* matching(index: IndexRow[], tipo: string | null, q: string) {
  const cats = tipo ? [tipo] : q ? PUBLIC_CATEGORIES : SPACES, needle = fold(q);
  for (const row of index) if (cats.includes(row[3] ?? "") && (!needle || fold(row[1]).includes(needle))) yield row;
}

/** The disciplines and cities present in a list, each counted with the other filter applied: none on an index without those fields. */
export function filterOptions(index: IndexRow[], tipo: string | null, q: string, lang: Lang, { disciplina, ciudad }: Filters = {}): Options {
  const dis = new Map<string, [string, string, number]>(), cities = new Map<string, [string, string, number]>();
  const add = (m: typeof dis, value: string, label: string) => { const o = m.get(value); if (o) o[2]++; else m.set(value, [value, label, 1]); };
  for (const [, , , , disciplinas = [], city, code] of matching(index, tipo, q)) {
    if (!ciudad || (city && cityKey(city, code) === ciudad)) for (const d of disciplinas) if (DISCIPLINES[d]) add(dis, d, DISCIPLINES[d][lang === "en" ? 1 : 0]);
    if (city && (!disciplina || disciplinas.includes(disciplina))) add(cities, cityKey(city, code), cityLabel(city, code ?? null, lang));
  }
  const sorted = (m: typeof dis) => [...m.values()].sort((a, b) => b[2] - a[2] || a[1].localeCompare(b[1], lang));
  return { disciplinas: sorted(dis), ciudades: sorted(cities) };
}

/** The directory's list from the published index (already most connected first): one type, or the spaces, or a name
 *  search over every public type. */
export function filterRows(index: IndexRow[], tipo: string | null, q: string, { disciplina, ciudad }: Filters = {}): Row[] {
  const cap = q || disciplina || ciudad ? SEARCH_CAP : 48, out: Row[] = [];
  for (const [id, nombre, cluster, categoria, disciplinas = [], city = null, pais = null] of matching(index, tipo, q)) {
    if ((disciplina && !disciplinas.includes(disciplina)) || (ciudad && (!city || cityKey(city, pais) !== ciudad))) continue;
    out.push({ id, nombre, cluster, categoria, disciplinas, ciudad: city, pais });
    if (out.length === cap) break;
  }
  return out;
}

// Searches render per request: keep the 1.9 MB index in the instance for 10 minutes instead of reading it each time.
let memo: { at: number; index: Promise<IndexRow[] | null | undefined> } | null = null;
function publishedIndex() {
  if (!memo || Date.now() - memo.at > 600_000) {
    const m = { at: Date.now(), index: readR2<IndexRow[]>("indice.json") };
    m.index.catch(() => { if (memo === m) memo = null; });   // a failed read is retried on the next request
    memo = m;
  }
  return memo.index;
}

const NONE: Options = { disciplinas: [], ciudades: [] };

/** The list, the filters it offers and the ones it applied: the database fallback (R2 down, previews) applies none, and the page must not say it did. */
export async function loadDirectory(tipo: string | null, q: string, lang: Lang, filters: Filters = {}): Promise<{ rows: Row[]; options: Options; filters: Filters }> {
  const index = await publishedIndex().catch((e) => { console.error("[arte/directorio] R2", e); return null; });   // R2 down: the database, as the map does
  if (index) return { rows: filterRows(index, tipo, q, filters), options: filterOptions(index, tipo, q, lang, filters), filters };
  // R2 not configured here (previews, local) or the index not published yet
  if (!supabase) return { rows: [], options: NONE, filters: {} };
  let query = supabase.from("nodes").select("id, nombre, cluster, categoria").overlaps("industries", ["arte"]);
  query = tipo ? query.eq("categoria", tipo) : query.in("categoria", q ? PUBLIC_CATEGORIES : SPACES);
  if (q) query = query.ilike("nombre", `%${escapeLike(q)}%`);
  const { data, error } = await query.order("scene_degree", { ascending: false }).order("followers", { ascending: false, nullsFirst: false }).limit(q ? SEARCH_CAP : 48);
  if (error) throw new Error(`scene directory: ${error.message}`);   // never cache an empty list for a day
  return { rows: (data as Row[]) || [], options: NONE, filters: {} };
}
