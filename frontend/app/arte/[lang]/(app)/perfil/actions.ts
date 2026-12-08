"use server";
import { fixAccents } from "@/lib/arte/accents";
import type { SupabaseClient } from "@supabase/supabase-js";
import { underCap, type AiAnswer } from "@/lib/arte/ai-answer";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/arte/supabase-server";
import { loadStudio, slugify, upsertProfile } from "@/lib/arte/data";
import { complete } from "@/lib/arte/llm";
import { newCvItems, parseCv, readCvItems, type CvDraftItem } from "@/lib/arte/cv-parse";
import { draftText, suggestTags, translateText, type WriterKind } from "@/lib/arte/writer";
import { cleanWorkItems, ownPaths, webLink } from "@/lib/arte/guards";
import type { CvKind, Lang, TextKind } from "@/lib/arte/types";

const list = (v: FormDataEntryValue | null) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
const txt = (v: FormDataEntryValue | null) => (String(v ?? "").trim() || null);
/** Typed prose: trimmed, with the accents the artist skipped put back (lib/arte/accents.ts). Never for links, emails or handles. */
const prose = (v: FormDataEntryValue | null) => fixAccents(txt(v));

export async function saveProfile(form: FormData) {
  const { user, supabase } = await requireUser();
  const name = String(form.get("name") || "").trim();
  const row = {
    user_id: user.id, name, slug: slugify(name) || null,
    birth_year: Number(form.get("birth_year")) || null, birth_place: prose(form.get("birth_place")), base_city: prose(form.get("base_city")),
    nationality: txt(form.get("nationality")) || "AR", residence: txt(form.get("residence")) || "AR",
    website: txt(form.get("website")), instagram: txt(form.get("instagram"))?.replace(/^@/, "") ?? null, email_public: txt(form.get("email_public")),
    mediums: list(form.get("mediums")).map((m) => fixAccents(m)), themes: list(form.get("themes")).map((m) => fixAccents(m)),
    career_stage: String(form.get("career_stage") || "emerging"), monthly_budget: Number(form.get("monthly_budget")) || 2,
    portfolio_public: form.get("portfolio_public") === "on", updated_at: new Date().toISOString(),
  };
  await upsertProfile(supabase, row);
  revalidatePath("/arte/[lang]/(app)", "layout");   // the logged-in area only: "/arte" would also drop every cached public profile
}

export async function saveText(kind: Exclude<TextKind, "letter">, lang: Lang, body: string) {
  const { user, supabase } = await requireUser();
  const { data: prev } = await supabase.from("arte_texts").select("version").eq("user_id", user.id).eq("kind", kind).eq("lang", lang)
    .is("application_id", null).order("version", { ascending: false }).limit(1).maybeSingle();
  const fixed = fixAccents(body.trim(), lang);
  const { error } = await supabase.from("arte_texts").insert({ user_id: user.id, kind, lang, body: fixed, version: (prev?.version || 0) + 1 });
  if (error) throw new Error(error.message);
  revalidatePath("/arte/[lang]/(app)/perfil", "page");
  return fixed;   // the editor shows the text as stored, accents included
}

export async function upsertWork(form: FormData) {
  const { user, supabase } = await requireUser();
  const id = txt(form.get("id"));
  const images = ownPaths(list(form.get("images")), user.id);
  const link = webLink(txt(form.get("link")));
  const row = {
    user_id: user.id, title: String(form.get("title") || "Sin título").trim(), year: txt(form.get("year")), technique: prose(form.get("technique")),
    dimensions: prose(form.get("dimensions")), series: txt(form.get("series")), description: prose(form.get("description")), concept: prose(form.get("concept")), link,
    experiential: !!link && form.get("experiential") === "on", images, public: form.get("public") === "on",
  };
  const q = id ? supabase.from("arte_works").update(row).eq("id", id) : supabase.from("arte_works").insert({ ...row, sort: Date.now() % 1e9 });
  const { error } = await q;
  if (error) throw new Error(error.message);
  revalidatePath("/arte/[lang]/(app)/perfil/obras", "page");
}

export async function reorderWorks(ids: string[]) {
  const { supabase } = await requireUser();
  await Promise.all(ids.map((id, i) => supabase.from("arte_works").update({ sort: i }).eq("id", id)));
  revalidatePath("/arte/[lang]/(app)/perfil/obras", "page");
}

