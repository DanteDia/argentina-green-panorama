import "server-only";
import { cache } from "react";
import { supabase } from "@/lib/supabase";
import { readR2 } from "./r2";
import { PUBLIC_CATEGORIES, SHOWN_TYPES, UUID } from "./escena";

export type FichaNode = { id: string; nombre: string; cluster: string | null; categoria: string | null; link: string | null; descripcion: string | null; contact_info: Record<string, unknown> | null; extra: Record<string, unknown> | null };
export type FichaEdge = { source_id: string; target_id: string; relationship_type: string; confidence: number | null; description: string | null; source: string | null; discovery_method: string | null };
export type Vecino = { id: string; nombre: string; categoria: string | null; rel: Record<string, string> | null };
export type FichaEvent = { id: string; title: string; starts_on: string | null; ends_on?: string | null; url: string | null };
export type Ficha = { node: FichaNode; edges: FichaEdge[]; vecinos: Vecino[]; events: FichaEvent[] };
/** What publicar_r2.py writes: every edge and art-map neighbour; the page's filters apply here, as its queries did. */
type Published = { node: FichaNode; edges: FichaEdge[]; vecinos: Vecino[]; events: FichaEvent[] };

const TYPES = [...SHOWN_TYPES, "mencionado_con"];
const isPublic = (c: string | null) => PUBLIC_CATEGORIES.includes(c ?? "");

export function desdeR2(f: Published): Ficha | null {
  if (!isPublic(f.node.categoria)) return null;
  const edges = f.edges.filter((e) => TYPES.includes(e.relationship_type)).slice(0, 2000);
  const linked = new Set(edges.flatMap((e) => [e.source_id, e.target_id]));
  const vecinos = f.vecinos.filter((v) => linked.has(v.id) && isPublic(v.categoria));
  return { node: f.node, edges, vecinos, events: f.events };
}

async function desdeSupabase(id: string): Promise<Ficha | null> {
  if (!supabase) return null;
  const { data: node } = await supabase.from("nodes").select("id, nombre, cluster, categoria, link, descripcion, contact_info, extra")
    .eq("id", id).overlaps("industries", ["arte"]).in("categoria", PUBLIC_CATEGORIES).maybeSingle();
  if (!node) return null;
  const [{ data: edges }, { data: events }] = await Promise.all([
    supabase.from("edges").select("source_id, target_id, relationship_type, confidence, description, source, discovery_method").or(`source_id.eq.${id},target_id.eq.${id}`).in("relationship_type", TYPES).limit(2000),
    supabase.from("arte_events").select("id, title, starts_on, ends_on, url").eq("venue_node_id", id).like("source", "%leída del texto%").order("id").limit(200),
  ]);
  const ids = [...new Set((edges || []).flatMap((e) => [e.source_id, e.target_id]))].filter((x) => x !== id);
  const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100));   // a long id list overflows the URL
  const pages = await Promise.all(chunks.map((c) => supabase!.from("nodes").select("id, nombre, categoria, rel:extra->en->rel").in("id", c).overlaps("industries", ["arte"]).in("categoria", PUBLIC_CATEGORIES)));
  const vecinos = pages.flatMap(({ data }) => (data || []).map((r) => ({ id: r.id, nombre: r.nombre, categoria: r.categoria, rel: (r.rel as Record<string, string> | null) ?? null })));
  return { node: node as FichaNode, edges: (edges || []) as FichaEdge[], vecinos, events: (events || []) as FichaEvent[] };
}

/** One public profile: the published file when R2 is configured, else the database (previews, local). One read per request. */
export const loadFicha = cache(async (id: string): Promise<Ficha | null> => {
  if (!UUID.test(id)) return null;
  const f = await readR2<Published>(`ficha/${id.toLowerCase()}.json`)   // keys are Postgres id::text, lowercase;
  if (f === undefined) return desdeSupabase(id);
  return f && desdeR2(f);
});
