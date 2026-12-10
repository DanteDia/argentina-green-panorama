/** What an artist already said, offered again so a new application doesn't start from zero. Nothing here calls the AI. */

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
// filler that every question shares ("please describe your…"): ranking on it puts the wrong text first
const FILLER = new Set(["your", "please", "describe", "brief", "short", "write", "about", "what", "which", "this", "that", "with", "from", "tell", "share",
  "para", "sobre", "breve", "tuyo", "tuya", "este", "esta", "describi", "contanos", "escribi", "cual", "cuales", "como", "porque"]);
const wordsOf = (s: string) => new Set(plain(s).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !FILLER.has(w)));

/** Each common option of a "fields of practice" question, with the words (ES and EN) that name it.
 *  ponytail: a word list, not a model; add words as real calls show options it misses. */
const PRACTICE: [RegExp, string[]][] = [
  [/\bpainting/, ["pintura", "painting", "oleo", "acrilico", "acuarela"]],
  [/\bdrawing/, ["dibujo", "drawing", "grafito", "ilustracion"]],
  [/\bcollage/, ["collage"]],
  [/\bsculpture/, ["escultura", "sculpture", "ceramica", "ceramic", "modelado"]],
  [/\bobject/, ["objeto", "object"]],
  [/\binstallation/, ["instalacion", "installation", "site specific"]],
  [/\bphoto/, ["fotografia", "foto", "photo", "photography"]],
  [/\b(video|audiovisual)\b/, ["video", "videoarte", "audiovisual"]],
  [/\b(sound|audio)\b/, ["sonido", "sound", "sonoro", "sonora", "audio", "musica"]],
  [/\bperformance/, ["performance"]],
  // only words that name the medium itself: "digital" alone also qualifies photography or printing
  [/\b(new media|digital art|digital)\b/, ["nuevos medios", "new media", "arte digital", "digital art", "3d", "net art", "interactivo", "interactiva", "realidad virtual", "generativo", "generativa", "software", "codigo"]],
  [/\btextile/, ["textil", "textile", "tejido"]],
  [/\bprint/, ["grabado", "printmaking", "serigrafia"]],
];

/** The options of a practice question (its label lists them in parentheses) that the artist's disciplines and
 *  techniques name, in the call's order; null when the question isn't one or nothing matches. */
export function practiceGuess(label: string, mediums: string[], techniques: (string | null)[]): string | null {
  if (!/practice|discipline|medium|media\b|disciplina|lenguaje|técnica|tecnica/i.test(label)) return null;
  const options = /\(([^()]*\/[^()]*)\)\s*$/.exec(label)?.[1].split("/").map((o) => o.trim()).filter(Boolean) ?? [];
  if (options.length < 3) return null;
  // each word also in the singular, so "Instalaciones" or "Paintings" read like "instalacion" and "painting"
  const said = plain([...mediums, ...techniques.filter(Boolean)].join(" ")).split(/[^a-z0-9]+/).filter(Boolean)
    .map((w) => (w.endsWith("ones") ? w.slice(0, -2) : w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
  const artist = ` ${said.join(" ")} `;
  const picked = options.filter((o) => {
    const words = PRACTICE.find(([re]) => re.test(plain(o)))?.[1] ?? [];
    return words.some((w) => artist.includes(` ${w} `));
  });
  return picked.length ? picked.join(", ") : null;
}

export interface PastText { label: string; title: string; text: string; at: string }

/** Texts written before (the profile's and other applications'), for the same kind of question first, then newest;
 *  empty ones and repeats dropped, at most 6. */
export function pastTexts(title: string, past: PastText[]): PastText[] {
  const want = wordsOf(title);
  const score = (p: PastText) => [...wordsOf(p.title)].filter((w) => want.has(w)).length;
  const seen = new Set<string>();
  return past.filter((p) => p.text.trim())
    .sort((a, b) => score(b) - score(a) || b.at.localeCompare(a.at))
    .filter((p) => { const k = p.text.trim(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 6);
}
