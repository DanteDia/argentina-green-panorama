// The MCP tools, as plain handlers: (db, userId, input) => result. `db` is the service-role client (a connector has no
// session), so every query on an artist's rows filters by `userId`; nothing here reads arte_private.
// Values come from a third-party model: handlers trim them, cap their length and drop empties, and save only what is given.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fixAccents } from "../accents";
import { completeness } from "../completeness";
import { buildMatchContext, loadPrograms } from "../context";
import { loadStudio, slugify, upsertProfile } from "../data";
import { lastCallsFirst, programState, todayAR } from "../dates";
import { webLink } from "../guards";
import { loadHistory as loadHistoryDefault } from "../history-data";
import { fetchImage } from "./fetch-image";
import { issueUploadCode, UPLOAD_MINUTES } from "./upload";
import { pageRead, unknownText, whoCanApply } from "../rules";
import { effortDays, fitsDiscipline, rankPrograms } from "../match";
import type { CvKind, Program } from "../types";
import { UNTITLED, YEAR } from "../works";

export const SITE = "https://industriesverified.com";
const TITLE_MAX = 200, TEXT_MAX = 4000, IN_MAX = 20_000;

/** Trimmed and capped; null when empty. */
const clean = (v: string | null | undefined, max = TEXT_MAX): string | null => {
  const s = v?.trim().slice(0, max).trim();
  return s ? s : null;
};
const prose = (v: string | null | undefined, max = TEXT_MAX) => fixAccents(clean(v, max));
const year = (v: string | null | undefined) => { const y = v?.trim(); return y && YEAR.test(y) ? y : null; };
const tags = (v: string[]) => [...new Set(v.map((x) => fixAccents(clean(x, 80))).filter((x): x is string => !!x))].slice(0, 30);

const str = z.string().max(IN_MAX);
const id = z.string().min(1).max(100);

// ---------- escena_status ----------
export const escenaStatusInput = z.object({});

/** What is filled and what is missing, with the next three steps on the site. */
export async function escenaStatus(db: SupabaseClient, userId: string) {
  const s = await loadStudio(db, userId);
  const p = s.profile;
  const missing: string[] = [];
  if (!p?.name) missing.push("name");
  if (!p?.base_city) missing.push("base_city");
  if (!p?.website && !p?.instagram) missing.push("website_or_instagram");
  if (!p?.mediums?.length) missing.push("mediums");
  if (!p?.themes?.length) missing.push("themes");
  if (!s.texts.statement?.es) missing.push("statement");
  if (!s.texts.bio_short?.es) missing.push("bio_short");
  if (!s.texts.statement?.en) missing.push("statement_en");
  if (!s.texts.bio_short?.en) missing.push("bio_short_en");
  const counts = {
    works: s.works.length,
    works_without_images: s.works.filter((w) => !w.images?.length).length,
    works_missing_details: s.works.filter((w) => !w.technique || !w.year || !w.dimensions).length,
    cv_items: s.cv.length,
  };
  const c = p ? completeness(p, s.works, s.cv, s.texts) : null;
  const next = (c?.todo ?? [{ label: "nombre", href: "/arte/perfil#datos" }])
    .slice(0, 3).map((t) => ({ step: `Completar: ${t.label}`, url: `${SITE}${t.href}` }));
  if (next.length < 3) next.push({ step: "Ver las convocatorias abiertas que te convienen", url: `${SITE}/arte/hoy` });
  return { score: c?.score ?? 0, missing, counts, next: next.slice(0, 3) };
}

// ---------- profile ----------
const PUBLIC_PROFILE = ["name", "base_city", "birth_place", "website", "instagram", "mediums", "themes"] as const;
export const getProfileInput = z.object({});

export async function getProfile(db: SupabaseClient, userId: string) {
  const s = await loadStudio(db, userId);
  const out: Record<string, unknown> = {};
  for (const k of PUBLIC_PROFILE) out[k] = s.profile?.[k] ?? (k === "mediums" || k === "themes" ? [] : null);
  return { ...out, texts: s.texts, profile_url: `${SITE}/arte/perfil` } as Record<(typeof PUBLIC_PROFILE)[number], unknown> & { texts: typeof s.texts; profile_url: string };
}

