import { decodeEntities, igHandle, linkNames, publicLink, redactContacts, type Piece, type Section } from "./escena";
import type { Lang } from "./i18n";
import { THEME_WORDS } from "./theme-words";
// What an artist or a curator does and their dated career, from what a model read in their own posts and site
// (extra.lectura). Only the kinds that were at least 90% right when 300 were judged by hand on 2026-12-12 (escena-arte,
// docs/casos): no publications, no "otro". Only on people's pages: a place's reading speaks of its programme.

type Entry = { tipo?: unknown; nombre?: unknown; lugar?: unknown; fecha?: unknown; post?: unknown };
type Reading = { disciplinas?: unknown; temas?: unknown; trayectoria?: unknown };
type Node = { categoria: string | null; link: string | null; contact_info: Record<string, unknown> | null; extra: object | null; nombre?: string };
/** `name`: the folded title, to compare with a tie's own text. */
export type CareerLine = { type: string; label: string; year: string; text: string; href: string; name: string };
export type LinkedLine = Omit<CareerLine, "text" | "name"> & { pieces: Piece[] };

const KINDS: Record<string, [string, string]> = {
  muestra_individual: ["Muestra individual", "Solo show"], muestra_colectiva: ["Muestra colectiva", "Group show"], muestra: ["Muestra", "Show"],
  premio: ["Premio", "Prize"], residencia: ["Residencia", "Residency"], feria: ["Feria", "Fair"], coleccion: ["Colección", "Collection"],
};
export const DISCIPLINES: Record<string, [string, string]> = {
  pintura: ["pintura", "painting"], dibujo: ["dibujo", "drawing"], grabado: ["grabado", "printmaking"], escultura: ["escultura", "sculpture"],
  instalacion: ["instalación", "installation"], fotografia: ["fotografía", "photography"], video: ["video", "video"], performance: ["performance", "performance"],
  arte_textil: ["arte textil", "textile art"], ceramica: ["cerámica", "ceramics"], arte_digital: ["arte digital", "digital art"], arte_sonoro: ["arte sonoro", "sound art"],
  arte_objeto: ["arte objeto", "object art"], collage: ["collage", "collage"], ilustracion: ["ilustración", "illustration"], muralismo: ["muralismo", "murals"],
  arte_conceptual: ["arte conceptual", "conceptual art"], arte_publico: ["arte público", "public art"], bioarte: ["bioarte", "bio art"],
  arte_y_tecnologia: ["arte y tecnología", "art and technology"], libro_de_artista: ["libro de artista", "artist's books"], animacion: ["animación", "animation"],
  cine_experimental: ["cine experimental", "experimental film"], joyeria_contemporanea: ["joyería contemporánea", "contemporary jewelry"],
  diseno: ["diseño", "design"], arquitectura: ["arquitectura", "architecture"], curaduria: ["curaduría", "curating"], escritura: ["escritura", "writing"],
};
const MAX_DISCIPLINES = 3;   // the first ones are what the account is mostly about; the later ones were not checked
const MAX_THEMES = 6, WORDS = 5;

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** `part` inside `whole` as whole words: "Episodio I" is not inside "Episodio II". */
const within = (part: string, whole: string) => ` ${whole} `.includes(` ${part} `);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const reading = (n: Node): Reading | null =>
  n.categoria === "artista" || n.categoria === "curador" ? (n.extra as { lectura?: Reading } | null)?.lectura ?? null : null;

/** What they do, in plain words: up to 3 disciplines and up to 6 short themes. Themes exist only in Spanish. */
export function practice(n: Node, lang: Lang): { disciplines: string[]; themes: string[] } {
  const r = reading(n), seen = new Set<string>();
  const disciplines = list(r?.disciplinas).flatMap((d) => (typeof d === "string" && DISCIPLINES[d] ? [DISCIPLINES[d][lang === "en" ? 1 : 0]] : [])).slice(0, MAX_DISCIPLINES);
  const themes = list(r?.temas).filter((x): x is string => typeof x === "string").map((x) => redactContacts(decodeEntities(x)).replace(/\.$/, ""))
    .filter((x) => { const k = fold(x); return k && x.split(/\s+/).length <= WORDS && k.split(" ").every((w) => THEME_WORDS.has(w)) && !seen.has(k) && !!seen.add(k); })
    .slice(0, MAX_THEMES);
  return { disciplines, themes };
}

