import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ArteProfile, CvItem } from "./types";
import type { DiscoverCtx, GEdge, GNode } from "./discover";
import { all } from "./similar-data";
import { createAdminSupabase } from "./supabase-server";

type NodeRow = { id: string; nombre: string; categoria: string; descripcion: string | null; en?: string | null; link: string | null; contact_info: { email?: string; instagram?: string; ig_bio?: string } | null };
// en: the English description (traducir.py) for display; matching reads the Spanish one
const COLS = "id, nombre, categoria, descripcion, en:extra->en->descripcion, link, contact_info";
const unescape = (s: string | null) => s?.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&") ?? null;
const chunks = <T,>(xs: T[], n = 200) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Every tie of these nodes, whole and in a fixed order: a cut one changed who was recommended from one visit to the next. */
export async function edgesTouching(supabase: SupabaseClient, ids: string[]): Promise<GEdge[]> {
  const out: GEdge[] = [];
  for (const c of chunks(ids, 60)) {   // each id goes twice in the address, and too long a one is refused
    const list = c.join(",");
    const rows = await all<{ source_id: string; target_id: string }>((a, b) => supabase.from("edges").select("source_id, target_id").or(`source_id.in.(${list}),target_id.in.(${list})`).order("id").range(a, b), 20);
    out.push(...rows.map((e) => ({ source: e.source_id, target: e.target_id })));
  }
  return out;
}

/** The ties between these nodes, for drawing them. */
export async function edgesAmong(supabase: SupabaseClient, ids: string[]): Promise<GEdge[]> {
  const out: GEdge[] = [];
  for (const from of chunks(ids, 60)) for (const to of chunks(ids, 60)) {
    const rows = await all<{ source_id: string; target_id: string }>((a, b) => supabase.from("edges").select("source_id, target_id").in("source_id", from).in("target_id", to).order("id").range(a, b), 5);
    out.push(...rows.map((e) => ({ source: e.source_id, target: e.target_id })));
  }
  return out;
}

/** Who to load when not everybody fits: the artist and who they follow, then who shares their places, then the rest by how many
 *  of those they are tied to. */
export function closestFirst(seeds: string[], hop1: GEdge[], hop2: GEdge[]): string[] {
  const ties = new Map<string, number>();
  for (const id of hop1.flatMap((e) => [e.source, e.target])) ties.set(id, (ties.get(id) ?? 0) + 1);
  return [...new Set([...seeds, ...hop2.flatMap((e) => [e.source, e.target]), ...[...ties].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1)).map(([id]) => id)])];
}

/** The artist's neighborhood of the scene graph: who they follow, where they showed, two hops out, and theme matches. */
export async function loadDiscover(supabase: SupabaseClient, userId: string, profile: ArteProfile, cv: CvItem[]): Promise<DiscoverCtx & { rows: Map<string, NodeRow> }> {
  // contact_info (for invitations) is server-only: node rows come through the admin client; the artist's own follows
  // still go through their client and its row policies
  const graph = createAdminSupabase();
  const { data: f } = await supabase.from("arte_follows").select("node_id").eq("user_id", userId).not("node_id", "is", null);
  const follows = [...new Set((f || []).map((x) => x.node_id as string))];

  const orgs = [...new Set(cv.map((c) => c.org).filter((o): o is string => !!o))].slice(0, 100);
  const { data: cvVenues } = orgs.length ? await supabase.from("nodes").select("id").contains("industries", ["arte"]).in("nombre", orgs) : { data: [] };
  const seeds = [...new Set([...(profile.node_id ? [profile.node_id] : []), ...follows, ...(cvVenues || []).map((v) => v.id)])];

  const hop1 = await edgesTouching(supabase, seeds);
  // one step further only from what the artist is tied to: every reason in discover.ts is about their places or about who they follow, and the second are in hop1
  const known = new Set(seeds), mine = hop1.flatMap((e) => (e.source === profile.node_id ? [e.target] : e.target === profile.node_id ? [e.source] : []));
  const hop2 = await edgesTouching(supabase, [...new Set(mine)].filter((id) => !known.has(id)));

  const themes = profile.themes.filter((t) => t.length >= 4).slice(0, 6);
  const { data: themed } = themes.length
    ? await graph.from("nodes").select(COLS).contains("industries", ["arte"]).or(themes.map((t) => `descripcion.ilike.%${t.replace(/[,()%]/g, "")}%`).join(",")).limit(400)
    : { data: [] };

  const rows = new Map<string, NodeRow>(((themed || []) as NodeRow[]).map((n) => [n.id, { ...n, descripcion: unescape(n.descripcion) }]));
  const ids = closestFirst(seeds, hop1, hop2).filter((id) => !rows.has(id)).slice(0, 4000);
  for (const c of chunks(ids)) {
    const { data, error } = await graph.from("nodes").select(COLS).in("id", c);
    if (error) throw new Error(error.message);   // a lost batch would quietly drop 200 recommendations
    for (const n of (data || []) as NodeRow[]) rows.set(n.id, { ...n, descripcion: unescape(n.descripcion) });
  }
  // The artist's own CV venues count as "theirs" even without a graph node: attach them to a virtual self
  const me = profile.node_id ?? `me:${userId}`;
  const edges = [...hop1, ...hop2, ...(cvVenues || []).map((v) => ({ source: me, target: v.id }))];
  const nodes: GNode[] = [...rows.values()].map((n) => ({ id: n.id, name: n.nombre, kind: n.categoria, text: n.descripcion ?? "" }));
  if (!profile.node_id) nodes.push({ id: me, name: profile.name, kind: "artista", text: "" });
  return { profile, myNodeId: me, follows, nodes, edges, rows };
}
