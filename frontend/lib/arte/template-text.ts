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
  /** The application's other texts, so this one says something else. */
  others?: { title: string; text: string }[];
}

export type TextGenre = "statement" | "project" | "motivation" | "bio" | "other";
const GENRES: [Exclude<TextGenre, "other">, RegExp][] = [
  ["bio", /\bbio\b|biograf/i],
  ["statement", /statement|declaraci[oó]n de artista|pr[aá]ctica|practice/i],
  ["project", /\bproject\b|\bproyecto\b/i],
  ["motivation", /goals?\b|expect|motivat|why (do )?you|objetivos?|motivaci|esper[aá]s|por qu[eé]/i],
];
/** What kind of text a section asks for: the title decides first, then its prompts. */
export function textGenre(section: Pick<TextSection, "title" | "prompts">): TextGenre {
  for (const text of [section.title, section.prompts.join(" ")]) {
    const hit = GENRES.find(([, re]) => re.test(text));
    if (hit) return hit[0];
  }
  return "other";
}

const GENRE_GUIDE: Record<TextGenre, string> = {
  statement: "Es un statement de artista: habla de la práctica en conjunto (qué investiga, con qué materiales y procesos, qué preguntas la mueven), no de un proyecto ni de esta convocatoria. Presente, sin trayectoria ni premios.",
  project: "Es la descripción de un proyecto: un proyecto concreto a desarrollar (qué es, qué se va a hacer y cómo, con qué materiales, en qué etapas y tiempos, qué resultado, y por qué en este programa). No es el statement: no describas la práctica en general. Si el material del artista no dice algo concreto del proyecto, dejalo entre corchetes, como [completar: etapas], en vez de inventarlo.",
  motivation: "Es una carta de motivación: qué espera del programa, qué quiere lograr en ese tiempo y por qué este programa, en concreto. No es el statement: no describas la práctica en general. Si el material no lo dice, dejalo entre corchetes, como [completar: objetivo], en vez de inventarlo.",
  bio: "Es una bio: tercera persona, breve, con datos de trayectoria (formación, muestras, premios, residencias) tomados del CV, sin interpretar la obra.",
  other: "",
};

/** Cuts a text to `max` words at the last full sentence that fits (or at `max` words if not even one does). */
export function fitWords(text: string, max: number): string {
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
  if (words(text) <= max) return text;
  let out = "";
  for (const sentence of text.split(/(?<=[.!?…])\s+/)) {
    const next = out ? `${out} ${sentence}` : sentence;
    if (words(next) > max) break;
    out = next;
  }
  return out || text.split(/\s+/).filter(Boolean).slice(0, max).join(" ");
}

const clip = (s: string | null | undefined, n: number) => (s && s.length > n ? `${s.slice(0, n)}…` : s || "");

export function buildTextPrompt(ctx: TextCtx): { system: string; prompt: string } {
  const limit = ctx.section.max_words ? `Máximo ${ctx.section.max_words} palabras, sin pasarte: apuntá a ${Math.floor(ctx.section.max_words * 0.9)}.` : "Una página: entre 400 y 650 palabras.";
  const genre = textGenre(ctx.section);
  const others = (ctx.others ?? []).filter((o) => o.text.trim());
  const system = [
    "Escribís, junto con un artista, el texto que le pide una convocatoria de arte.",
    GENRE_GUIDE[genre],
    others.length ? "No repitas lo que ya dicen los otros textos de la postulación: este texto tiene que aportar otra cosa." : "",
    `${genre === "bio" ? "Tercera" : "Primera"} persona, en el idioma de las consignas, con la voz del artista: tomá su vocabulario y su forma de pensar de su statement y sus textos, sin pulirlos hasta volverlos genéricos.`,
    "Respondé cada consigna en el orden dado, como un texto continuo; sin títulos salvo que la consigna los pida.",
    "Concreto: obras, materiales, procesos, preguntas reales. Sin adjetivos grandilocuentes ni jerga curatorial vacía.",
    "Usá solo los datos provistos: no inventes obras, muestras, premios, lecturas ni intenciones.",
    "No nombres al jurado ni le hables. Lo que cada jurado hace en otros lados solo te dice qué mira: usalo para elegir qué destacar de lo que el artista ya hace, nunca para adaptar su práctica.",
    limit,
    "Devolvé solo el texto, en texto plano: sin markdown, sin títulos, sin asteriscos.",
  ].filter(Boolean).join("\n");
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
    others.length ? `Otros textos de esta postulación (no los repitas):\n${others.map((o) => `- ${o.title}:\n${clip(o.text, 1500)}`).join("\n")}` : "",
    ctx.current ? `Versión actual del texto:\n${ctx.current}` : "",
    ctx.note ? `Indicación del artista para esta versión: ${ctx.note}` : "",
  ].filter(Boolean).join("\n\n");
  return { system, prompt };
}