const TEXT_KINDS = ["bio_short", "bio_long", "statement"] as const;
export const updateProfileInput = z.object({
  name: str.optional().describe("Full artist name"),
  base_city: str.optional().describe("City where the artist is based"),
  birth_place: str.optional(),
  website: str.optional().describe("Personal website URL"),
  instagram: str.optional().describe("Instagram handle, without @"),
  mediums: z.array(str).max(50).optional().describe("Disciplines / mediums; replaces the current list"),
  themes: z.array(str).max(50).optional().describe("Themes of the work; replaces the current list"),
  texts: z.array(z.object({ kind: z.enum(TEXT_KINDS), lang: z.enum(["es", "en"]), body: str })).max(6).optional()
    .describe("Bio or statement texts; each one is saved as a new version"),
});

/** Saves only the fields given; the others keep their value. Texts are saved as a new version, like the profile editor. */
export async function updateProfile(db: SupabaseClient, userId: string, input: z.infer<typeof updateProfileInput>) {
  const { data: have, error } = await db.from("arte_profiles").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  const row: Record<string, unknown> = { user_id: userId, slug: (have?.slug as string | null) ?? null, updated_at: new Date().toISOString() };
  if (!have) Object.assign(row, { name: "", mediums: [], themes: [] });
  if (input.name !== undefined) {
    const name = clean(input.name, TITLE_MAX);
    // a rename keeps the slug the artist already has: their public portfolio link must not change under them
    if (name) { row.name = name; row.slug = (have?.slug as string | null) || slugify(name) || null; }
  }
  if (input.base_city !== undefined) row.base_city = prose(input.base_city, 120);
  if (input.birth_place !== undefined) row.birth_place = prose(input.birth_place, 120);
  if (input.website !== undefined) row.website = webLink(input.website);
  if (input.instagram !== undefined) row.instagram = clean(input.instagram, 60)?.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "") || null;
  if (input.mediums) row.mediums = tags(input.mediums);
  if (input.themes) row.themes = tags(input.themes);
  if (Object.keys(row).length > 3 || !have) await upsertProfile(db, row as { user_id: string; slug: string | null });
  let texts = 0;
  for (const t of input.texts ?? []) {
    const body = fixAccents(clean(t.body, TEXT_MAX), t.lang);
    if (!body) continue;
    const { data: prev } = await db.from("arte_texts").select("version").eq("user_id", userId).eq("kind", t.kind).eq("lang", t.lang)
      .is("application_id", null).order("version", { ascending: false }).limit(1).maybeSingle();
    const { error: e } = await db.from("arte_texts").insert({ user_id: userId, kind: t.kind, lang: t.lang, body, version: ((prev?.version as number) || 0) + 1 });
    if (e) throw new Error(e.message);
    texts++;
  }
  return { ...(await getProfile(db, userId)), texts_saved: texts };
}

// ---------- works ----------
const WORK_COLS = "id, title, year, technique, dimensions, series, description, concept, link, images, public";
const workFields = {
  title: str.optional().describe("Title of the work"),
  year: str.optional().describe("Year, YYYY"),
  technique: str.optional().describe("Technique / materials, e.g. 'Óleo sobre tela'"),
  dimensions: str.optional().describe("Dimensions, e.g. '100 x 80 cm'"),
  series: str.optional().describe("Series the work belongs to"),
  description: str.optional().describe("Technical description: what it is and how it was made"),
  concept: str.optional().describe("Conceptual description: what the work asks or is about"),
  link: str.optional().describe("Public http(s) link where the work is experienced (video, 3D, web)"),
  public: z.boolean().optional().describe("Show it on the artist's public profile"),
};
type WorkInput = { [K in keyof typeof workFields]?: K extends "public" ? boolean : string };

function workRow(input: WorkInput): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (input.title !== undefined) row.title = clean(input.title, TITLE_MAX) ?? UNTITLED.title;
  if (input.year !== undefined) row.year = year(input.year);
  if (input.technique !== undefined) row.technique = prose(input.technique);
  if (input.dimensions !== undefined) row.dimensions = prose(input.dimensions);
  if (input.series !== undefined) row.series = clean(input.series);
  if (input.description !== undefined) row.description = prose(input.description);
  if (input.concept !== undefined) row.concept = prose(input.concept);
  if (input.link !== undefined) row.link = webLink(clean(input.link));
  if (input.public !== undefined) row.public = input.public;
  return row;
}
type WorkOut = { id: string; title: string; year: string | null; technique: string | null; dimensions: string | null; series: string | null; description: string | null; concept: string | null; link: string | null; images: number; public: boolean };
const workOut = (w: Record<string, unknown>): WorkOut => ({ ...(w as unknown as WorkOut), images: ((w.images as string[]) ?? []).length });

