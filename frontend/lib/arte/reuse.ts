/** What an artist already said, offered again so a new application doesn't start from zero. Nothing here calls the AI. */

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const wordsOf = (s: string) => new Set(plain(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2));

/** Each common option of a "fields of practice" question, with the words (ES and EN) that name it.
 *  ponytail: a word list, not a model; add words as real calls show options it misses. */
const PRACTICE: [RegExp, string[]][] = [
  [/paint/, ["pintura", "painting", "oleo", "acrilico", "acuarela"]],
  [/draw/, ["dibujo", "drawing", "grafito", "ilustracion"]],
  [/collage/, ["collage"]],
  [/sculpt/, ["escultura", "sculpture", "ceramica", "ceramic", "modelado"]],
  [/object/, ["objeto", "object"]],
  [/install/, ["instalacion", "installation", "site specific"]],
  [/photo/, ["fotografia", "foto", "photo", "photography"]],
  [/video/, ["video", "videoarte", "audiovisual"]],
  [/sound|audio/, ["sonido", "sound", "sonoro", "sonora", "audio", "musica"]],
  [/perform/, ["performance", "accion"]],
  [/new media|digital/, ["nuevos medios", "new media", "digital", "3d", "net art", "interactivo", "interactiva", "realidad virtual", "generativo", "generativa", "software", "codigo"]],
  [/textile/, ["textil", "textile", "tejido"]],
  [/print/, ["grabado", "printmaking", "serigrafia"]],
];

/** The options of a practice question (its label lists them in parentheses) that the artist's disciplines and
 *  techniques name, in the call's order; null when the question isn't one or nothing matches. */
export function practiceGuess(label: string, mediums: string[], techniques: (string | null)[]): string | null {
  if (!/practice|discipline|medium|media\b|disciplina|lenguaje|técnica|tecnica/i.test(label)) return null;
  const options = /\(([^()]*\/[^()]*)\)\s*$/.exec(label)?.[1].split("/").map((o) => o.trim()).filter(Boolean) ?? [];
  if (options.length < 3) return null;
  const artist = ` ${plain([...mediums, ...techniques.filter(Boolean)].join(" ")).replace(/[^a-z0-9]+/g, " ")} `;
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
