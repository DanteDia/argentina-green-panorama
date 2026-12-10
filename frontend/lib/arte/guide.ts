// "Pensarlo conmigo": for the hard questions of a call (goals, motivation, a project), the AI does not write the text.
// It reads the call like a curator (a few tips on what this program takes) and asks like a counselor (small personal
// questions answered in a line). Then it joins the artist's own answers into the text, adding no ideas of its own.
import type { TextSection } from "./template";
import type { TextCtx } from "./template-text";

const clip = (s: string | null | undefined, n: number) => (s && s.length > n ? `${s.slice(0, n)}…` : s || "");
const MAX_TIPS = 3, MAX_QUESTIONS = 5;

export interface Guide { tips: string[]; questions: string[] }

export function buildGuidePrompt(ctx: TextCtx & { alumni: { name: string; context: string[] }[] }): { system: string; prompt: string } {
  const system = [
    "Acompañás a un artista a responder una pregunta difícil de una convocatoria. No escribas el texto ni ejemplos de respuesta: el pensamiento es del artista.",
    "Mirás como curador: qué toma este programa, qué lee el jurado, qué tienen en común quienes ya participaron. De ahí salen hasta 3 consejos breves y concretos para esta pregunta.",
    "Preguntás como consejero: entre 3 y 5 preguntas chicas, personales y concretas, abiertas (no de sí o no, y sin sugerir la respuesta), que se contestan en una línea y que juntas responden la pregunta grande. Ancladas en lo que el artista ya hace (sus obras, su statement), nunca genéricas.",
    "No nombres al jurado ni a participantes anteriores en lo que devolvés. Escribí en el idioma en que te habla el artista (español), aunque la pregunta esté en otro.",
    "Devolvé exactamente este formato, sin nada más:\nCONSEJOS:\n- …\nPREGUNTAS:\n- …",
  ].join("\n");
  const t = ctx.texts;
  const prompt = [
    `Convocatoria: ${ctx.program.name}${ctx.program.organizer ? ` (${ctx.program.organizer})` : ""}`,
    `Descripción: ${clip(ctx.program.description, 1500) || "—"}`,
    ctx.program.benefit ? `Qué ofrece: ${ctx.program.benefit}` : "",
    `La pregunta: ${ctx.section.title}${ctx.section.prompts.length ? `\n${ctx.section.prompts.map((p) => `- ${p}`).join("\n")}` : ""}${ctx.section.max_words ? `\n(máximo ${ctx.section.max_words} palabras)` : ""}`,
    `Artista: ${ctx.profile.name}. Medios: ${ctx.profile.mediums.join(", ") || "—"}. Temas: ${ctx.profile.themes.join(", ") || "—"}.`,
    `Statement:\n${t.statement?.es || t.statement?.en || "—"}`,
    `Obras:\n${ctx.works.slice(0, 12).map((w) => `- ${w.title} (${[w.year, w.technique].filter(Boolean).join(", ") || "s/d"})${w.concept ? `: ${clip(w.concept, 200)}` : ""}`).join("\n") || "—"}`,
    ctx.jury.length ? `Jurado y qué hace en otros lados:\n${ctx.jury.map((j) => `- ${j.name}: ${j.context.join("; ") || "sin datos"}`).join("\n")}` : "",
    ctx.alumni.length ? `Quienes ya participaron y qué hacen:\n${ctx.alumni.slice(0, 15).map((a) => `- ${a.name}: ${a.context.join("; ") || "sin datos"}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
  return { system, prompt };
}

/** The model's tips and questions, or null when it gave no questions. */
export function parseGuide(text: string): Guide | null {
  const part = (name: string) => {
    const m = new RegExp(`\\**${name}:?\\**[ \\t]*([\\s\\S]*?)(?=\\n\\**[A-ZÁÉÍÓÚ]{5,}:|$)`).exec(text);
    return (m?.[1] ?? "").split("\n").map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);
  };
  const questions = part("PREGUNTAS").slice(0, MAX_QUESTIONS);
  return questions.length ? { tips: part("CONSEJOS").slice(0, MAX_TIPS), questions } : null;
}

/** Joins the artist's answers into the section's text. Unanswered questions are left out. */
export function buildAssemblePrompt(section: TextSection, questions: string[], replies: string[]): { system: string; prompt: string } {
  const system = [
    "Armás el texto de una convocatoria usando solo lo que el artista respondió, con sus palabras.",
    "Las preguntas son solo contexto: no tomes de ellas nada que el artista no haya dicho con sus palabras.",
    "No agregues ideas, obras, datos ni intenciones que no estén en sus respuestas. Podés ordenar, unir con conectores, sacar repeticiones y corregir ortografía.",
    "Primera persona, en el idioma de la pregunta de la convocatoria: si está en inglés, traducí sus respuestas con fidelidad, sin embellecerlas.",
    section.max_words ? `Máximo ${section.max_words} palabras.` : "Breve: lo que sus respuestas den, sin estirarlo.",
    "Devolvé solo el texto, en texto plano.",
  ].join("\n");
  const pairs = questions.map((q, i) => [q, (replies[i] ?? "").trim()]).filter(([, r]) => r);
  const prompt = [
    `Pregunta de la convocatoria: ${section.title}${section.prompts.length ? `\n${section.prompts.map((p) => `- ${p}`).join("\n")}` : ""}`,
    `Respuestas del artista:\n${pairs.map(([q, r]) => `- ${q}\n  ${r}`).join("\n")}`,
  ].join("\n\n");
  return { system, prompt };
}
