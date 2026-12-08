"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { addCvItem, clearPrivate, draftText, saveAnswers, savePrivateField } from "@/app/arte/[lang]/(app)/postulaciones/[id]/formato/actions";
import { GROUP_KINDS, type CvGroup, type LinkItem, type ResolvedField } from "@/lib/arte/template";
import { useTr } from "./LangProvider";

export interface CvRow { id: string; title: string; org: string | null; year: string | null; until: string | null; checked: boolean }
export interface WorkCard { id: string; title: string; year: string | null; technique: string | null; dimensions: string | null; description: string | null; thumb: string | null }
export type FormSection = { title: string } & (
  | { kind: "fields"; fields: ResolvedField[] }
  | { kind: "cv"; groups: { key: CvGroup; label: string; columns: string[]; rows: CvRow[] }[] }
  | { kind: "text"; index: number; prompts: string[]; max_words?: number; text: string }
  | { kind: "works"; max: number; since?: string; outsideWindow: boolean; chosen: WorkCard[]; others: WorkCard[] }
  | { kind: "links"; items: (LinkItem & { value: string })[] }
);

type Save = (p: Promise<unknown>) => void;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** The call's format, section by section, filled from the artist's data; whatever they change saves as they go. */
export function TemplateForm({ applicationId, sections, maxMb }: { applicationId: string; sections: FormSection[]; maxMb?: number }) {
  const t = useTr();
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const [, start] = useTransition();
  const save: Save = (p) => { setState("saving"); start(async () => { try { await p; setState("saved"); } catch { setState("error"); } }); };
  return (
    <div className="space-y-4">
      <p className="sticky top-2 z-10 text-right text-xs muted" aria-live="polite">{
        state === "saving" ? t("Guardando…", "Saving…") : state === "saved" ? t("Guardado", "Saved") : state === "error" ? t("No se pudo guardar. Probá de nuevo.", "Couldn't save. Try again.") : ""
      }</p>
      {sections.map((s, i) => (
        <section key={i} className="card p-5">
          <h2 className="eyebrow">{s.title}</h2>
          <div className="mt-3">
            {s.kind === "fields" && <Fields fields={s.fields} save={save} />}
            {s.kind === "cv" && <Cv applicationId={applicationId} groups={s.groups} save={save} />}
            {s.kind === "text" && <TextPart applicationId={applicationId} s={s} save={save} />}
            {s.kind === "works" && <Works applicationId={applicationId} s={s} save={save} />}
            {s.kind === "links" && <Links applicationId={applicationId} items={s.items} save={save} />}
          </div>
        </section>
      ))}
      <DownloadPdf applicationId={applicationId} maxMb={maxMb} missing={sections.flatMap((s) => (s.kind === "fields" ? s.fields : [])).filter((f) => f.source === "missing" && !f.optional).length} />
      <button type="button" className="text-sm muted hover:text-[var(--warn)]" onClick={() => save(clearPrivate())}>{t("Borrar mis datos privados (DNI, dirección, teléfonos…)", "Delete my private data (ID, address, phones…)")}</button>
    </div>
  );
}

