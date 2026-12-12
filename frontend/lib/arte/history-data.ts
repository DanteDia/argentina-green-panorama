import "server-only";
import { buildHistory, CONTEXT_TYPES, HISTORY_TYPES, type History, type HistoryEdge, type HistoryNode } from "./history";
import { decodeEntities, PUBLIC_CATEGORIES, shownEdges, SHOWN_TYPES } from "./escena";
import { sceneEntry } from "./scene-entry";
import type { ArteProfile } from "./types";
import { createAdminSupabase } from "./supabase-server";

const chunks = <T,>(xs: T[], n = 100) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));   // long id lists overflow the URL
const EDGE_COLS = "source_id, target_id, relationship_type, fecha, description, source, discovery_method";

/** A call's past juries and selected/awarded artists, with what the jurors do elsewhere and where they cross the artist's
 *  own scene. Null when the map has nothing on it. Reads the graph with the admin client, server-side, so it shows only
 *  people and places with a public page, and the artist's own entry only when sceneEntry confirms it
 *  is theirs: node_id is writable by the artist. */
export async function loadHistory(programId: string, profile: ArteProfile | null): Promise<History | null> {
  const db = createAdminSupabase();
  const { data: calls } = await db.from("nodes").select("id, nombre, categoria, proceso:extra->>proceso").overlaps("industries", ["arte"]).eq("extra->>programa", programId).limit(10);
  if (!calls?.length) return null;
  const callIds = calls.map((c) => c.id);
  const [{ data: edges }, artistNodeId] = await Promise.all([
    // ponytail: one page of 1000 edges (PostgREST's cap) covers years of a salon; page it if a call ever outgrows that
    db.from("edges").select(EDGE_COLS).in("target_id", callIds).in("relationship_type", HISTORY_TYPES).gte("confidence", 0.9).order("fecha", { ascending: false }).limit(1000),
    profile ? sceneEntry(db, profile) : Promise.resolve(null),
  ]);
  if (!edges?.length) return null;
  const people = [...new Set(edges.map((e) => e.source_id))];
  const [ctxPages, mineRes] = await Promise.all([
    // context read from a page or a cited source (>= 0.75), never a guess from an Instagram caption or a roster scrape;
    // 25 people per page keeps each under the 1000-row cap
    Promise.all(chunks(people, 25).map((c) => db.from("edges").select(EDGE_COLS).in("source_id", c).in("relationship_type", [...CONTEXT_TYPES, "representado_por"]).gte("confidence", 0.75).limit(1000))),
    artistNodeId ? db.from("edges").select("source_id, target_id, relationship_type, confidence, discovery_method").eq("source_id", artistNodeId).in("relationship_type", SHOWN_TYPES).gte("confidence", 0.75).limit(300) : null,
  ]);
  const context = shownEdges(ctxPages.flatMap((r) => (r.data || []) as (HistoryEdge & { discovery_method: string | null })[]));
  const ids = [...new Set([...people, ...context.map((c) => c.target_id)])];
  // people named by a cited source may have no public page ('persona': a sponsor's director, a council member): shown by
  // name, not linked; places only when public.
  const nodePages = await Promise.all(chunks(ids).map((c) => db.from("nodes").select("id, nombre, categoria").in("id", c).overlaps("industries", ["arte"]).in("categoria", [...PUBLIC_CATEGORIES, "persona"])));
  const nodes = new Map<string, HistoryNode>();
  const peopleSet = new Set(people);
  for (const { data } of nodePages) for (const n of (data || []) as HistoryNode[]) {
    if (n.categoria === "persona" && !peopleSet.has(n.id)) continue;
    nodes.set(n.id, { ...n, nombre: decodeEntities(n.nombre) });
  }
  const mine = new Set([...(artistNodeId ? [artistNodeId] : []), ...shownEdges(mineRes?.data || []).map((e) => e.target_id)]);
  const main = calls.find((c) => c.categoria === "convocatoria");
  const h = buildHistory({
    callNodeIds: new Set(callIds), edges: edges as HistoryEdge[], nodes, context, mine,
    linked: new Set([...nodes.values()].filter((n) => PUBLIC_CATEGORIES.includes(n.categoria || "")).map((n) => n.id)),
    callNodeId: main?.id ?? null, process: (main?.proceso as string | null) ?? null, callNames: calls.map((c) => decodeEntities(c.nombre)),
  });
  return h.editions.length ? h : null;   // every person filtered out: the page shows its no-data note
}
