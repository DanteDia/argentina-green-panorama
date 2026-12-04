import { describe, expect, it } from "vitest";
import { buildHistory } from "@/lib/arte/history";

describe("buildHistory juror context", () => {
  it("leaves out repeats and the call's own nodes under another id", () => {
    const nodes = new Map([
      ["p", { id: "p", nombre: "Diana Wechsler", categoria: "curador" }],
      ["b2", { id: "b2", nombre: "BIENALSUR – Convocatoria", categoria: "convocatoria" }],
      ["b3", { id: "b3", nombre: "BIENALSUR – Convocatoria", categoria: "convocatoria" }],
      ["m", { id: "m", nombre: "MUNTREF", categoria: "museo" }],
    ]);
    const jury = { source_id: "p", target_id: "b1", relationship_type: "jurado_de", fecha: "2025", description: "Jurado (2025)", source: null };
    const ctx = [
      { ...jury, target_id: "b2" }, { ...jury, target_id: "b3" },
      { source_id: "p", target_id: "m", relationship_type: "dirige", fecha: null, description: null, source: null },
      { source_id: "p", target_id: "m", relationship_type: "dirige", fecha: null, description: null, source: null },
    ];
    const h = buildHistory({ callNodeIds: new Set(["b1"]), edges: [jury], nodes, linked: new Set(["p"]), context: ctx, callNames: ["BIENALSUR – Convocatoria"] });
    const p = h.editions[0].jury[0];
    expect(p.context).toHaveLength(1);
    expect(p.context[0]).toContain("MUNTREF");
  });
});
