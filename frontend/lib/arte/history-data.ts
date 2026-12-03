import "server-only";
import { buildHistory, CONTEXT_TYPES, HISTORY_TYPES, type History, type HistoryEdge, type HistoryNode } from "./history";
import { PUBLIC_CATEGORIES } from "./escena";
import { createAdminSupabase } from "./supabase-server";

const chunks = <T,>(xs: T[], n = 100) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));   // long id lists overflow the URL
const EDGE_COLS = "source_id, target_id, relationship_type, fecha, description, source";

/** A call's past juries and selected/awarded artists, with what the jurors do elsewhere and where they cross the artist's
 *  own scene (`artistNodeId`). Null when the map has nothing on it. Reads the graph with the admin client, server-side. */
export async function loadHistory(programId: string, artistNodeId: string | null): Promise<History | null> {
  const db = createAdminSupabase();
  const { data: calls } = await db.from("nodes").select("id, categoria, proceso:extra->>proceso").overlaps("industries", ["arte"]).eq("extra->>programa", programId).limit(10);
  if (!calls?.length) return null;
  const callIds = calls.map((c) => c.id);
  const { data: edges } = await db.from("edges").select(EDGE_COLS).in("target_id", callIds).in("relationship_type", HISTORY_TYPES).limit(3000);
  if (!edges?.length) return null;
  const people = [...new Set(edges.map((e) => e.source_id))];
  const [ctxPages, mineRes] = await Promise.all([
    Promise.all(chunks(people).map((c) => db.from("edges").select(EDGE_COLS).in("source_id", c).in("relationship_type", [...CONTEXT_TYPES, "representado_por"]).limit(3000))),
    artistNodeId ? db.from("edges").select("target_id").eq("source_id", artistNodeId).limit(300) : Promise.resolve({ data: [] as { target_id: string }[] }),
  ]);
  const context = ctxPages.flatMap((r) => (r.data || []) as HistoryEdge[]);
  const ids = [...new Set([...people, ...context.map((c) => c.target_id)])];
  const nodePages = await Promise.all(chunks(ids).map((c) => db.from("nodes").select("id, nombre, categoria").in("id", c).overlaps("industries", ["arte"])));
  const nodes = new Map<string, HistoryNode>();
  for (const { data } of nodePages) for (const n of (data || []) as HistoryNode[]) nodes.set(n.id, n);
  const mine = new Set([...(artistNodeId ? [artistNodeId] : []), ...(mineRes.data || []).map((e) => e.target_id)]);
  const main = calls.find((c) => c.categoria === "convocatoria");
  return buildHistory({
    callNodeIds: new Set(callIds), edges: edges as HistoryEdge[], nodes, context, mine,
    linked: new Set([...nodes.values()].filter((n) => PUBLIC_CATEGORIES.includes(n.categoria || "")).map((n) => n.id)),
    callNodeId: main?.id ?? null, process: (main?.proceso as string | null) ?? null,
  });
}
