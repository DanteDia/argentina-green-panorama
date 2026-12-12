import type { Lang } from "./i18n";
// The public pages of the art scene map (/arte/escena): a space's or a person's relationships, named from their side.
// Instagram tags and press mentions are left out: they say someone posted together, not that they work together.

type Edge = { source_id: string; target_id: string; relationship_type: string };
export type Section = { title: string; items: { id: string; name: string; type: string }[] };

// Collectors are public actors of the scene: who acquired, sold or donated whose work, read from museums' and fairs'
// announcements. A collection guessed from a scraped bio ("en_coleccion_de", 0.6) is not shown: see shownEdges.
// [type, title when the page's node is the source, title when it is the target, the same two in English], in the order
// they are shown. Types with the same title make one section ("Trabajó con")
const TYPES: [string, string, string, string, string][] = [
  ["representado_por", "Representado por", "Representa a", "Represented by", "Represents"],
  ["expuso_en", "Expuso en", "Expusieron acá", "Exhibited at", "Exhibited here"],
  ["premiado_en", "Premiado en", "Premiados", "Awarded at", "Award winners"],
  ["curo", "Curó", "Curado por", "Curated", "Curated by"],
  ["curo_a", "Curó a", "Curado por", "Curated the work of", "Curated by"],
  ["curado_por", "Curado por", "Curó a", "Curated by", "Curated the work of"],
  ["organiza", "Organiza", "Organizado por", "Organizes", "Organized by"],
  ["dirige", "Dirige", "Dirigido por", "Directs", "Directed by"],
  ["fundo", "Fundó", "Fundado por", "Founded", "Founded by"],
  ["participo_en", "Participó en", "Participaron", "Took part in", "Participants"],
  ["participa_en", "Participa en", "Participan", "Takes part in", "Current participants"],
  ["residencia_en", "Residencia en", "Hicieron residencia acá", "Residency at", "Residents"],
  ["vende_en", "Vende en", "Venden acá", "Sells at", "Sell here"],
  ["formado_en", "Se formó en", "Se formaron acá", "Trained at", "Trained here"],
  ["alumno_de", "Estudió con", "Alumnos", "Studied with", "Students"],
  ["docente_de", "Dio clases en", "Dieron clases acá", "Taught at", "Taught here"],
  ["trabaja_en", "Trabaja en", "Trabajan acá", "Works at", "Work here"],
  ["miembro_de", "Miembro de", "Miembros", "Member of", "Members"],
  ["jurado_de", "Jurado de", "Jurados", "Juror of", "Jurors"],
  ["colabora_con", "Trabajó con", "Trabajó con", "Worked with", "Worked with"],
  ["colaboro_con", "Trabajó con", "Trabajó con", "Worked with", "Worked with"],
  ["comparte_taller", "Trabajó con", "Trabajó con", "Worked with", "Worked with"],
  ["escribio_sobre", "Escribió sobre", "Escribieron sobre", "Wrote about", "Written about by"],
  ["adquirio_obra_de", "Adquirió obra de", "Obra adquirida por", "Acquired work by", "Work acquired by"],
  ["vendio_obra_de", "Vendió obra de", "Obra vendida por", "Sold work by", "Work sold by"],
  ["dono_a", "Donó a", "Donaciones de", "Donated to", "Donations from"],
  ["miembro_comite_adquisiciones", "Comité de adquisiciones de", "Comité de adquisiciones", "Acquisitions committee of", "Acquisitions committee"],
  ["es_titular_de", "Titular de", "Titular", "Holder of", "Holder"],
  ["adquirio_coleccion", "Adquirió la colección", "Adquirida por", "Acquired the collection", "Acquired by"],
  ["en_coleccion_de", "En la colección de", "Obra en su colección", "In the collection of", "Work in its collection"],
];

const OWNERSHIP = new Set(TYPES.slice(TYPES.findIndex(([t]) => t === "adquirio_obra_de")).map(([t]) => t));   // the last rows of TYPES
// Ties a model read in posts and web pages. 660 were judged by hand on 2026-12-12 (escena-arte, docs/casos): shows (82%) and
// representation (80%) fell under the 90% a public page asks for, so those two come only from the other sources.
const READ = new Set(["lectura-ig", "lectura-web"]);
const READ_TOO_OFTEN_WRONG = new Set(["expuso_en", "representado_por"]);
/** The ties a public page may show. Who owns whose work needs a source that said it (>= 0.75), never a scraped bio.
 *  "Curated" (curo_a, curado_por) holds when its target is a person, and where someone teaches when it is a place: without `categories` (node id -> category) none is shown. A place "curated by" someone comes back as that
 *  person curating there (curo), so their page says "Curó", not "Curó a". */
