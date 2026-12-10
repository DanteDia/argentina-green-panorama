import { describe, expect, it } from "vitest";
import { buildTextPrompt, fitWords, textGenre } from "../template-text";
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

describe("textGenre", () => {
  const sec = (title: string, prompts: string[] = []) => ({ kind: "text" as const, title, prompts, new_page: false });
  it("[caso:glogauair-online] tells an artist statement from a project description, a motivation and a bio", () => {
    expect(textGenre(sec("Artist statement", ["Please write a brief statement about you and your practice."]))).toBe("statement");
    expect(textGenre(sec("Project description", ["Describe the project you would develop during the residency"]))).toBe("project");
    expect(textGenre(sec("Share with us what you expect from the on-line program. Which are your goals?"))).toBe("motivation");
    expect(textGenre(sec("Short bio"))).toBe("bio");
    expect(textGenre(sec("2.ª página", ["Una breve descripción de tu práctica", "Proyecciones y deseos"]))).toBe("statement");
    expect(textGenre(sec("Anything else?"))).toBe("other");
  });
  it.each([
    ["Project statement", "project"], ["Statement del proyecto", "project"], ["Propuesta", "project"], ["Research proposal", "project"],
    ["Plan de trabajo", "project"], ["Work plan", "project"], ["Fundamentación", "project"],
    ["Statement of intent", "motivation"], ["Carta de intención", "motivation"], ["Letter of intent", "motivation"], ["Why this residency?", "motivation"],
    ["Biography", "bio"], ["Short biography (150 words)", "bio"], ["Reseña biográfica", "bio"], ["Semblanza", "bio"],
    ["Describe your practice and the project", "other"], ["Project: Practice of Listening", "other"],
  ])("[caso:glogauair-online] reads %s as %s", (title, genre) => {
    expect(textGenre(sec(title))).toBe(genre);
  });
});

describe("buildTextPrompt by genre", () => {
  it("[caso:glogauair-online] says what a statement and a project are, and that they differ", () => {
    const st = buildTextPrompt({ ...ctx, section: { kind: "text", title: "Artist statement", prompts: [], new_page: false } }).system;
    const pr = buildTextPrompt({ ...ctx, section: { kind: "text", title: "Project description", prompts: [], new_page: false } }).system;
    expect(st).toMatch(/práctica en conjunto/);
    expect(pr).toMatch(/un proyecto concreto/);
    expect(pr).toMatch(/\[/);   // what the material doesn't say is left in brackets for the artist
    expect(st).not.toBe(pr);
  });
  it("[caso:glogauair-online] the project and motivation guides ask for [completar: …] where the material is silent", () => {
    const pr = buildTextPrompt({ ...ctx, section: { kind: "text", title: "Project description", prompts: [], new_page: false } }).system;
    expect(pr).toContain("[completar:");
  });
  it("[caso:glogauair-online] passes the application's other texts so they are not repeated", () => {
    const { prompt, system } = buildTextPrompt({ ...ctx, others: [{ title: "Artist statement", text: "Investigo el cruce entre materia y datos." }] });
    expect(prompt).toContain("Investigo el cruce entre materia y datos.");
    expect(system).toMatch(/no repitas/i);
  });
});

describe("fitWords", () => {
  it("[caso:glogauair-online] cuts an overlong text at the last full sentence inside the limit", () => {
    expect(fitWords("Uno dos tres. Cuatro cinco seis. Siete ocho.", 7)).toBe("Uno dos tres. Cuatro cinco seis.");
    expect(fitWords("Corto.", 100)).toBe("Corto.");
    expect(fitWords("Una sola oración muy larga sin punto", 3)).toBe("Una sola oración…");
    expect(fitWords("Uno dos.\n\nTres cuatro.\n\nCinco seis.", 4)).toBe("Uno dos.\n\nTres cuatro.");   // paragraphs survive
  });
});
