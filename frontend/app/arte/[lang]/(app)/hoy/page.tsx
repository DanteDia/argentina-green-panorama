import { StatementNotice } from "@/components/arte/StatementNotice";
import Link from "next/link";
import { requireUser } from "@/lib/arte/supabase-server";
import { loadStudio } from "@/lib/arte/data";
import { buildMatchContext, loadPrograms } from "@/lib/arte/context";
import { fitsDiscipline, rankPrograms, needsStatement } from "@/lib/arte/match";
import { completeness } from "@/lib/arte/completeness";
import { formatDay, lastCallsFirst, todayAR } from "@/lib/arte/dates";
import { showDates, showsForToday, showTitle } from "@/lib/arte/hoy";
import { venuePlaces } from "@/lib/arte/hoy-data";
import { ProgramCard } from "@/components/arte/ProgramCard";
import { Meter } from "@/components/arte/ProfileTabs";
import type { ArteEvent } from "@/lib/arte/types";
import { asLang, tr } from "@/lib/arte/i18n";

const daysFrom = (n: number) => new Date(new Date().getTime() + n * 864e5).toISOString().slice(0, 10);

export default async function Hoy({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = tr(lang);
  const { user, supabase } = await requireUser();
  const today = todayAR(new Date());
  const studio = await loadStudio(supabase, user.id);
  const [programs, ctx, apps, events] = await Promise.all([
    loadPrograms(supabase),
    buildMatchContext(supabase, user.id, studio),
    supabase.from("arte_applications").select("id, status, due_at, program_id, arte_programs(name)").eq("user_id", user.id).in("status", ["idea", "preparing"]).order("due_at"),
    supabase.from("arte_events").select("*").or(`ends_on.gte.${today},starts_on.gte.${today}`).order("id").limit(1000),
  ]);
  // a call closing within 3 days comes first, whatever its fit
  const top = lastCallsFirst(rankPrograms(ctx, programs).filter((r) => ["abierta", "próxima", "cierra hoy"].includes(r.state.label)), today, 3, fitsDiscipline).slice(0, 3);
  const c = completeness(ctx.profile, studio.works, studio.cv, studio.texts);
  const enSemana = (apps.data || []).filter((a) => a.due_at && a.due_at >= today && a.due_at <= daysFrom(8));
  const nombre = ctx.profile.name?.split(" ")[0];
  const current = (events.data || []) as ArteEvent[];
  const shown = showsForToday(current, { scene: ctx.sceneNames ?? new Set(), city: ctx.profile.base_city }, await venuePlaces(current), today);

  return (
    <div className="max-w-5xl">
      <p className="eyebrow">{t("Hoy", "Today")} · {formatDay(today, lang)}</p>
      <h1 className="display mt-2 text-4xl md:text-5xl">{t("Hola", "Hi")}{nombre ? `, ${nombre}` : ""}.</h1>
      <p className="mt-2 text-[var(--ink-2)]">{enSemana.length ? t(`Tenés ${enSemana.length} cierre${enSemana.length > 1 ? "s" : ""} esta semana.`, `You have ${enSemana.length} deadline${enSemana.length > 1 ? "s" : ""} this week.`) : t("Esta semana no se te vence nada.", "Nothing is due this week.")} {top.length > 0 && t("Estas son tus mejores oportunidades ahora.", "These are your best opportunities right now.")}</p>

      {needsStatement(ctx) && <StatementNotice className="card mt-6 p-4" lang={lang} />}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0">
          <div className="flex items-baseline justify-between"><h2 className="display text-2xl">{t("Para vos, ahora", "For you, now")}</h2><Link href="/arte/oportunidades" className="text-sm muted hover:text-[var(--ink)]">{t("Ver todas →", "See all →")}</Link></div>
          <div className="mt-3 space-y-3">{top.map((r) => <ProgramCard key={r.program.id} r={r} compact lang={lang} />)}</div>
        </section>
        <aside className={`space-y-4 ${c.score < 60 ? "order-first lg:order-none" : ""}`}>
          <Meter score={c.score} todo={c.todo} />
          <div className="card p-5">
            <p className="eyebrow">{t("Tus cierres", "Your deadlines")}</p>
            {(apps.data || []).length === 0 ? <p className="mt-2 text-sm muted">{t("Todavía no empezaste ninguna postulación.", "You haven't started any application yet.")}</p> : (
              <ul className="mt-2 space-y-2 text-sm">
                {(apps.data || []).slice(0, 5).map((a) => (
                  <li key={a.id}><Link href={`/arte/postulaciones/${a.id}`} className="flex justify-between gap-3 hover:underline">
                    <span className="truncate">{(a.arte_programs as unknown as { name: string } | null)?.name}</span>
                    {a.due_at === today ? <span className="shrink-0 font-medium text-[var(--warn)]">{t("Hoy", "Today")}</span> : <span className="shrink-0 muted">{a.due_at ? formatDay(a.due_at, lang) : "—"}</span>}</Link></li>
                ))}
              </ul>
            )}
            {(apps.data || []).some((a) => a.due_at && a.due_at >= today) && <a href="/api/arte/calendario" className="mt-3 inline-block text-xs underline">{t("Agregarlos a mi calendario, con aviso una semana antes", "Add them to my calendar, with a reminder a week before")}</a>}
          </div>
        </aside>
      </div>

      {shown.length > 0 && (
        <section className="mt-10">
          <h2 className="display text-2xl">{t("Pasando en la escena", "Happening in the scene")}</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {shown.map((e) => (
              <a key={e.id} href={e.url || "#"} target="_blank" rel="noreferrer" className="card block p-4 hover:shadow-sm">
                <p className="text-xs muted">{e.venue_name} · {showDates(e, today, lang)}</p>
                <p className="mt-1 line-clamp-3 text-sm">{showTitle(e, lang)}</p>
                {e.artists.length > 0 && <p className="mt-2 text-xs text-[var(--ink-2)]">{e.artists.slice(0, 3).join(", ")}</p>}
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
