"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { GreenNode, GreenEdge, CLUSTER_COLORS, EDGE_COLORS, NodeVerificationState } from "@/lib/types";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
});

interface GraphCanvasProps {
  nodes: GreenNode[];
  edges: GreenEdge[];
  selectedCluster: string | null;
  searchQuery: string;
  onNodeClick: (node: GreenNode) => void;
  verificationStates?: Record<string, NodeVerificationState>;
  highlightedNodes?: string[];
  activeEdgeTypes?: Set<string>;
  clusterColors?: Record<string, string>;
  edgeColors?: Record<string, string>;
  darkMode?: boolean;
  hideVerificationBadges?: boolean;
  isMobile?: boolean;
  /** Zoom to show every node once the layout settles (small graphs otherwise sit off-centre). Fits once per canvas size. */
  fitOnSettle?: boolean;
  /** Canvas size when the host lays the graph out in its own box; default is the full-page map's window-based size. */
  size?: { width: number; height: number };
  /** Centre the view on this node and mark it, as a search pick does. Changing it never re-runs the layout. */
  focusId?: string | null;
}

interface ForceNode {
  id: string;
  nombre: string;
  cluster: string;
  categoria: string;
  followers: number | null;
  verified: boolean;
  verificationStatus?: string;
  isGrey?: boolean;
  isParticipant?: boolean;
  eventRole?: string;
  sponsorTier?: string;
  highlighted?: boolean;
  x?: number;
  y?: number;
  __data: GreenNode;
}

interface ForceLink {
  source: string | ForceNode;
  target: string | ForceNode;
  type: string;
  description: string;
}

// Defaults shared across renders: a fresh {} or [] each render rebuilt graphData on every hover, which restarted the layout
// and re-ran the search focus
const NO_STATES: Record<string, NodeVerificationState> = {};
const NO_NAMES: string[] = [];

