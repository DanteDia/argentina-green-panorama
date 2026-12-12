import { decodeEntities, igHandle, linkNames, publicLink, redactContacts, type Piece, type Section } from "./escena";
import type { Lang } from "./i18n";
// What an artist or a curator does and their dated career, from what a model read in their own posts and site
// (extra.lectura). Only the kinds that were at least 90% right when 300 were judged by hand on 2026-12-12 (escena-arte,
// docs/casos): no publications, no "otro". Only on people's pages: a place's reading speaks of its programme.

type Entry = { tipo?: unknown; nombre?: unknown; lugar?: unknown; fecha?: unknown; post?: unknown };
type Reading = { disciplinas?: unknown; temas?: unknown; trayectoria?: unknown };
type Node = { categoria: string | null; link: string | null; contact_info: Record<string, unknown> | null; extra: object | null };
export type CareerLine = { type: string; label: string; year: string; text: string; href: string };
export type LinkedLine = Omit<CareerLine, "text"> & { pieces: Piece[] };

const KINDS: Record<string, [string, string]> = {
  muestra_individual: ["Muestra individual", "Solo show"], muestra_colectiva: ["Muestra colectiva", "Group show"], muestra: ["Muestra", "Show"],
  premio: ["Premio", "Prize"], residencia: ["Residencia", "Residency"], feria: ["Feria", "Fair"], coleccion: ["Colección", "Collection"],
};
const DISCIPLINES: Record<string, [string, string]> = {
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
const MAX_THEMES = 6, THEME_WORDS = 5;

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** `part` inside `whole` as whole words: "Episodio I" is not inside "Episodio II". */
const within = (part: string, whole: string) => ` ${whole} `.includes(` ${part} `);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// A theme describes the work, but on a profile it reads as a statement about the person: gender, sexuality, religion, health,
// politics, origin. Any theme that touches one stays out, at the cost of some harmless ones ("arte y política").
const PERSONAL = new RegExp("(?<![a-z])(?:" + [
  "trans", "trans(?:genero|feminis|sexual|masculin)\\w*", "travest\\w*", "queer\\w*", "cuir\\w*", "gay\\w*", "lesb\\w*", "lg[bt]{2}\\w*", "maric\\w*", "homo(?:sex|ero)\\w*", "\\w*sexu\\w*", "sexo\\w*",
  "generos?", "disiden\\w*", "\\w*binari\\w*", "\\w*femin\\w*", "\\w*femen\\w*", "mascul\\w*", "mujer\\w*", "varon\\w*", "drag", "ballroom", "erot\\w*", "deseos?", "orgullo", "matern\\w*", "embaraz\\w*", "abort\\w*", "\\w*fertil\\w*",
  "\\w*relig\\w*", "catol\\w*", "\\w*cristian\\w*", "jud(?:i|e)\\w*", "islam\\w*", "musulm\\w*", "budis\\w*", "fe", "espirit\\w*", "sacr[oa]s?", "devocion\\w*", "santos?", "santer\\w*", "candombl\\w*", "oris?ha\\w*", "yoruba\\w*", "umbanda", "ex ?votos?", "evangel\\w*", "bibli(?:a|c)\\w*", "virgen\\w*", "iglesias?", "crucif\\w*", "martir\\w*", "liturg\\w*", "oracion\\w*", "holocaust\\w*", "chaman\\w*", "esoter\\w*", "ocultis\\w*",
  "enferm\\w*", "salud", "cancer", "vih", "sida", "discapac\\w*", "neurodi\\w*", "autis\\w*", "depresi\\w*", "trauma\\w*", "adicc\\w*", "psiqui\\w*", "locura", "hospital\\w*", "diabet\\w*", "aids", "alcoholi\\w*", "obesidad", "rehabilit\\w*", "protesis", "ortoped\\w*", "misofon\\w*", "suicid\\w*", "gestacion", "paternidad",
  "\\w*polit\\w*", "peronis\\w*", "kirchner\\w*", "\\w*fascis\\w*", "militan\\w*", "activis\\w*", "sionis\\w*", "antisionis\\w*", "palestin\\w*", "guevar\\w*", "comunis\\w*", "anarqu\\w*", "socialis\\w*",
  "indigen\\w*", "\\w*originari[oa]s", "mapuche\\w*", "afro\\w*", "negritud\\w*", "negr[oa]s", "raza\\w*", "\\w*raci(?:al|s)\\w*", "etni\\w*", "\\w*migra\\w*", "diaspor\\w*", "exili\\w*", "mestiz\\w*", "marron\\w*", "extranjer\\w*", "wichi\\w*", "guarani\\w*", "qom", "tehuelch\\w*", "yagan\\w*", "aymara\\w*", "quechua\\w*", "diaguita\\w*", "[kc]olla", "precolombin\\w*", "identi(?:dad|tar)\\w*",
].join("|") + ")(?![a-z])");

const reading = (n: Node): Reading | null =>
  n.categoria === "artista" || n.categoria === "curador" ? (n.extra as { lectura?: Reading } | null)?.lectura ?? null : null;

/** What they do, in plain words: up to 3 disciplines and up to 6 short themes. Themes exist only in Spanish. */
export function practice(n: Node, lang: Lang): { disciplines: string[]; themes: string[] } {
  const r = reading(n), seen = new Set<string>();
  const disciplines = list(r?.disciplinas).flatMap((d) => (typeof d === "string" && DISCIPLINES[d] ? [DISCIPLINES[d][lang === "en" ? 1 : 0]] : [])).slice(0, MAX_DISCIPLINES);
  const themes = list(r?.temas).filter((x): x is string => typeof x === "string").map((x) => redactContacts(decodeEntities(x)).replace(/\.$/, ""))
    .filter((x) => { const k = fold(x); return k && x.split(/\s+/).length <= THEME_WORDS && !PERSONAL.test(k) && !seen.has(k) && !!seen.add(k); })
    .slice(0, MAX_THEMES);
  return { disciplines, themes };
}

const SHOW = /^muestra/;
const UNTITLED = /^(?:(?:primera|nueva) )?(?:muestra|exposicion|exhibicion|solo show|group show) ?(?:individual|colectiva|grupal)?(?: anunciada| prevista)?$/;
const CURATING = /(?<![a-z])(?:co ?)?(?:curad|curator)/;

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
    if (!href || e.nombre.includes("@")) continue;   // "adquirida por @..." without the handle says nothing
    const nombre = redactContacts(decodeEntities(e.nombre)), name = fold(nombre);
    const lugar = typeof e.lugar === "string" ? redactContacts(decodeEntities(e.lugar)) : "", place = fold(lugar);
    let type = e.tipo;
    if (SHOW.test(type)) {
      // a curator's shows are mostly the ones they curated; on an artist's page one that names a curatorship may be too
      if (type === "muestra_individual" && n.categoria === "artista" && CURATING.test(name)) continue;
      if (n.categoria === "curador" || CURATING.test(name)) type = "muestra";
    }
    const untitled = SHOW.test(type) && UNTITLED.test(name);
    const text = (untitled ? [lugar] : [nombre, place && !within(place, name) ? lugar : ""]).filter(Boolean).join(" · ");
    if (!fold(text)) continue;
    const date = typeof e.fecha === "string" && /^(19|20)\d\d/.test(e.fecha) ? e.fecha : "";
    // the year only: a month is often the post's, not the show's
    const range = date.match(/^(\d{4})[-/](\d{4})$/);
    const line = { type, label: KINDS[type][lang === "en" ? 1 : 0], year: range ? `${range[1]}–${range[2]}` : date.slice(0, 4), text, href, date, name: untitled ? place : name, place };
    // two readings of one fact: same kind and year, one name inside the other, no different places
    const same = kept.findIndex((k) => k.type.slice(0, 7) === type.slice(0, 7) && k.year === line.year && (within(k.name, line.name) || within(line.name, k.name))
      && (!k.place || !place || within(k.place, place) || within(place, k.place)));
    if (same < 0) kept.push(line);
    else if (line.text.length > kept[same].text.length) kept[same] = line;
  }
  return kept.sort((a, b) => b.date.localeCompare(a.date)).map(({ type, label, year, text, href }) => ({ type, label, year, text, href }));
}