export async function deleteWork(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("arte_works").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/arte/[lang]/(app)/perfil/obras", "page");
}

export async function upsertCvItem(form: FormData) {
  const { user, supabase } = await requireUser();
  const id = txt(form.get("id"));
  const row = {
    user_id: user.id, kind: String(form.get("kind")) as CvKind, title: fixAccents(String(form.get("title") || "").trim()), org: txt(form.get("org")),
    city: prose(form.get("city")), country: prose(form.get("country")), year: txt(form.get("year")), until: txt(form.get("until")), link: txt(form.get("link")), confirmed: true,
  };
  if (!row.title) return;
  const { error } = id ? await supabase.from("arte_cv_items").update(row).eq("id", id) : await supabase.from("arte_cv_items").insert(row);
  if (error) throw new Error(error.message);
  revalidatePath("/arte/[lang]/(app)/perfil/cv", "page");
}

export async function deleteCvItem(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("arte_cv_items").delete().eq("id", id);
  revalidatePath("/arte/[lang]/(app)/perfil/cv", "page");
}

// ---------- AI drafts: these only return text; the editor saves it when the artist presses Guardar ----------
// Every draft is a paid model call and sign-up is open: each one first claims a slot of the artist's daily cap (claim_arte_ai).
// If the counter can't be read, no call is made.
const claimAi = (supabase: SupabaseClient) => async () => { const { data, error } = await supabase.rpc("claim_arte_ai"); return !error && data === true; };

async function writerStudio() {
  const { user, supabase } = await requireUser();
  const s = await loadStudio(supabase, user.id);
  if (!s.profile) throw new Error("Completá tu nombre primero");
  return { supabase, studio: { profile: s.profile, works: s.works, cv: s.cv, texts: s.texts } };
}

export async function aiDraft(kind: WriterKind, notes: string): Promise<AiAnswer<string>> {
  const { supabase, studio } = await writerStudio();
  return underCap(claimAi(supabase), () => draftText(kind, studio, notes, complete));
}

export async function aiTranslate(text: string): Promise<AiAnswer<string>> {
  const { supabase } = await requireUser();
  if (!text.trim()) return { error: "unavailable" };
  return underCap(claimAi(supabase), () => translateText(text.slice(0, 6000), complete));
}

export async function aiTags(): Promise<AiAnswer<{ mediums: string[]; themes: string[] }>> {
  const { supabase, studio } = await writerStudio();
  return underCap(claimAi(supabase), () => suggestTags(studio, complete));
}

/** Reads a pasted CV into items for the artist to review. Saves nothing. */
export async function aiCvFromText(text: string): Promise<AiAnswer<CvDraftItem[]>> {
  const { supabase } = await requireUser();
  if (!text.trim()) return { value: [] };
  return underCap(claimAi(supabase), () => parseCv(text, complete));
}

/** Adds the reviewed items, skipping the ones the CV already has. The list comes from the client, so it is validated again. */
export async function addCvItems(items: CvDraftItem[]): Promise<number> {
  const { user, supabase } = await requireUser();
  const clean = readCvItems(JSON.stringify(items));
  const { data: have, error: readError } = await supabase.from("arte_cv_items").select("kind, title, year").eq("user_id", user.id);
  if (readError) throw new Error(readError.message);   // without the current CV we can't tell what is new
  const rows = newCvItems(clean, have || []).map((c) => ({ ...c, user_id: user.id, source: "import", confirmed: true }));
  if (rows.length) {
    const { error } = await supabase.from("arte_cv_items").insert(rows);
    if (error) throw new Error(error.message);
  }
  revalidatePath("/arte/[lang]/(app)/perfil/cv", "page");
  return rows.length;
}

/** Bulk upload: one work per image already uploaded to the artist's own folder. The list comes from the browser: cleanWorkItems decides what is kept. */
export async function addWorks(items: { path: string; title: string; year: string | null }[]): Promise<number> {
  const { user, supabase } = await requireUser();
  const rows = cleanWorkItems(items, user.id).map((i, k) => ({ user_id: user.id, title: i.title, year: i.year, images: [i.path], sort: (Date.now() + k) % 1e9 }));
  if (rows.length) {
    const { error } = await supabase.from("arte_works").insert(rows);
    if (error) throw new Error(error.message);
  }
  revalidatePath("/arte/[lang]/(app)/perfil/obras", "page");
  return rows.length;
}
