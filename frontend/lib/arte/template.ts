// A call's own application format (read from its instructions by Claude) and how Escena fills it from the artist's data.
// See docs/superpowers/specs/2026-12-08-application-templates-design.md
import { practiceGuess } from "./reuse";
import { todayAR } from "./dates";
import { contactOf } from "./invite";
import type { ArteProfile, ArteWork, CvItem, CvKind } from "./types";

export const FIELD_KEYS = ["legal_name", "chosen_name", "age", "id_type", "id_number", "birth_date", "birth_country", "birth_province", "birth_city", "address", "city", "province", "postal_code", "phone", "mobile", "email", "nationality", "website", "instagram", "artist_name", "pronouns", "country", "second_nationality", "time_zone"] as const;
/** The only fields marked private: an artist's name, city, birth date or phone are public enough. Everything is still saved
 *  off the public profile and never sent to the AI; the mark says which data needs care. */
export const SENSITIVE_KEYS: readonly string[] = ["address", "id_number"];
export type FieldKey = (typeof FIELD_KEYS)[number];
export const CV_GROUPS = ["degree", "postgrad", "course", "residency", "award", "solo", "group", "project", "collection", "press"] as const;
export type CvGroup = (typeof CV_GROUPS)[number];
/** Which CV item kinds answer each group a call asks for. */
export const GROUP_KINDS: Record<CvGroup, CvKind[]> = {
  degree: ["education"], postgrad: ["postgrad"], course: ["course"], residency: ["residency"], award: ["prize", "grant"],
  solo: ["solo"], group: ["group"], project: ["project"], collection: ["collection"], press: ["press"],
};

export interface TemplateField { key: string; label: string; optional?: boolean }
export type FieldsSection = { kind: "fields"; title: string; new_page: boolean; fields: TemplateField[] };
export type CvSection = { kind: "cv"; title: string; new_page: boolean; groups: { key: CvGroup; label: string; columns: string[] }[] };
export type TextSection = { kind: "text"; title: string; new_page: boolean; prompts: string[]; max_words?: number };
export type LinkItem = { label: string; max_minutes?: number; optional?: boolean };
export type WorksSection = { kind: "works"; title: string; new_page: boolean; max_images?: number; since_years?: number; sheet: boolean; note?: string };
export type LinksSection = { kind: "links"; title: string; new_page: boolean; items: LinkItem[] };
export type Section = FieldsSection | CvSection | TextSection | WorksSection | LinksSection;
export interface AppTemplate { file_name?: string; max_mb?: number; notes: string[]; sections: Section[] }

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);
const num = (x: unknown) => (typeof x === "number" && x > 0 ? x : undefined);
const list = (x: unknown) => (Array.isArray(x) ? x : []);
/** A vocabulary key, or "custom:" with a snake_case name; a model's "custom:CUIT (si aplica)" becomes "custom:cuit_si_aplica". */
export function fieldKey(raw: string): string | null {
  if ((FIELD_KEYS as readonly string[]).includes(raw)) return raw;
  if (!raw.startsWith("custom:")) return null;
  const name = raw.slice(7).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return name ? `custom:${name}` : null;
}