const SHOW = /^muestra/;
const UNTITLED = /^(?:(?:primera|nueva) )?(?:muestra|exposicion|exhibicion|solo show|group show) ?(?:individual|colectiva|grupal)?(?: anunciada| prevista)?$/;
// All of these read the folded name.
const CURATING = /\b(?:co ?)?(?:curadur\w*|curadora?s?|curatorial|curator|comisari\w*|curad[oa]s? por)\b/;
const CURATED_BY = /\b(?:(?:curaduria|comisariado) de|(?:curad|comisariad)[oa]s? por) ((?!el\b|ella\b)\w+(?: \w+)?)/;
// another role at the thing named: a juror has not won the prize, whoever runs or teaches at a residency was not a resident
const ROLE = /(?<!\b(?:del|de|el) )\bjurad[oa]s?\b|\b(?:co ?)?(?:organizador\w*|coordina(?:cion|dor\w*)|fundador\w*)\b|\bco organizacion\b|\borganizacion y curaduria\b|\bdocente\b|\bcomo director\w*|\bdireccion (?:artistica|general|del?)\b|\bcobertura para\b|\bmontaje de la muestra\b|\basistencia(?: de curaduria.*)?$|\bproduccion$|\btexto (?:curatorial|critico|de sala)\b/;
const NOT_WON = /\bparticipa\w*|\bpreselec\w*/;
const ANNOUNCED = /\b(?:proxim[oa]|previst[oa]|anunciad[oa])\b/;
/** Curated by someone else, so the show is theirs: "(curaduría de Ana Ruiz)". Not "curaduría de «Coro»", a show they curated. */
const curatedByOther = (raw: string, name: string, own: string) => {
  const by = name.match(CURATED_BY)?.[1].split(" ");
  return !!by && !by.some((w) => w.length > 2 && within(w, own)) && !/(?:de|por)\s*[«"“'‘]/i.test(raw);
};

/** Their career, newest first, each line with the public page it was read from; a line without one is left out. */
export function careerLines(n: Node, lang: Lang): CareerLine[] {
  const ig = igHandle(n.contact_info?.instagram);
  const source = (post: unknown) =>
    post === "web" ? publicLink(n.link) : post === "perfil" ? (ig ? `https://instagram.com/${ig}` : null)
      : typeof post === "string" && /^[\w-]{5,}$/.test(post) ? `https://instagram.com/p/${post}` : null;
  const kept: (CareerLine & { date: string; name: string; place: string })[] = [];
  for (const e of list(reading(n)?.trayectoria) as Entry[]) {
    if (!e || typeof e.nombre !== "string" || typeof e.tipo !== "string" || !Object.hasOwn(KINDS, e.tipo)) continue;
    const href = source(e.post);
    if (!href || /(^|[^\w@])@[\w.]{2,}/.test(e.nombre)) continue;   // "adquirida por @..." without the handle says nothing
    const nombre = redactContacts(decodeEntities(e.nombre)), name = fold(nombre);
    const lugar = typeof e.lugar === "string" ? redactContacts(decodeEntities(e.lugar)) : "", place = fold(lugar);
    let type = e.tipo;
    const byOther = curatedByOther(nombre, name, fold(n.nombre ?? "")), curated = CURATING.test(name) && !byOther;
    if (SHOW.test(type)) {
      if (n.categoria === "curador") type = "muestra";   // mostly the ones they curated
      else if (ROLE.test(name) || (curated && type === "muestra_individual")) continue;   // someone else's show
      else if (curated) type = "muestra";
    } else if (ROLE.test(name) || (curated && !(type !== "feria" && /\bcuratorial\b/.test(name))) || (type === "premio" && NOT_WON.test(name))) continue;
    const untitled = SHOW.test(type) && UNTITLED.test(name);
    const text = (untitled ? [lugar] : [nombre, place && !within(place, name) ? lugar : ""]).filter(Boolean).join(" · ");
    if (!fold(text)) continue;
    if (type === "coleccion" && /\bcoleccion (?:privada|particular)\b/.test(name)) continue;   // names a private collector
    const date = typeof e.fecha === "string" && /^(19|20)\d\d/.test(e.fecha) ? e.fecha : "";
    if (!date && ANNOUNCED.test(name)) continue;
    // the year only: a month is often the post's, not the show's
    const range = date.match(/^(\d{4})[-/](\d{4})$/);
    const line = { type, label: KINDS[type][lang === "en" ? 1 : 0], year: range ? `${range[1]}–${range[2]}` : date.slice(0, 4), text, href, date, name: untitled ? place : name, place };
    // two readings of one fact: same kind and year, one name inside the other, no different places
    const same = kept.findIndex((k) => k.type.slice(0, 7) === type.slice(0, 7) && k.year === line.year && (within(k.name, line.name) || within(line.name, k.name))
      && (!k.place || !place || within(k.place, place) || within(place, k.place)));
    if (same < 0) kept.push(line);
    else if (line.text.length > kept[same].text.length) kept[same] = line;
  }
  return kept.sort((a, b) => b.date.localeCompare(a.date)).map(({ type, label, year, text, href, name }) => ({ type, label, year, text, href, name }));
}

const SHOWN = ["expuso_en"];
const TIES_OF: Record<string, string[]> = { muestra_individual: SHOWN, muestra_colectiva: SHOWN, muestra: SHOWN, premio: ["premiado_en"], residencia: ["residencia_en"], feria: ["participo_en", "participa_en", "expuso_en"], coleccion: ["en_coleccion_de"] };
/** Getting into the open call a line names. Only a call: taking part in something else at the same venue is another fact. */
const ENTERED = ["premiado_en", "participo_en"], GRANTED = new Set(["premio", "residencia"]);

/** Career and ties without saying a thing twice: names with a page are linked inside the line, and the tie the line tells
 *  leaves its section. A tie with a cited text of its own stays, and the line goes only when that text says the same: its title and year. */
export function mergeTies(lines: CareerLine[], sections: Section[], names: { id: string; name: string; call?: boolean }[], cited: (type: string, id: string) => string | null | undefined): { career: LinkedLine[]; sections: Section[] } {
  const calls = new Set(names.filter((n) => n.call).map((n) => n.id));
  const told = new Set<string>(), ties = new Set(sections.flatMap((s) => s.items.map((i) => `${i.type}:${i.id}`)));
  const career = lines.flatMap(({ text, name, ...l }) => {
    const pieces = linkNames(text, names);
    const mine = pieces.flatMap((p) => (typeof p === "string" ? [] : [...TIES_OF[l.type], ...(GRANTED.has(l.type) && calls.has(p.id) ? ENTERED : [])].map((type) => ({ type, id: p.id })))).filter((x) => ties.has(`${x.type}:${x.id}`));
    if (mine.some((x) => { const c = cited(x.type, x.id); return !!c && !!l.year && c.includes(l.year) && within(name, fold(c)); })) return [];
    for (const x of mine) if (!cited(x.type, x.id)) told.add(`${x.type}:${x.id}`);
    return [{ ...l, pieces }];
  });
  return { career, sections: sections.map((s) => ({ ...s, items: s.items.filter((i) => !told.has(`${i.type}:${i.id}`)) })).filter((s) => s.items.length) };
}

const ROLES: Record<string, string> = { Premio: "Award", "Mención": "Honourable mention", Beca: "Grant", "Seleccionado/a": "Selected", Residente: "Resident", Participante: "Participant" };
/** What a tie read from a career says happened ("Premio (2025) · Mención (2021)"): the pipeline's own words only, never text from a post. */
export function entryRole(description: string | null, lang: Lang): string | null {
  const parts = (description || "").split(" · ").map((p) => p.match(/^(.+?)( \((?:19|20)\d\d\))?$/));
  if (!parts.every((m) => m && Object.hasOwn(ROLES, m[1]))) return null;
  return parts.map((m) => `${lang === "en" ? ROLES[m![1]] : m![1]}${m![2] ?? ""}`).join(" · ");
}