export const listWorksInput = z.object({});
export async function listWorks(db: SupabaseClient, userId: string) {
  const { data, error } = await db.from("arte_works").select(WORK_COLS).eq("user_id", userId).order("sort");
  if (error) throw new Error(error.message);
  const works = ((data ?? []) as Record<string, unknown>[]).map(workOut);
  return { works, edit_url: `${SITE}/arte/perfil/obras` };
}

export const createWorkInput = z.object(workFields);
export async function createWork(db: SupabaseClient, userId: string, input: z.infer<typeof createWorkInput>) {
  const row = { title: UNTITLED.title, ...workRow(input), user_id: userId, images: [], sort: Date.now() % 1e9 };
  const { data, error } = await db.from("arte_works").insert(row).select(WORK_COLS).single();
  if (error) throw new Error(error.message);
  return workOut(data as Record<string, unknown>);
}

export const updateWorkInput = z.object({ id: id.describe("Work id, from list_works"), ...workFields });
/** Updates the fields given on one of the artist's own works; any other id answers "not found". */
export async function updateWork(db: SupabaseClient, userId: string, input: z.infer<typeof updateWorkInput>) {
  const { id: workId, ...rest } = input;
  const row = workRow(rest);
  const q = Object.keys(row).length
    ? db.from("arte_works").update(row).eq("id", workId).eq("user_id", userId).select(WORK_COLS).maybeSingle()
    : db.from("arte_works").select(WORK_COLS).eq("id", workId).eq("user_id", userId).maybeSingle();
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Work not found");
  return workOut(data as Record<string, unknown>);
}

// ---------- CV ----------
const CV_KIND_LIST = ["education", "postgrad", "course", "solo", "group", "prize", "grant", "residency", "collection", "press", "project"] as const satisfies readonly CvKind[];
export const addCvItemsInput = z.object({
  items: z.array(z.object({
    kind: z.enum(CV_KIND_LIST).describe("education | postgrad | course | solo (solo show) | group (group show) | prize | grant | residency | collection | press | project"),
    title: str.describe("Title of the show, prize, degree..."),
    org: str.optional().describe("Institution, gallery or organizer"),
    city: str.optional(), country: str.optional(),
    year: str.optional().describe("Year, YYYY (start year for a period)"),
    until: str.optional().describe("End year of a period, YYYY"),
    link: str.optional(),
  })).min(1).max(100),
});
const cvKey = (kind: string, title: string) => `${kind}|${title.trim().toLowerCase()}`;

/** Adds CV entries, skipping any whose kind and title (case-insensitive) the CV already has, so a repeated call adds nothing. */
export async function addCvItems(db: SupabaseClient, userId: string, input: z.infer<typeof addCvItemsInput>) {
  const { data: have, error } = await db.from("arte_cv_items").select("kind, title").eq("user_id", userId);
  if (error) throw new Error(error.message);   // without the current CV we can't tell what is new
  const seen = new Set(((have ?? []) as { kind: string; title: string }[]).map((c) => cvKey(c.kind, c.title)));
  const rows: Record<string, unknown>[] = [];
  let skipped = 0;
  for (const i of input.items) {
    const title = fixAccents(clean(i.title, TITLE_MAX));
    if (!title || seen.has(cvKey(i.kind, title))) { skipped++; continue; }
    seen.add(cvKey(i.kind, title));
    rows.push({
      user_id: userId, kind: i.kind, title, org: clean(i.org, TITLE_MAX), city: prose(i.city, 80), country: prose(i.country, 80),
      year: year(i.year), until: year(i.until), link: webLink(clean(i.link)), source: "mcp", confirmed: true,
    });
  }
  if (rows.length) {
    const { error: e } = await db.from("arte_cv_items").insert(rows);
    if (e) throw new Error(e.message);
  }
  return { added: rows.length, skipped };
}

// ---------- calls ----------
const OPEN = ["abierta", "próxima", "cierra hoy"];
export const listCallsInput = z.object({});

/** Open calls ranked for this artist, the same ranking as /arte/hoy: calls closing within 3 days first. */
export async function listCalls(db: SupabaseClient, userId: string) {
  const studio = await loadStudio(db, userId);
  const [programs, ctx] = await Promise.all([loadPrograms(db), buildMatchContext(db, userId, studio)]);
  const today = todayAR(new Date());
  const ranked = lastCallsFirst(rankPrograms(ctx, programs).filter((r) => OPEN.includes(r.state.label)), today, 3, fitsDiscipline).slice(0, 15);
  return {
    calls: ranked.map((r) => ({
      id: r.program.id, name: r.program.name, organizer: r.program.organizer, closes_at: r.program.closes_at, state: r.state.text,
      reasons: r.reasons, url: `${SITE}/arte/oportunidades/${encodeURIComponent(r.program.id)}`,
    })),
  };
}