function section(raw: unknown): Section | null {
  const s = obj(raw);
  const title = str(s?.title);
  if (!s || !title) return null;
  const base = { title, new_page: s.new_page !== false };
  switch (s.kind) {
    case "fields": {
      const fields = list(s.fields).map(obj).filter((x) => x && str(x.key) && fieldKey(str(x.key)!) && str(x.label))
        .map((x) => ({ key: fieldKey(str(x!.key)!)!, label: str(x!.label)!, ...(x!.optional === true ? { optional: true } : {}) }));
      return fields.length ? { kind: "fields", ...base, fields } : null;
    }
    case "cv": {
      const groups = list(s.groups).map(obj).filter((x) => x && (CV_GROUPS as readonly string[]).includes(x.key as string) && str(x.label))
        .map((x) => ({ key: x!.key as CvGroup, label: str(x!.label)!, columns: list(x!.columns).filter((c): c is string => typeof c === "string") }));
      return groups.length ? { kind: "cv", ...base, groups } : null;
    }
    case "text": {
      const prompts = list(s.prompts).map(str).filter((x): x is string => !!x);
      return { kind: "text", ...base, prompts, ...(num(s.max_words) ? { max_words: num(s.max_words) } : {}) };
    }
    case "works":
      return { kind: "works", ...base, sheet: s.sheet !== false, ...(num(s.max_images) ? { max_images: num(s.max_images) } : {}), ...(num(s.since_years) ? { since_years: num(s.since_years) } : {}), ...(str(s.note) ? { note: str(s.note) } : {}) };
    case "links": {
      const items = list(s.items).map(obj).filter((x) => x && str(x.label))
        .map((x) => ({ label: str(x!.label)!, ...(num(x!.max_minutes) ? { max_minutes: num(x!.max_minutes) } : {}), ...(x!.optional === true ? { optional: true } : {}) }));
      return items.length ? { kind: "links", ...base, items } : null;
    }
    default:
      return null;
  }
}

/** A model's answer checked in code: unknown kinds, fields and groups are dropped; null when nothing usable is left. */
export function parseTemplate(raw: unknown): AppTemplate | null {
  const t = obj(raw);
  const sections = list(t?.sections).map(section).filter((s): s is Section => !!s);
  if (!sections.length) return null;
  return {
    sections, notes: list(t!.notes).map(str).filter((x): x is string => !!x),
    ...(str(t!.file_name) ? { file_name: str(t!.file_name) } : {}), ...(num(t!.max_mb) ? { max_mb: num(t!.max_mb) } : {}),
  };
}

/** "guess": read from the public profile for an identity field (legal name, ID type, birth country): shown for the artist to confirm.
 *  "saved": the artist's saved data, or this application's own answer to a call-specific question. "private": saved, and
 *  sensitive (SENSITIVE_KEYS). "previous": a call-specific answer given in another application, shown to confirm. */
export type FieldSource = "profile" | "guess" | "private" | "saved" | "previous" | "derived" | "missing";
export interface ResolvedField { key: string; label: string; value: string; source: FieldSource; optional: boolean }
/** `app`: this application's answers to call-specific (custom:) questions. */
export interface FieldSources { profile: ArteProfile; priv: Record<string, string>; authEmail: string | null; closesAt: string | null; app?: Record<string, string>; techniques?: (string | null)[] }

const country = (iso: string | null) => {
  if (!iso) return undefined;
  try { return new Intl.DisplayNames(["es"], { type: "region" }).of(iso.toUpperCase()); } catch { return iso; }
};
/** "Rosario, Santa Fe, Argentina" → "Santa Fe". A city alone names no province ("Buenos Aires" is CABA or the province): none. */
const provinceOf = (place: string | null | undefined) => {
  const parts = (place || "").split(",").map((s) => s.trim()).filter(Boolean);
  return parts.length >= 3 ? parts[parts.length - 2] : undefined;
};
const dmy = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : iso);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
function ageAt(birth: string | undefined, at: string): string | undefined {
  if (!birth || !ISO.test(birth) || !ISO.test(at)) return undefined;
  const [by, bm, bd] = birth.split("-").map(Number), [y, m, d] = at.split("-").map(Number);
  const age = y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
  return age >= 0 ? String(age) : undefined;
}

