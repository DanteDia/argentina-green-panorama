import { requireUser } from "@/lib/arte/supabase-server";
import { loadStudio } from "@/lib/arte/data";
import { ProfileTabs } from "@/components/arte/ProfileTabs";
import { deleteCvItem, upsertCvItem } from "../actions";
import { cvKinds } from "@/lib/arte/cv";
import { asLang, tr } from "@/lib/arte/i18n";
import { CvPaste } from "@/components/arte/CvPaste";
import type { CvItem } from "@/lib/arte/types";

// the AI drafts started from this page are server actions that wait up to 45 s for the model (lib/arte/llm.ts)
export const maxDuration = 60;

export default async function Cv({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = tr(lang), KINDS = cvKinds(lang);
  const { user, supabase } = await requireUser();
  const { cv } = await loadStudio(supabase, user.id);
  return (
    <div className="max-w-4xl">
      <p className="eyebrow">{t("Perfil", "Profile")}</p>
      <h1 className="display mt-2 text-4xl">CV</h1>
      <p className="mt-2 muted">{t("Cuando te seleccionan en una postulación, se suma solo.", "When you are selected in an application, it is added on its own.")}</p>
      <ProfileTabs />
      <CvPaste />
      <p className="mt-6 text-sm muted">{t("O sumá una línea a mano:", "Or add a line by hand:")}</p>
      <form action={upsertCvItem} className="card mt-2 grid gap-3 p-5 md:grid-cols-6">
        <CvFields t={t} kinds={KINDS} />
        <button className="btn btn-primary justify-center md:col-start-6">{t("Agregar", "Add")}</button>
      </form>
      <div className="mt-6 space-y-6">
        {KINDS.map(([k, l]) => {
          const items = cv.filter((c) => c.kind === k);
          if (!items.length) return null;
          return (
            <section key={k}>
              <h2 className="eyebrow">{l}</h2>
              <ul className="mt-2 divide-y divide-[var(--line)] card has-[details[open]]:relative has-[details[open]]:z-20">
                {items.map((c) => (
                  <li key={c.id} className="relative flex items-center justify-between gap-4 px-4 py-3 text-sm">
                    <span><span className="muted mr-3 tabular-nums">{[c.year, c.until !== c.year && c.until].filter(Boolean).join("–") || "—"}</span><span className="font-medium">{c.title}</span>{c.org && c.org !== c.title && <span className="muted">, {c.org}</span>}{c.city && <span className="muted">, {c.city}</span>}
                      {c.source !== "manual" && <span className="pill ml-2">{c.source === "graph" ? t("de la escena", "from the scene") : c.source === "application" ? t("de una postulación", "from an application") : t("importado", "imported")}</span>}</span>
                    <span className="flex shrink-0 items-center gap-3">
                      {/* native details: no client state; keyed on the line's content so a save remounts it closed.
                          The open list is lifted above the next section, whose blurred card would otherwise cover the form. */}
                      <details key={JSON.stringify(c)}>
                        <summary className="cursor-pointer list-none muted hover:text-[var(--ink)] [&::-webkit-details-marker]:hidden" aria-label={`${t("Editar", "Edit")}: ${c.title}`}>{t("Editar", "Edit")}</summary>
                        <form action={upsertCvItem} className="card absolute left-0 right-0 z-10 mt-2 grid gap-3 bg-[#fafcfa] p-5 backdrop-blur-none md:grid-cols-6">
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="link" value={c.link ?? ""} />
                          <CvFields t={t} kinds={KINDS} item={c} />
                          <button className="btn btn-primary justify-center md:col-start-6">{t("Guardar", "Save")}</button>
                        </form>
                      </details>
                      <form action={deleteCvItem.bind(null, c.id)}><button className="muted hover:text-[var(--warn)]" aria-label={t("Borrar", "Delete")}>×</button></form>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** The fields of one CV line: empty to add one, filled from `item` to edit it. */
function CvFields({ t, kinds, item }: { t: (es: string, en: string) => string; kinds: [string, string][]; item?: CvItem }) {
  return (
    <>
      <select name="kind" defaultValue={item?.kind} className="input md:col-span-2" aria-label={t("Tipo", "Type")}>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <input name="title" defaultValue={item?.title} className="input md:col-span-4" placeholder={t("Título (muestra, premio, carrera…)", "Title (show, prize, degree…)")} required aria-label={t("Título", "Title")} />
      <input name="org" defaultValue={item?.org ?? ""} className="input md:col-span-2" placeholder={t("Institución / espacio", "Institution / space")} aria-label={t("Institución", "Institution")} />
      <input name="city" defaultValue={item?.city ?? ""} className="input" placeholder={t("Ciudad", "City")} aria-label={t("Ciudad", "City")} />
      <input name="country" defaultValue={item?.country ?? ""} className="input" placeholder={t("País", "Country")} aria-label={t("País", "Country")} />
      <input name="year" defaultValue={item?.year ?? ""} className="input" placeholder={t("Año", "Year")} aria-label={t("Año", "Year")} />
      <input name="until" defaultValue={item?.until ?? ""} className="input" placeholder={t("Hasta (opcional)", "Until (optional)")} aria-label={t("Hasta", "Until")} />
    </>
  );
}
