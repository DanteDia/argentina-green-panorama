import "server-only";
import { supabase } from "@/lib/supabase";
import { escapeLike } from "./guards";
import { PUBLIC_CATEGORIES } from "./escena";
import { readR2 } from "./r2";

export type Row = { id: string; nombre: string; cluster: string | null; categoria: string | null };
type IndexRow = [string, string, string | null, string | null];

const SPACES = ["galeria", "museo", "espacio", "centro_cultural", "fundacion", "institucion"];
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The directory's list from the published index (already most connected first): one type, or the spaces, or a name
 *  search over every public type. */
export function filterRows(index: IndexRow[], tipo: string | null, q: string): Row[] {
  const cats = tipo ? [tipo] : q ? PUBLIC_CATEGORIES : SPACES;
  const needle = fold(q), cap = q ? 60 : 48, out: Row[] = [];
  for (const [id, nombre, cluster, categoria] of index) {
    if (!cats.includes(categoria ?? "") || (needle && !fold(nombre).includes(needle))) continue;
    out.push({ id, nombre, cluster, categoria });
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

export async function loadRows(tipo: string | null, q: string): Promise<Row[]> {
  const index = await publishedIndex().catch((e) => { console.error("[arte/directorio] R2", e); return null; });   // R2 down: the database, as the map does
  if (index) return filterRows(index, tipo, q);
  // R2 not configured here (previews, local) or the index not published yet
  if (!supabase) return [];
  let query = supabase.from("nodes").select("id, nombre, cluster, categoria").overlaps("industries", ["arte"]);
  query = tipo ? query.eq("categoria", tipo) : query.in("categoria", q ? PUBLIC_CATEGORIES : SPACES);
  if (q) query = query.ilike("nombre", `%${escapeLike(q)}%`);
  const { data, error } = await query.order("scene_degree", { ascending: false }).order("followers", { ascending: false, nullsFirst: false }).limit(q ? 60 : 48);
  if (error) throw new Error(`scene directory: ${error.message}`);   // never cache an empty list for a day
  return (data as Row[]) || [];
}