function Fields({ fields, save }: { fields: ResolvedField[]; save: Save }) {
  const t = useTr();
  const chip = (f: ResolvedField) => f.source === "missing" ? (f.optional ? t("opcional", "optional") : t("falta", "missing"))
    : f.source === "private" ? t("privado", "private") : f.source === "derived" ? t("calculado", "computed") : t("de tu perfil", "from your profile");
  const missing = fields.filter((f) => f.source === "missing" && !f.optional).length;
  return (
    <>
      <p className="mb-2 text-xs muted">{missing ? t(`Faltan ${missing}. Lo que cargues acá queda guardado en privado para las próximas postulaciones: nunca se muestra ni se le pasa a la IA.`, `${missing} missing. What you enter here is kept private for later applications: never shown, never sent to the AI.`) : t("Completo. Podés corregir cualquier dato: queda guardado en privado.", "Complete. You can correct anything: it is kept private.")}</p>
      <div className="grid gap-2">
        {fields.map((f) => (
          <label key={f.key} className="grid items-center gap-1 text-sm sm:grid-cols-[1fr_1.2fr_auto] sm:gap-3">
            <span>{f.label}</span>
            {f.key === "age"
              ? <span className="tabular-nums">{f.value || <span className="muted">{t("se calcula de tu fecha de nacimiento", "computed from your birth date")}</span>}</span>
              : <input className="input" type={f.key === "birth_date" ? "date" : f.key === "email" ? "email" : f.key.includes("phone") || f.key === "mobile" ? "tel" : "text"}
                  defaultValue={f.key === "birth_date" ? f.value.split("/").reverse().join("-") : f.value}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v !== (f.key === "birth_date" ? f.value.split("/").reverse().join("-") : f.value)) save(savePrivateField(f.key, v)); }} />}
            <span className={`text-xs ${f.source === "missing" && !f.optional ? "text-[var(--warn)]" : "muted"}`}>{chip(f)}</span>
          </label>
        ))}
      </div>
    </>
  );
}

function Cv({ applicationId, groups, save }: { applicationId: string; groups: { key: CvGroup; label: string; columns: string[]; rows: CvRow[] }[]; save: Save }) {
  const t = useTr();
  const [rows, setRows] = useState(Object.fromEntries(groups.map((g) => [g.key, g.rows])));
  const [adding, setAdding] = useState<CvGroup | null>(null);
  const persist = (g: CvGroup, next: CvRow[]) => { setRows({ ...rows, [g]: next }); save(saveAnswers(applicationId, { cv: { [g]: next.filter((r) => r.checked).map((r) => r.id) } })); };
  const add = (g: CvGroup, form: FormData) => {
    const v = (k: string) => String(form.get(k) || "").trim();
    if (!v("title")) return;
    save(addCvItem({ kind: GROUP_KINDS[g][0], title: v("title"), org: v("org"), year: v("year"), until: v("until") }).then((c) => {
      persist(g, [{ id: c.id, title: c.title, org: c.org, year: c.year, until: c.until ?? null, checked: true }, ...rows[g]]);
      setAdding(null);
    }));
  };
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.key}>
          <p className="text-sm font-medium">{g.label}{g.columns.length > 0 && <span className="font-normal muted"> · {g.columns.join(" / ")}</span>}</p>
          {rows[g.key].length === 0 && <p className="text-sm muted">{t("Nada cargado todavía.", "Nothing yet.")}</p>}
          <ul className="mt-1 space-y-1">
            {rows[g.key].map((r) => (
              <li key={r.id}><label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={r.checked} onChange={(e) => persist(g.key, rows[g.key].map((x) => (x.id === r.id ? { ...x, checked: e.target.checked } : x)))} />
                <span>{[r.title, r.org, [r.year, r.until].filter(Boolean).join("–")].filter(Boolean).join(" · ")}</span>
              </label></li>
            ))}
          </ul>
          {adding === g.key ? (
            <form action={(fd) => add(g.key, fd)} className="mt-2 grid gap-2 sm:grid-cols-[2fr_2fr_1fr_1fr_auto]">
              <input name="title" className="input" placeholder={t("Nombre / título", "Name / title")} required />
              <input name="org" className="input" placeholder={t("Institución / espacio", "Institution / venue")} />
              <input name="year" className="input" placeholder={t("Desde / año", "From / year")} />
              <input name="until" className="input" placeholder={t("Hasta", "Until")} />
              <button className="btn btn-ghost">{t("Agregar", "Add")}</button>
            </form>
          ) : <button type="button" className="mt-1 text-xs underline" onClick={() => setAdding(g.key)}>+ {t("agregar", "add")}</button>}
        </div>
      ))}
    </div>
  );
}

