import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/arte/supabase-server";
import { loadStudio } from "@/lib/arte/data";
import { buildMatchContext, loadPrograms } from "@/lib/arte/context";
import { DISCIPLINES } from "@/lib/arte/disciplines";
import { amongCalls, needsStatement, scoreProgram } from "@/lib/arte/match";
import { StatementNotice } from "@/components/arte/StatementNotice";
import { checkEligibility } from "@/lib/arte/eligibility";
import { programState } from "@/lib/arte/dates";
import { createApplication } from "../../postulaciones/actions";
import { loadHistory } from "@/lib/arte/history-data";
import { ProgramHistory } from "@/components/arte/ProgramHistory";
import { effortText, unknownText, whoCanApply } from "@/lib/arte/rules";
import type { Program, Requirements } from "@/lib/arte/types";
import { asLang, tr, type Lang } from "@/lib/arte/i18n";
import { say } from "@/lib/arte/en";
import { PendingButton } from "@/components/arte/PendingButton";

const REQ = (lang: Lang): [keyof Requirements, (v: never) => string][] => {
  const t = tr(lang);
  return [
    ["letter", () => t("Carta de motivación", "Cover letter")], ["cv", () => "CV"], ["bio", () => t("Biografía", "Biography")], ["statement", () => "Statement"],
    ["portfolio", () => "Portfolio / dossier"], ["images_n", (n: number) => t(`${n} imágenes de obra`, `${n} images of work`)], ["pdf_pages_max", (n: number) => t(`PDF de hasta ${n} páginas`, `PDF of up to ${n} pages`)],
    ["pdf_mb_max", (n: number) => t(`Archivo de hasta ${n} MB`, `File of up to ${n} MB`)], ["project", () => t("Proyecto", "Project")], ["budget", () => t("Presupuesto", "Budget")], ["video", () => "Video"],
    ["fee", (f: { amount: number; currency: string }) => t(`Inscripción: ${f.amount} ${f.currency}`, `Entry fee: ${f.amount} ${f.currency}`)],
  ];
};

