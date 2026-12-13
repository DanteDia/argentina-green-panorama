import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GraphNodeImport } from "./import-map";
import { CV_TIES } from "./cv-draft";
import { igHandle } from "./escena";
import { escapeLike } from "./guards";
import { createAdminSupabase } from "./supabase-server";

const norm = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** False when the artist gave an account and the entry has another: a namesake, whose career is not theirs. */
export const sameAccount = (given: string | null, known: unknown) => !igHandle(given) || !igHandle(known) || igHandle(given) === igHandle(known);

/** Of the entries with one account, the person before the venue: it is an artist who asks. They come with more ties first. */
export const pickEntry = <T extends { categoria: string | null }>(found: T[]): T | null => found.find((n) => n.categoria === "artista" || n.categoria === "curador") ?? found[0] ?? null;

// Reads contact_info, which only the server may read (closed to the public and signed-in keys): the admin client, not
// the caller's, whatever is passed in.
export async function findGraphNode(_caller: SupabaseClient, handle: string | null, name: string | null): Promise<GraphNodeImport | null> {
  const supabase = createAdminSupabase();
  let node = null as null | { id: string; nombre: string; categoria: string | null; descripcion: string | null; link: string | null; extra: GraphNodeImport["extra"]; contact_info: Record<string, string> };
  if (handle) {
    const { data } = await supabase.from("nodes").select("id, nombre, categoria, descripcion, link, extra, contact_info")
      .contains("industries", ["arte"]).ilike("contact_info->>instagram", escapeLike(handle.replace(/^@/, ""))).order("scene_degree", { ascending: false }).limit(5);
    node = pickEntry(data ?? []);
  }
  if (!node && name && name.split(" ").length >= 2) {
    const { data } = await supabase.from("nodes").select("id, nombre, descripcion, link, extra, contact_info, categoria")
      .contains("industries", ["arte"]).eq("categoria", "artista").ilike("nombre", escapeLike(name.trim())).order("scene_degree", { ascending: false }).limit(3);
    node = data?.find((n) => norm(n.nombre) === norm(name)) ?? null;
  }
  if (!node || !sameAccount(handle, node.contact_info?.instagram)) return null;
  const { data: edges } = await supabase.from("edges").select("relationship_type, fecha, description, discovery_method, source, target:nodes!edges_target_id_fkey(nombre, categoria)")
    .eq("source_id", node.id).in("relationship_type", CV_TIES).order("id").limit(1000);
  return {
    id: node.id, nombre: node.nombre, categoria: node.categoria, descripcion: node.descripcion, link: node.link,
    extra: node.extra || {}, contact_info: node.contact_info || {},
    edges: (edges || []).map((e) => {
      const t = e.target as unknown as { nombre: string; categoria: string } | null;
      return { relationship_type: e.relationship_type, fecha: e.fecha, description: e.description, discovery_method: e.discovery_method, source: e.source, target_nombre: t?.nombre || "", target_tipo: t?.categoria || "" };
    }).filter((e) => e.target_nombre),
  };
}