export const shownEdges = <E extends { target_id: string; relationship_type: string; confidence?: number | null; discovery_method?: string | null; source_id: string }>(edges: E[], categories?: Map<string, string | null>) =>
  edges.filter((e) => {
    const type = e.relationship_type, target = categories?.get(e.target_id);
    if (OWNERSHIP.has(type)) return (e.confidence ?? 0) >= 0.75;
    if (READ_TOO_OFTEN_WRONG.has(type)) return !READ.has(e.discovery_method ?? "");
    if (type === "curo_a" || type === "curado_por") return !!target && PEOPLE.has(target);
    if (type === "docente_de") return !!target && !PEOPLE.has(target);
    return true;
  }).map((e) => e.relationship_type === "curado_por" && !PEOPLE.has(categories?.get(e.source_id) ?? "")
    ? { ...e, source_id: e.target_id, target_id: e.source_id, relationship_type: "curo" } : e);

/** The relationship types a public page shows; the query asks only for these. */
export const SHOWN_TYPES = TYPES.map(([t]) => t);

export function relationSections(nodeId: string, edges: Edge[], names: Map<string, string>, lang: Lang = "es"): Section[] {
  const out: Section[] = [];
  for (const [type, esSource, esTarget, enSource, enTarget] of TYPES) {
    const [asSource, asTarget] = lang === "en" ? [enSource, enTarget] : [esSource, esTarget];
    for (const [title, mine, other] of [[asSource, "source_id", "target_id"], [asTarget, "target_id", "source_id"]] as const) {
      const seen = new Set<string>();
      const items = edges
        .filter((e) => e.relationship_type === type && e[mine] === nodeId)
        .map((e) => e[other])
        .filter((id) => names.has(id) && !seen.has(id) && seen.add(id))
        .map((id) => ({ id, name: names.get(id)!, type }));
      if (items.length) {
        const same = out.find((s) => s.title === title);   // "Trabajó con" reads the same from both sides
        if (same) same.items.push(...items.filter((i) => !same.items.some((x) => x.id === i.id)));
        else out.push({ title, items });
      }
    }
  }
  return out;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü" };

/** Scraped descriptions arrive with HTML entities ("contempor&#225;neo"); React would show them as typed. */
export const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : NAMED[e.toLowerCase()] ?? m);

/** The categories with a public page: spaces, artists, curators, critics, collectors and their collections, and the calls
 *  whose juries we read by hand. Media and private people are left out. */
/** Public pages of private people: shown with their sourced relationships, not their contact data. */
// gestores are often staff scraped from a venue's team page or patrons: a public page, but only Instagram as contact
export const PRIVATE_PEOPLE = new Set(["coleccionista", "critico", "gestor"]);
const PEOPLE = new Set(["artista", "curador", ...PRIVATE_PEOPLE]);

/** Where an artist or a place works, as its own profile says ("Rosario", "Madrid, España"). A city a reading inferred from
 *  posts is not shown: it is often where a show was. Nor is the map's `region`, which defaulted to CABA for everyone. */
export function baseCity(node: { categoria: string | null; extra: object | null }, lang: Lang): string | null {
  if (PRIVATE_PEOPLE.has(node.categoria ?? "")) return null;
  const base = (node.extra as { lectura?: { base?: { ciudad?: unknown; pais?: unknown; evidencia?: unknown } | null } } | null)?.lectura?.base;
  const city = base?.evidencia === "perfil" && typeof base.ciudad === "string" ? base.ciudad.trim() : "";
  if (!city) return null;
  return cityLabel(city, typeof base?.pais === "string" ? base.pais : "", lang);
}
/** "Rosario", but "Madrid, España": the country is said only abroad. */
export function cityLabel(city: string, code: string | null, lang: Lang): string {
  if (!code || code === "AR" || !/^[A-Z]{2}$/.test(code)) return city;
  const country = new Intl.DisplayNames([lang], { type: "region", fallback: "none" }).of(code);
  return country && !city.includes(country) ? `${city}, ${country}` : city;
}
// gestores (cultural managers, directors) and prizes are public actors too: a juror or a prize named in a profile links to its page
export const PUBLIC_CATEGORIES = ["galeria", "museo", "espacio", "centro_cultural", "fundacion", "institucion", "feria", "escuela", "artista", "curador", "critico", "gestor", "coleccionista", "coleccion", "convocatoria", "premio"];
// The directory's default list (no type chosen) is served at /arte/escena/tipo/espacios.
/** How many names a search or a filter of the directory lists. */
export const SEARCH_CAP = 60;
export const DEFAULT_TIPO = "espacios";
export const isTipo = (t: string | null | undefined): t is string => !!t && PUBLIC_CATEGORIES.includes(t);

