import { careerEntries, entryRole } from "./career";
import { CV_KINDS } from "./cv";
import { publicLink } from "./escena";
import { webLink } from "./guards";
import { cut, type DraftProfile, type GraphEdgeImport, type GraphNodeImport } from "./import-map";
import type { CvKind } from "./types";
// The CV an artist on the map is offered at onboarding: what was read in their own posts and site, then what only a tie
// says. They confirm it line by line, so a line must be worth reading: no mentions, no guesses about what a tie means.

type Line = DraftProfile["cv"][number];

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const within = (part: string, whole: string) => !!part && ` ${whole} `.includes(` ${part} `);

// All of these read the folded name.
const PRIZE = /\b(?:premios?|prizes?|awards?|concursos?)\b/;
const isGrant = (t: string) => /\b(?:becas?|becari[oa]|grants?|subsidio|mecenazgo)\b/.test(t) || (/\b(?:fondo|fellowship)\b/.test(t) && !PRIZE.test(t));
const SHOWN_IN = /\b(?:salon|bienal|biennial|biennale|trienal|triennial|documenta|manifesta|feria|arteba|pinta|art basel)\b/;
const POSTGRAD = /\b(?:maestria|master|masters|mfa|ma (?=en|in)|doctorad[oa]|doctorando|doctoranda|phd|posgrado|postgrado|especializacion)\b/;
const DEGREE = /\b(?:licenciatura|licenciad[oa]|profesorado|bfa|ba (?=en|in)|tecnicatura|bachillerato|graduad[oa]|egresad[oa])\b/;
const COURSE = /\b(?:taller|talleres|grupo de estudios?|clinicas?|cursos?|seminarios?|workshops?|laboratorio|lab|tutorias?|programa|con)\b/;
const SCHOOL = /\b(?:universidad|university|escuela|school|college|academia|academy|instituto|facultad|conservatorio)\b/;

const studied = (t: string): CvKind => (/^becas?\b/.test(t) ? "grant" : POSTGRAD.test(t) ? "postgrad" : !DEGREE.test(t) && COURSE.test(t) ? "course" : "education");

const CAREER: Record<string, CvKind> = { muestra_individual: "solo", muestra_colectiva: "group", muestra: "project", residencia: "residency", feria: "group", coleccion: "collection" };

function fromCareer(n: GraphNodeImport): Line[] {
  return careerEntries(n, true).map((e) => {
    const t = fold(e.title), [year, until] = e.year.split("–");
    const kind = e.type === "premio" ? (isGrant(t) ? "grant" : "prize") : e.type === "formacion" ? studied(t) : CAREER[e.type];
    return { kind, title: cut(e.title, 200), org: e.place ? cut(e.place, 200) : null, year: year || null, until: until || null, source: "graph", evidence: e.href };
  });
}

const VENUES = new Set(["galeria", "museo", "centro_cultural", "espacio", "feria"]);
const NOT_A_PLACE = new Set(["artista", "curador", "critico", "gestor", "coleccionista", "persona", "medio"]);
const READ = /^lectura-(?:ig|web)$/;

const WITH = "Formación con ";
/** Read from the words around a name in a scraped page: 7 of 19 lines were right on 2026-12-12. */
const scraped = (e: GraphEdgeImport) => e.discovery_method === "bio";
/** What a tie says on a CV, or null when it does not say enough. `note` goes after the name. */
function fromTie(e: GraphEdgeImport): { kind: CvKind; note?: string; title?: string } | null {
  const t = fold(e.target_nombre), role = fold(entryRole(e.description ?? null, "es") ?? e.description ?? ""), place = !NOT_A_PLACE.has(e.target_tipo);
  const chosen = /^seleccionad/.test(role), award = isGrant(t) ? "grant" : "prize";
  const guessed = scraped(e), named = isGrant(t) || PRIZE.test(t) || SHOWN_IN.test(t);
  switch (e.relationship_type) {
    // shows read in a post are told by the career, with their name and year; the tie alone was right 82% of the time
    case "expuso_en": return place && !READ.test(e.discovery_method ?? "") ? { kind: "group" } : null;
    case "participa_en": return place ? { kind: "group" } : null;
    case "premiado_en": case "premiado_por":   // a venue hosts a prize, it is not one
      return !place || VENUES.has(e.target_tipo) || (guessed && !named) ? null : /^mencion/.test(role) ? { kind: "prize", note: "mención" } : { kind: award };
    case "participo_en":
      if (/^residente/.test(role) || /\bresiden/.test(t)) return { kind: "residency" };
      if (/^(?:premio|mencion|beca)\b/.test(role)) return { kind: /^beca/.test(role) ? "grant" : "prize", note: /^mencion/.test(role) ? "mención" : undefined };
      if (SHOWN_IN.test(t) && !PRIZE.test(t)) return { kind: "group" };
      if (PRIZE.test(t)) return chosen ? { kind: "prize", note: "seleccionado/a" } : { kind: "group" };
      if (/\bfellowship\b/.test(t)) return { kind: "residency" };
      if (isGrant(t)) return { kind: "grant" };
      if (VENUES.has(e.target_tipo)) return { kind: "group" };
      return guessed && e.target_tipo !== "convocatoria" && e.target_tipo !== "programa" ? null : { kind: "residency" };
    case "residencia_en": return place ? { kind: "residency" } : null;
    case "en_coleccion_de": return { kind: "collection" };
    case "formado_en": return SCHOOL.test(t) || !VENUES.has(e.target_tipo) ? { kind: "education" } : null;
    case "alumno_de": return SCHOOL.test(t) ? { kind: "education" } : { kind: "course", title: WITH + e.target_nombre };
    default: return null;
  }
}
/** The ties fromTie reads: the query asks only for these. */
export const CV_TIES = ["premiado_en", "premiado_por", "participo_en", "residencia_en", "expuso_en", "participa_en", "formado_en", "alumno_de", "en_coleccion_de"];

