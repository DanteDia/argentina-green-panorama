import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createServerSupabase } from "@/lib/arte/supabase-server";
import { loadStudio, signedUrls } from "@/lib/arte/data";
import { loadPrivate } from "@/lib/arte/private-data";
import { cvRows, fileNameFor, parseAnswers, parseTemplate, pickWorks, resolveFields, type CvGroup } from "@/lib/arte/template";
import { fitImage } from "@/lib/arte/pdf/fit-image";
import { TemplateDocument, type PdfSection } from "@/lib/arte/pdf/TemplateDocument";
import { accentOf } from "@/lib/arte/pdf/palette";

export const runtime = "nodejs";

// one line under the image: a memo written as a list or verse would push the work past the page
const clipMemo = (s: string | null) => { const t = (s ?? "").replace(/\s+/g, " ").trim(); return t.length > 600 ? `${t.slice(0, 597).trimEnd()}…` : t || null; };
export const maxDuration = 60;
// "youtube.com/x" would print as a relative link that opens nothing
const withScheme = (u: string) => (u && !/^[a-z][a-z0-9+.-]*:/i.test(u) ? `https://${u}` : u);

/** The application as one PDF in the call's own format, named and sized as the call asks. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "no autenticado" }, { status: 401 });
  const [{ data: app }, studio, priv] = await Promise.all([
    supabase.from("arte_applications").select("template, answers, arte_programs(name, closes_at)").eq("id", applicationId).maybeSingle(),
    loadStudio(supabase, auth.user.id),
    loadPrivate(supabase, auth.user.id),
  ]);
  const template = parseTemplate(app?.template);
  if (!app || !template) return NextResponse.json({ error: "no existe" }, { status: 404 });
  if (!studio.profile) return NextResponse.json({ error: "completá tu perfil" }, { status: 400 });
  const profile = studio.profile;
  const program = app.arte_programs as unknown as { name: string; closes_at: string | null };
  const answers = parseAnswers(app.answers);
  const groups = template.sections.flatMap((s) => (s.kind === "cv" ? s.groups.map((g) => g.key) : [])) as CvGroup[];

  // images share 90% of the call's size limit (or ~15 MB, still mailable, when it sets none); text weighs little
  const worksSec = template.sections.find((s) => s.kind === "works");
  const works = worksSec?.kind === "works" ? pickWorks(studio.works, worksSec, program.closes_at, answers.works).works : [];
  const budget = Math.floor((template.max_mb ? template.max_mb * 0.9 : 15) * 1e6 / Math.max(1, works.length));
  const urls = await signedUrls(supabase, works.map((w) => w.images[0]));
  const images = await Promise.all(works.map(async (w) => {
    try { const r = await fetch(urls[w.images[0]]); return r.ok ? await fitImage(await r.arrayBuffer(), budget) : null; } catch { return null; }   // left out, caption stays
  }));

  const missingFields: Record<number, number> = {};
  const sections: PdfSection[] = template.sections.map((s, i): PdfSection => {
    const base = { title: s.title, new_page: s.new_page };
    switch (s.kind) {
      case "fields": {
        const fs = resolveFields(s.fields, { profile, priv, authEmail: auth.user!.email ?? null, closesAt: program.closes_at, app: answers.fields, techniques: studio.works.map((w) => w.technique) })
          // a call-specific answer the artist hasn't confirmed here (another call's, or a suggestion) is not printed
          .map((f) => (f.source === "previous" || (f.source === "guess" && f.key.startsWith("custom:")) ? { ...f, value: "" } : f));
        missingFields[i] = fs.filter((f) => !f.value && !f.optional).length;
        return { ...base, kind: "fields", rows: fs.filter((f) => f.value || !f.optional).map((f) => [f.label, f.value]) };
      }
      case "cv": return { ...base, kind: "cv", groups: s.groups.map((g) => ({
        label: g.label,
        rows: cvRows(studio.cv, g.key, answers.cv?.[g.key], groups).filter((r) => r.checked).map(({ item: c }) => ({
          text: [c.title, c.org !== c.title ? c.org : null, c.city].filter(Boolean).join(" · "),
          when: [c.year, c.until !== c.year && c.until].filter(Boolean).join("–"),
          note: answers.notes?.[`cv:${c.id}`] || null,
        })),
      })) };
      case "text": return { ...base, kind: "text", text: answers.texts?.[i] ?? "" };
      case "works": return { ...base, kind: "works", works: works.map((w, j) => ({ src: images[j], title: w.title, year: w.year, caption: [w.title, w.year, w.technique, w.dimensions].filter(Boolean).join(", "), link: w.link ?? null, experiential: !!w.experiential, memo: clipMemo(w.description || w.concept || null) })) };
      case "links": return { ...base, kind: "links", rows: s.items.map((x) => [x.label, withScheme(answers.links?.[x.label] ?? ""), answers.notes?.[`link:${x.label}`] || null] as [string, string, string | null]).filter(([, v]) => v) };
    }
  });

  const fileName = fileNameFor(template.file_name, priv.legal_name, profile.name);
  // the accent comes from the artist's most recent works in this application: their taste, not a house style
  const recent = works.map((w, j) => ({ y: parseInt(w.year ?? "", 10) || 0, img: images[j] })).sort((a, b) => b.y - a.y).slice(0, 4).map((x) => x.img);
  const look = { accent: await accentOf(recent), program: program.name, name: priv.chosen_name || profile.name, site: profile.website?.replace(/^https?:\/\/(www\.)?/, "") || null };
  const pdf = await renderToBuffer(TemplateDocument({ title: fileName.replace(/\.pdf$/, ""), author: priv.legal_name || profile.name, sections, look }));
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="postulacion.pdf"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "x-formato-bytes": String(pdf.length),
      "x-formato-limit-bytes": template.max_mb ? String(template.max_mb * 1e6) : "",
      "x-formato-file-name": encodeURIComponent(fileName),
      "x-formato-missing-fields": String(sections.reduce((n, s, i) => n + (s.kind === "fields" ? missingFields[i] : 0), 0)),
      // a draft's "[completar: …]" left in is as unfinished as an empty text
      "x-formato-empty-texts": String(sections.filter((s) => s.kind === "text" && (!s.text.trim() || /\[completar:/i.test(s.text))).length),
      "x-formato-missing-images": String(images.filter((x) => !x).length),
      "cache-control": "private, no-store",
    },
  });
}
