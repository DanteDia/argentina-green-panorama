import { describe, expect, it } from "vitest";
import { buildHistory, type HistoryEdge, type HistoryNode } from "../history";

const n = (id: string, nombre: string, categoria = "artista"): [string, HistoryNode] => [id, { id, nombre, categoria }];
const e = (source_id: string, relationship_type: string, fecha: string, description: string, target_id = "call", source = "https://cat.example/2025.pdf"): HistoryEdge =>
  ({ source_id, target_id, relationship_type, fecha, description, source });
const nodes = new Map([n("ana", "Ana Sur", "curador"), n("beto", "Beto Paz", "curador"), n("cora", "Cora Gil"), n("dani", "Dani Lux"), n("gal", "Galería Norte", "galeria"), n("mus", "Museo Oeste", "museo"), n("otro", "Otro Premio", "convocatoria")]);

describe("buildHistory", () => {
  const h = buildHistory({
    callNodeIds: new Set(["call", "alias"]), nodes, linked: new Set(["ana", "cora"]), callNodeId: "call", process: "Jurado de tres.",
    edges: [
      e("ana", "jurado_de", "2024, 2025", "Jurado de premiación (2025) · Jurado (2024)", "call", "https://cat.example/2025.pdf | https://cat.example/2024.pdf"),
      e("beto", "jurado_de", "2025", "Jurado de selección (2025)"),
      e("beto", "jurado_de", "2025", "Jurado (2025)", "alias"),
      e("cora", "participo_en", "2024, 2025", "Seleccionado/a: 77° (2024) · Seleccionado/a: 78° (2025)"),
      e("cora", "premiado_en", "2025", "Mención (2025)", "alias"),
      e("dani", "participo_en", "2025", "Seleccionado/a: 78° (2025)"),
      e("dani", "expuso_en", "2025", "no es de esta convocatoria"),
      e("mus", "participo_en", "2025", "fuera del programa", "otro"),
    ],
    context: [
      { source_id: "ana", target_id: "mus", relationship_type: "dirige", fecha: null, description: null, source: null },
      { source_id: "ana", target_id: "otro", relationship_type: "jurado_de", fecha: "2023", description: null, source: null },
      { source_id: "cora", target_id: "gal", relationship_type: "representado_por", fecha: null, description: null, source: null },
      { source_id: "dani", target_id: "gal", relationship_type: "representado_por", fecha: null, description: null, source: null },
    ],
    mine: new Set(["mus"]),
  });

  it("lays out each edition, newest first, with the role each person had that year", () => {
    expect(h.editions.map((x) => x.year)).toEqual(["2025", "2024"]);
    const [y25, y24] = h.editions;
    expect(y25.jury.map((p) => [p.name, p.roles])).toEqual([["Ana Sur", ["Jurado de premiación"]], ["Beto Paz", ["Jurado de selección"]]]);
    expect(y24.jury.map((p) => [p.name, p.roles])).toEqual([["Ana Sur", ["Jurado"]]]);
    expect(h.latestJuryYear).toBe("2025");
  });

  it("lists an awarded artist once per edition, under the award, and leaves out other kinds of edges and other calls", () => {
    const y25 = h.editions[0];
    expect(y25.awarded.map((p) => [p.name, p.roles])).toEqual([["Cora Gil", ["Mención"]]]);
    expect(y25.selected.map((p) => p.name)).toEqual(["Dani Lux"]);
    expect(h.editions[1].selected.map((p) => p.name)).toEqual(["Cora Gil"]);
  });

  it("points out who repeats, where jurors work and judge, where they cross the artist's scene, and common galleries", () => {
    expect(h.repeatJurors.map((p) => [p.name, p.years])).toEqual([["Ana Sur", ["2025", "2024"]]]);
    expect(h.repeatAlumni.map((p) => p.name)).toEqual(["Cora Gil"]);
    const ana = h.editions[0].jury[0];
    expect(ana.context).toEqual(["Dirige Museo Oeste", "Jurado de Otro Premio (2023)"]);
    expect(ana.yours).toEqual(["Museo Oeste"]);
    expect(ana.linked).toBe(true);
    expect(h.editions[0].jury[1].linked).toBe(false);
    expect(h.galleries).toEqual([["Galería Norte", 2]]);
    expect(h.sources).toEqual(["https://cat.example/2025.pdf", "https://cat.example/2024.pdf"]);
  });
});
