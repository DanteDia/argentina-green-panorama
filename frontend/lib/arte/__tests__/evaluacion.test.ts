import { describe, expect, it } from "vitest";
import { careerBand, distinctCareer, inCapital, pickSample, scoreTable, summarize, type Candidate, type Run } from "@/scripts/evaluar/core";

const people = (n: number, city: string, since: number): Candidate[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${city}-${since}-${String(i).padStart(3, "0")}`, city, since }));
const pool = [...people(60, "Buenos Aires", 2023), ...people(30, "Buenos Aires", 2017), ...people(20, "Buenos Aires", 2008),
  ...people(30, "Rosario", 2024), ...people(12, "Salta", 2016), ...people(9, "Córdoba", 2001)];

describe("evaluation sample", () => {
  it("is the same for the same seed, whatever order the rows come in", () => {
    const a = pickSample(pool, 7).map((c) => c.id);
    expect(pickSample([...pool].reverse(), 7).map((c) => c.id)).toEqual(a);
    expect(pickSample(pool, 8).map((c) => c.id)).not.toEqual(a);
  });

  it("takes 20 different artists, 10 outside Buenos Aires city, from every career length", () => {
    const s = pickSample(pool, 7);
    expect(new Set(s.map((c) => c.id)).size).toBe(20);
    expect(s.filter((c) => c.city !== "Buenos Aires")).toHaveLength(10);
    expect([..."abc"].map((_, i) => s.filter((c) => careerBand(c.since) === (["recent", "middle", "long"] as const)[i]).length)).toEqual([8, 6, 6]);
  });

  it("says so when a group is too small instead of filling it with someone else", () => {
    expect(() => pickSample(pool.filter((c) => c.city === "Buenos Aires"), 7)).toThrow(/outside.*recent/);
  });
});

describe("evaluation ground truth", () => {
  it("knows the city when the reading adds the neighbourhood", () => {
    expect(["Buenos Aires", "Buenos Aires (Belgrano)", "CABA", "Ciudad de Buenos Aires"].map(inCapital)).toEqual([true, true, true, true]);
    expect(["La Plata", "Tigre, Buenos Aires", "Provincia de Buenos Aires"].map(inCapital)).toEqual([false, false, false]);
  });

  it("counts once a career line two readings of the account both found", () => {
    const t = (tipo: string, fecha: string | null, nombre: string, post: string | null) => ({ tipo, fecha, nombre, lugar: null, post });
    expect(distinctCareer([
      t("muestra_colectiva", "2026-01", "Reglas de Juego", "P1"), t("muestra_colectiva", "2026-01", "Reglas De Juego", "P1"),
      t("premio", "2018", "Beca del Fondo", "CV"), t("premio", "2014", "Beca del Fondo", "CV"),                    // same post, two years
      t("formacion", null, "Universidad del Norte", "web"), t("formacion", null, "Universidad del Sur", "web"),            // same page, two studies
      t("muestra_colectiva", "2023", "Salón Nacional de Artes Visuales", "web"), t("muestra_colectiva", "2023", "Premio Río de Artes Visuales", "web"),
      t("otro", "2026", "Charla", "P2"), t("publicacion", "2026", "Libro", "P3"),                                   // not CV lines of the import
    ])).toHaveLength(7);
  });
});

describe("evaluation summary", () => {
  const item = (id: string) => ({ id, name: id, detail: "" });
  const run = { now: "2026-12-12", seed: 7, artists: [
    { id: "a", calls: [item("c1"), item("c2")], venues: [item("v1")], artists: [item("p1")], cv: [item("l1"), item("l2")], known: 10 },
    { id: "b", calls: [item("c1")], venues: [], artists: [], cv: [], known: 4 },
  ] } as unknown as Run;

  it("counts right answers against the 10 places of each list, and an empty list as nothing right", () => {
    const s = summarize(run, { "a|calls|c1": { ok: true }, "a|calls|c2": { ok: false, why: "for writers" }, "b|calls|c1": { ok: null, why: "page gone" }, "a|venues|v1": { ok: true }, "a|artists|p1": { ok: true }, "a|cv|l1": { ok: true }, "a|cv|l2": { ok: false } });
    expect(s.calls).toEqual({ shown: 3, right: 1, wrong: 1, doubtful: 1, places: 20, empty: 0 });
    expect(s.venues).toEqual({ shown: 1, right: 1, wrong: 0, doubtful: 0, places: 20, empty: 1 });
    expect(s.cv).toEqual({ shown: 2, right: 1, wrong: 1, doubtful: 0, places: 14, empty: 1 });
  });

  it("refuses to total a list with items nobody judged", () => {
    expect(() => summarize(run, {})).toThrow(/a\|calls\|c1/);
  });

  it("writes the scores as a table, with what makes a list useless even when it is right", () => {
    const judged = { "a|calls|c1": { ok: true }, "a|calls|c2": { ok: false }, "b|calls|c1": { ok: null }, "a|venues|v1": { ok: true }, "a|artists|p1": { ok: true }, "a|cv|l1": { ok: true }, "a|cv|l2": { ok: false } };
    const known: Run = { ...run, artists: run.artists.map((a) => ({ ...a, venues: a.venues.map((v) => ({ ...v, followed: true })), cv: a.cv.map((l, i) => ({ ...l, dated: i === 0 })) })) };
    const t = scoreTable(known, judged);
    expect(t).toContain("| Calls | 3 | 1 (33%) | 1 | 1 | 0 |");
    expect(t).toContain("| CV lines | 2 | 1 (50%) | 1 | 0 | 1 |");
    expect(t).toContain("2 different calls across 2 artists; 1 of them in every list");
    expect(t).toContain("Venues the artist already follows: 1 of 1");
    expect(t).toContain("Right CV lines with a year: 1, against 14 known career lines");
  });
});