const TIE_OF: Record<string, string> = { muestra_individual: "expuso_en", muestra_colectiva: "expuso_en", muestra: "expuso_en", premio: "premiado_en", residencia: "residencia_en", feria: "participo_en", coleccion: "en_coleccion_de" };

/** Career and ties without saying a thing twice: names with a page are linked inside the line, and the tie the line tells
 *  leaves its section. A tie with a cited text of its own (`cited`) stays, and the line goes when that text has its year. */
export function mergeTies(lines: CareerLine[], sections: Section[], names: { id: string; name: string }[], cited: (type: string, id: string) => string | null | undefined): { career: LinkedLine[]; sections: Section[] } {
  const told = new Set<string>(), ties = new Set(sections.flatMap((s) => s.items.map((i) => `${i.type}:${i.id}`)));
  const career = lines.flatMap(({ text, ...l }) => {
    const pieces = linkNames(text, names);
    const mine = pieces.flatMap((p) => (typeof p === "string" ? [] : [p.id])).filter((id) => ties.has(`${TIE_OF[l.type]}:${id}`));
    if (mine.some((id) => l.year && cited(TIE_OF[l.type], id)?.includes(l.year))) return [];
    for (const id of mine) if (!cited(TIE_OF[l.type], id)) told.add(`${TIE_OF[l.type]}:${id}`);
    return [{ ...l, pieces }];
  });
  return { career, sections: sections.map((s) => ({ ...s, items: s.items.filter((i) => !told.has(`${i.type}:${i.id}`)) })).filter((s) => s.items.length) };
}
