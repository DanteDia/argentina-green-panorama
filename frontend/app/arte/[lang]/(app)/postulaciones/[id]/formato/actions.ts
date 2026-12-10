"use server";
import { fixAccents } from "@/lib/arte/accents";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/arte/supabase-server";
import { readInstructions } from "@/lib/arte/instructions";
import { readCallForm } from "@/lib/arte/web-form";
import { CV_GROUPS, CV_NOTE_MAX, GROUP_KINDS, fieldKey, parseAnswers, parseTemplate, type Answers, type CvGroup } from "@/lib/arte/template";
import { savePrivate } from "@/lib/arte/private-data";
import { CV_KINDS } from "@/lib/arte/cv";
import type { CvItem, CvKind, Program } from "@/lib/arte/types";
import { loadStudio } from "@/lib/arte/data";
import { loadHistory } from "@/lib/arte/history-data";
import { complete } from "@/lib/arte/llm";
import { buildTextPrompt, fitWords } from "@/lib/arte/template-text";
import { buildAssemblePrompt, buildGuidePrompt, parseGuide } from "@/lib/arte/guide";
import type { GuideState } from "@/lib/arte/template";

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
  await saveTemplate(supabase, applicationId, own.answers, template);
  return { ok: true };
}

export type AutoTemplateResult = { ok: true } | { ok: false; error: "noform" | "limit" | "read" | "unavailable" };

/** Read the call's online application form from its own page (or the page its "Apply" link leads to), with no upload.
 *  Runs when the artist opens the format of an application that has none. The page is fetched before any model call,
 *  so a call with no readable form costs nothing from the AI cap. */
export async function autoTemplate(applicationId: string): Promise<AutoTemplateResult> {
  const started = Date.now();
  const { supabase } = await requireUser();
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, error: "unavailable" };
  const { data: own } = await supabase.from("arte_applications").select("id, answers, template, arte_programs(url)").eq("id", applicationId).maybeSingle();
  if (!own) return { ok: false, error: "noform" };
  if (parseTemplate(own.template)) return { ok: true };   // read already (another tab, or a double mount)
  const url = (own.arte_programs as unknown as { url: string | null } | null)?.url;
  const form = url ? await readCallForm(url) : null;
  if (!form) return { ok: false, error: "noform" };
  const { data: granted, error: capError } = await supabase.rpc("claim_arte_ai");
  if (capError || granted !== true) return { ok: false, error: "limit" };
  // the route has 60 s: the model gets what the page search left, so it ends with an answer, not a killed request
  const template = parseTemplate(await readInstructions({ form }, Math.max(20_000, 55_000 - (Date.now() - started))));
  if (!template) return { ok: false, error: "read" };
  template.notes = [`↗ ${form.url}`, ...template.notes].slice(0, 7);   // where the artist fills it in, in no language
  await saveTemplate(supabase, applicationId, own.answers, template);
  return { ok: true };
}

async function saveTemplate(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], applicationId: string, rawAnswers: unknown, template: NonNullable<ReturnType<typeof parseTemplate>>) {
  // texts are keyed by section index: a re-read keeps each one only where the new template still has a text section
  const answers = parseAnswers(rawAnswers);
  const texts = Object.fromEntries(Object.entries(answers.texts ?? {}).filter(([i]) => template.sections[Number(i)]?.kind === "text"));
  const guide = Object.fromEntries(Object.entries(answers.guide ?? {}).filter(([i]) => template.sections[Number(i)]?.kind === "text"));
  const { error } = await supabase.from("arte_applications").update({ template, answers: { ...answers, texts, guide }, updated_at: new Date().toISOString() }).eq("id", applicationId);
  if (error) throw new Error(error.message);
  revalidatePath("/arte/[lang]/(app)/postulaciones/[id]/formato", "page");
}

const MAX_VALUE = 2_000;   // a field is a line; a text section is a page or two
const MAX_ANSWER = 12_000;

/** Save one field. The artist's data is kept for later applications; a call's own question (custom:) is also this
 *  application's answer, so another call asking the same thing shows it only to confirm. */
