import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import seedData from "@/lib/seed_data.json";
import { scopeGraph } from "@/lib/graph-scope";
// @ts-expect-error d3-force-3d ships no types; it is the layout react-force-graph-2d runs in the browser
import { forceSimulation, forceLink, forceManyBody, forceCenter } from "d3-force-3d";

// PostgREST returns at most 1,000 rows per request: read a table in pages, in parallel once its size is known.
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readAll(table: string, scope: (q: any) => any, columns = "*"): Promise<Row[]> {
  const PAGE = 1000;
  const { count, error } = await scope(supabase!.from(table).select("id", { count: "exact", head: true }));
  if (error) throw error;
  const page = async (i: number): Promise<Row[]> => {
    for (let attempt = 0; ; attempt++) {   // a cold start can drop a request: one retry before giving up
      const r = await scope(supabase!.from(table).select(columns)).order("created_at", { ascending: true }).order("id").range(i * PAGE, i * PAGE + PAGE - 1);
      if (!r.error) return (r.data || []) as Row[];
      if (attempt >= 1) throw r.error;
    }
  };
  const out: Row[][] = [];
  const n = Math.ceil((count ?? 0) / PAGE);
  for (let i = 0; i < n; i += 6) out.push(...(await Promise.all(Array.from({ length: Math.min(6, n - i) }, (_, k) => page(i + k)))));   // six at a time
  return out.flat();
}

/** Rows of `table` with these ids, in the order of `ids`: a long id list overflows the URL, so 100 a request, six at a time. */
async function readIds(table: string, ids: string[], columns: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < ids.length; i += 600) {
    const pages = await Promise.all(Array.from({ length: Math.ceil(Math.min(600, ids.length - i) / 100) }, async (_, k) => {
      const c = ids.slice(i + k * 100, i + k * 100 + 100);
      for (let attempt = 0; ; attempt++) {
        const r = await supabase!.from(table).select(columns).in("id", c);
        if (!r.error) return (r.data || []) as unknown as Row[];
        if (attempt >= 1) throw r.error;
      }
    }));
    out.push(...pages.flat());
  }
  const byId = new Map(out.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((r): r is Row => !!r);   // a row the sync deleted in between is dropped
}

export const dynamic = "force-dynamic";
export const maxDuration = 60;   // a cache miss of the slim graph reads both tables and lays out 4,000 nodes

/** Where each node sits once the layout settles: the forces, decays and 300 ticks GraphCanvas runs in the browser
 *  (100 warm-up, 200 cool-down). In the browser, 4,000 nodes froze the page for seconds; here it runs once a cache
 *  miss and the map draws at once. Deterministic: d3 places and jiggles nodes from a fixed seed. */
function layout(nodes: Row[], edges: Row[]): [number, number][] {
  const pts: { id: string; x?: number; y?: number }[] = nodes.map((n) => ({ id: n.id }));
  const sim = forceSimulation(pts)
    .force("link", forceLink(edges.map((e) => ({ source: e.source_id, target: e.target_id }))).id((d: { id: string }) => d.id))
    .force("charge", forceManyBody()).force("center", forceCenter())
    .alphaDecay(0.02).velocityDecay(0.3).stop();
  for (let i = 0; i < 300; i++) sim.tick();
  return pts.map((p) => [Math.round(p.x ?? 0), Math.round(p.y ?? 0)]);
}

// the maps change weekly; every miss reads both tables as ids (~4 MB of database egress)
const CACHE = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };
const SLIM_NODE_COLS = "id, nombre, followers, cluster, categoria";
const NODE_COLS = "id, nombre, link, followers, cluster, categoria, quien_fondea, aliados_portfolio, clientes, descripcion, logo_url, industries, industry, verified, verification_tx, verification_attempts, verification_status, verification_failure_reason, verification_details, source";

export async function GET(request: NextRequest) {
  // ?slim=1 sends only what a map draws (name, type, size; edges without their text), for a map whose node opens a page
  // of its own: the art scene's 4,000 most connected actors are 6.5 MB with every field, over the 4.5 MB a function may
  // return, and 2 MB slim.
  const slim = request.nextUrl.searchParams.get("slim") === "1";
  // ?max=N keeps the N most connected nodes of a big cluster (lib/clusters.ts sets it per cluster)
  // whole numbers 1-1000 only (1-4000 slim), and the cap when none is given: the whole database (25,000 nodes, 44,000
  // edges) is over that 4.5 MB, and every distinct value is a cache miss that reads both tables
  const cap = slim ? 4000 : 1000;
  const asked = Math.trunc(Number(request.nextUrl.searchParams.get("max")));
  const max = asked >= 1 ? Math.min(asked, cap) : cap;
  // ?types= draws (and ranks by) only these relationship types, so a node is not kept for links the map hides
  const types = (request.nextUrl.searchParams.get("types") || "").split(",").map((t) => t.trim()).filter(Boolean);
  const industriesParam = request.nextUrl.searchParams.get("industries");
  const industries = industriesParam
    ? industriesParam.split(",").map((s) => s.trim()).filter(Boolean)
    : null;

  if (supabase) {
    try {
      const scoped = industries && industries.length > 0;
      // Ranking needs only ids, and the map draws at most `max` nodes: reading every column of both tables cost ~33 MB of
      // database egress a cache miss (25,000 nodes, 44,000 edges) and put the plan over its monthly quota. So the whole
      // graph is read as ids only (~4 MB), scoped in JS (filtering .in(...) on thousands of UUIDs overflows the URL), and
      // the columns the response sends are read for the kept rows alone.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const idsP = readAll("nodes", (q: any) => (scoped ? q.overlaps("industries", industries) : q), "id");
      // slim reads each edge's type here, so its edges need no second read (4,000 nodes keep ~11,000 edges: 110 requests)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const linksP = readAll("edges", (q: any) => (types.length ? q.in("relationship_type", types) : q), slim ? "id, source_id, target_id, relationship_type" : "id, source_id, target_id");
      const [ids, links] = await Promise.all([idsP, linksP]);
      const kept = scopeGraph(ids as Array<{ id: string } & Row>, links as Array<{ source_id: string; target_id: string } & Row>, max);
      // only what the map shows: the edge's description is an Instagram caption on many art-scene links, cut to 200 below
      const [nodes, read] = await Promise.all([
        readIds("nodes", kept.nodes.map((n) => n.id), slim ? SLIM_NODE_COLS : NODE_COLS),
        slim ? kept.edges : readIds("edges", kept.edges.map((e) => e.id), "id, source_id, target_id, relationship_type, description, confidence, source"),
      ]);
      const drawn = new Set(nodes.map((n) => n.id));   // a node the sync deleted between the two reads takes its edges along
      const edges = read.filter((e) => drawn.has(e.source_id) && drawn.has(e.target_id));
      if (slim) {
        // an edge as [source, target, type], its ends given by their place in `nodes`: two UUIDs a link were most of the bytes
        const at = new Map(nodes.map((n, i) => [n.id, i]));
        const xy = layout(nodes, edges);
        return NextResponse.json({ nodes: nodes.map((n, i) => ({ ...n, x: xy[i][0], y: xy[i][1] })), links: edges.map((e) => [at.get(e.source_id), at.get(e.target_id), e.relationship_type]) }, { headers: CACHE });
      }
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
