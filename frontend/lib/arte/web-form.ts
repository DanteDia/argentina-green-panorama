// A call's online application form, read from its page so the artist sees its questions before clicking "Apply".
// The HTML becomes plain text that keeps what Claude needs to structure it (labels, descriptions, options, limits,
// which answers are required, which are uploads); readInstructions does the structuring, as it does for PDFs.
// ponytail: server-rendered forms only (WordPress/Gravity Forms, plain HTML). Forms built by JavaScript (Typeform,
// Airtable) find nothing here and the artist uploads or pastes the instructions instead.
import "server-only";
import { safeFetch } from "./safe-fetch";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128 Safari/537.36";
const MAX_TEXT = 30_000;
const APPLY = /\b(apply|application|bewerb\w*|aplica\w*|postula\w*|inscri\w*|candidat\w*|submit)\b/i;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? m);
const attr = (tag: string, name: string) => new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(tag)?.[2];
const required = (tag: string) => /\srequired(\s|=|>|\/)/i.test(tag) || attr(tag, "aria-required") === "true";

/** What a field asks for, as a marker in the text. Hidden fields and buttons say nothing. */
function marker(tag: string): string {
  const type = (attr(tag, "type") || "text").toLowerCase();
  if (["hidden", "submit", "button", "reset", "image"].includes(type)) return " ";
  const req = required(tag) ? ", required" : "";
  if (type === "checkbox" || type === "radio") return ` [${type === "radio" ? "choose one" : "tick"}${req}] `;
  if (type === "file") return ` [file upload${attr(tag, "accept") ? `: ${attr(tag, "accept")}` : ""}${req}] `;
  const max = attr(tag, "maxlength");
  return ` [${type === "text" ? "short" : type} answer${max ? `, max ${max} characters` : ""}${req}] `;
}

/** A form's questions as plain text, or null for a form too small to be an application (search, login, newsletter). */
export function formText(form: string): string | null {
  const fields = (form.match(/<(textarea|select)\b|<input\b(?![^>]*type\s*=\s*["']?(hidden|submit|button|reset|image)\b)/gi) ?? []).length;
  if (fields < 3 || /type\s*=\s*["']?password/i.test(form)) return null;
  const text = form
    .replace(/<!--[\s\S]*?-->|<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<textarea\b[^>]*>[\s\S]*?<\/textarea>/gi, (t) => {
      const max = attr(t, "maxlength");
      return ` [long answer${max ? `, max ${max} characters` : ""}${required(t) ? ", required" : ""}] `;
    })
    .replace(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi, (_, open: string, body: string) => {
      const opts = [...body.matchAll(/<option\b[^>]*>([\s\S]*?)<\/option>/gi)].map((m) => decode(decode(m[1].replace(/<[^>]+>/g, ""))).trim()).filter(Boolean);
      const req = required(`<select${open}>`) ? ", required" : "";
      // a country or time-zone list says what it is in a few examples, not 200 lines
      return opts.length > 20 ? ` [choose one of ${opts.length} options${req}, e.g. ${opts.slice(0, 4).join(", ")}…] `
        : ` [choose from${req}:]${opts.map((o) => `\n  · ${o}`).join("")}\n`;
    })
    .replace(/<input\b[^>]*>/gi, marker)
    .replace(/<\/?(div|p|li|ul|ol|fieldset|legend|h\d|tr|section|br)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  // decoded twice: WordPress often encodes twice («&amp;euro;»)
  return decode(decode(text)).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n") || null;
}

/** Every application-sized form on the page, as text. */
export function formsIn(html: string): string | null {
  const texts = [...html.matchAll(/<form\b[\s\S]*?<\/form>/gi)].map((m) => formText(m[0])).filter((t): t is string => !!t);
  return texts.length ? texts.join("\n\n").slice(0, MAX_TEXT) : null;
}

const STRONG = /apply now|apply here|application form|on-?line application|submit (your )?application|bewerb|postul|inscrib|aplicar/i;

/** The page's "Apply" links, best first (at most 3): a button that says it outright, then an address that names an
 *  application or form, then any other; same site before other sites. Menu links to the page's own section (an
 *  ancestor of this page, like «/apply/» from «/apply/programs/») go last: they lead back to a listing. */
export function applyLinks(html: string, pageUrl: string): string[] {
  const here = new URL(pageUrl);
  const seen = new Set<string>();
  const found = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].flatMap((m) => {
    const href = attr(`<a${m[1]}>`, "href");
    const text = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href) || !(APPLY.test(text) || APPLY.test(href))) return [];
    let u: URL;
    try { u = new URL(decode(href), here); } catch { return []; }
    const key = u.href.split("#")[0];
    if (key === here.href.split("#")[0] || seen.has(key)) return [];
    seen.add(key);
    const ancestor = u.hostname === here.hostname && here.pathname.startsWith(u.pathname);
    const score = (STRONG.test(text) ? 4 : 0) + (/application|form|apply/i.test(u.pathname) ? 2 : 0) + (u.hostname === here.hostname ? 1 : 0) - (ancestor ? 8 : 0);
    return [{ key, score }];
  });
  return found.sort((a, b) => b.score - a.score).slice(0, 3).map((x) => x.key);
}

async function page(url: string): Promise<{ url: string; html: string } | null> {
  const r = await safeFetch(url, { maxBytes: 3 * 1024 * 1024, headers: { "user-agent": UA, "accept-language": "en,es;q=0.8" } });
  return r && r.contentType.includes("html") ? { url: r.url, html: r.body.toString("utf8") } : null;
}

/** The call's application form, from its page or a page its "Apply" links lead to (one hop). Null when neither has one. */
export async function readCallForm(url: string): Promise<{ url: string; text: string } | null> {
  const first = await page(url);
  if (!first) return null;
  const here = formsIn(first.html);
  if (here) return { url: first.url, text: here };
  for (const next of applyLinks(first.html, first.url)) {   // one hop, the best few candidates
    const second = await page(next);
    const there = second && formsIn(second.html);
    if (there) return { url: second.url, text: there };
  }
  return null;
}