/** Bios scraped from Instagram carry emails, phones and WhatsApp links: never on a public page. */
const YEAR = /^(19|20)\d\d$/;
// a run of 8+ digits is a phone unless every group in it is a year ("1998-2024 - 2025")
const phone = (m: string) => {
  const groups = m.match(/\d+/g) || [];
  return groups.join("").length >= 8 && !groups.every((g) => YEAR.test(g)) ? "" : m;
};
export const redactContacts = (s: string) =>
  s.replace(/[\w.+-]+\s*(?:@|[[(]\s*(?:at|arroba)\s*[\])])\s*[\w-]+\.[\w.-]+/gi, "")
    .replace(/(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\S*/gi, "")
    .replace(/\+?\(?\d[\d\s().\/-]{5,}\d(?:\s*(?:int\.?|interno)\s*\d+)?/gi, phone)
    .replace(/(^|[^\w@])@[\w.]{2,}/g, "$1")
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").trim();

/** A node's link is shown only when it is a web address, never a WhatsApp, phone or mail link. */
export const publicLink = (link: string | null) =>
  link && /^https?:\/\//i.test(link) && !/wa\.me|whatsapp\.com/i.test(link) ? link : null;

/** An Instagram handle from how it gets typed or scraped (@foo, instagram.com/foo/, a URL with ?igsh=…), or "" when it is not one. */
export function igHandle(v: unknown): string {
  const h = String(typeof v === "string" ? v : "").trim().replace(/^(https?:\/\/)?((www|m)\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "").toLowerCase();
  return /^[\w.]{1,30}$/.test(h) ? h : "";
}

export type ContactLine = { label: string; text: string; href?: string };

/** The contact block of a public page (shown by the owner's decision of 2026-11-26, to help the map grow). */
export function contactLines(c: Record<string, unknown> | null | undefined, lang: Lang = "es"): ContactLine[] {
  const en = lang === "en";
  if (!c) return [];
  // scraped fields arrive as strings, numbers or lists
  const str = (k: string) => { const v = c[k]; return (Array.isArray(v) ? v.filter((x) => typeof x === "string").join(",") : typeof v === "string" || typeof v === "number" ? String(v) : "").trim(); };
  const out: ContactLine[] = [];
  const mails = [...new Set([str("email"), ...str("emails").split(/[,;\s]+/), str("ig_email")]
    .map((m) => m.toLowerCase().replace(/^mailto:/, "").replace(/[.,;:]+$/, ""))
    .filter((m) => /^[^\s@?&]+@[\w.-]+\.[a-z]{2,}$/i.test(m)))];
  for (const m of mails) out.push({ label: "Mail", text: m, href: `mailto:${m}` });
  const tel = str("telefono");
  if (tel) {
    const first = (tel.split(/[\/,;]| y | o /)[0] || "").replace(/[^\d+]/g, "");   // a field may list several numbers
    out.push({ label: en ? "Phone" : "Teléfono", text: tel, ...(first.replace(/\D/g, "").length >= 6 ? { href: `tel:${first}` } : {}) });
  }
  const ig = igHandle(str("instagram"));
  if (ig) out.push({ label: "Instagram", text: `@${ig}`, href: `https://instagram.com/${ig}` });
  if (str("direccion")) out.push({ label: en ? "Address" : "Dirección", text: str("direccion") });
  if (str("horarios")) out.push({ label: en ? "Opening hours" : "Horarios", text: str("horarios") });
  return out;
}

const COMMON = new Set(["arte", "artes", "museo", "galería", "galeria", "espacio", "centro", "casa", "taller", "obra", "obras", "premio", "salón", "salon", "feria", "bienal", "fundación", "fundacion", "proyecto", "colectivo", "estudio", "buenos aires", "argentina"]);
export type Piece = string | { id: string; name: string };
/** Splits a bio so every name of a node it is linked to becomes a link: "Dirige BIENALSUR desde 2015" ->
 *  ["Dirige ", {id, name: "BIENALSUR"}, " desde 2015"]. Longest names first, whole words only, each name linked once. */
export function linkNames(text: string, people: { id: string; name: string }[]): Piece[] {
  // any case ("BIENALSUR" in a bio is the node "Bienalsur"), whole words, 4+ letters, and never a common word:
  // a stray node called "Arte" or "Museo" must not link every bio
  const named = [...new Map(people.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name.length >= 4 && !COMMON.has(p.name.toLowerCase())).map((p) => [p.name.toLowerCase(), p])).values()].sort((a, b) => b.name.length - a.name.length);
  if (!named.length) return [text];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${named.map((p) => esc(p.name)).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  const out: Piece[] = [], used = new Set<string>();
  let at = 0;
  for (const m of text.matchAll(re)) {
    const p = named.find((x) => x.name.toLowerCase() === m[0].toLowerCase());
    if (!p || used.has(p.id)) continue;
    if (!/\s/.test(p.name) && m[0][0] === m[0][0].toLowerCase()) continue;   // a one-word name links only as a proper noun: "Blanco", not "en blanco y negro"
    used.add(p.id);
    if (m.index! > at) out.push(text.slice(at, m.index));
    out.push({ id: p.id, name: m[0] });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
