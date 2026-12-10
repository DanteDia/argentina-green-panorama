import Link from "next/link";
import { createHash } from "node:crypto";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/arte/supabase-server";
import { frozenFields, cvRows, fileNameFor, parseAnswers, parseTemplate, pickWorks, resolveFields, type AppTemplate, type Answers, type CvGroup } from "@/lib/arte/template";
import { loadStudio, signedUrls } from "@/lib/arte/data";
import { loadPrivate } from "@/lib/arte/private-data";
import { TemplateForm, type FormSection, type WorkCard } from "@/components/arte/TemplateForm";
import type { ArteWork } from "@/lib/arte/types";
import { InstructionsUpload } from "@/components/arte/InstructionsUpload";
import { AutoFormRead } from "@/components/arte/AutoFormRead";
import { pastTexts, type PastText } from "@/lib/arte/reuse";
import { asLang, tr } from "@/lib/arte/i18n";

// reading a PDF, or the call's online form, with Claude can take most of a minute
export const maxDuration = 60;

export default async function Formato({ params }: { params: Promise<{ id: string; lang: string }> }) {
  const { id, lang: l } = await params;
  const t = tr(asLang(l));
  const { user, supabase } = await requireUser();
  const [{ data: app }, studio, priv] = await Promise.all([
    supabase.from("arte_applications").select("id, template, answers, arte_programs(name, closes_at, url)").eq("id", id).maybeSingle(),
    loadStudio(supabase, user.id),
    loadPrivate(supabase, user.id),
  ]);
  if (!app) notFound();
  const program = app.arte_programs as unknown as { name: string; closes_at: string | null; url: string | null };
  const template = parseTemplate(app.template);
  const answers = parseAnswers(app.answers);
  const frozen = template && frozenFields(template, answers, priv);
  if (frozen) {   // once per older application: its call's answers stop following the saved data
    answers.fields = frozen;
    await supabase.from("arte_applications").update({ answers }).eq("id", id);
  }
  const sections = template && studio.profile
    ? await formSections(template, answers, { ...studio, profile: studio.profile }, priv, user.email ?? null, program.closes_at, supabase, await earlierTexts(supabase, user.id, id, studio.texts, t("Perfil", "Profile")))
    : null;

  return (
    <div className="max-w-3xl">
      <Link href={`/arte/postulaciones/${id}`} className="eyebrow">← {program.name}</Link>
      <h1 className="display mt-3 text-3xl leading-tight">{t("Formato de la convocatoria", "The call's format")}</h1>
      {!template ? (
        <section className="card mt-6 p-5">{program.url ? <AutoFormRead applicationId={id} /> : <InstructionsUpload applicationId={id} />}</section>
      ) : (
        <>
          {(template.file_name || template.max_mb || template.notes.length > 0) && (
            <section className="card mt-6 p-5 text-sm">
              <p className="eyebrow">{t("Reglas", "Rules")}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {template.file_name && <li>{t("Nombre del archivo", "File name")}: {template.file_name.replace(/\.pdf$/i, "").replace("{LAST}", t("APELLIDO", "SURNAME")).replace("{FIRST}", t("NOMBRE", "NAME"))}.pdf</li>}
                {template.max_mb && <li>{t("Peso máximo", "Maximum size")}: {template.max_mb} MB</li>}
                {template.notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </section>
          )}
          <div className="mt-6">{sections
            ? <TemplateForm key={createHash("sha1").update(JSON.stringify(template)).digest("hex")} applicationId={id} sections={sections} maxMb={template.max_mb}
                fileName={fileNameFor(template.file_name, priv.legal_name, studio.profile?.name ?? "postulacion")} />
            : <p className="card p-5 text-sm">{t("Completá tu perfil primero.", "Complete your profile first.")} <Link href="/arte/perfil" className="underline">{t("Ir al perfil →", "Go to profile →")}</Link></p>}</div>
          <details className="mt-6"><summary className="cursor-pointer text-sm muted">{t("Releer instructivo", "Read the instructions again")}</summary><div className="mt-3"><InstructionsUpload applicationId={id} again /></div></details>
        </>
      )}
    </div>
  );
}

type Studio = Awaited<ReturnType<typeof loadStudio>>;

/** What the artist already wrote: their profile's texts and every text section of their other applications. */
async function earlierTexts(supabase: Parameters<typeof signedUrls>[0], userId: string, applicationId: string, texts: Studio["texts"], profileLabel: string): Promise<PastText[]> {
  const { data } = await supabase.from("arte_applications").select("template, answers, updated_at, arte_programs(name)").eq("user_id", userId).neq("id", applicationId)
    .not("template", "is", null).order("updated_at", { ascending: false }).limit(20);
  const fromApps = (data ?? []).flatMap((a) => {
    const tpl = parseTemplate(a.template), ans = parseAnswers(a.answers);
    const name = (a.arte_programs as unknown as { name: string } | null)?.name ?? "";
    return (tpl?.sections ?? []).flatMap((s, i) => (s.kind === "text" && ans.texts?.[i]
      ? [{ label: [name.slice(0, 40), s.title.slice(0, 50)].filter(Boolean).join(" · "), title: s.title, text: ans.texts[i], at: a.updated_at as string }] : []));
  });
  const fromProfile = Object.entries(texts).flatMap(([kind, byLang]) => Object.entries(byLang ?? {}).map(([lang, text]) =>
    ({ label: `${profileLabel} · ${kind.replace("_", " ")} (${lang.toUpperCase()})`, title: kind, text: text ?? "", at: "" })));
  return [...fromApps, ...fromProfile];
}

/** Each template section with the artist's data already in it, as the form shows it. */
async function formSections(template: AppTemplate, answers: Answers, studio: Studio & { profile: NonNullable<Studio["profile"]> }, priv: Record<string, string>,
  authEmail: string | null, closesAt: string | null, supabase: Parameters<typeof signedUrls>[0], past: PastText[]): Promise<FormSection[]> {
  const groups = template.sections.flatMap((s) => (s.kind === "cv" ? s.groups.map((g) => g.key) : [])) as CvGroup[];
  const worksSec = template.sections.find((s) => s.kind === "works");
  const picked = worksSec?.kind === "works" ? pickWorks(studio.works, worksSec, closesAt, answers.works) : null;
  const usable = studio.works.filter((w) => w.images.length);
  const thumbs = await signedUrls(supabase, usable.map((w) => w.images[0]));
  const card = (w: ArteWork): WorkCard => ({ id: w.id, title: w.title, year: w.year, technique: w.technique, dimensions: w.dimensions, description: w.description || w.concept || null, thumb: thumbs[w.images[0]] ?? null });
  return template.sections.map((s, index): FormSection => {
    switch (s.kind) {
      case "fields": return { kind: "fields", title: s.title, fields: resolveFields(s.fields, { profile: studio.profile, priv, authEmail, closesAt, app: answers.fields, techniques: studio.works.map((w) => w.technique) }) };
      case "cv": return { kind: "cv", title: s.title, groups: s.groups.map((g) => ({ ...g, rows: cvRows(studio.cv, g.key, answers.cv?.[g.key], groups).map(({ item, checked }) => ({ id: item.id, title: item.title, org: item.org, year: item.year, until: item.until ?? null, checked, note: answers.notes?.[`cv:${item.id}`] ?? "" })) })) };
      case "text": return { kind: "text", title: s.title, index, prompts: s.prompts, max_words: s.max_words, text: answers.texts?.[index] ?? "", guide: answers.guide?.[index] ?? null, past: pastTexts(s.title, past).map(({ label, text }) => ({ label, text })) };
      case "works": return {
        kind: "works", title: s.title, max: s.max_images ?? 10, outsideWindow: picked!.outsideWindow,
        since: s.since_years && closesAt ? String(Number(closesAt.slice(0, 4)) - s.since_years) : undefined,
        chosen: picked!.works.map(card), others: usable.filter((w) => !picked!.works.includes(w)).map(card),
      };
      case "links": return { kind: "links", title: s.title, suggestions: [...new Map(studio.works.filter((w) => w.link).map((w) => [w.link!, { label: w.title, url: w.link! }])).values()], items: s.items.map((x) => ({ ...x, value: answers.links?.[x.label] ?? "", note: answers.notes?.[`link:${x.label}`] ?? "" })) };
    }
  });
}
