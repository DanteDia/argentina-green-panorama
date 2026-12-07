"use client";
// The scene as a network: the art cluster's 4,000 most connected actors (in December 2026, every one with two or more
// ties) and the relationships that shape the scene. Clicking a node opens its public page, so the map loads only what
// it draws.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GraphCanvas from "@/components/GraphCanvas";
import { fetchGraph } from "@/lib/api";
import { CLUSTERS } from "@/lib/clusters";
import { PUBLIC_CATEGORIES } from "@/lib/arte/escena";
import { CLUSTER_COLORS, type GreenEdge, type GreenNode } from "@/lib/types";
import { clusterName } from "@/lib/arte/i18n";
import { useLang, useTr } from "./LangProvider";

const ARTE = CLUSTERS.find((c) => c.slug === "arte");
const MAX_NODES = 4000;   // the most /api/graph sends slim

export function PublicSceneMap() {
  const router = useRouter();
  const lang = useLang(), t = useTr();
  const [data, setData] = useState<{ nodes: GreenNode[]; edges: GreenEdge[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    fetchGraph(ARTE?.industries, MAX_NODES, ARTE?.edgeFilter, true).then(setData, () => setFailed(true));
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const present = data ? [...new Set(data.nodes.map((n) => n.cluster))].filter((c) => CLUSTER_COLORS[c]) : [];
  // the list holds each name once; the API sends the most connected first, so a shared name finds the bigger actor
  const byName = new Map<string, string>();
  for (const n of data?.nodes ?? []) if (!byName.has(n.nombre)) byName.set(n.nombre, n.id);
  return (
    <>
      {!!data?.nodes.length && (
        <label className="mt-6 block max-w-sm text-sm">
          <span className="muted">{t("Buscar en el mapa", "Search the map")}</span>
          <input type="search" list="escena-mapa-nombres" className="input mt-1 w-full" placeholder={t("Un espacio, artista o curador", "A space, artist or curator")}
            onChange={(e) => setFocus(byName.get(e.target.value) ?? null)} />
          <datalist id="escena-mapa-nombres">{[...byName.keys()].map((name) => <option key={name} value={name} />)}</datalist>
        </label>
      )}
      <div ref={box} className="card mt-6 h-[70vh] overflow-hidden">
        {failed || data?.nodes.length === 0 ? <p className="p-6 muted">{t("No pudimos cargar el mapa. Probá de nuevo en un rato, o mirá la lista.", "We couldn't load the map. Try again in a while, or look at the list.")}</p>
          : !data ? <p className="p-6 muted">{t("Cargando el mapa…", "Loading the map…")}</p>
          : size && size.width > 0 && (
            <GraphCanvas nodes={data.nodes} edges={data.edges} selectedCluster={null} searchQuery="" hideVerificationBadges fitOnSettle size={size} focusId={focus}
              onNodeClick={(n) => { if (PUBLIC_CATEGORIES.includes(n.categoria)) router.push(`/arte/escena/${n.id}`); }} />
          )}
      </div>
      {present.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm muted" aria-label={t("Referencias", "Legend")}>
          {present.map((c) => (
            <li key={c} className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: CLUSTER_COLORS[c] }} />{clusterName(c, lang)}</li>
          ))}
        </ul>
      )}
      {!!data?.nodes.length && <p className="mt-3 text-sm muted">{t(`Los ${data.nodes.length} actores más conectados y quién expone, representa, colecciona, premia o cura a quién. Tocá un espacio, artista o curador para ver su ficha.`, `The ${data.nodes.length} most connected actors and who exhibits, represents, collects, awards or curates whom. Tap a space, artist or curator to see their page.`)}</p>}
    </>
  );
}
