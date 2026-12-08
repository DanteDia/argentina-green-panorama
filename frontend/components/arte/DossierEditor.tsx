"use client";
import { AI_ERROR } from "@/lib/arte/ai-answer";
import { useLang, useTr } from "./LangProvider";
import { say } from "@/lib/arte/en";
import { useState, useTransition } from "react";
import { regenerateLetter, saveDossier, type DossierDraft } from "@/app/arte/[lang]/(app)/postulaciones/[id]/dossier/actions";

interface W { id: string; title: string; year: string | null; thumb: string | null }

export function DossierEditor({ applicationId, initial, works, maxWorks }: { applicationId: string; initial: DossierDraft; works: W[]; maxWorks: number }) {
  const [d, setD] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const t = useTr(), L = say(useLang());
  const dirty = JSON.stringify(d) !== saved;

  const save = () => start(async () => { const sent = d; const fixed = await saveDossier(applicationId, sent); setD((cur) => ({ ...cur, ...Object.fromEntries((["letter", "bio", "statement"] as const).map((k) => [k, cur[k] === sent[k] ? fixed[k] : cur[k]])) })); setSaved(JSON.stringify(fixed)); setNote(t("Guardado", "Saved")); });
  const regen = () => start(async () => {
    // the action can be cut by the platform's time limit: say so instead of breaking the page
    const r = await regenerateLetter(applicationId).catch(() => null);
    if (!r) { setNote(L(AI_ERROR.unavailable)); return; }
    // at the daily AI cap a letter the artist already has is never replaced by the template
    if (r.capped && d.letter.trim()) { setNote(L(AI_ERROR.limit)); return; }
    setD((x) => ({ ...x, letter: r.text }));
    setNote(r.usedAI ? t("Borrador generado: revisalo y hacelo tuyo.", "Draft generated: review it and make it yours.")
      : r.capped ? `${L(AI_ERROR.limit)} ${t("Te dejamos un borrador con tu statement y tus obras para que lo ajustes.", "Here is a draft built from your statement and works for you to adjust.")}`
      : t("Borrador armado con tu statement y tus obras (la IA no respondió).", "Draft built from your statement and works (the AI did not respond)."));
  });
  const toggle = (id: string) => setD((x) => ({ ...x, workIds: x.workIds.includes(id) ? x.workIds.filter((y) => y !== id) : x.workIds.length < maxWorks ? [...x.workIds, id] : x.workIds }));
  const field = (k: "letter" | "statement" | "bio", label: string, rows: string) => (
    <section className="card p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="display text-xl">{label}</h2>
        {k === "letter" && <button type="button" className="btn btn-ghost !py-1.5 text-sm" disabled={pending} onClick={regen}>{d.letter ? t("Regenerar borrador", "Regenerate draft") : t("Generar borrador", "Generate draft")}</button>}
      </div>
      <textarea className={`input mt-3 ${rows}`} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} aria-label={label} placeholder={k === "letter" ? t("Generá un borrador o escribí tu carta.", "Generate a draft or write your letter.") : ""} />
    </section>
  );

  return (
    <div className="mt-6 space-y-4">
      {field("letter", t("Carta de motivación", "Cover letter"), "min-h-72")}
      {field("statement", "Statement", "min-h-32")}
      {field("bio", t("Biografía", "Biography"), "min-h-32")}

      <section className="card p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="display text-xl">{t("Obras", "Works")}</h2>
          <span className="text-sm muted">{d.workIds.length}/{maxWorks} · {t("el orden es el de selección", "order follows your selection")}</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-6">
          {works.map((w) => {
            const i = d.workIds.indexOf(w.id);
            return (
              <button key={w.id} type="button" onClick={() => toggle(w.id)} aria-pressed={i >= 0} aria-label={w.title}
                className={`relative aspect-square overflow-hidden rounded-lg border-2 ${i >= 0 ? "border-[var(--ink)]" : "border-transparent opacity-45"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {w.thumb && <img src={w.thumb} alt="" className="h-full w-full object-cover" />}
                {i >= 0 && <span className="absolute left-1 top-1 rounded-full bg-[var(--ink)] px-1.5 text-xs text-[var(--paper)]">{i + 1}</span>}
              </button>
            );
          })}
        </div>
        {!works.length && <p className="mt-2 text-sm muted">{t("Todavía no cargaste obras con imagen.", "You haven't uploaded works with images yet.")}</p>}
      </section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-full border border-[var(--line)] bg-[var(--paper)] p-2 pl-4 shadow-sm">
        <span className="text-sm muted">{t("Plantilla", "Template")}</span>
        {(["editorial", "minimal"] as const).map((x) => (
          <button key={x} type="button" onClick={() => setD({ ...d, template: x })} className={`pill ${d.template === x ? "bg-[var(--ink)] text-[var(--paper)] border-transparent" : ""}`}>{x === "editorial" ? "Editorial" : "Minimal"}</button>
        ))}
        <span className="ml-auto text-sm muted">{note}</span>
        <button type="button" className="btn btn-ghost" disabled={pending || !dirty} onClick={save}>{dirty ? t("Guardar", "Save") : t("Guardado", "Saved")}</button>
        <a className={`btn btn-primary ${dirty ? "pointer-events-none opacity-50" : ""}`} href={`/api/arte/dossier/${applicationId}?template=${d.template}`} aria-disabled={dirty}>{t("Descargar PDF", "Download PDF")}</a>
      </div>
    </div>
  );
}