export default function GraphCanvas({
  nodes,
  edges,
  selectedCluster,
  searchQuery,
  onNodeClick,
  verificationStates = NO_STATES,
  highlightedNodes = NO_NAMES,
  activeEdgeTypes,
  clusterColors,
  edgeColors,
  darkMode = false,
  hideVerificationBadges = true,   // GenLayer badges off on the site since 2026-11-12
  fitOnSettle = false,
  size,
  isMobile = false,
  focusId = null,
}: GraphCanvasProps) {
  const fgRef = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const fitted = useRef("");

  useEffect(() => {
    const updateSize = () => {
      // Subtract the fixed header (~56px) + the graph wrapper's mt-14 + mb-4
      // vertical margins (~72px total) so the canvas fits inside its section
      // without forcing a scrollbar in the iframe embed.
      setDimensions({
        width: isMobile ? window.innerWidth : window.innerWidth - 288,
        height: Math.max(300, window.innerHeight - 72),
      });
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, [isMobile]);

  // Build graph data for force-graph
  const graphData = useMemo(() => {
    const filteredNodes = nodes.filter((n) => {
      if (selectedCluster && n.cluster !== selectedCluster) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          n.nombre.toLowerCase().includes(q) ||
          n.descripcion?.toLowerCase().includes(q) ||
          n.categoria?.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const nodeIds = new Set(filteredNodes.map((n) => n.id));

    const highlightSet = new Set(highlightedNodes.map((n) => n.toLowerCase()));

    const forceNodes: ForceNode[] = filteredNodes.map((n) => ({
      id: n.id,
      nombre: n.nombre,
      cluster: n.cluster,
      categoria: n.categoria,
      followers: n.followers,
      verified: n.verified || verificationStates[n.id]?.status === "finalized" || verificationStates[n.id]?.status === "accepted",
      verificationStatus: verificationStates[n.id]?.status,
      isGrey: n.verification_status === "grey",
      isParticipant: n.is_participant !== false,
      eventRole: n.event_role,
      sponsorTier: n.event_sponsor_tier,
      highlighted: highlightSet.has(n.nombre.toLowerCase()),
      ...(n.x != null && n.y != null ? { x: n.x, y: n.y } : {}),
      __data: n,
    }));

    const forceLinks: ForceLink[] = edges
      .filter((e) => {
        if (!nodeIds.has(e.source_id) || !nodeIds.has(e.target_id)) return false;
        if (activeEdgeTypes && !activeEdgeTypes.has(e.relationship_type)) return false;
        return true;
      })
      .map((e) => ({
        source: e.source_id,
        target: e.target_id,
        type: e.relationship_type,
        description: e.description,
      }));

    return { nodes: forceNodes, links: forceLinks };
  }, [nodes, edges, selectedCluster, searchQuery, verificationStates, highlightedNodes, activeEdgeTypes]);

  // Node size based on connections + followers
  // links per node, counted once: the art scene has 3,000 links, and counting them per node on every frame stalled it
  // The fit frames the biggest connected group when it holds most nodes: the 4,000-node art map has dozens of small
  // groups (a prize and its winner) that the layout pushes to a far ring, and fitting them too left the core a speck
  const fitIds = useMemo(() => {
    const parent = new Map<string, string>();
    const root = (x: string): string => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(x, r); return r; };
    for (const n of nodes) parent.set(n.id, n.id);
    for (const e of edges) if (parent.has(e.source_id) && parent.has(e.target_id)) parent.set(root(e.source_id), root(e.target_id));
    const size = new Map<string, number>();
    for (const n of nodes) size.set(root(n.id), (size.get(root(n.id)) ?? 0) + 1);
    const [big, count] = [...size].reduce((m, x) => (x[1] > m[1] ? x : m), ["", 0]);
    return count * 2 >= nodes.length ? new Set(nodes.filter((n) => root(n.id) === big).map((n) => n.id)) : null;
  }, [nodes, edges]);

  const degree = useMemo(() => {
    const d = new Map<string, number>();
    for (const e of edges) {
      d.set(e.source_id, (d.get(e.source_id) ?? 0) + 1);
      d.set(e.target_id, (d.get(e.target_id) ?? 0) + 1);
    }
    return d;
  }, [edges]);

  const getNodeSize = useCallback(
    (node: ForceNode) => {
      const connections = degree.get(node.id) ?? 0;
      const followerBonus = node.followers ? Math.log10(node.followers + 1) : 0;
      // grows with the square root of its links and stops at 28: a gallery with 200 links was 300px and covered the map
      let size = Math.min(28, Math.max(5, 3 * Math.sqrt(connections) + followerBonus + 3));
      // Sponsor tier bonus
      if (node.sponsorTier === "diamond") size *= 1.4;
      else if (node.sponsorTier === "titanium" || node.sponsorTier === "platinum") size *= 1.2;
      // Non-participants are smaller
      if (!node.isParticipant) size *= 0.55;
      return size;
    },
    [degree]
  );

  const paintNode = useCallback(
    (node: ForceNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const size = getNodeSize(node);
      const color = (clusterColors ?? CLUSTER_COLORS)[node.cluster] || "#6b7280";
      const isHovered = hoveredNode === node.id;
      const isHighlighted = node.highlighted || node.id === focusId;
      const isSearchMatch =
        searchQuery &&
        node.nombre.toLowerCase().includes(searchQuery.toLowerCase());

      // Glow effect for hovered/searched/highlighted nodes
      if (isHovered || isSearchMatch || isHighlighted) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
      }

      // Draw node circle — grey/non-participant nodes are faded
      const isNonParticipant = !node.isParticipant;
      ctx.beginPath();
      ctx.arc(node.x!, node.y!, size, 0, 2 * Math.PI);
      ctx.fillStyle = node.isGrey && !hideVerificationBadges ? "#4b5563" : color;
      ctx.globalAlpha = node.isGrey && !hideVerificationBadges ? 0.5 : isNonParticipant ? 0.35 : (isHovered ? 1 : 0.85);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Border — dashed for non-participants
      if (isNonParticipant) {
        ctx.setLineDash([2, 2]);
        ctx.strokeStyle = darkMode ? "rgba(255,255,255,0.2)" : "rgba(26,26,26,0.15)";
        ctx.lineWidth = 1;
      } else {
        ctx.setLineDash([]);
        ctx.strokeStyle = isHovered
          ? (darkMode ? "#e2e8f0" : "#1a1a1a")
          : (darkMode ? "rgba(255,255,255,0.15)" : "rgba(26,26,26,0.2)");
        ctx.lineWidth = isHovered ? 2 : 0.5;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Sponsor glow for diamond/titanium
      if (node.sponsorTier === "diamond" && !isNonParticipant) {
        ctx.beginPath();
        ctx.arc(node.x!, node.y!, size + 3, 0, 2 * Math.PI);
        ctx.strokeStyle = "rgba(251, 191, 36, 0.4)";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if ((node.sponsorTier === "titanium" || node.sponsorTier === "platinum") && !isNonParticipant) {
        ctx.beginPath();
        ctx.arc(node.x!, node.y!, size + 2, 0, 2 * Math.PI);
        ctx.strokeStyle = "rgba(192, 192, 210, 0.3)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Reset shadow
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;

      // Verification badge
      if (!hideVerificationBadges && (node.verified || node.isGrey || node.verificationStatus === "pending" || node.verificationStatus === "failed")) {
        const badgeX = node.x! + size * 0.7;
        const badgeY = node.y! - size * 0.7;
        const badgeR = node.verified ? 4 : 3;

        ctx.beginPath();
        ctx.arc(badgeX, badgeY, badgeR, 0, 2 * Math.PI);

        if (node.isGrey) {
          // Grey badge with "?" feel — manual review needed
          ctx.fillStyle = "#6b7280";
        } else if (node.verificationStatus === "pending") {
          // Pulsing amber for pending
          const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 300);
          ctx.fillStyle = `rgba(245, 158, 11, ${0.5 + pulse * 0.5})`;
        } else if (node.verificationStatus === "failed") {
          ctx.fillStyle = "#ef4444";
        } else {
          ctx.fillStyle = "#22c55e";
        }

        ctx.fill();
        ctx.strokeStyle = "#1a1a1a";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Label: a node's name once it is drawn big enough on screen to carry one. Zoomed out over thousands of nodes,
      // every name was painted every frame at 1-2px, unreadable and the slowest part of the frame; zooming in reveals them.
      // The font keeps one size on screen (9px, 11px hovered) at any zoom: scaled with the map, it grew to 36px zoomed in.
      if (isHovered || isSearchMatch || isHighlighted || (size > 7 && size * globalScale > 6)) {
        ctx.font = `${isHovered ? "bold " : ""}${
          (isHovered ? 11 : 9) / globalScale
        }px Inter, Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = darkMode ? "#e2e8f0" : "#1a1a1a";
        ctx.strokeStyle = darkMode ? "rgba(10,15,26,0.8)" : "rgba(245,243,235,0.8)";
        ctx.lineWidth = 3;
        ctx.strokeText(node.nombre, node.x!, node.y! + size + 3);
        ctx.fillText(node.nombre, node.x!, node.y! + size + 3);
      }
    },
    [hoveredNode, searchQuery, getNodeSize, clusterColors, darkMode, hideVerificationBadges, focusId]
  );

  // Links are drawn by the library, which bundles one stroke per colour, width and dash: a custom painter stroked each of
  // the art scene's 10,000 links on its own every frame. Colours are 6-digit hex; "4d" is the 0.3 opacity they had.
  const placed = nodes.length > 0 && nodes.every((n) => n.x != null && n.y != null);
  const linkColor = useCallback((link: Record<string, unknown>) => `${(edgeColors ?? EDGE_COLORS)[String(link.type)] || "#4b5563"}4d`, [edgeColors]);

  // only when the pick changes: re-centring on later renders would pull the camera back after the visitor pans away
  const graphRef = useRef(graphData);
  useEffect(() => { graphRef.current = graphData; }, [graphData]);
  useEffect(() => {
    if (!focusId) return;
    const n = graphRef.current.nodes.find((x) => x.id === focusId);
    if (n?.x == null) return;
    fgRef.current?.centerAt(n.x, n.y, 600);
    fgRef.current?.zoom(2, 600);
  }, [focusId]);

  return (
    <ForceGraph2D
      ref={fgRef}
      width={(size ?? dimensions).width}
      height={(size ?? dimensions).height}
      graphData={graphData}
      nodeCanvasObject={paintNode as any}
      linkColor={linkColor}
      linkWidth={(link: Record<string, unknown>) => (link.type === "funds" ? 1.5 : 0.8)}
      linkLineDash={(link: Record<string, unknown>) => (link.type === "client_of" ? [4, 4] : null)}
      nodePointerAreaPaint={((node: ForceNode, color: string, ctx: CanvasRenderingContext2D) => {
        const size = getNodeSize(node);
        ctx.beginPath();
        ctx.arc(node.x!, node.y!, size + 2, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
      }) as any}
      onNodeClick={((node: ForceNode) => onNodeClick(node.__data)) as any}
      onNodeHover={((node: ForceNode | null) =>
        setHoveredNode(node ? node.id : null)
      ) as any}
      backgroundColor={darkMode ? "#0a0f1a" : "#f5f3eb"}
      d3AlphaDecay={0.02}
      d3VelocityDecay={0.3}
      // a graph the server laid out draws as it comes: no layout runs in the browser
      warmupTicks={placed ? 0 : 100}
      cooldownTicks={placed ? 0 : 200}
      onEngineStop={fitOnSettle ? () => {
        // the engine also stops after a drag or a hover: fit only once per size, or the artist's own zoom would snap back
        const key = `${(size ?? dimensions).width}x${(size ?? dimensions).height}`;
        if (fitted.current === key) return;
        fitted.current = key;
        fgRef.current?.zoomToFit(400, 48, fitIds ? (n: ForceNode) => fitIds.has(n.id) : undefined);
      } : undefined}
      linkDirectionalArrowLength={3}
      linkDirectionalArrowRelPos={0.8}
    />
  );
}
