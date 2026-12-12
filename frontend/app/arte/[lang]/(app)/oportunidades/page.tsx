import { StatementNotice } from "@/components/arte/StatementNotice";
import Link from "next/link";
import { requireUser } from "@/lib/arte/supabase-server";
import { loadStudio } from "@/lib/arte/data";
import { buildMatchContext, loadPrograms } from "@/lib/arte/context";
import { fitsDiscipline, matchesSearch, needsStatement, rankPrograms } from "@/lib/arte/match";
import { ProgramCard } from "@/components/arte/ProgramCard";
import { formatDay, lastCallsFirst, todayAR, upcomingDeadlines } from "@/lib/arte/dates";
import { asLang, tr } from "@/lib/arte/i18n";

const ESTADOS = [["", "Todas", "All"], ["abierta", "Abiertas", "Open"], ["próxima", "Próximas", "Upcoming"], ["recurrente", "Para agendar", "To schedule"]] as const;
// the value filters the stored (Spanish) type; the label is shown in the page's language
const TIPOS = [["Beca", "Grant"], ["Residencia", "Residency"], ["Premio", "Prize"], ["Convocatoria", "Open call"], ["Formación", "Education"]] as const;

export default async function Oportunidades({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const lang = asLang((await params).lang);
  const t = tr(lang);
  const { user, supabase } = await requireUser();
  const studio = await loadStudio(supabase, user.id);
  const [programs, ctx] = await Promise.all([loadPrograms(supabase), buildMatchContext(supabase, user.id, studio)]);
  let ranked = rankPrograms(ctx, programs);
  // what is actually open, said first: "208 oportunidades" hides that most are to plan ahead
  const n = (labels: string[]) => ranked.filter((r) => labels.includes(r.state.label)).length;
  const part = (c: number, one: string, many: string) => (c ? `${c} ${c === 1 ? one : many}` : "");
  const resumen = [part(n(["abierta", "cierra hoy"]), t("abierta ahora", "open now"), t("abiertas ahora", "open now")), part(n(["próxima"]), t("por abrir", "opening soon"), t("por abrir", "opening soon")), part(n(["recurrente"]), t("para agendar", "to schedule"), t("para agendar", "to schedule"))].filter(Boolean).join(" · ");
  const total = ranked.length;
  // what closes next among the 40 calls that fit this artist best, whatever filter is on (the soonest of all 400
  // included a graphic-novel prize for a visual artist)
  // plus any closing within 3 days, whatever its fit: a call closing tonight must not hide behind better matches
  const cierres = upcomingDeadlines(lastCallsFirst(ranked, todayAR(ctx.now), 3, fitsDiscipline).slice(0, 40).map((r) => r.program), todayAR(ctx.now), 6);
  if (sp.estado) ranked = ranked.filter((r) => (sp.estado === "abierta" ? ["abierta", "cierra hoy"].includes(r.state.label) : r.state.label === sp.estado));
  if (sp.tipo) ranked = ranked.filter((r) => (r.program.type || "").toLowerCase().startsWith(sp.tipo!.toLowerCase().slice(0, 5)));
  if (sp.digital) ranked = ranked.filter((r) => r.program.digital_focus);
  if (sp.costo) ranked = ranked.filter((r) => r.program.cost === "funded" || r.program.cost === "free");
  if (sp.q) ranked = ranked.filter((r) => matchesSearch(r.program, sp.q!));
  const href = (k: string, v: string) => { const n = new URLSearchParams(sp as Record<string, string>); if (v) n.set(k, v); else n.delete(k); return `?${n}`; };

  return (
    <div>
      <p className="eyebrow">{t("Oportunidades", "Opportunities")}</p>
      <h1 className="display mt-2 text-4xl">{t("Convocatorias para tu obra", "Open calls for your work")}</h1>
      <p className="mt-2 muted">{resumen ? t(`${resumen}. Primero las que podés mandar ahora o pronto, por afinidad con tu perfil; solo ves aquellas a las que podés aplicar.`, `${resumen}. The ones you can send now or soon come first, by fit with your profile; you only see the ones you can apply to.`) : t("Todavía no hay oportunidades para tu perfil.", "There are no opportunities for your profile yet.")}{ranked.length !== total && t(` Con estos filtros: ${ranked.length}.`, ` With these filters: ${ranked.length}.`)}</p>
      {needsStatement(ctx) && <StatementNotice className="card mt-6 p-4" lang={lang} />}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {ESTADOS.map(([v, es, en]) => <Link key={v} href={href("estado", v)} className={`pill ${(sp.estado || "") === v ? "bg-[var(--ink)] text-[var(--paper)] border-transparent" : ""}`}>{t(es, en)}</Link>)}
        <span className="mx-1 h-4 w-px bg-[var(--line)]" />
        {TIPOS.map(([v, en]) => <Link key={v} href={href("tipo", sp.tipo === v ? "" : v)} className={`pill ${sp.tipo === v ? "bg-[var(--ink)] text-[var(--paper)] border-transparent" : ""}`}>{t(v, en)}</Link>)}
        <Link href={href("costo", sp.costo ? "" : "1")} className={`pill ${sp.costo ? "bg-[var(--ink)] text-[var(--paper)] border-transparent" : ""}`}>{t("Sin costo o con apoyo", "Free or funded")}</Link>
        <Link href={href("digital", sp.digital ? "" : "1")} className={`pill ${sp.digital ? "bg-[var(--ink)] text-[var(--paper)] border-transparent" : ""}`}>{t("Arte y tecnología", "Art and technology")}</Link>
        <form className="ml-auto">{(["estado", "tipo", "digital", "costo"] as const).map((k) => sp[k] && <input key={k} type="hidden" name={k} value={sp[k]} />)}<input name="q" defaultValue={sp.q} placeholder={t("Buscar: país, espacio…", "Search: country, space…")} className="input !w-48 !py-1.5" aria-label={t("Buscar", "Search")} /></form>
      </div>

      <div className="mt-6 flex flex-col gap-5 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <div className="grid gap-4 md:grid-cols-2">
            {ranked.slice(0, 80).map((r) => <ProgramCard key={r.program.id} r={r} lang={lang} />)}
          </div>
          {!ranked.length && <p className="card p-6 muted">{t("No hay oportunidades con esos filtros.", "No opportunities match those filters.")}</p>}
        </div>
        {cierres.length > 0 && (
          <aside aria-label={t("Cierres próximos", "Upcoming deadlines")} className="card-deep order-first p-5 lg:order-none lg:sticky lg:top-24 lg:w-72 lg:shrink-0">
            <h2 className="display text-xl">{t("Cierres próximos", "Upcoming deadlines")}</h2>
            <ul className="mt-3">
              {cierres.map((p) => (
                <li key={p.id} className="flex items-baseline gap-3 border-t border-white/20 py-2.5 text-sm">
                  <span className="day w-14 shrink-0">{formatDay(p.closes_at!, lang)}</span>
                  <Link href={`/arte/oportunidades/${encodeURIComponent(p.id)}`}>{p.name}</Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}
