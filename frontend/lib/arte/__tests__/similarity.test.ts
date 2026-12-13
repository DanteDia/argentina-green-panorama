import { describe, expect, it } from "vitest";
import { disciplineKeys, practiceOf, rarityOf, similarArtists, similarity, unusual, type Practice } from "../similarity";

const p = (o: Partial<Practice> = {}): Practice => ({ disciplines: [], themes: [], venues: [], city: null, ...o });
// 10 artists: everyone paints, two work in clay
const rarity = rarityOf([...Array.from({ length: 8 }, () => p({ disciplines: ["pintura"] })), ...Array.from({ length: 2 }, () => p({ disciplines: ["pintura", "ceramica"] }))]);

describe("similarity", () => {
  it("sharing a rare discipline says more than sharing a common one", () => {
    const me = p({ disciplines: ["pintura", "ceramica"] });
    const clay = similarity(me, p({ disciplines: ["ceramica", "video"] }), rarity).score;
    const paint = similarity(me, p({ disciplines: ["pintura", "video"] }), rarity).score;
    expect(clay).toBeGreaterThan(paint);
    expect(paint).toBeGreaterThan(0);
  });

  it("goes from 0, nothing in common, to 1, everything in common, and is the same from both sides", () => {
    const a = p({ disciplines: ["ceramica"], themes: ["memoria del barro", "paisaje"], venues: ["v1", "v2"], city: "Rosario" });
    expect(similarity(a, a, rarity).score).toBeCloseTo(1);
    expect(similarity(a, p({ disciplines: ["video"] }), rarity).score).toBe(0);
    const b = p({ disciplines: ["ceramica", "pintura"], venues: ["v2"] });
    expect(similarity(a, b, rarity).score).toBeCloseTo(similarity(b, a, rarity).score);
  });

  it("compares the words of the themes, and they weigh less than a discipline or a venue", () => {
    const me = p({ disciplines: ["pintura"], themes: ["archivo y memoria familiar"], venues: ["v1"] });
    const theme = similarity(me, p({ themes: ["la memoria de los archivos", "memoria"] }), rarity);
    expect(theme.score).toBeGreaterThan(0);
    expect(theme.score).toBeLessThan(similarity(me, p({ venues: ["v1"] }), rarity).score);
    expect(theme.score).toBeLessThan(similarity(me, p({ disciplines: ["pintura"] }), rarity).score);
  });

  it("says what the two share, and nothing for what one of them does not state", () => {
    const s = similarity(p({ disciplines: ["pintura", "video"], city: "Córdoba" }), p({ disciplines: ["video"], venues: ["v"], city: "cordoba" }), rarity);
    expect(s).toMatchObject({ disciplines: ["video"], venues: [], city: true });
    expect(similarity(p(), p(), rarity)).toMatchObject({ score: 0, city: false });
  });
});

describe("similarArtists", () => {
  const read = (id: string, o: Partial<Practice>) => ({ id, name: id.toUpperCase(), ...p(o) });
  const others = Array.from({ length: 6 }, (_, i) => read(`x${i}`, { disciplines: ["pintura", "video"] }));
  const pool = [read("clay", { disciplines: ["ceramica"] }), read("faint", { disciplines: ["performance", "video", "pintura"] }), read("me", { disciplines: ["ceramica", "pintura"] }),
    read("place", { disciplines: ["bioarte"], venues: ["v1", "v2"], city: "Rosario" }), ...others];

  it("keeps artists whose practice is close, with what they share, and never the artist themself", () => {
    const s = similarArtists(p({ disciplines: ["ceramica", "pintura"], venues: ["v1", "v2"], city: "Rosario" }), pool, ["me"]);
    expect(s.get("clay")).toMatchObject({ name: "CLAY", disciplines: ["ceramica"] });
    expect(s.has("me")).toBe(false);
    expect(s.has("faint")).toBe(false);
  });

  it("the same rooms and city do not make two practices alike when no discipline is shared", () => {
    expect(similarArtists(p({ disciplines: ["pintura"], venues: ["v1", "v2"], city: "Rosario" }), pool, []).has("place")).toBe(false);
  });

  it("finds nobody for an artist whose work is unknown", () => {
    expect(similarArtists(p({ venues: ["v1"] }), pool, []).size).toBe(0);
  });
});

describe("unusual", () => {
  it("is near 1 when chance would hardly give that many similar artists, and low when it gives them to anybody", () => {
    expect(unusual(1, 1, 0.1)).toBeCloseTo(0.9);             // one artist read, and they are alike
    expect(unusual(1, 60, 0.1)).toBeLessThan(0.01);          // one in sixty, where six were expected
    expect(unusual(6, 60, 0.1)).toBeLessThan(0.5);
    expect(unusual(15, 60, 0.1)).toBeGreaterThan(0.95);
    expect(unusual(0, 60, 0.1)).toBe(0);
  });
});

describe("what an artist works in", () => {
  it("reads the disciplines an artist typed, in either language, however they wrote them", () => {
    expect(disciplineKeys(["Instalación", "fotografía analógica", "ceramics", "Textil", "videoarte"])).toEqual(["instalacion", "fotografia", "ceramica", "arte_textil", "video"]);
    expect(disciplineKeys(["instalaciones", "Esculturas", "dibujos", "sculptures", "performances"])).toEqual(["instalacion", "escultura", "dibujo", "performance"]);
    expect(disciplineKeys(["óleo", "acuarelas", "xilografía", "serigrafía", "bordados"])).toEqual(["pintura", "grabado", "arte_textil"]);
    expect(disciplineKeys(["Artes Visuales", "otra", "", "mixed media"])).toEqual([]);
  });

  it("takes the first three disciplines of a reading, and a city only when the profile itself names it", () => {
    const l = (evidencia: string) => ({ disciplinas: ["otra", "pintura", "dibujo", "video", "escritura"], temas: ["ríos", 3], base: { ciudad: "Rosario", pais: "AR", evidencia } });
    expect(practiceOf(l("perfil"))).toEqual({ disciplines: ["pintura", "dibujo", "video"], themes: ["ríos"], venues: [], city: "Rosario" });
    expect(practiceOf(l("DPrFw0-DVOq")).city).toBeNull();
    expect(practiceOf(null)).toEqual(p());
    expect(practiceOf({ disciplinas: null, temas: "x", base: null })).toEqual(p());
  });
});
