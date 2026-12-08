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
- "fields": personal or administrative data (a cover page). Map each requested datum to one of these keys: ${FIELD_KEYS.join(", ")}. "Tipo y número de documento" is two fields, id_type and id_number. A datum with no key gets "custom:<snake_case_english>". Mark fields the call says are optional ("si los tuvieras", "en caso de que") as optional.
- "cv": CV sections. Map each to one group: degree (undergraduate studies), postgrad, course (courses, workshops, clinics), residency, award (prizes, grants, distinctions), solo (solo shows), group (group shows), project (works, research, collaborations), collection, press. "columns" lists the sub-fields the call asks for each entry (e.g. "Universidad", "Título", "Período").
- "text": a text the artist writes. "prompts" lists what it must cover; max_words when the call sets a limit.
- "works": documentation of works. max_images, since_years (e.g. "últimos 3 años" is 3), sheet true when each image needs its technical information, note for any other rule.
- "links": links the call asks for or allows (video, sound, social posts, a message to the jury), with max_minutes and optional.

new_page is true when the call says the section starts a page ("1.ª página", "carátula"). file_name is the required file name with {LAST} for the surname and {FIRST} for the names (e.g. "PA - {LAST}, {FIRST}"), or null. max_mb is the size limit in MB, or null. notes are other format rules worth showing the artist, in the call's words (at most 6). Leave out what the artist does outside the document (an online form, a separate scholarship request). Unused keys of a section are empty arrays, null, or false.`;

/** The model's raw answer (to be checked with parseTemplate), or null without a key or on any failure. */
export async function readInstructions(input: { pdf?: Buffer; text?: string }): Promise<unknown | null> {
  if (!process.env.ANTHROPIC_API_KEY || (!input.pdf && !input.text)) return null;
  try {
    const client = new Anthropic({ timeout: 55_000, maxRetries: 0 });
    const doc: Anthropic.Beta.BetaContentBlockParam = input.pdf
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: input.pdf.toString("base64") } }
      : { type: "text", text: input.text!.slice(0, 30_000) };
    const r = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16_000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: [doc, { type: "text", text: "Describe the document this call asks for." }] }],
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
