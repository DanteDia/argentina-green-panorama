import { GraphData, GraphStats } from "./types";

// Use relative URL for Next.js API routes (works on Vercel without a separate backend)
// Falls back to external backend URL if set
const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

/** `slim` leaves out what only a detail panel shows (description, links, verification; an edge's text): a node's fields
 *  are then id, nombre, followers, cluster and categoria. */
export async function fetchGraph(industries?: string[], max?: number, types?: string[], slim = false): Promise<GraphData> {
  const params = new URLSearchParams();
  if (slim) params.set("slim", "1");
  if (industries && industries.length > 0) params.set("industries", industries.join(","));
  if (max) params.set("max", String(max));
  if (types && types.length > 0) params.set("types", types.join(","));
  const s = params.toString();   // not params.size: Safari before 17 lacks it
  const qs = s ? `?${s}` : "";
  const res = await fetch(`${API_URL}/api/graph${qs}`);
  if (!res.ok) throw new Error("Failed to fetch graph");
  const data = await res.json();
  if (!slim || !data.links) return data;   // the seed data a failed read falls back to is not slim
  // slim edges come as [source index, target index, type]
  const links = data.links as [number, number, string][];
  return {
    nodes: data.nodes,
    edges: links.map(([s, t, type], i) => ({ id: String(i), source_id: data.nodes[s].id, target_id: data.nodes[t].id, relationship_type: type, description: "", confidence: 1, source: "manual" })),
  } as GraphData;
}

export async function fetchStats(): Promise<GraphStats> {
  const res = await fetch(`${API_URL}/api/stats`);
  if (!res.ok) throw new Error("Failed to fetch stats");
  return res.json();
}
