"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/arte/supabase-server";
import { readInstructions } from "@/lib/arte/instructions";
import { parseTemplate } from "@/lib/arte/template";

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
  const { data: own } = await supabase.from("arte_applications").select("id").eq("id", applicationId).maybeSingle();
  if (!own) return { ok: false, error: "input" };   // not this artist's application: no model call, no cap spent
  const { data: granted, error: capError } = await supabase.rpc("claim_arte_ai");
  if (capError || granted !== true) return { ok: false, error: "limit" };
  const template = parseTemplate(await readInstructions(pdf ? { pdf: Buffer.from(await pdf.arrayBuffer()) } : { text }));
  if (!template) return { ok: false, error: "read" };
  const { error } = await supabase.from("arte_applications").update({ template, updated_at: new Date().toISOString() }).eq("id", applicationId);
  if (error) throw new Error(error.message);
  revalidatePath("/arte/[lang]/(app)/postulaciones/[id]/formato", "page");
  return { ok: true };
}