function TextPart({ applicationId, s, save }: { applicationId: string; s: Extract<FormSection, { kind: "text" }>; save: Save }) {
  const t = useTr();
  const [text, setText] = useState(s.text);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [writing, start] = useTransition();
  const n = words(text);
  const draft = () => start(async () => {
    setMsg("");
    const r = await draftText(applicationId, s.index, text || undefined, note || undefined).catch(() => ({ ok: false as const, error: "ai" as const }));
    if (r.ok) { setText(r.text); setNote(""); return; }
    setMsg(r.error === "limit" ? t("Llegaste al límite de ayudas de IA de hoy.", "You reached today's AI limit.") : t("No pudimos escribirlo ahora. Probá de nuevo en un momento.", "We couldn't write it now. Try again in a moment."));
  });
  return (
    <>
      {s.prompts.length > 0 && <ul className="mb-2 list-disc pl-5 text-sm muted">{s.prompts.map((p) => <li key={p}>{p}</li>)}</ul>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {text && <input className="input min-w-0 flex-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Indicación para otra versión: más corto, menos académico, hablá más del proceso…", "A note for another version: shorter, less academic, more about process…")} />}
        <button type="button" className="btn btn-ghost" disabled={writing} aria-busy={writing} onClick={draft}>{writing ? t("Escribiendo…", "Writing…") : text ? t("Rehacer con IA", "Redo with AI") : t("Escribir un borrador con IA", "Write a draft with AI")}</button>
      </div>
      {msg && <p className="mb-2 text-sm text-[var(--warn)]">{msg}</p>}
      <p className="mb-2 text-xs muted">{t("La IA parte de tu statement, tus obras, tu CV, el programa y lo que hace el jurado en otros lados. Es un borrador: el texto final es tuyo.", "The AI starts from your statement, works, CV, the program and what the jury does elsewhere. It's a draft: the final text is yours.")}</p>
      <textarea className="input min-h-64 w-full leading-relaxed" value={text} readOnly={writing} onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== s.text && save(saveAnswers(applicationId, { texts: { [s.index]: text } }))} />
      <p className={`mt-1 text-right text-xs tabular-nums ${s.max_words && n > s.max_words ? "text-[var(--warn)]" : "muted"}`}>{n}{s.max_words ? ` / ${s.max_words}` : ""} {t("palabras", "words")}</p>
    </>
  );
}

function Works({ applicationId, s, save }: { applicationId: string; s: Extract<FormSection, { kind: "works" }>; save: Save }) {
  const t = useTr();
  const [chosen, setChosen] = useState(s.chosen);
  const persist = (next: WorkCard[]) => { setChosen(next); save(saveAnswers(applicationId, { works: next.map((w) => w.id) })); };
  const move = (i: number, d: number) => { const next = [...chosen]; [next[i], next[i + d]] = [next[i + d], next[i]]; persist(next); };
  const others = [...s.chosen, ...s.others].filter((w, i, all) => !chosen.some((c) => c.id === w.id) && all.findIndex((x) => x.id === w.id) === i);
  return (
    <>
      <p className="mb-2 text-xs muted">{chosen.length}/{s.max} {t("imágenes", "images")}{s.since ? ` · ${t("desde", "since")} ${s.since}` : ""}</p>
      {s.outsideWindow && <p className="mb-2 text-sm text-[var(--warn)]">{t("No tenés obras cargadas dentro del período que pide la convocatoria: mostramos las más recientes.", "You have no works inside the period the call asks for: showing your most recent ones.")}</p>}
      <ol className="space-y-2">
        {chosen.map((w, i) => {
          const gaps = [!w.year && t("año", "year"), !w.technique && t("técnica", "technique"), !w.dimensions && t("medidas", "dimensions")].filter(Boolean);
          return (
            <li key={w.id} className="flex items-start gap-3">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded bg-[var(--line)]">{w.thumb && <img src={w.thumb} alt={w.title} className="h-full w-full object-cover" />}</div>
              <div className="min-w-0 flex-1 text-sm">
                <p>{[w.title, w.year, w.technique, w.dimensions].filter(Boolean).join(" · ")}</p>
                {gaps.length > 0 && <p className="text-xs text-[var(--warn)]">⚠ {t("faltan", "missing")}: {gaps.join(", ")} · <Link href="/arte/perfil/obras" className="underline">{t("completar en tus obras", "complete in your works")}</Link></p>}
              </div>
              <span className="flex shrink-0 gap-1 text-xs">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Subir", "Move up")}>↑</button>
                <button type="button" disabled={i === chosen.length - 1} onClick={() => move(i, 1)} aria-label={t("Bajar", "Move down")}>↓</button>
                <button type="button" onClick={() => persist(chosen.filter((x) => x.id !== w.id))} aria-label={t("Quitar", "Remove")}>✕</button>
              </span>
            </li>
          );
        })}
      </ol>
      {chosen.length < s.max && others.length > 0 && (
        <select className="input mt-3" value="" onChange={(e) => { const w = others.find((x) => x.id === e.target.value); if (w) persist([...chosen, w]); }}>
          <option value="">+ {t("agregar una obra", "add a work")}</option>
          {others.map((w) => <option key={w.id} value={w.id}>{[w.title, w.year].filter(Boolean).join(" · ")}</option>)}
        </select>
      )}
    </>
  );
}

