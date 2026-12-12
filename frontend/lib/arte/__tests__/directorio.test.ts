import { describe, expect, it, vi } from "vitest";
import { filterOptions, filterRows } from "@/lib/arte/directorio";

// [id, nombre, cluster, categoria], most connected first, as publicar_r2.py writes indice.json
const INDEX: [string, string, string | null, string | null][] = [
  ["1", "Galería Ruth Benzacar", "caba", "galeria"],
  ["2", "Juan Pérez", null, "artista"],
  ["3", "MALBA", "caba", "museo"],
  ["4", "Fundación Proa", "caba", "fundacion"],
  ["5", "Premio Braque", null, "premio"],
];

// a row the readings extended: [..., disciplines, city, country code]
const READ: Parameters<typeof filterRows>[0] = [...INDEX,
  ["6", "Ana Ejemplo", "Artistas", "artista", ["pintura", "video"], "Rosario", "AR"],
  ["7", "Beto Ejemplo", "Artistas", "artista", ["pintura"], "Madrid", "ES"],
  ["8", "Curadora Ejemplo", "Curaduría", "curador", ["curaduria"], null, null],
  ["9", "Espacio Ejemplo", "Espacios independientes", "espacio", [], "Rosario", "AR"],
];
const ids = (...a: Parameters<typeof filterRows>) => filterRows(...a).map((r) => r.id);

describe("filters by discipline and city", () => {
  it("narrows a type, a search and the default list", () => {
    expect(ids(READ, "artista", "", { disciplina: "pintura" })).toEqual(["6", "7"]);
    expect(ids(READ, "artista", "", { disciplina: "pintura", ciudad: "Rosario" })).toEqual(["6"]);
    expect(ids(READ, null, "", { ciudad: "Rosario" })).toEqual(["9"]);
    expect(ids(READ, null, "ejemplo", { ciudad: "Rosario" })).toEqual(["6", "9"]);
    expect(ids(READ, "artista", "", { disciplina: "ceramica" })).toEqual([]);
  });
  it("offers only what the list has, the most common first, and tells a city abroad by its country", () => {
    expect(filterOptions(READ, "artista", "", "es")).toEqual({ disciplinas: [["pintura", "pintura", 2], ["video", "video", 1]], ciudades: [["Madrid|ES", "Madrid, España", 1], ["Rosario", "Rosario", 1]] });
    expect(filterOptions(READ, "artista", "", "en").disciplinas[0][1]).toBe("painting");
    expect(filterOptions(READ, null, "", "es")).toEqual({ disciplinas: [], ciudades: [["Rosario", "Rosario", 1]] });
    expect(ids(READ, "artista", "", { ciudad: "Madrid|ES" })).toEqual(["7"]);
    expect(ids(READ, "artista", "", { ciudad: "Madrid" })).toEqual([]);
  });
  it("counts each filter with the other one applied", () => {
    expect(filterOptions(READ, "artista", "", "es", { ciudad: "Madrid|ES" }).disciplinas).toEqual([["pintura", "pintura", 1]]);
    expect(filterOptions(READ, "artista", "", "es", { disciplina: "video" }).ciudades).toEqual([["Rosario", "Rosario", 1]]);
  });
  it("says which filters it applied: none when the published index cannot be read", async () => {
    vi.resetModules();
    const readR2 = vi.fn().mockResolvedValueOnce(READ);
    vi.doMock("@/lib/arte/r2", () => ({ readR2 }));
    vi.doMock("@/lib/supabase", () => ({ supabase: null }));
    const load = async () => (await import("@/lib/arte/directorio")).loadDirectory("artista", "", "es", { ciudad: "Rosario" });
    expect(await load()).toMatchObject({ rows: [{ id: "6" }], filters: { ciudad: "Rosario" } });
    vi.resetModules();
    readR2.mockRejectedValueOnce(new Error("R2 indice: 503"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await load()).toEqual({ rows: [], options: { disciplinas: [], ciudades: [] }, filters: {} });
  });
  it("offers nothing on an index published before the readings' fields", () => {
    expect(filterOptions(INDEX, "artista", "", "es")).toEqual({ disciplinas: [], ciudades: [] });
  });
});

describe("filterRows", () => {
  it("lists the spaces by default, in the index order", () => {
    expect(filterRows(INDEX, null, "").map((r) => r.id)).toEqual(["1", "3", "4"]);
  });
  it("lists one type", () => {
    expect(filterRows(INDEX, "artista", "")).toEqual([{ id: "2", nombre: "Juan Pérez", cluster: null, categoria: "artista", disciplinas: [], ciudad: null, pais: null }]);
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
