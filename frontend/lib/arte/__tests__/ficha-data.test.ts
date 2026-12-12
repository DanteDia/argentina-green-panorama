import { describe, expect, it, vi } from "vitest";
import { desdeR2 } from "@/lib/arte/ficha-data";

const edge = (s: string, t: string, type: string) => ({ source_id: s, target_id: t, relationship_type: type, confidence: null, description: null, source: null, discovery_method: null });
const file = {
  node: { id: "a", nombre: "Galería A", cluster: null, categoria: "galeria", link: null, descripcion: null, contact_info: null, extra: null },
  edges: [edge("a", "b", "representado_por"), edge("c", "a", "mencionado_con"), edge("a", "d", "tipo_que_la_ficha_no_muestra"), edge("a", "p", "representado_por")],
  vecinos: [
    { id: "b", nombre: "Artista B", categoria: "artista", rel: { "a|b|representado_por": "Represents" } },
    { id: "c", nombre: "Curadora C", categoria: "curador", rel: null },
    { id: "d", nombre: "Otro D", categoria: "artista", rel: null },
    { id: "p", nombre: "Persona P", categoria: "persona_privada", rel: null },
  ],
  events: [{ id: "e1", title: "Muestra", starts_on: "2026-11-01", url: null }],
};

// The published file holds every edge and neighbour; the page must see exactly what its Supabase queries returned.
describe("desdeR2", () => {
  it("keeps the edge types the page reads and only public neighbours linked by them", () => {
    const f = desdeR2(file)!;
    expect(f.edges.map((e) => e.relationship_type)).toEqual(["representado_por", "mencionado_con", "representado_por"]);
    expect(f.vecinos).toEqual([{ id: "b", nombre: "Artista B", categoria: "artista", rel: { "a|b|representado_por": "Represents" } }, { id: "c", nombre: "Curadora C", categoria: "curador", rel: null }]);
    expect(f.events).toHaveLength(1);
  });
  it("has no page for a node outside the public categories", () => {
    expect(desdeR2({ ...file, node: { ...file.node, categoria: "persona_privada" } })).toBeNull();
  });
});

describe("loadFicha", () => {
  const ID = "0A1B2C3D-0000-4000-8000-000000000000";
  it("reads the lowercase key, 404s on a missing file, and lets R2 errors through instead of caching a 404", async () => {
    vi.resetModules();
    const readR2 = vi.fn();
    vi.doMock("@/lib/arte/r2", () => ({ readR2 }));
    vi.doMock("@/lib/supabase", () => ({ supabase: null }));
    const { loadFicha } = await import("@/lib/arte/ficha-data");
    readR2.mockResolvedValueOnce(file);
    expect((await loadFicha(ID))?.node.nombre).toBe("Galería A");
    expect(readR2).toHaveBeenCalledWith(`ficha/${ID.toLowerCase()}.json`);
    readR2.mockResolvedValueOnce(null);
    expect(await loadFicha(ID.replace("0A", "0B"))).toBeNull();
    readR2.mockRejectedValueOnce(new Error("R2 ficha: 503"));
    await expect(loadFicha(ID.replace("0A", "0C"))).rejects.toThrow("503");
    readR2.mockResolvedValueOnce(undefined);   // R2 not configured: Supabase (absent here) answers
    expect(await loadFicha(ID.replace("0A", "0D"))).toBeNull();
  });
});
