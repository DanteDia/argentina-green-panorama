import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { readR2 } from "@/lib/arte/r2";
import seedData from "@/lib/seed_data.json";
// @ts-expect-error d3-force-3d ships no types; it is the layout react-force-graph-2d runs in the browser
import { forceSimulation, forceLink, forceManyBody, forceCenter } from "d3-force-3d";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const dynamic = "force-dynamic";
export const maxDuration = 60;   // a cache miss of the slim graph lays out 4,000 nodes

/** Where each node sits once the layout settles: the forces, decays and 300 ticks GraphCanvas runs in the browser
 *  (100 warm-up, 200 cool-down). In the browser, 4,000 nodes froze the page for seconds; here it runs once a cache
 *  miss and the map draws at once. Deterministic: d3 places and jiggles nodes from a fixed seed. */
function layout(n: number, links: [number, number, string][]): [number, number][] {
  const pts: { x?: number; y?: number }[] = Array.from({ length: n }, () => ({}));
  const sim = forceSimulation(pts)
    .force("link", forceLink(links.map(([source, target]) => ({ source, target }))))
    .force("charge", forceManyBody()).force("center", forceCenter())
    .alphaDecay(0.02).velocityDecay(0.3).stop();
  for (let i = 0; i < 300; i++) sim.tick();
  return pts.map((p) => [Math.round(p.x ?? 0), Math.round(p.y ?? 0)]);
}

// the maps change weekly; every miss runs graph_scope once (one pass over both tables)
const CACHE = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };

export async function GET(request: NextRequest) {
  // ?slim=1 sends only what a map draws (name, type, size; edges without their text), for a map whose node opens a page
  // of its own: the art scene's 4,000 most connected actors are 6.5 MB with every field, over the 4.5 MB a function may
  // return, and 2 MB slim.
  const slim = request.nextUrl.searchParams.get("slim") === "1";
  // ?max=N keeps the N most connected nodes of a big cluster (lib/clusters.ts sets it per cluster)
  // whole numbers 1-1000 only (1-4000 slim), and the cap when none is given: the whole database (25,000 nodes, 44,000
  // edges) is over that 4.5 MB, and every distinct value is a cache miss
  const cap = slim ? 4000 : 1000;
  const asked = Math.trunc(Number(request.nextUrl.searchParams.get("max")));
  const max = asked >= 1 ? Math.min(asked, cap) : cap;
  // ?types= draws (and ranks by) only these relationship types, so a node is not kept for links the map hides
  const types = (request.nextUrl.searchParams.get("types") || "").split(",").map((t) => t.trim()).filter(Boolean);
  const industriesParam = request.nextUrl.searchParams.get("industries");
  const industries = industriesParam
    ? industriesParam.split(",").map((s) => s.trim()).filter(Boolean)
    : null;

  // the public art map is published to R2 by the pipeline (publicar_r2.py) with the arguments that produced it; used
  // only when they are this request's, so a drift between the two repos falls back to the database instead of lying
  const args = { p_industries: industries?.length ? industries : null, p_types: types.length ? types : null, p_max: max, p_slim: slim };
  const published = slim && industries?.join() === "arte"
    ? await readR2<{ args: unknown; data: unknown }>("mapa/arte.json").catch((e) => { console.error("[api/graph] R2", e); return null; })
    : null;
  if (supabase || published) {
    try {
      let data: unknown, error: { code?: string } | null = null;
      if (published && JSON.stringify(published.args) === JSON.stringify(args)) data = published.data;
      else if (supabase) {
        // the scoping (industries, types, the `max` most connected) runs in the database: supabase/migrations/*_graph_scope.sql
        ({ data, error } = await supabase.rpc("graph_scope", args));
        // over the API's 8 s statement timeout when the tables were out of memory: the first try read them in, so once more
        if (error?.code === "57014") ({ data, error } = await supabase.rpc("graph_scope", args));
      }
      if (error) throw error;
      if (slim) {
        // nodes come slim, edges as [source index, target index, type]; the map draws them where the layout leaves them
        const { nodes, links } = data as { nodes: Row[]; links: [number, number, string][] };
        const xy = layout(nodes.length, links);
        return NextResponse.json({ nodes: nodes.map((n, i) => ({ ...n, x: xy[i][0], y: xy[i][1] })), links }, { headers: CACHE });
      }
      const { nodes, edges } = data as { nodes: Row[]; edges: Row[] };
      return NextResponse.json({
        nodes: nodes.map((n) => ({
          id: n.id,
          nombre: n.nombre,
          link: n.link,
          followers: n.followers,
          cluster: n.cluster,
          categoria: n.categoria,
          quien_fondea: n.quien_fondea,
          aliados_portfolio: n.aliados_portfolio || [],
          clientes: n.clientes || [],
          descripcion: n.descripcion,
          logo_url: n.logo_url,
          industries: n.industries || (n.industry ? [n.industry] : ["green"]),
          verified: n.verified || false,
          verification_tx: n.verification_tx,
          verification_attempts: n.verification_attempts || 0,
          verification_status: n.verification_status || "unverified",
          verification_failure_reason: n.verification_failure_reason || null,
          verification_details: n.verification_details || {},
          source: n.source || "manual",
        })),
        edges: edges.map((e) => ({
          id: e.id,
          source_id: e.source_id,
          target_id: e.target_id,
          relationship_type: e.relationship_type,
          description: String(e.description || "").slice(0, 200),
          confidence: e.confidence || 1.0,
          source: e.source || "manual",
        })),
      }, { headers: CACHE });
    } catch (e) {
      console.error("[api/graph]", e instanceof Error ? e.stack : e);   // falls through to the seed data
    }
  }

  // Fallback: static seed data (no industry tagging in seed; treat all as 'green')
  const seedIsGreen = !industries || industries.includes("green");
  if (!seedIsGreen) {
    return NextResponse.json({ nodes: [], edges: [] });
  }

  const nodes = seedData.nodes.map((node, i) => ({
    ...node,
    id: String(i + 1),
    industries: ["green"],
    verified: false,
    verification_tx: null,
    source: "manual" as const,
  }));

  const nameToId: Record<string, string> = {};
  for (const n of nodes) {
    nameToId[n.nombre] = n.id;
  }

  const edges = seedData.edges
    .map((edge, i) => {
      const sourceId = nameToId[edge.source];
      const targetId = nameToId[edge.target];
      if (!sourceId || !targetId) return null;
      return {
        id: String(i + 1),
        source_id: sourceId,
        target_id: targetId,
        relationship_type: edge.type,
        description: edge.description || "",
        confidence: 1.0,
        source: "manual",
      };
    })
    .filter(Boolean);

  return NextResponse.json({ nodes, edges });
}
