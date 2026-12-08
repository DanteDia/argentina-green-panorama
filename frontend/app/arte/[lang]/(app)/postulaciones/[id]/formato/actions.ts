"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/arte/supabase-server";
import { readInstructions } from "@/lib/arte/instructions";
import { fieldKey, parseAnswers, parseTemplate, type Answers } from "@/lib/arte/template";
import { savePrivate } from "@/lib/arte/private-data";
import { CV_KINDS } from "@/lib/arte/cv";
import type { CvItem, CvKind } from "@/lib/arte/types";

const MAX_PDF = 4 * 1024 * 1024;
const MAX_TEXT = 30_000;
export type SetTemplateResult = { ok: true } | { ok: false; error: "input" | "limit" | "read" | "unavailable" };

/** Read a call's instructions (a PDF or pasted text) into this application's template. */
export async function setTemplate(applicationId: string, form: FormData): Promise<SetTemplateResult> {
  const { supabase } = await requireUser();
  const file = form.get("file");
  const text = String(form.get("text") || "").trim();
  const pdf = file instanceof File && file.size ? file : null;
  if (pdf && (pdf.type !== "application/pdf" || pdf.size > MAX_PDF)) return { ok: false, error: "input" };
  if (!pdf && (!text || text.length > MAX_TEXT)) return { ok: false, error: "input" };
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, error: "unavailable" };
  const { data: own } = await supabase.from("arte_applications").select("id, answers").eq("id", applicationId).maybeSingle();
  if (!own) return { ok: false, error: "input" };   // not this artist's application: no model call, no cap spent
  const { data: granted, error: capError } = await supabase.rpc("claim_arte_ai");
  if (capError || granted !== true) return { ok: false, error: "limit" };
  const template = parseTemplate(await readInstructions(pdf ? { pdf: Buffer.from(await pdf.arrayBuffer()) } : { text }));
  if (!template) return { ok: false, error: "read" };
  // texts are keyed by section index: a re-read keeps each one only where the new template still has a text section
  const answers = parseAnswers(own.answers);
  const texts = Object.fromEntries(Object.entries(answers.texts ?? {}).filter(([i]) => template.sections[Number(i)]?.kind === "text"));
  const { error } = await supabase.from("arte_applications").update({ template, answers: { ...answers, texts }, updated_at: new Date().toISOString() }).eq("id", applicationId);
  if (error) throw new Error(error.message);
  revalidatePath("/arte/[lang]/(app)/postulaciones/[id]/formato", "page");
  return { ok: true };
}

const MAX_VALUE = 2_000;   // a field is a line; a text section is a page or two
const MAX_ANSWER = 12_000;

/** Save one personal datum the template asked for, once and for every later application. */
export async function savePrivateField(key: string, value: string) {
  if (fieldKey(key) !== key || value.length > MAX_VALUE) throw new Error("Dato inválido");
  const { user, supabase } = await requireUser();
  await savePrivate(supabase, user.id, { [key]: value });
}

export async function clearPrivate() {
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("arte_private").delete().eq("user_id", user.id);
  if (error) throw new Error(error.message);
  revalidatePath("/arte/[lang]/(app)/postulaciones/[id]/formato", "page");
}

/** Merge a change into the application's answers (texts, chosen CV items and works, links). */
export async function saveAnswers(applicationId: string, patch: Answers) {
  const { supabase } = await requireUser();
  if (JSON.stringify(patch).length > MAX_ANSWER) throw new Error("Demasiado largo");
  const { data, error: readError } = await supabase.from("arte_applications").select("answers").eq("id", applicationId).single();
  if (readError) throw new Error(readError.message);
  const now = parseAnswers(data.answers);
  const next: Answers = {
    texts: { ...now.texts, ...parseAnswers(patch).texts }, links: { ...now.links, ...parseAnswers(patch).links },
    cv: { ...now.cv, ...parseAnswers(patch).cv }, works: parseAnswers(patch).works ?? now.works,
  };
  const { error } = await supabase.from("arte_applications").update({ answers: next, updated_at: new Date().toISOString() }).eq("id", applicationId);
  if (error) throw new Error(error.message);
}

/** Add a CV entry from the template page; it lands in the artist's CV for every later application. */
export async function addCvItem(item: { kind: CvKind; title: string; org?: string; year?: string; until?: string }) {
  const { user, supabase } = await requireUser();
  const title = item.title.trim().slice(0, 300);
  if (!title || !CV_KINDS.some(([k]) => k === item.kind)) throw new Error("Entrada inválida");
  const clip = (s?: string) => s?.trim().slice(0, 200) || null;
  const { data, error } = await supabase.from("arte_cv_items")
    .insert({ user_id: user.id, kind: item.kind, title, org: clip(item.org), year: clip(item.year), until: clip(item.until), source: "application", confirmed: true })
    .select("*").single();
  if (error) throw new Error(error.message);
  return data as CvItem;
}
