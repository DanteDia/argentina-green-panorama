import { describe, expect, it } from "vitest";
import { filterRows } from "@/lib/arte/directorio";

// [id, nombre, cluster, categoria], most connected first, as publicar_r2.py writes indice.json
const INDEX: [string, string, string | null, string | null][] = [
  ["1", "Galería Ruth Benzacar", "caba", "galeria"],
  ["2", "Juan Pérez", null, "artista"],
  ["3", "MALBA", "caba", "museo"],
  ["4", "Fundación Proa", "caba", "fundacion"],
  ["5", "Premio Braque", null, "premio"],
];

describe("filterRows", () => {
  it("lists the spaces by default, in the index order", () => {
    expect(filterRows(INDEX, null, "").map((r) => r.id)).toEqual(["1", "3", "4"]);
  });
  it("lists one type", () => {
    expect(filterRows(INDEX, "artista", "")).toEqual([{ id: "2", nombre: "Juan Pérez", cluster: null, categoria: "artista" }]);
  });
  it("searches every public type by part of the name, ignoring case and accents", () => {
    expect(filterRows(INDEX, null, "perez").map((r) => r.id)).toEqual(["2"]);
    expect(filterRows(INDEX, null, "GALERIA").map((r) => r.id)).toEqual(["1"]);
    expect(filterRows(INDEX, null, "pr").map((r) => r.id)).toEqual(["4", "5"]);
    expect(filterRows(INDEX, "museo", "pr")).toEqual([]);
  });
  it("caps the list like the old query (48, or 60 with a search)", () => {
    const many = Array.from({ length: 100 }, (_, i) => [String(i), `Galería ${i}`, null, "galeria"] as [string, string, null, string]);
    expect(filterRows(many, null, "")).toHaveLength(48);
    expect(filterRows(many, null, "gal")).toHaveLength(60);
  });
});