/** Each field's value and where it came from. Private data wins; the public profile and the login fill what it lacks. */
export function resolveFields(fields: TemplateField[], src: FieldSources): ResolvedField[] {
  const { profile: p, priv } = src;
  const fromProfile: Partial<Record<string, string | null | undefined>> = {
    // chosen_name is never guessed from the artistic name: it is an identity field the artist states
    email: p.email_public || src.authEmail, website: p.website, nationality: country(p.nationality),
    artist_name: p.name || undefined, country: country(p.residence),
    instagram: contactOf({ instagram: p.instagram }).instagram ? `@${contactOf({ instagram: p.instagram }).instagram}` : undefined,
    birth_city: p.birth_place, city: p.base_city,
    birth_province: provinceOf(p.birth_place), province: provinceOf(p.base_city),
  };
  // the obvious identity fields, read from the public profile; the artist confirms them once and the private value wins from then on
  const guesses: Partial<Record<string, string | undefined>> = {
    legal_name: p.name || undefined, id_type: p.nationality?.toUpperCase() === "AR" ? "DNI" : undefined, birth_country: country(p.nationality),
  };
  return fields.map(({ key, label, optional }) => {
    const out = (value: string | null | undefined, source: FieldSource): ResolvedField => ({ key, label, optional: !!optional, value: value || "", source: value ? source : "missing" });
    if (key === "age") return out(ageAt(priv.birth_date, src.closesAt || todayAR(new Date())), "derived");
    if (key.startsWith("custom:")) {
      // a call's own question («scheduling conflicts?», «how did you hear about us?»): answered per application
      if (src.app?.[key]) return out(src.app[key], "saved");
      if (priv[key]) return out(priv[key], "previous");
      // «Fields of artistic practice (Painting / … / Other)»: what the profile and the works already say, to confirm
      return out(practiceGuess(label, p.mediums ?? [], src.techniques ?? []), "guess");
    }
    if (priv[key]) return out(key === "birth_date" ? dmy(priv[key]) : priv[key], SENSITIVE_KEYS.includes(key) ? "private" : "saved");
    if (guesses[key]) return out(guesses[key], "guess");
    return out(fromProfile[key], "profile");
  });
}

/** An application from before per-application answers (no `fields` yet) keeps what it shows today: its call's own
 *  questions are copied from the saved data once, so a later call answering them differently can't change it.
 *  null when there is nothing to copy. */
export function frozenFields(template: AppTemplate, answers: Answers, priv: Record<string, string>): Record<string, string> | null {
  if (answers.fields) return null;
  const keys = template.sections.flatMap((s) => (s.kind === "fields" ? s.fields.map((f) => f.key) : [])).filter((k) => k.startsWith("custom:") && priv[k]);
  return keys.length ? Object.fromEntries(keys.map((k) => [k, priv[k]])) : null;
}

/** "PA - {LAST}, {FIRST}" filled from the legal name ("Surname, Names" or "Names Surname"); the profile name stands in. */
export function fileNameFor(pattern: string | undefined, legalName: string | undefined, fallback: string): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim();
  if (!pattern) return `${clean(fallback)}.pdf`;
  const name = (legalName || fallback).trim();
  const [last, first] = name.includes(",") ? name.split(",").map((s) => s.trim()) : [name.split(/\s+/).pop()!, name.split(/\s+/).slice(0, -1).join(" ")];
  const up = (s: string) => s.toLocaleUpperCase("es");
  // a one-word name leaves a dangling separator ("PA - DANTE, "): trimmed
  return `${clean(pattern.replace("{LAST}", up(last || "")).replace("{FIRST}", up(first || "")).replace(/\.pdf$/i, "")).replace(/^[\s,;-]+|[\s,;-]+$/g, "")}.pdf`;
}

/** The first four-digit year in a free date ("c. 2025", "2023-2024"); null when there is none. */
const yearOf = (s: string | null | undefined) => Number(s?.match(/(19|20)\d\d/)?.[0]) || null;
const newestFirst = <T>(get: (x: T) => string | null | undefined, tie: (x: T) => number = () => 0) => (a: T, b: T) => (yearOf(get(b)) ?? 0) - (yearOf(get(a)) ?? 0) || tie(a) - tie(b);

