// Claude reads a call's instructions (PDF or pasted text) into the template shape of lib/arte/template.ts. The answer is
// constrained by a JSON schema and still checked by parseTemplate. Only the call's own document is sent: never the
// artist's data.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { CV_GROUPS, FIELD_KEYS } from "./template";

const MODEL = process.env.ARTE_CLAUDE_MODEL || "claude-opus-5-5";
const S = { type: "string" } as const;
const nullable = (t: "string" | "integer" | "number") => ({ anyOf: [{ type: t }, { type: "null" }] });
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

// One flat section shape (every key present, unused ones empty or null) keeps the schema simple for constrained output.
const SECTION = object({
  kind: { type: "string", enum: ["fields", "cv", "text", "works", "links"] },
  title: S, new_page: { type: "boolean" },
  fields: { type: "array", items: object({ key: S, label: S, optional: { type: "boolean" } }) },
  groups: { type: "array", items: object({ key: { type: "string", enum: [...CV_GROUPS] }, label: S, columns: { type: "array", items: S } }) },
  prompts: { type: "array", items: S }, max_words: nullable("integer"),
  max_images: nullable("integer"), since_years: nullable("integer"), sheet: { type: "boolean" }, note: nullable("string"),
  items: { type: "array", items: object({ label: S, max_minutes: nullable("integer"), optional: { type: "boolean" } }) },
});
const SCHEMA = object({ file_name: nullable("string"), max_mb: nullable("number"), notes: { type: "array", items: S }, sections: { type: "array", items: SECTION } });

const SYSTEM = `You read an art call's application instructions and describe the document the artist must hand in, section by section, in the call's order. Copy the call's labels verbatim, in its language.

Section kinds:
- "fields": personal or administrative data (a cover page). Map each requested datum to one of these keys: ${FIELD_KEYS.join(", ")}. "Tipo y número de documento" is two fields, id_type and id_number. artist_name is the name the artist works and signs under ("Artist name", "Name for representation"); chosen_name is only a self-chosen identity name ("nombre elegido"). country is the country of residence; time_zone and pronouns have their own keys. A datum with no key gets "custom:<snake_case_english>". Mark fields the call says are optional ("si los tuvieras", "en caso de que") as optional.
- "cv": CV sections. Map each to one group: degree (undergraduate studies), postgrad, course (courses, workshops, clinics), residency, award (prizes, grants, distinctions), solo (solo shows), group (group shows), project (works, research, collaborations), collection, press. "columns" lists the sub-fields the call asks for each entry (e.g. "Universidad", "Título", "Período").
- "text": a text the artist writes. "prompts" lists what it must cover; max_words when the call sets a limit.
- "works": documentation of works. max_images, since_years (e.g. "últimos 3 años" is 3), sheet true when each image needs its technical information, note for any other rule.
- "links": links the call asks for or allows (video, sound, social posts, a message to the jury), with max_minutes and optional.

new_page is true when the call says the section starts a page ("1.ª página", "carátula"). file_name is the required file name with {LAST} for the surname and {FIRST} for the names (e.g. "PA - {LAST}, {FIRST}"), or null. max_mb is the size limit in MB, or null. notes are other format rules worth showing the artist, in the call's words (at most 6). Leave out what the artist does outside the document (an online form, a separate scholarship request), unless what you are reading is the online form itself. Unused keys of a section are empty arrays, null, or false.`;

// A call's online form, as web-form.ts writes it: the form is what the artist fills, so here nothing is left out.
const FORM_ASK = (url: string) => `This is the call's online application form (${url}), as text: each question with its label, then a marker in brackets for the answer it takes ("short answer", "long answer", "tick", "choose from", "file upload", with "required" and any length limit), then the form's own help text. The artist fills this form online: describe every question in the form's order as the sections, instead of a document to hand in.
- Personal and contact questions go in "fields". A question with choices keeps them in its label, e.g. "Proficiency of English language (Elementary / Limited working / Professional working / Full professional / Native)".
- Written answers go in "text", one section per question, with its help text as prompts and max_words from the form's limit (characters ÷ 6, rounded down).
- Image uploads of the artist's work go in "works" (max_images from the form). Links to video or sound and other uploads (a portfolio file) go in "links".
- What the artist must accept (fees, deposits, terms) goes in notes, in the form's words, first.
file_name and max_mb are null unless the form names a file.`;

/** The model's raw answer (to be checked with parseTemplate), or null without a key or on any failure. */
export async function readInstructions(input: { pdf?: Buffer; text?: string; form?: { url: string; text: string } }, timeoutMs = 55_000): Promise<unknown | null> {
  if (!process.env.ANTHROPIC_API_KEY || (!input.pdf && !input.text && !input.form)) return null;
  try {
    const client = new Anthropic({ timeout: timeoutMs, maxRetries: 0 });
    const doc: Anthropic.Beta.BetaContentBlockParam = input.pdf
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: input.pdf.toString("base64") } }
      : { type: "text", text: (input.form ? input.form.text : input.text!).slice(0, 30_000) };
    const r = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16_000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: [doc, { type: "text", text: input.form ? FORM_ASK(input.form.url) : "Describe the document this call asks for." }] }],
    });
    if (r.stop_reason !== "end_turn") {
      console.error(`[arte/instructions] ${r.model}: stop_reason=${r.stop_reason}`);
      return null;
    }
    const text = r.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    try { return JSON.parse(text); } catch { console.error("[arte/instructions] answer was not valid JSON"); return null; }   // never log the text
  } catch (e) {
    console.error(e instanceof Anthropic.APIError ? `[arte/instructions] Claude ${e.status ?? "no response"}: ${e.message}` : `[arte/instructions] failed: ${e instanceof Error ? e.message : e}`);
    return null;
  }
}