export async function saveField(applicationId: string, key: string, value: string) {
  value = value.trim();
  if (fieldKey(key) !== key || value.length > MAX_VALUE) throw new Error("Dato inválido");
  const { user, supabase } = await requireUser();
  // the application first: one that isn't this artist's throws before anything is saved
  if (key.startsWith("custom:")) await saveAnswers(applicationId, { fields: { [key]: value } });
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
  const texts = Object.fromEntries(Object.entries(parseAnswers(patch).texts ?? {}).map(([k, v]) => [k, fixAccents(v)]));
  const notes = Object.fromEntries(Object.entries(parseAnswers(patch).notes ?? {}).map(([k, v]) => [k, fixAccents(v.trim().slice(0, k.startsWith("cv:") ? CV_NOTE_MAX : 400))]));
  const fields = { ...now.fields };
  for (const [k, v] of Object.entries(parseAnswers(patch).fields ?? {})) {
    if (!k.startsWith("custom:") || fieldKey(k) !== k || v.length > MAX_VALUE) continue;
    if (v.trim()) fields[k] = v.trim(); else delete fields[k];
  }
  const guide = { ...now.guide };
  for (const [key, g] of Object.entries(parseAnswers(patch).guide ?? {})) {
    if (!/^\d{1,2}$/.test(key)) continue;
    const k = String(Number(key));
    const cut = (xs: string[], n: number, len: number) => xs.slice(0, n).map((x) => x.slice(0, len));
    guide[k] = { tips: cut(g.tips, 3, 400), questions: cut(g.questions, 5, 300), replies: cut(g.replies, 5, 600) };
  }
  const next: Answers = {
    ...(Object.keys(guide).length ? { guide } : {}),
    // an application from before per-application answers keeps no `fields` until it has one, so the page can freeze it
    ...(now.fields || Object.keys(fields).length ? { fields } : {}), texts: { ...now.texts, ...texts }, links: { ...now.links, ...parseAnswers(patch).links },
    cv: { ...now.cv, ...parseAnswers(patch).cv }, works: parseAnswers(patch).works ?? now.works, notes: { ...now.notes, ...notes },
  };
  const { error } = await supabase.from("arte_applications").update({ answers: next, updated_at: new Date().toISOString() }).eq("id", applicationId);
  if (error) throw new Error(error.message);
  return { texts, notes };   // as stored, accents included, for the editor to show
}

/** Add a CV entry from the template page; it lands in the artist's CV for every later application. */
export async function addCvItem(item: { kind: CvKind; title: string; org?: string; year?: string; until?: string }) {
  const { user, supabase } = await requireUser();
  const title = fixAccents(item.title.trim().slice(0, 300));
  if (!title || !CV_KINDS.some(([k]) => k === item.kind)) throw new Error("Entrada inválida");
  const clip = (s?: string) => s?.trim().slice(0, 200) || null;
  const { data, error } = await supabase.from("arte_cv_items")
    .insert({ user_id: user.id, kind: item.kind, title, org: clip(item.org), year: clip(item.year), until: clip(item.until), source: "application", confirmed: true })
    .select("*").single();
  if (error) throw new Error(error.message);
  return data as CvItem;
}

/** Move a CV entry to the group it belongs in: its kind changes in the artist's CV, so every later application reads it right. */
export async function moveCvItem(id: string, group: CvGroup) {
  if (!(CV_GROUPS as readonly string[]).includes(group)) throw new Error("Grupo inválido");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("arte_cv_items").update({ kind: GROUP_KINDS[group][0] }).eq("id", id);
  if (error) throw new Error(error.message);
}

export type DraftResult = { ok: true; text: string } | { ok: false; error: "limit" | "ai" | "profile" };