/** The CV items that answer a group, newest first; ticked are the artist's choice, or every confirmed one before they chose. */
export function cvRows(cv: CvItem[], group: CvGroup, chosen?: string[], groups: CvGroup[] = [group]): { item: CvItem; checked: boolean }[] {
  // a call that lists residencies with courses ("Cursos / Talleres / Clínicas / Residencias") gets them there
  const kinds = group === "course" && !groups.includes("residency") ? [...GROUP_KINDS.course, "residency"] : GROUP_KINDS[group];
  return cv.filter((c) => kinds.includes(c.kind)).sort(newestFirst((c) => c.year))
    .map((item) => ({ item, checked: chosen ? chosen.includes(item.id) : item.confirmed }));
}

/** Works for a call's documentation: the artist's choice in their order, or the newest inside the call's window. With
 *  nothing inside the window, the newest works anyway and `outsideWindow`, so the page can say so. */
export function pickWorks(works: ArteWork[], sec: { max_images?: number; since_years?: number }, closesAt: string | null, chosen?: string[]): { works: ArteWork[]; outsideWindow: boolean } {
  const usable = works.filter((w) => w.images.length);
  const max = sec.max_images ?? 10;
  if (chosen) {   // [] is a choice too: the artist removed every work to pick from scratch
    const byId = new Map(usable.map((w) => [w.id, w]));
    return { works: chosen.map((id) => byId.get(id)).filter((w): w is ArteWork => !!w).slice(0, max), outsideWindow: false };
  }
  const sorted = [...usable].sort(newestFirst((w) => w.year, (w) => w.sort));
  const from = sec.since_years ? Number((closesAt || new Date().toISOString()).slice(0, 4)) - sec.since_years : null;
  const inside = from == null ? sorted : sorted.filter((w) => (yearOf(w.year) ?? 0) >= from);
  return inside.length ? { works: inside.slice(0, max), outsideWindow: false } : { works: sorted.slice(0, max), outsideWindow: sorted.length > 0 };
}

/** What the artist chose and wrote for one application's template. `texts` is keyed by section index. */
/** A CV line's description stays short: the CV has to fit the call's one page. */
export const CV_NOTE_MAX = 140;
/** `notes` holds short descriptions printed under a link ("link:<label>") or a CV line ("cv:<item id>"). */
/** `fields` holds this application's answers to call-specific (custom:) fields. `guide` is "Pensarlo conmigo" for a text
 *  section (keyed by its index): the tips and questions the AI gave, and the artist's replies. */
export interface GuideState { tips: string[]; questions: string[]; replies: string[] }
export interface Answers { guide?: Record<string, GuideState>; fields?: Record<string, string>; texts?: Record<string, string>; cv?: Partial<Record<CvGroup, string[]>>; works?: string[]; links?: Record<string, string>; notes?: Record<string, string> }
const strings = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : undefined);
const stringMap = (x: unknown) => {
  const o = obj(x);
  return o ? Object.fromEntries(Object.entries(o).filter((e): e is [string, string] => typeof e[1] === "string")) : undefined;
};
/** Stored answers read defensively: anything of the wrong shape is left out. */
export function parseAnswers(raw: unknown): Answers {
  const a = obj(raw) || {};
  const cv = obj(a.cv);
  const guide = obj(a.guide);
  return {
    guide: guide ? Object.fromEntries(Object.entries(guide).flatMap(([k, v]) => {
      const g = obj(v);
      return g ? [[k, { tips: strings(g.tips) ?? [], questions: strings(g.questions) ?? [], replies: strings(g.replies) ?? [] }]] : [];
    })) : undefined,
    fields: stringMap(a.fields), texts: stringMap(a.texts), links: stringMap(a.links), works: strings(a.works), notes: stringMap(a.notes),
    cv: cv ? Object.fromEntries(Object.entries(cv).filter(([k]) => (CV_GROUPS as readonly string[]).includes(k)).map(([k, v]) => [k, strings(v) ?? []])) : undefined,
  };
}
