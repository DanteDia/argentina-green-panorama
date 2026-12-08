/**
 * Puts back the Spanish accents an artist skipped while typing, only where the fix is certain.
 * Words that are right both ways (esta/está, como/cómo, publico/público) are never touched:
 * guessing there would add mistakes instead of fixing them.
 */

// Spanish-only spellings with no unaccented twin, in Spanish or in English
const WORDS: Record<string, string> = Object.fromEntries(
  ("también además después según través quizás país países economía tecnología fotografía cerámica cerámicas galería galerías " +
    "filosofía poesía teoría energía metodología antropología sociología psicología biología ecología arqueología música " +
    "artística artísticas artístico artísticos técnica técnicas técnico técnicos estética estético plástica plásticas plástico " +
    "gráfica gráficas gráfico política políticas político catálogo cámara línea líneas imágenes volúmenes académico académica " +
    "histórico histórica único única básico básica dinámica curaduría escenografía coreografía videografía " +
    "investigación japón bélgica")
    .split(" ").map((w) => [w.normalize("NFD").replace(/[́]/g, "").normalize("NFC"), w]),
);
// -sión words are also English words (vision, version, session): only fixed in text known to be Spanish
const SION = /sion$/;

function withCase(src: string, fixed: string) {
  if (src === src.toUpperCase()) return fixed.toUpperCase();
  if (src[0] === src[0].toUpperCase()) return fixed[0].toUpperCase() + fixed.slice(1);
  return fixed;
}

function fixWord(w: string, spanish: boolean) {
  const low = w.toLowerCase();
  if (WORDS[low]) return withCase(w, WORDS[low]);
  if (low.length > 4 && low.endsWith("cion")) return withCase(w, low.slice(0, -4) + "ción");
  if (spanish && low.length > 4 && SION.test(low)) return withCase(w, low.slice(0, -4) + "sión");
  return w;
}

export function fixAccents<T extends string | null | undefined>(text: T, lang?: "es" | "en"): T {
  if (!text || lang === "en") return text;
  const spanish = lang === "es";
  // links, emails and handles are names, not prose: a chunk holding any of these is left exactly as typed
  return text.split(/(\s+)/).map((chunk) =>
    /[/@_]|www\.|\.(com|org|net|ar|io)\b/i.test(chunk) ? chunk : chunk.replace(/[a-záéíóúüñ]+/gi, (w) => fixWord(w, spanish)),
  ).join("") as T;
}