/** Draft (or redo, with the artist's note) a text section of the template, and keep it as the section's answer. */
export async function draftText(applicationId: string, sectionIndex: number, current?: string, note?: string): Promise<DraftResult> {
  const { user, supabase } = await requireUser();
  const [{ data: app }, studio] = await Promise.all([
    supabase.from("arte_applications").select("template, answers, arte_programs(*)").eq("id", applicationId).single(),
    loadStudio(supabase, user.id),
  ]);
  const sections = parseTemplate(app?.template)?.sections ?? [];
  const section = sections[sectionIndex];
  if (!app || !studio.profile || section?.kind !== "text") return { ok: false, error: "profile" };
  const program = app.arte_programs as unknown as Program;
  const { data: granted, error: capError } = await supabase.rpc("claim_arte_ai");
  if (capError || granted !== true) return { ok: false, error: "limit" };
  const history = await loadHistory(program.id, studio.profile).catch(() => null);
  const jury = history?.editions.find((e) => e.year === history.latestJuryYear)?.jury ?? [];
  const saved = parseAnswers(app.answers).texts ?? {};
  const others = sections.flatMap((s, i) => (s.kind === "text" && i !== sectionIndex && saved[i]?.trim() ? [{ title: s.title, text: saved[i] }] : []));
  const { system, prompt } = buildTextPrompt({ others,
    profile: studio.profile, works: studio.works, cv: studio.cv, texts: studio.texts, program, section,
    jury: jury.map((p) => ({ name: p.name, context: p.context })), current: current?.slice(0, 10_000), note: note?.slice(0, 500),
  });
  const raw = await complete(prompt, { system, maxTokens: Math.min(6000, Math.max(1800, (section.max_words ?? 0) * 3)) });
  if (!raw) return { ok: false, error: "ai" };
  const text = section.max_words ? fitWords(raw, section.max_words) : raw;   // the model overshoots by a few words now and then
  const { texts } = await saveAnswers(applicationId, { texts: { [sectionIndex]: text } });
  return { ok: true, text: texts[sectionIndex] ?? text };   // as stored, accents included
}

export type GuideResult = { ok: true; guide: GuideState } | { ok: false; error: "profile" | "limit" | "ai" };

/** "Pensarlo conmigo": tips from the program, its jury and past participants, and small questions for the artist to
 *  answer in a line. The AI writes no part of the text here. */
export async function guideText(applicationId: string, sectionIndex: number): Promise<GuideResult> {
  const { user, supabase } = await requireUser();
  const [{ data: app }, studio] = await Promise.all([
    supabase.from("arte_applications").select("template, answers, arte_programs(*)").eq("id", applicationId).single(),
    loadStudio(supabase, user.id),
  ]);
  const section = parseTemplate(app?.template)?.sections[sectionIndex];
  if (!app || !studio.profile || section?.kind !== "text") return { ok: false, error: "profile" };
  const program = app.arte_programs as unknown as Program;
  const { data: granted, error: capError } = await supabase.rpc("claim_arte_ai");
  if (capError || granted !== true) return { ok: false, error: "limit" };
  const history = await loadHistory(program.id, studio.profile).catch(() => null);
  const jury = history?.editions.find((e) => e.year === history.latestJuryYear)?.jury ?? [];
  const alumni = (history?.editions ?? []).flatMap((e) => [...e.selected, ...e.awarded]);
  const { system, prompt } = buildGuidePrompt({
    profile: studio.profile, works: studio.works, cv: studio.cv, texts: studio.texts, program, section,
    jury: jury.map((p) => ({ name: p.name, context: p.context })), alumni: alumni.map((p) => ({ name: p.name, context: p.context })),
  });
  const g = parseGuide((await complete(prompt, { system, maxTokens: 1200 })) ?? "");
  if (!g) return { ok: false, error: "ai" };
  const guide = { ...g, replies: [] };
  await saveAnswers(applicationId, { guide: { [sectionIndex]: guide } });
  return { ok: true, guide };
}

/** Joins the artist's replies into the section's text, with their words and nothing added. */
export async function assembleText(applicationId: string, sectionIndex: number): Promise<DraftResult> {
  const { supabase } = await requireUser();
  const { data: app } = await supabase.from("arte_applications").select("template, answers").eq("id", applicationId).single();
  const section = parseTemplate(app?.template)?.sections[sectionIndex];
  const g = parseAnswers(app?.answers).guide?.[sectionIndex];
  if (!app || section?.kind !== "text" || !g?.replies.some((r) => r.trim())) return { ok: false, error: "profile" };
  const { data: granted, error: capError } = await supabase.rpc("claim_arte_ai");
  if (capError || granted !== true) return { ok: false, error: "limit" };
  const { system, prompt } = buildAssemblePrompt(section, g.questions, g.replies);
  const text = await complete(prompt, { system, maxTokens: Math.min(4000, Math.max(800, (section.max_words ?? 300) * 3)) });
  if (!text) return { ok: false, error: "ai" };
  const { texts } = await saveAnswers(applicationId, { texts: { [sectionIndex]: text } });
  return { ok: true, text: texts[sectionIndex] ?? text };
}