const ORDER = new Map(CV_KINDS.map(([k], i) => [k, i]));
const sameYear = (a: string | null | undefined, b: string | null | undefined) => !a || !b || a === b;

const STUDIES: CvKind[] = ["education", "postgrad", "course"], SHOWS: CvKind[] = ["solo", "group"], AWARDS: CvKind[] = ["prize", "grant", "group"];
const family = (k: CvKind) => [STUDIES, SHOWS, AWARDS].find((f) => f.includes(k)) ?? [k];

/** The lines to offer, by CV section and newest first. A tie is left out when a line already names its place for that year. */
export function draftCv(n: GraphNodeImport): Line[] {
  const out = fromCareer(n), told = [...out], hasShows = told.some((l) => SHOWS.includes(l.kind));
  const rank = (e: GraphEdgeImport) => CV_TIES.indexOf(e.relationship_type) + (e.fecha ? 0 : CV_TIES.length) + (scraped(e) ? 2 * CV_TIES.length : 0);   // scraped last, dated first, and the prize before having taken part
  for (const e of n.edges.filter((x) => !told.length || !scraped(x)).sort((a, b) => rank(a) - rank(b))) {
    const said = fromTie(e), name = fold(e.target_nombre).replace(/ (?:19|20)\d\d$/, ""), year = e.fecha?.match(/^(?:19|20)\d\d/)?.[0] ?? null;
    const won = e.relationship_type === "premiado_en" || (e.relationship_type === "premiado_por" && (PRIZE.test(name) || SHOWN_IN.test(name)));   // by an organiser: the line that names it is the fact
    const tells = (l: Line) => !won || l.kind === "prize" || l.kind === "grant";   // having shown there does not say they won
    if (!said || !name || out.some((l) => tells(l) && sameYear(l.year, year) && (within(name, fold(l.title)) || within(name, fold(l.org ?? ""))))) continue;
    if (hasShows && !year && said.kind === "group") continue;   // a place alone, next to shows with a name and a year
    const evidence = publicLink(e.source ?? null) ?? undefined, post = !!evidence?.includes("/p/");
    // one post, one fact: the tie names the prize's organiser, or the tutors of a programme
    if (post && told.some((l) => tells(l) && l.evidence === evidence && family(said.kind).includes(l.kind) && sameYear(l.year, year))) continue;
    const classmate = post && said.title && out.find((l) => l.evidence === evidence && l.title.startsWith(WITH));
    if (classmate) { classmate.title = cut(`${classmate.title}, ${e.target_nombre}`, 200); continue; }
    const title = said.title ?? `${e.target_nombre}${said.note ? ` (${said.note})` : ""}`;
    out.push({ kind: said.kind, title: cut(title, 200), org: said.title ? null : cut(e.target_nombre, 200), year, until: null, source: "graph", evidence, ...(scraped(e) ? { unsure: true } : {}) });
  }
  return out.sort((a, b) => ORDER.get(a.kind)! - ORDER.get(b.kind)! || (b.year ?? "").localeCompare(a.year ?? ""));
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? cut(v.trim(), 200) : null);
const aYear = (v: unknown) => (typeof v === "string" && /^(?:19|20)\d\d$/.test(v) ? v : null);
/** The draft comes back from the browser: only what the CV table takes, as rows. */
export function cleanCvLines(lines: unknown) {
  return (Array.isArray(lines) ? lines.slice(0, 200) : []).flatMap((l) => {
    const title = text(l?.title);
    return title && ORDER.has(l.kind) ? [{ kind: l.kind as CvKind, title, org: text(l.org), year: aYear(l.year), until: aYear(l.until), link: typeof l.evidence === "string" && l.evidence.length <= 1000 ? webLink(l.evidence) : null, source: l.source === "graph" ? "graph" : "import" }] : [];
  });
}

/** The lines a CV does not have yet, each once. A salon entered in two years is two lines; with one year unknown, the same one. */
export function newCvLines<T extends { kind: string; title: string; year?: string | null }>(lines: T[], have: { kind: string; title: string; year?: string | null }[]): T[] {
  const seen = [...have];
  return lines.filter((l) => !seen.some((h) => h.kind === l.kind && fold(h.title) === fold(l.title) && sameYear(h.year, l.year)) && !!seen.push(l));
}
