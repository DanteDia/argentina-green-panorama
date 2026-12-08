/**
 * Puts back the Spanish accents an artist skipped while typing, only where the fix is certain.
 * Words that are right both ways (esta/está, como/cómo, publico/público, catalogo/catálogo) are never touched:
 * guessing there would add mistakes instead of fixing them. Names (venues, institutions, work titles) are not passed here.
 */

// Spanish spellings whose unaccented form is not a word of its own in Spanish (no verb twin) or English
const WORDS = new Map(
  ("también además después según través quizás economía tecnología fotografía cerámica cerámicas galería galerías " +
    "filosofía poesía teoría energía metodología antropología sociología psicología biología ecología arqueología " +
    "artística artísticas artístico artísticos técnica técnicas técnico técnicos estética estético plástica plásticas plástico " +
    "política políticas político cámara imágenes volúmenes académico académica histórico histórica único única básico básica " +
    "dinámica curaduría escenografía coreografía videografía japón bélgica")
    .split(" ").map((w) => [w.normalize("NFD").replace(/́/g, "").normalize("NFC"), w] as const),
);
// English words that also end in -cion
const ENGLISH_CION = new Set(["scion", "suspicion", "coercion"]);

function withCase(src: string, fixed: string) {
  if (src === src.toLowerCase()) return fixed;
  if (src === src.toUpperCase()) return fixed.toUpperCase();
  return fixed[0].toUpperCase() + fixed.slice(1);
}

// names of places, accented whatever their position
const PLACES = new Set(["japon", "belgica"]);
// a capital inside a sentence marks a name ("Galeria Vermelho", "Fondazione per la Fotografia"): Portuguese and Italian spell those without the accent
const startsSentence = (before: string) => /(^|[.!?:¿¡\n])[\s"“«(]*$/.test(before);

function fixWord(w: string, spanish: boolean, first: boolean) {
  const low = w.toLowerCase();
  // mixed case (McCion, iPhone) is deliberate: left as typed
  if (w !== low && w !== w.toUpperCase() && w.slice(1) !== low.slice(1)) return w;
  const listed = WORDS.get(low);
  if (listed) return w === low || first || PLACES.has(low) ? withCase(w, listed) : w;
  if (low.length > 4 && low.endsWith("cion") && !ENGLISH_CION.has(low)) return withCase(w, low.slice(0, -4) + "ción");
  // -sión words are also English (vision, version, session): only in text known to be Spanish, and never -ssion
  if (spanish && low.length > 4 && low.endsWith("sion") && !low.endsWith("ssion")) return withCase(w, low.slice(0, -4) + "sión");
  return w;
}

export function fixAccents<T extends string | null | undefined>(text: T, lang?: "es" | "en"): T {
  if (!text || lang === "en") return text;
  const spanish = lang === "es";
  // links, emails, handles, hashtags and domains are names, not prose: a chunk holding any of them is left exactly as typed
  let before = "";
  return text.split(/(\s+)/).map((chunk) => {
    const out = /[/@_#]|www\.|[a-z0-9]\.[a-z]{2,}/i.test(chunk) ? chunk
      : chunk.replace(/[a-záéíóúüñ]+/gi, (w, i: number) => fixWord(w, spanish, startsSentence(before + chunk.slice(0, i))));
    before += chunk;
    return out;
  }).join("") as T;
}
