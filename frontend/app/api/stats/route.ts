import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import seedData from "@/lib/seed_data.json";

export const dynamic = "force-dynamic";

export async function GET() {
  if (supabase) {
    try {
      // the totals are exact counts: a plain select is capped at 1,000 rows, which made the landing say "1000+" for 6,600 actors
      const { data: nodes, error: e1 } = await supabase.from("nodes").select("cluster, verified").limit(2000);
      const { count: nodeCount, error: e2 } = await supabase.from("nodes").select("*", { count: "exact", head: true });
      const { count: verifiedTotal, error: e3 } = await supabase.from("nodes").select("*", { count: "exact", head: true }).eq("verified", true);
      const { count: edgeCount, error: e4 } = await supabase.from("edges").select("*", { count: "exact", head: true });

      if (nodes) {
        const clusterCounts: Record<string, number> = {};
        let verifiedCount = 0;
        for (const node of nodes) {
          clusterCounts[node.cluster] = (clusterCounts[node.cluster] || 0) + 1;
          if (node.verified) verifiedCount++;
        }

        return NextResponse.json({
          total_nodes: nodeCount ?? nodes.length,
          total_edges: edgeCount || 0,
          verified_nodes: verifiedTotal ?? verifiedCount,
          cluster_counts: clusterCounts,
        }, e1 || e2 || e3 || e4 ? undefined : { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });   // counts on every landing view were 4 full-table queries; a failed count is not cached
      }
    } catch {
      // Fall through
    }
  }

  // Fallback
  const clusterCounts: Record<string, number> = {};
  for (const node of seedData.nodes) {
    const cluster = node.cluster || "Unknown";
    clusterCounts[cluster] = (clusterCounts[cluster] || 0) + 1;
  }

  return NextResponse.json({
    total_nodes: seedData.nodes.length,
    total_edges: seedData.edges.length,
    verified_nodes: 0,
    cluster_counts: clusterCounts,
  });
}
