import "server-only";
import { decodeEntities } from "./escena";
import type { SimilarArtist } from "./match";
import { sceneEntry } from "./scene-entry";
import { disciplineKeys, MAX_DISCIPLINES, practiceOf, similarArtists, type Practice } from "./similarity";
import { createAdminSupabase } from "./supabase-server";
import type { ArteProfile } from "./types";

type Db = ReturnType<typeof createAdminSupabase>;
type Read = Practice & { id: string; name: string };
type Reading = { disciplinas?: unknown; temas?: unknown; base?: unknown };
/** `sure`: every medium the artist wrote was recognised, so a discipline missing here is really missing. */
export interface Near { disciplines: string[]; sure: boolean; similar: Map<string, SimilarArtist>; read: Set<string>;
  /** The artist's own entry in the map, confirmed by sceneEntry. */
  self: string | null }
export const NOBODY: Near = { disciplines: [], sure: false, similar: new Map(), read: new Set(), self: null };

// Kinds of node that can run a call or hold a show. People, media and the artist's own programmes are not.
export const SPACES = ["galeria", "museo", "institucion", "fundacion", "centro_cultural", "espacio", "escuela", "feria"];
const SHOWED_AT = ["expuso_en", "representado_por", "residencia_en"];
const READING = "disciplinas:extra->lectura->disciplinas, temas:extra->lectura->temas, base:extra->lectura->base";   // nodes.extra is closed to signed-in clients
const PAGE = 1000;   // PostgREST's cap

/** Every row of a query, page by page: a cut result would drop artists at random. */
export async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, pages: number): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < pages; i++) {
    const { data, error } = await page(i * PAGE, (i + 1) * PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data as T[]));
    if ((data as T[]).length < PAGE) break;
  }
  return out;
}

// The artists someone read (about 2,000, 0.6 MB), the same for every user: kept 10 minutes in the server's memory, as the calls are.
let memo: { at: number; rows: Promise<Read[]> } | null = null;
function readArtists(db: Db): Promise<Read[]> {
  if (memo && Date.now() - memo.at < 10 * 60_000) return memo.rows;
  const rows = all<{ id: string; nombre: string; disciplinas: unknown; temas: unknown; base: unknown }>((a, b) => db.from("nodes").select(`id, nombre, ${READING}`)
    .overlaps("industries", ["arte"]).eq("categoria", "artista").not("extra->lectura", "is", null).order("id").range(a, b), 10)
    .then((ns) => ns.map((n) => ({ id: n.id, name: decodeEntities(n.nombre), ...practiceOf(n) })));
  memo = { at: Date.now(), rows };
  rows.catch(() => { if (memo?.rows === rows) memo = null; });   // a failed read is not kept
  return rows;
}

/** Calls are compared with everything known of the artist's work, declared or read in their posts; other artists, with what
 *  they declared or else the reading, up to as many disciplines as a read artist has. */
export function near(profile: ArteProfile, read: Reading | null, venues: string[], pool: Read[], self: string | null): Near {
  const said = disciplineKeys(profile.mediums), practice = practiceOf(read, venues);
  const me: Practice = { ...practice, disciplines: said.length ? said.slice(0, MAX_DISCIPLINES) : practice.disciplines, themes: [...profile.themes, ...practice.themes], city: profile.base_city || practice.city };
  return {
    disciplines: [...new Set([...said, ...practiceOf(read, [], Infinity).disciplines])],
    sure: profile.mediums.every((m) => disciplineKeys([m]).length > 0),
    read: new Set(pool.map((a) => a.id)), self,
    similar: similarArtists(me, pool, [self, profile.node_id]),   // node_id is not trusted to say who they are, but it can only leave someone out here
  };
}

/** What the artist works in and the artists of the map whose practice is like theirs. node_id is writable by the artist,
 *  so the entry whose reading is used is the one sceneEntry confirms. */
export async function loadSimilar(profile: ArteProfile | null): Promise<Near> {
  if (!profile) return NOBODY;
  const db = createAdminSupabase();
  const [pool, self] = await Promise.all([readArtists(db), sceneEntry(db, profile)]);
  if (!self) return near(profile, null, [], pool, null);
  const [entry, ties] = await Promise.all([
    db.from("nodes").select(READING).eq("id", self).maybeSingle(),
    db.from("edges").select("target_id, target:nodes!edges_target_id_fkey!inner(categoria)").eq("source_id", self).in("relationship_type", SHOWED_AT).in("target.categoria", SPACES).order("target_id").limit(100),
  ]);
  if (entry.error || ties.error) throw new Error((entry.error ?? ties.error)!.message);
  const venues = [...new Set(ties.data.map((t) => t.target_id as string))];
  const there = venues.length ? await all<{ source_id: string; target_id: string }>((a, b) => db.from("edges").select("source_id, target_id").in("target_id", venues)
    .in("relationship_type", SHOWED_AT).order("id").range(a, b), 5) : [];
  const at = new Map<string, string[]>();
  for (const e of there) at.set(e.source_id, [...(at.get(e.source_id) ?? []), e.target_id]);
  return near(profile, entry.data as Reading | null, venues, pool.map((a) => ({ ...a, venues: at.get(a.id) ?? [] })), self);
}
