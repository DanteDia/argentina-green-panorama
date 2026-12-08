import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/arte/supabase-server";
import { parseTemplate } from "@/lib/arte/template";
import { InstructionsUpload } from "@/components/arte/InstructionsUpload";
import { asLang, tr } from "@/lib/arte/i18n";

// reading a PDF with Claude can take most of a minute
export const maxDuration = 60;

export default async function Formato({ params }: { params: Promise<{ id: string; lang: string }> }) {
  const { id, lang: l } = await params;
  const t = tr(asLang(l));
  const { supabase } = await requireUser();
  const { data: app } = await supabase.from("arte_applications").select("id, template, arte_programs(name)").eq("id", id).maybeSingle();
  if (!app) notFound();
  const program = app.arte_programs as unknown as { name: string };
  const template = parseTemplate(app.template);

  return (
    <div className="max-w-3xl">
      <Link href={`/arte/postulaciones/${id}`} className="eyebrow">← {program.name}</Link>
      <h1 className="display mt-3 text-3xl leading-tight">{t("Formato de la convocatoria", "The call's format")}</h1>
      {!template ? (
        <section className="card mt-6 p-5"><InstructionsUpload applicationId={id} /></section>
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
          <ol className="mt-6 space-y-3">
            {template.sections.map((s, i) => (
              <li key={i} className="card p-5">
                <p className="eyebrow">{s.title}</p>
                <p className="mt-1 text-sm muted">{
                  s.kind === "fields" ? s.fields.map((f) => f.label).join(" · ")
                  : s.kind === "cv" ? s.groups.map((g) => g.label).join(" · ")
                  : s.kind === "text" ? s.prompts.join(" · ") + (s.max_words ? ` (${s.max_words} ${t("palabras", "words")})` : "")
                  : s.kind === "works" ? [s.max_images && `${t("hasta", "up to")} ${s.max_images} ${t("imágenes", "images")}`, s.since_years && `${t("últimos", "last")} ${s.since_years} ${t("años", "years")}`, s.sheet && t("con ficha técnica", "with technical sheet"), s.note].filter(Boolean).join(" · ")
                  : s.items.map((x) => x.label).join(" · ")
                }</p>
              </li>
            ))}
          </ol>
          <details className="mt-6"><summary className="cursor-pointer text-sm muted">{t("Releer instructivo", "Read the instructions again")}</summary><div className="mt-3"><InstructionsUpload applicationId={id} again /></div></details>
        </>
      )}
    </div>
  );
}
