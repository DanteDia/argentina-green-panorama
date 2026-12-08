// A call's own application format (read from its instructions by Claude) and how Escena fills it from the artist's data.
// See docs/superpowers/specs/2026-12-08-application-templates-design.md
import { todayAR } from "./dates";
import { contactOf } from "./invite";
import type { ArteProfile, CvKind } from "./types";

export const FIELD_KEYS = ["legal_name", "chosen_name", "age", "id_type", "id_number", "birth_date", "birth_country", "birth_province", "birth_city", "address", "city", "province", "postal_code", "phone", "mobile", "email", "nationality", "website", "instagram"] as const;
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

export type FieldSource = "profile" | "private" | "derived" | "missing";
export interface ResolvedField { key: string; label: string; value: string; source: FieldSource; optional: boolean }
export interface FieldSources { profile: ArteProfile; priv: Record<string, string>; authEmail: string | null; closesAt: string | null }

const country = (iso: string | null) => {
  if (!iso) return undefined;
  try { return new Intl.DisplayNames(["es"], { type: "region" }).of(iso.toUpperCase()); } catch { return iso; }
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
    instagram: contactOf({ instagram: p.instagram }).instagram ? `@${contactOf({ instagram: p.instagram }).instagram}` : undefined,
    birth_city: p.birth_place, city: p.base_city,
  };
  return fields.map(({ key, label, optional }) => {
    const out = (value: string | null | undefined, source: FieldSource): ResolvedField => ({ key, label, optional: !!optional, value: value || "", source: value ? source : "missing" });
    if (key === "age") return out(ageAt(priv.birth_date, src.closesAt || todayAR(new Date())), "derived");
    if (priv[key]) return out(key === "birth_date" ? dmy(priv[key]) : priv[key], "private");
    return out(fromProfile[key], "profile");
  });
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
