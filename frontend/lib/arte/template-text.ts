// The text a call's template asks the artist to write, drafted with the AI from the artist's own public material, the
// program, and what its jury does elsewhere. Personal/ID data has no way in: this takes only the studio's public parts.
import type { ArteProfile, ArteWork, CvItem, Program, TextSet } from "./types";
import type { TextSection } from "./template";

export interface TextCtx {
  profile: Pick<ArteProfile, "name" | "base_city" | "mediums" | "themes">;
  works: ArteWork[];
  cv: CvItem[];
  texts: TextSet;
  program: Pick<Program, "name" | "organizer" | "description" | "benefit">;
  jury: { name: string; context: string[] }[];
  section: TextSection;
  current?: string;
  note?: string;
}

const clip = (s: string | null | undefined, n: number) => (s && s.length > n ? `${s.slice(0, n)}…` : s || "");

export function buildTextPrompt(ctx: TextCtx): { system: string; prompt: string } {
  const limit = ctx.section.max_words ? `Máximo ${ctx.section.max_words} palabras.` : "Una página: entre 400 y 650 palabras.";
  const system = [
    "Escribís, junto con un artista, el texto que le pide una convocatoria de arte.",
    "Primera persona, en el idioma de las consignas, con la voz del artista: tomá su vocabulario y su forma de pensar de su statement y sus textos, sin pulirlos hasta volverlos genéricos.",
    "Respondé cada consigna en el orden dado, como un texto continuo; sin títulos salvo que la consigna los pida.",
    "Concreto: obras, materiales, procesos, preguntas reales. Sin adjetivos grandilocuentes ni jerga curatorial vacía.",
    "Usá solo los datos provistos: no inventes obras, muestras, premios, lecturas ni intenciones.",
    "No nombres al jurado ni le hables. Lo que cada jurado hace en otros lados solo te dice qué mira: usalo para elegir qué destacar de lo que el artista ya hace, nunca para adaptar su práctica.",
    limit,
    "Devolvé solo el texto, en texto plano: sin markdown, sin títulos, sin asteriscos.",
  ].join("\n");
  const t = ctx.texts;
  const prompt = [
    `Convocatoria: ${ctx.program.name}${ctx.program.organizer ? ` (${ctx.program.organizer})` : ""}`,
    `Descripción: ${clip(ctx.program.description, 1500) || "—"}`,
    ctx.program.benefit ? `Qué ofrece: ${ctx.program.benefit}` : "",
    `Consignas del texto:\n${ctx.section.prompts.map((p) => `- ${p}`).join("\n")}`,
    `Artista: ${ctx.profile.name}${ctx.profile.base_city ? `, ${ctx.profile.base_city}` : ""}. Medios: ${ctx.profile.mediums.join(", ") || "—"}. Temas: ${ctx.profile.themes.join(", ") || "—"}.`,
    `Statement:\n${t.statement?.es || t.statement?.en || "—"}`,
    `Bio:\n${t.bio_long?.es || t.bio_short?.es || t.bio_long?.en || "—"}`,
    `Obras:\n${ctx.works.slice(0, 15).map((w) => `- ${w.title} (${[w.year, w.technique, w.series].filter(Boolean).join(", ") || "s/d"})${w.concept || w.description ? `: ${clip([w.concept, w.description].filter(Boolean).join(" "), 400)}` : ""}`).join("\n") || "—"}`,
    `Trayectoria:\n${ctx.cv.filter((c) => c.confirmed).slice(0, 20).map((c) => `- ${[c.title, c.org, c.year].filter(Boolean).join(", ")}`).join("\n") || "—"}`,
    ctx.jury.length ? `Jurado de esta edición y qué hace en otros lados (para saber qué mira; no lo nombres):\n${ctx.jury.map((j) => `- ${j.name}: ${j.context.join("; ") || "sin datos"}`).join("\n")}` : "",
    ctx.current ? `Versión actual del texto:\n${ctx.current}` : "",
    ctx.note ? `Indicación del artista para esta versión: ${ctx.note}` : "",
  ].filter(Boolean).join("\n\n");
  return { system, prompt };
}