function Links({ applicationId, items, save }: { applicationId: string; items: (LinkItem & { value: string })[]; save: Save }) {
  const t = useTr();
  return (
    <div className="grid gap-2">
      {items.map((x) => (
        <label key={x.label} className="grid gap-1 text-sm">
          <span>{x.label}{x.max_minutes ? ` (${t("hasta", "up to")} ${x.max_minutes} min)` : ""}{x.optional ? <span className="muted"> · {t("opcional", "optional")}</span> : null}</span>
          <input className="input" type="url" placeholder="https://" defaultValue={x.value}
            onBlur={(e) => e.target.value.trim() !== x.value && save(saveAnswers(applicationId, { links: { [x.label]: e.target.value.trim() } }))} />
        </label>
      ))}
    </div>
  );
}

/** Builds the PDF on the server, downloads it with the call's file name, and says its size against the call's limit. */
function DownloadPdf({ applicationId, maxMb, missing }: { applicationId: string; maxMb?: number; missing: number }) {
  const t = useTr();
  const [busy, start] = useTransition();
  const [info, setInfo] = useState<{ name: string; mb: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const get = () => start(async () => {
    setFailed(false);
    try {
      const r = await fetch(`/api/arte/formato/${applicationId}`);
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      const name = decodeURIComponent(r.headers.get("x-formato-file-name") || "postulacion.pdf");
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      setInfo({ name, mb: blob.size / 1024 / 1024 });
    } catch { setFailed(true); }
  });
  return (
    <section className="card p-5">
      {missing > 0 && <p className="mb-2 text-sm text-[var(--warn)]">{t(`Faltan ${missing} datos obligatorios: el PDF sale con esos campos vacíos.`, `${missing} required fields are missing: the PDF will have them blank.`)}</p>}
      <button type="button" className="btn btn-primary" disabled={busy} aria-busy={busy} onClick={get}>{busy ? t("Armando el PDF…", "Building the PDF…") : t("Descargar PDF", "Download PDF")}</button>
      {info && <p role="status" className={`mt-2 text-sm ${maxMb && info.mb > maxMb ? "text-[var(--warn)]" : "muted"}`}>
        {info.name} · {info.mb.toFixed(1)} MB{maxMb ? (info.mb > maxMb ? t(` · supera el máximo de ${maxMb} MB: sacá alguna imagen`, ` · over the ${maxMb} MB limit: remove an image`) : t(` · dentro del máximo de ${maxMb} MB`, ` · within the ${maxMb} MB limit`)) : ""}
      </p>}
      {failed && <p role="status" className="mt-2 text-sm text-[var(--warn)]">{t("No pudimos armar el PDF. Probá de nuevo.", "We couldn't build the PDF. Try again.")}</p>}
    </section>
  );
}
