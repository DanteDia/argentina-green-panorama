import { practice } from "./career";
import { draftCv } from "./cv-draft";
import { practiceOf } from "./similarity";
import type { ArteProfile, CvItem } from "./types";

export interface IgProfile { username: string; full_name?: string; biography?: string; external_url?: string; public_email?: string; follower_count?: number; pk?: string | number }
export interface SiteImport { url: string; text: string; images: string[]; pages: string[] }
export interface GraphEdgeImport { relationship_type: string; target_nombre: string; target_tipo: string; fecha: string | null; description?: string | null; discovery_method?: string | null; source?: string | null }
export interface GraphNodeImport {
  id: string; nombre: string; categoria: string | null; descripcion: string | null; link: string | null;
  extra: { nacimiento?: string; lugar_nacimiento?: string; vive_en?: string; lectura?: object | null };
  contact_info: { instagram?: string; email?: string };
  edges: GraphEdgeImport[];
}
export interface IgPost { code: string; caption: string; image: string; year: string | null }
export interface DraftWork { title: string; image_url: string; source: string; description?: string; year?: string | null; technique?: string; dimensions?: string }
export interface DraftProfile {
  profile: Partial<ArteProfile>;
  texts: { bio_short?: string; bio_long?: string; statement?: string };
  cv: (Pick<CvItem, "kind" | "title" | "org" | "year" | "until" | "source"> & { evidence?: string; unsure?: boolean })[];
  works: DraftWork[];
  graphNodeId: string | null;
  /** The artist already has works: they are bringing more, so nothing is preselected and they land back on Obras. */
  returning?: boolean;
  /** Their CV already has lines, perhaps some deleted on purpose: what we found is offered unticked. */
  hasCv?: boolean;
  /** They were here before: disciplines and themes found now may be ones they took out, so they are offered unselected. */
  onboarded?: boolean;
  /** Instagram numeric id, so the page can ask for the artist's follows in the background after the draft is shown. */
  igPk?: string;
  warnings: string[];
  sources: string[];
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/** Longest coherent passage of the site text (a bio, usually), capped. */
function bioFromSite(text: string): string | undefined {
  const parrafos = text.split(/\n{2,}|(?<=\.)\s{2,}/).map((p) => p.replace(/\s+/g, " ").trim()).filter((p) => p.length > 80 && /[a-záéíóú]{4,}/.test(p));
  const best = parrafos.sort((a, b) => b.length - a.length)[0] || (text.replace(/\s+/g, " ").trim().length > 80 ? text.replace(/\s+/g, " ").trim() : undefined);
  return best?.slice(0, 1600);
}

/** The artist's recent posts from the media API: first slide of a carousel, the largest image up to ~1100px, caption and year. */
export function igPosts(items: unknown[]): IgPost[] {
  type Cand = { url?: string; width?: number };
  type Media = { code?: string; taken_at?: number; caption?: { text?: string } | string | null; image_versions2?: { candidates?: Cand[] }; carousel_media?: Media[]; media?: Media };
  const out: IgPost[] = [];
  for (const it of items as Media[]) {
    const m = it?.media ?? it;
    const cands = [...((m?.carousel_media?.[0] ?? m)?.image_versions2?.candidates ?? [])].filter((c) => c.url).sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
    const best = (cands.filter((c) => (c.width ?? 0) <= 1100).pop() ?? cands.pop())?.url;
    if (!m?.code || !best) continue;
    const caption = typeof m.caption === "string" ? m.caption : m.caption?.text ?? "";
    out.push({ code: m.code, caption, image: best, year: m.taken_at ? String(new Date(m.taken_at * 1000).getUTCFullYear()) : null });
  }
  return out;
}

/** Rows for arte_follows: one per account. The API repeats accounts across pages, and a repeated key fails the whole upsert. */
export function followRows(userId: string, follows: { username: string; full_name?: string }[], nodeByHandle: Map<string, string>) {
  const seen = new Map<string, { user_id: string; handle: string; full_name: string | null; node_id: string | null }>();
  for (const f of follows) {
    const handle = f.username.toLowerCase();
    if (!seen.has(handle)) seen.set(handle, { user_id: userId, handle, full_name: f.full_name ?? null, node_id: nodeByHandle.get(handle) ?? null });
  }
  return [...seen.values()];
}

/** Where an imported work came from, stored on the work so importing again never duplicates it. An Instagram post is
 *  identified by its code (its image urls are signed and change); a website image by its address. */
export const workOrigin = (w: DraftWork) => (w.source.startsWith("instagram.com/p/") ? `ig:${w.source.slice("instagram.com/p/".length)}` : `url:${w.image_url}`).slice(0, 400);

/** Draft works that this artist has not imported yet. */
export const newDraftWorks = (works: DraftWork[], imported: (string | null)[]) => { const have = new Set(imported); return works.filter((w) => !have.has(workOrigin(w))); };

/** Truncate by characters, not UTF-16 units: half an emoji is an invalid string that Postgres rejects. */
export const cut = (t: string, n: number) => (t.length <= n ? t : [...t].slice(0, n).join(""));

/** A caption's first line with words as a work title: no hashtags, no leading emoji, not a paragraph. */
function titleFromCaption(caption: string): string {
  const line = caption.split("\n").map((l) => l.replace(/#\S+/g, "").replace(/^[^\p{L}\p{N}"“¿¡]+/u, "").trim()).find((l) => /\p{L}/u.test(l)) ?? "";
  return !line ? "Obra sin título" : [...line].length <= 80 ? line : `${cut(line, 77).trimEnd()}…`;
}

const NUM = String.raw`\d{1,4}(?:[.,]\d+)?`;
const DIMS = new RegExp(`(${NUM})\\s*[x×]\\s*(${NUM})(?:\\s*[x×]\\s*(${NUM}))?\\s*(cm|mm|mts?|m)\\b`, "i");   // a unit is required: "1920x1080" is pixels
const VARIABLE = /(medidas|dimensiones) variables|variable dimensions/i;
// a short title, then the year closing its clause: "Umbral, 2025." yes; "Feliz año nuevo, 2025 viene con todo" no
const TITLE_YEAR = /^["“«]?([^,."“”«»\n]{1,80})["”»]?,\s*((?:19|20)\d{2})(?=\s*(?:[.,;)]|$))/;
const TECHNIQUE = /^(?:[oó]leo|acr[ií]lico|acuarela|tinta|grafito|carbonilla|pastel|collage|fotograf[ií]a|impresi[oó]n|gicl[eé]e|serigraf[ií]a|grabado|xilograf[ií]a|litograf[ií]a|cer[aá]mica|bronce|resina|textil|bordado|video|instalaci[oó]n|escultura|t[eé]cnica mixta|mixed media|oil on|acrylic on)/i;

/** The technical sheet many artists already write in the caption ("Umbral, 2025. Óleo sobre tela, 100 x 80 cm").
 *  Conservative on purpose (a wrong sheet is worse than an empty one): the caption must state a size AND have a
 *  clause that starts with a technique. "Mirá el video", "impresión de remeras 30 x 40 cm" or a year in a sentence give nothing. */
export function fichaFromCaption(caption: string): { title?: string; year?: string; technique?: string; dimensions?: string } {
  const text = caption.replace(/#\S+/g, " ");
  const dims = text.match(DIMS);
  if (!dims && !VARIABLE.test(text)) return {};
  let technique: string | undefined;
  for (const seg of text.split(/\n|\s[·|]\s|\.(?:\s|$)/)) {
    const clean = seg.replace(DIMS, " ").replace(VARIABLE, " ").replace(/\b(?:19|20)\d{2}\b/g, " ").replace(/^\s*t[eé]cnica\s*:\s*/i, "")
      .replace(/\s+/g, " ").replace(/(?:\s*,)+\s*$/, "").replace(/^[\s,;:·-]+|[\s,;:·-]+$/g, "");
    if (clean.length <= 90 && TECHNIQUE.test(clean) && !clean.includes("@")) { technique = clean[0].toUpperCase() + clean.slice(1); break; }
  }
  if (!technique) return {};
  const out: { title?: string; year?: string; technique?: string; dimensions?: string } = {
    technique, dimensions: dims ? `${[dims[1], dims[2], dims[3]].filter(Boolean).join(" x ")} ${dims[4].toLowerCase().replace(/^mts?$/, "m")}` : "Medidas variables",
  };
  const head = (text.split("\n").find((l) => /\p{L}/u.test(l)) ?? "").replace(/^[^\p{L}\p{N}"“«]+/u, "").match(TITLE_YEAR);
  if (head && !TECHNIQUE.test(head[1].trim())) return { title: head[1].trim(), year: head[2], ...out };
  return out;
}

const NOT_A_CITY = /^(?:argentina|uruguay|chile|brasil|paraguay|bolivia|per[uú]|colombia|m[eé]xico|espa[nñ]a|francia|italia|alemania|estados unidos|europa|am[eé]rica|latinoam[eé]rica)$|galer[ií]a|museo|premio|beca|artista|escuela|universidad/i;
/** The city at the start of a scraped "vive en", or nothing when the sentence went on to say something else. The artist sees it in an editable field. */
function cityFrom(s: string) {
  const first = s.split(/[,.;]| (?:y|and|donde|desde|por|hace) /)[0].trim().replace(/^la ciudad (?:autónoma )?de /i, "").replace(/(?: (?:de|del|la|las|los|el|do|da))+$/, "");
  return /^\p{Lu}[\p{L}'’-]*(?:(?: (?:de|del|la|las|los|el|do|da))* \p{Lu}[\p{L}'’-]*)*$/u.test(first) && !NOT_A_CITY.test(first) ? first : undefined;
}

/** Merge what we could read (graph > site > Instagram) into a draft the artist confirms item by item. */
export function mapImport(input: { ig?: IgProfile | { error: string }; site?: SiteImport | { error: string }; graphNode?: GraphNodeImport | null; posts?: IgPost[] }): DraftProfile {
  const d: DraftProfile = { profile: {}, texts: {}, cv: [], works: [], graphNodeId: null, warnings: [], sources: [] };
  const ig = input.ig && !("error" in input.ig) ? input.ig : null;
  const site = input.site && !("error" in input.site) ? input.site : null;
  if (input.ig && "error" in input.ig) d.warnings.push(`No pude leer tu Instagram (${input.ig.error}). Podés completar a mano.`);
  if (input.site && "error" in input.site) d.warnings.push(`No pude leer tu web (${input.site.error}).`);

  const g = input.graphNode;
  if (g) {
    d.graphNodeId = g.id;
    d.sources.push("Mapa de la escena (IndustriesVerified · Escena)");
    d.profile.name = g.nombre;
    if (g.extra.nacimiento) d.profile.birth_year = Number(g.extra.nacimiento) || undefined;
    if (g.extra.lugar_nacimiento) d.profile.birth_place = g.extra.lugar_nacimiento;
    const city = g.categoria === "artista" || g.categoria === "curador" ? practiceOf(g.extra.lectura as Parameters<typeof practiceOf>[0]).city : null;   // only as their own profile says it
    if (city) d.profile.base_city = city;
    else if (g.extra.vive_en) d.profile.base_city = cityFrom(g.extra.vive_en);
    if (g.link) d.profile.website = g.link;
    if (g.contact_info.instagram) d.profile.instagram = g.contact_info.instagram;
    if (g.descripcion && g.descripcion.length > 60) d.texts.bio_long = g.descripcion;
    const does = practice(g, "es");
    if (does.disciplines.length) d.profile.mediums = does.disciplines;
    if (does.themes.length) d.profile.themes = does.themes;
    d.cv = draftCv(g);
  }
  // Instagram posts first: that is where an emerging artist's work actually lives, already captioned
  d.works.push(...(input.posts ?? []).map((p) => {
    const f = fichaFromCaption(p.caption);   // the year the artist wrote beats the year the post went up
    return { title: f.title ?? titleFromCaption(p.caption), description: cut(p.caption, 1500) || undefined, year: f.year ?? p.year, technique: f.technique, dimensions: f.dimensions, image_url: p.image, source: `instagram.com/p/${p.code}` };
  }));
  if (site) {
    d.sources.push(site.url);
    d.profile.website = d.profile.website || site.url;
    const bio = bioFromSite(site.text);
    if (bio && (!d.texts.bio_long || bio.length > d.texts.bio_long.length)) d.texts.bio_long = bio;
    d.works.push(...site.images.slice(0, 24).map((u) => ({ title: "Obra sin título", image_url: u, source: site.url })));
  }
  if (ig) {
    d.sources.push(`instagram.com/${ig.username}`);
    d.profile.instagram = ig.username;
    if (ig.pk) d.igPk = String(ig.pk);
    if (ig.full_name && !d.profile.name) d.profile.name = ig.full_name;
    if (ig.external_url && !d.profile.website) d.profile.website = ig.external_url;
    const email = ig.public_email || ig.biography?.match(EMAIL)?.[0];
    if (email) d.profile.email_public = email;
  }
  return d;
}
