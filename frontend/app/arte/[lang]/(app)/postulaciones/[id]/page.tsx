import { checklistHref, liveGaps } from "@/lib/arte/checklist";
import { loadStudio } from "@/lib/arte/data";
import { completeness } from "@/lib/arte/completeness";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/arte/supabase-server";
import { programState } from "@/lib/arte/dates";
import { Checklist, Notes, StatusPicker } from "@/components/arte/AppDetail";
import { deleteApplication } from "../actions";
import { loadHistory } from "@/lib/arte/history-data";
import { ProgramHistory } from "@/components/arte/ProgramHistory";
import type { AppStatus, Program } from "@/lib/arte/types";
import { asLang, tr } from "@/lib/arte/i18n";
import { say } from "@/lib/arte/en";

export default async function Postulacion({ params }: { params: Promise<{ id: string; lang: string }> }) {
  const { id } = await params;
  const lang = asLang((await params).lang);
  const t = tr(lang), L = say(lang);
  const { user, profile, supabase } = await requireUser();
  const { data: app } = await supabase.from("arte_applications").select("*, arte_programs(*)").eq("id", id).maybeSingle();
  if (!app) notFound();
  const p = app.arte_programs as Program;
  const [{ data: stored }, history, studio] = await Promise.all([
    supabase.from("arte_application_items").select("id, key, label, done, due_at").eq("application_id", id).order("sort"),
    loadHistory(p.id, profile),
    loadStudio(supabase, user.id),
  ]);
  const items = liveGaps(stored || [], completeness(studio.profile ?? ({ name: "", mediums: [], themes: [] } as never), studio.works, studio.cv, studio.texts).missing);
  const st = programState(p, new Date());
  const hechos = (items || []).filter((i) => i.done).length;

  return (
    <div className="max-w-4xl">
      <Link href="/arte/postulaciones" className="eyebrow">{t("← Postulaciones", "← Applications")}</Link>
      <h1 className="display mt-3 text-4xl leading-tight">{p.name}</h1>
      <p className="mt-1 muted">{[p.organizer, p.type && L(p.type)].filter(Boolean).join(" · ")} · {L(st.text)}</p>
      <div className="mt-4"><StatusPicker id={id} status={app.status as AppStatus} /></div>

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_300px]">
        <section className="card p-5">
          <div className="flex items-baseline justify-between"><h2 className="display text-xl">{t("Qué falta", "What's left")}</h2><span className="text-sm muted">{hechos}/{items?.length || 0}</span></div>
          <div className="mt-2"><Checklist items={(items || []).map((i) => ({ ...i, href: checklistHref(i.key, id, p.url ?? null, p.id) }))} /></div>
        </section>
        <aside className="space-y-4">
          <Link href={`/arte/postulaciones/${id}/dossier`} className="card block p-5 hover:shadow-sm">
            <p className="eyebrow">Dossier</p>
            <p className="display mt-1 text-xl">{t("Armar mi postulación →", "Build my application →")}</p>
            <p className="mt-1 text-sm muted">{t("Carta, bio, CV y una selección de obras para esta convocatoria: la ajustás y bajás el PDF.", "Letter, bio, CV and a selection of works for this call: adjust it and download the PDF.")}</p>
          </Link>
          <Link href={`/arte/postulaciones/${id}/formato`} className="card block p-5 hover:shadow-sm">
            <p className="eyebrow">{t("Formato de la convocatoria", "The call's format")}</p>
            <p className="display mt-1 text-xl">{t("Armar con su formato →", "Build it in their format →")}</p>
            <p className="mt-1 text-sm muted">{t("Si la convocatoria pide un formato estricto, subí su instructivo y lo completamos con tus datos.", "If the call asks for a strict format, upload its instructions and we fill it with your data.")}</p>
          </Link>
          {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="btn btn-ghost w-full justify-center">{t("Bases oficiales ↗", "Official guidelines ↗")}</a>}
        </aside>
      </div>

      {history && <ProgramHistory h={history} now={new Date()} compact lang={lang} />}

      <section className="mt-6"><h2 className="eyebrow">{t("Notas", "Notes")}</h2><div className="mt-2"><Notes id={id} initial={app.notes || ""} /></div></section>
      <form action={deleteApplication.bind(null, id)} className="mt-8"><button className="text-sm muted hover:text-[var(--warn)]">{t("Eliminar esta postulación", "Delete this application")}</button></form>
    </div>
  );
}