export default async function Oportunidad({ params }: { params: Promise<{ id: string; lang: string }> }) {
  const { id } = await params;
  const lang = asLang((await params).lang);
  const t = tr(lang), L = say(lang);
  const { user, supabase } = await requireUser();
  const [{ data }, studio] = await Promise.all([
    supabase.from("arte_programs").select("*").eq("id", decodeURIComponent(id)).maybeSingle(),
    loadStudio(supabase, user.id),
  ]);
  if (!data) notFound();
  const p = data as Program;
  const [ctx, programs, history] = await Promise.all([buildMatchContext(supabase, user.id, studio), loadPrograms(supabase), loadHistory(p.id, studio.profile)]);
  const thin = needsStatement(ctx);
  const s = scoreProgram(amongCalls(ctx, programs), p);   // same score and reasons as the list
  const el = checkEligibility(ctx.profile, p, ctx.now);
  const st = programState(p, ctx.now);
  const ya = ctx.appliedProgramIds.has(p.id);
  const who = whoCanApply(p, lang);
  const reqs = REQ(lang).filter(([k]) => p.requirements?.[k]);
  // a short summary written for the artist from the call's own text (pipeline resumir.py); the pasted listing otherwise
  const about = (lang === "en" && p.evidence?.resumen_en) || p.evidence?.resumen || p.description;
  const benefit = (lang === "en" && p.evidence?.beneficio_en) || p.benefit;

  return (
    <div className="max-w-3xl">
      <Link href="/arte/oportunidades" className="eyebrow">{t("← Oportunidades", "← Opportunities")}</Link>
      <h1 className="display mt-3 text-4xl leading-tight">{p.name}</h1>
      <p className="mt-1 muted">{[p.organizer, p.type && L(p.type), p.country].filter(Boolean).join(" · ")}</p>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="card p-4"><p className="eyebrow">{t("Estado", "Status")}</p><p className="mt-1 font-medium">{L(st.text)}</p></div>
        <div className="card p-4"><p className="eyebrow">{t("Afinidad", "Fit")}</p><p className="display mt-1 text-3xl">{s.score}</p></div>
        <div className="card p-4"><p className="eyebrow">{t("Preparación", "Preparation")}</p><p className="mt-1 font-medium">{effortText(s.effortDays, p, lang)}</p></div>
      </div>

      <section className="card mt-4 p-5">
        <h2 className="display text-xl">{t("Por qué te la recomendamos", "Why we recommend it")}</h2>
        {s.reasons.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">
            {/* the first reason names these artists (scoreProgram): here each name opens their page, with the disciplines you share */}
            {s.similar.length > 0 && <li>→ {t("Pasaron por acá, con una práctica parecida a la tuya:", "They have been here, with a practice like yours:")} {s.similar.map((a, i) => (
              <Fragment key={a.id}>{i > 0 && ", "}<Link href={`/arte/escena/${a.id}`} className="underline decoration-[var(--line)] underline-offset-2 hover:decoration-current">{a.name}</Link> ({a.disciplines.map((d) => DISCIPLINES[d][lang === "en" ? 1 : 0]).join(", ")})</Fragment>
            ))}</li>}
            {s.reasons.slice(s.similar.length ? 1 : 0).map((r) => <li key={r}>→ {L(r)}</li>)}
          </ul>
        )}
        {thin ? <StatementNotice className="mt-2 text-[var(--ink-2)]" lang={lang} /> : s.reasons.length === 0 && <p className="mt-2 text-sm muted">{t("Podés aplicar, pero no encontramos una conexión particular con tu obra.", "You can apply, but we found no particular connection with your work.")}</p>}
        {!el.ok && <p className="mt-3 text-sm text-[var(--warn)]">{t("No sos elegible:", "You are not eligible:")} {el.reasons.map(L).join(" · ")}</p>}
        {el.ok && el.reasons.length > 0 && <p className="mt-3 text-sm text-[var(--warn)]">{el.reasons.map(L).join(" · ")}</p>}
      </section>

      {about && <section className="mt-4"><h2 className="eyebrow">{t("De qué se trata", "What it is about")}</h2><p className="mt-2 leading-relaxed text-[var(--ink-2)] whitespace-pre-line">{about}</p></section>}
      {benefit && <section className="mt-4"><h2 className="eyebrow">{t("Qué ofrece", "What it offers")}</h2><p className="mt-2 text-[var(--ink-2)]">{benefit}</p></section>}

      <section className="mt-4">
        <h2 className="eyebrow">{t("Quién puede presentarse", "Who can apply")}</h2>
        {who.length ? (
          <ul className="mt-2 space-y-2">
            {who.map((c) => <li key={c.key} className="card p-3 text-sm"><span className="font-medium">{c.text}</span>{c.quote && <span className="mt-1 block text-xs muted">“{c.quote}”</span>}</li>)}
          </ul>
        ) : <p className="mt-2 text-sm muted">{unknownText(p, lang)}</p>}
      </section>

      <section className="mt-4">
        <h2 className="eyebrow">{t("Qué piden", "What they ask for")}</h2>
        {reqs.length ? (
          <ul className="mt-2 space-y-2">
            {reqs.map(([k, f]) => (
              <li key={k} className="card p-3 text-sm">
                <span className="font-medium">{f(p.requirements[k] as never)}</span>
                {p.evidence?.[k] && <span className="mt-1 block text-xs muted">“{p.evidence[k]}”</span>}
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm muted">{unknownText(p, lang)}</p>}
      </section>

      {history ? <ProgramHistory h={history} now={ctx.now} lang={lang} /> : (
        <section id="historial" className="card mt-4 scroll-mt-6 p-5 text-sm">
          <h2 className="display text-xl">{t("Quién elige y quién quedó antes", "Who chooses and who got in before")}</h2>
          <p className="mt-2 text-[var(--ink-2)]">{t("Todavía no cargamos el jurado ni los seleccionados de esta convocatoria. Buscalos en las bases y en las redes del organizador: quiénes fueron jurado en ediciones anteriores, qué artistas quedaron y qué tipo de obra mandaron.", "We haven't loaded this call's jury or selected artists yet. Look for them in the guidelines and the organizer's social media: who sat on past juries, which artists got in and what kind of work they sent.")}</p>
        </section>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {ya ? <Link href="/arte/postulaciones" className="btn btn-ghost">{t("Ya estás postulando · ver", "Already applying · view")}</Link> : (
          <form action={createApplication.bind(null, p.id)}><PendingButton className="btn btn-primary" disabled={!el.ok} pending={t("Creando tu postulación…", "Creating your application…")}>{t("Postularme", "Apply")}</PendingButton></form>
        )}
        {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="btn btn-ghost">{t("Bases oficiales ↗", "Official guidelines ↗")}</a>}
      </div>
      <p className="mt-6 text-xs muted">{t("Fuente", "Source")}: {(p.source || "—").replace(/\s*\(https?:[^)]*\)/, "")}{p.verified_at ? t(` · verificado el ${p.verified_at}`, ` · verified on ${p.verified_at}`) : ""}. {t("Confirmá siempre fechas y requisitos en las bases oficiales.", "Always confirm dates and requirements in the official guidelines.")}</p>
    </div>
  );
}
