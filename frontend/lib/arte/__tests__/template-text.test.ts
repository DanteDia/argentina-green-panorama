import { describe, expect, it } from "vitest";
import { buildTextPrompt } from "../template-text";
import type { ArteProfile, ArteWork, CvItem } from "../types";

const profile = { name: "Dante Arola", base_city: "Buenos Aires", mediums: ["instalación"], themes: ["ruido"] } as unknown as ArteProfile;
const works = [{ id: "w", title: "SOS VOS", year: "2026", technique: "instalación sonora", series: null, description: "Una estación que escucha", images: ["a"] }] as unknown as ArteWork[];
const cv = [{ id: "c", kind: "solo", title: "Interferencias", org: "Galería X", year: "2025", confirmed: true }] as unknown as CvItem[];
const ctx = {
  profile, works, cv, texts: { statement: { es: "Trabajo con el error como material." } },
  program: { name: "Programa de Artistas UTDT", organizer: "UTDT", description: "Un año de seminarios y clínicas.", benefit: null },
  jury: [{ name: "Camila Marambio", context: ["Curó Ensayos (2018)"] }],
  section: { kind: "text" as const, title: "2.ª página", new_page: true, prompts: ["Una breve descripción de tu práctica", "Proyecciones y deseos"], max_words: 500 },
};

describe("buildTextPrompt", () => {
  it("carries the prompts, the program, the artist's material and what the jury does", () => {
    const { prompt } = buildTextPrompt(ctx);
    for (const s of ["Una breve descripción de tu práctica", "Proyecciones y deseos", "Programa de Artistas UTDT", "Trabajo con el error como material.", "SOS VOS", "Interferencias", "Curó Ensayos (2018)"]) expect(prompt).toContain(s);
  });
  it("tells the model never to name the jury, and the word limit", () => {
    const { system } = buildTextPrompt(ctx);
    expect(system).toContain("No nombres");
    expect(system).toContain("500 palabras");
  });
  it("carries the current version and the artist's note when rewriting", () => {
    const { prompt } = buildTextPrompt({ ...ctx, current: "Mi texto anterior", note: "más corto" });
    expect(prompt).toContain("Mi texto anterior");
    expect(prompt).toContain("más corto");
  });
  it("has no way to receive private data", () => {
    const priv = { id_number: "30111222", address: "Calle Falsa 123" };
    const { system, prompt } = buildTextPrompt({ ...ctx, ...({ priv } as object) });
    for (const v of Object.values(priv)) expect(system + prompt).not.toContain(v);
  });
});