export const getCallInput = z.object({ id: id.describe("Call id, from list_calls") });
type HistoryLoader = typeof loadHistoryDefault;

/** One call with its requirements and, when the scene map knows it, the jury of its latest edition. */
export async function getCall(db: SupabaseClient, userId: string, input: z.infer<typeof getCallInput>, loadHistory: HistoryLoader = loadHistoryDefault) {
  const { data, error } = await db.from("arte_programs").select("*").eq("id", input.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Call not found");
  const p = data as Program;
  const { data: profile } = await db.from("arte_profiles").select("*").eq("user_id", userId).maybeSingle();
  const history = await loadHistory(p.id, profile ?? null).catch(() => null);
  const jury = history?.editions.find((e) => e.year === history.latestJuryYear)?.jury ?? [];
  const who = whoCanApply(p, "en").map((c) => c.text);
  const unknown = [...(who.length ? [] : ["eligibility"]), ...(effortDays(p) === null ? ["requirements"] : [])];
  return {
    id: p.id, name: p.name, type: p.type, organizer: p.organizer, country: p.country, discipline: p.discipline,
    description: p.description, benefit: p.benefit, eligibility: p.eligibility, requirements: p.requirements,
    // what we do not know, in words: an empty object would read as "no conditions". Unread guidelines may ask for more than is listed
    who_can_apply: who, guidelines_read: pageRead(p),
    unknown: Object.fromEntries(unknown.map((k) => [k, unknownText(p, "en")])),
    opens_at: p.opens_at, closes_at: p.closes_at, state: programState(p, new Date()).text, window_text: p.window_text, cost: p.cost,
    official_url: p.url, url: `${SITE}/arte/oportunidades/${encodeURIComponent(p.id)}`,
    jury: jury.length ? { year: history!.latestJuryYear, people: jury.map((j) => ({ name: j.name, context: j.context })) } : null,
  };
}

// ---------- images ----------
export const MAX_WORK_IMAGES = 20;
export const addWorkImageFromUrlInput = z.object({
  work_id: id.describe("Work id, from list_works"),
  url: z.string().max(2000).describe("Public http(s) URL of the image file itself (not the page around it)"),
});

/** Fetches a public image server-side (fetchImage: SSRF guard, image/* only, 15 MB, re-encoded as JPEG), stores it in the
 *  artist's own folder and appends it to one of their works. The work is checked first, so nothing is fetched for a
 *  work that is not theirs. */
export async function addWorkImageFromUrl(db: SupabaseClient, userId: string, input: z.infer<typeof addWorkImageFromUrlInput>, fetcher: (url: string) => Promise<Buffer> = fetchImage) {
  const { data: w, error } = await db.from("arte_works").select("id, title, images").eq("id", input.work_id).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!w) throw new Error("Work not found");
  if (((w.images as string[]) ?? []).length >= MAX_WORK_IMAGES) throw new Error(`This work already has ${MAX_WORK_IMAGES} images`);
  const jpeg = await fetcher(input.url.trim());
  const path = `${userId}/works/${randomUUID()}.jpg`;
  const up = await db.storage.from("arte-private").upload(path, jpeg, { contentType: "image/jpeg", upsert: false });
  if (up.error) throw new Error(up.error.message);
  // re-read just before writing: a photo added on the site meanwhile is kept
  const { data: now } = await db.from("arte_works").select("images").eq("id", w.id).eq("user_id", userId).maybeSingle();
  const images = [...(((now ?? w).images as string[]) ?? []), path];
  const { error: e } = await db.from("arte_works").update({ images }).eq("id", w.id).eq("user_id", userId);
  if (e) throw new Error(e.message);
  return { work_id: w.id as string, title: w.title as string, images: images.length, edit_url: `${SITE}/arte/perfil/obras` };
}

// ---------- upload link ----------
export const getUploadLinkInput = z.object({ work_id: id.describe("Work id, from list_works: the photos are added to this work") });

/** A one-time link (30 minutes, single use) where the artist uploads photos from their device into one of their works. */
export async function getUploadLink(db: SupabaseClient, userId: string, input: z.infer<typeof getUploadLinkInput>, tokenHash: string, now = new Date()) {
  const { code, expires_at, title } = await issueUploadCode(db, userId, tokenHash, input.work_id, now);
  return { url: `${SITE}/arte/subir/${code}`, expires_at, work: title, note: `Valid for ${UPLOAD_MINUTES} minutes and one upload. / Vale ${UPLOAD_MINUTES} minutos y una sola subida.` };
}
