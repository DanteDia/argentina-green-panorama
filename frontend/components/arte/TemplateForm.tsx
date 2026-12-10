"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { addCvItem, assembleText, clearPrivate, draftText, guideText, moveCvItem, saveAnswers, saveField } from "@/app/arte/[lang]/(app)/postulaciones/[id]/formato/actions";
import { CV_NOTE_MAX, GROUP_KINDS, SENSITIVE_KEYS, type GuideState, type CvGroup, type LinkItem, type ResolvedField } from "@/lib/arte/template";
import { useLang, useTr } from "./LangProvider";
import { cvKinds } from "@/lib/arte/cv";
import type { CvKind } from "@/lib/arte/types";

export interface CvRow { id: string; title: string; org: string | null; year: string | null; until: string | null; checked: boolean; note?: string }
export interface WorkCard { id: string; title: string; year: string | null; technique: string | null; dimensions: string | null; description: string | null; thumb: string | null }
export type FormSection = { title: string } & (
  | { kind: "fields"; fields: ResolvedField[] }
  | { kind: "cv"; groups: { key: CvGroup; label: string; columns: string[]; rows: CvRow[] }[] }
  | { kind: "text"; index: number; prompts: string[]; max_words?: number; text: string; past: { label: string; text: string }[]; guide: GuideState | null }
  | { kind: "works"; max: number; since?: string; outsideWindow: boolean; chosen: WorkCard[]; others: WorkCard[] }
  | { kind: "links"; items: (LinkItem & { value: string; note?: string })[]; suggestions: { label: string; url: string }[] }
);

/** Run a save; resolves true when it stuck. `id` names what is saved, so a failure stays shown until that same thing saves. */
type Save = (p: Promise<unknown>, id: string) => Promise<boolean>;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** The call's format, section by section, filled from the artist's data; whatever they change saves as they go. */
export function TemplateForm({ applicationId, sections, maxMb, fileName }: { applicationId: string; sections: FormSection[]; maxMb?: number; fileName: string }) {
  const t = useTr();
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const router = useRouter();
  const failedIds = useRef(new Set<string>());   // `failed` as of now, for code that awaits saves and can't wait for a render
  const [version, setVersion] = useState(0);   // bumped after deleting private data: the fields remount with what is left
  const inFlight = useRef(new Set<Promise<unknown>>());   // the download waits for these: clicking it blurs the field being edited
  const save: Save = async (p, id) => {
    inFlight.current.add(p);
    setPending((n) => n + 1);
    try {
      await p;
      failedIds.current.delete(id);
      setFailed((f) => { const n = new Set(f); n.delete(id); return n; });
      setSaved(true);
      return true;
    } catch {
      failedIds.current.add(id);
      setFailed((f) => new Set(f).add(id));
      return false;
    } finally { inFlight.current.delete(p); setPending((n) => n - 1); }
  };
  const clear = async () => {
    if (!window.confirm(t("¿Borrar tus datos guardados (DNI, dirección, teléfonos, fecha de nacimiento…)? Las respuestas propias de cada convocatoria quedan en su postulación. No se puede deshacer.", "Delete your saved data (ID, address, phones, birth date…)? Each call's own answers stay in its application. This can't be undone."))) return;
    if (await save(clearPrivate(), "clear")) setVersion((v) => v + 1);
  };
  return (
    <div className="space-y-4">
      <div className="sticky top-2 z-10 flex items-center justify-end gap-3 rounded-lg bg-[var(--paper)] px-2 py-1">
        <p className="text-right text-xs muted" aria-live="polite">{
          failed.size ? <span className="text-[var(--warn)]">{t("Algo no se guardó: revisá lo marcado y probá de nuevo.", "Something didn't save: check what's marked and try again.")}</span>
            : pending ? t("Guardando…", "Saving…") : saved ? t("Guardado: podés cerrar y seguir después", "Saved: you can close and continue later")
              : t("Se guarda solo mientras completás: podés dejarla a medias y seguir después", "It saves as you go: you can leave it half done and come back")
        }</p>
        {/* it already saves as you go; the button is the explicit "I'm done for now": it saves the field being edited, waits
            for every save (including ones a save starts), and asks before leaving if something didn't stick */}
        <button type="button" className="btn btn-ghost shrink-0 text-sm" disabled={leaving} onClick={async () => {
          (document.activeElement as HTMLElement | null)?.blur();   // a tap doesn't always blur on iOS: this runs the field's save now
          setLeaving(true);
          do {
            await Promise.allSettled([...inFlight.current]);
            await new Promise((r) => setTimeout(r));   // a save can start another (the CV adds, then stores the order)
          } while (inFlight.current.size);
          if (failedIds.current.size && !window.confirm(t("Algo no se guardó. ¿Salir igual?", "Something didn't save. Leave anyway?"))) return setLeaving(false);
          router.push(`/arte/postulaciones/${applicationId}`);
        }}>{leaving ? t("Saliendo…", "Leaving…") : t("Guardar y seguir después", "Save and continue later")}</button>
      </div>
      {sections.map((s, i) => (
        <section key={s.kind === "fields" ? `${i}-${version}` : i} className="card p-5">
          <h2 className="eyebrow">{s.title}</h2>
          <div className="mt-3">
            {s.kind === "fields" && <Fields applicationId={applicationId} fields={s.fields} save={save} failed={failed} />}
            {s.kind === "cv" && <Cv applicationId={applicationId} groups={s.groups} save={save} />}
            {s.kind === "text" && <TextPart applicationId={applicationId} s={s} save={save} />}
            {s.kind === "works" && <Works applicationId={applicationId} s={s} save={save} />}
            {s.kind === "links" && <Links applicationId={applicationId} items={s.items} suggestions={s.suggestions} save={save} failed={failed} />}
          </div>
        </section>
      ))}
      <DownloadPdf applicationId={applicationId} maxMb={maxMb} fileName={fileName} settle={async () => { while (inFlight.current.size) await Promise.allSettled([...inFlight.current]); }} unsaved={failed.size > 0} />
      <button type="button" className="text-sm muted hover:text-[var(--warn)]" onClick={clear}>{t("Borrar mis datos guardados (DNI, dirección, teléfonos…)", "Delete my saved data (ID, address, phones…)")}</button>
    </div>
  );
}

function Fields({ applicationId, fields, save, failed }: { applicationId: string; fields: ResolvedField[]; save: Save; failed: Set<string> }) {
  const t = useTr();
  const [sources, setSources] = useState(Object.fromEntries(fields.map((f) => [f.key, f.source])));
  const missing = fields.filter((f) => sources[f.key] === "missing" && !f.optional).length;
  return (
    <>
      <p className="mb-2 text-xs muted">{missing ? t(`Faltan ${missing}. Lo que cargues acá queda guardado para tus próximas postulaciones: no aparece en tu perfil público ni se le pasa a la IA.`, `${missing} missing. What you enter here is saved for your next applications: it is not shown on your public profile or sent to the AI.`) : t("Completo. Podés corregir cualquier dato.", "Complete. You can correct anything.")}</p>
      <div className="grid gap-2">
        {fields.map((f) => <FieldInput key={f.key} applicationId={applicationId} f={f} source={sources[f.key]} failed={failed.has(f.key)} save={save}
          onSaved={(v) => setSources((x) => ({ ...x, [f.key]: !v ? "missing" : SENSITIVE_KEYS.includes(f.key) ? "private" : "saved" }))} />)}
      </div>
    </>
  );
}

function FieldInput({ applicationId, f, source, failed, save, onSaved }: { applicationId: string; f: ResolvedField; source: string; failed: boolean; save: Save; onSaved: (v: string) => void }) {
  const t = useTr();
  const initial = f.key === "birth_date" ? f.value.split("/").reverse().join("-") : f.value;
  const last = useRef(initial);   // the value last stored, so clearing or reverting a field saves too
  const chip = failed ? t("no se guardó", "not saved") : source === "missing" ? (f.optional ? t("opcional", "optional") : t("falta", "missing"))
    : source === "private" ? t("privado", "private") : source === "saved" ? t("guardado", "saved") : source === "derived" ? t("calculado", "computed")
    : source === "previous" ? t("de otra postulación, confirmalo", "from another application, confirm it")
    : source === "guess" ? t("de tu perfil, confirmalo", "from your profile, confirm it") : t("de tu perfil", "from your profile");
  return (
    <label className="grid items-center gap-1 text-sm sm:grid-cols-[1fr_1.2fr_auto] sm:gap-3">
      <span>{f.label}</span>
      {f.key === "age"
        ? <span className="tabular-nums">{f.value || <span className="muted">{t("se calcula de tu fecha de nacimiento", "computed from your birth date")}</span>}</span>
        : <input className="input" type={f.key === "birth_date" ? "date" : f.key === "email" ? "email" : f.key.includes("phone") || f.key === "mobile" ? "tel" : "text"}
            defaultValue={initial} aria-invalid={failed || undefined}
            onBlur={async (e) => {
              const v = e.target.value.trim();
              if (v === last.current && source !== "guess" && source !== "previous") return;   // leaving a suggested value as is confirms it
              if (await save(saveField(applicationId, f.key, v), f.key)) { last.current = v; onSaved(v); }
            }} />}
      <span className={`text-xs ${failed || source === "guess" || source === "previous" || (source === "missing" && !f.optional) ? "text-[var(--warn)]" : "muted"}`}>{chip}</span>
    </label>
  );
}

function Cv({ applicationId, groups, save }: { applicationId: string; groups: { key: CvGroup; label: string; columns: string[]; rows: CvRow[] }[]; save: Save }) {
  const t = useTr(), lang = useLang();
  const [rows, setRows] = useState(Object.fromEntries(groups.map((g) => [g.key, g.rows])));
  const [adding, setAdding] = useState<CvGroup | null>(null);
  const KIND_LABEL = Object.fromEntries(cvKinds(lang));
  const current = useRef(rows);   // the latest rows, so a box ticked while an entry is being added isn't reverted
  const persist = (g: CvGroup, change: (rows: CvRow[]) => CvRow[]) => {
    const next = change(current.current[g]);
    current.current = { ...current.current, [g]: next };
    setRows(current.current);
    void save(saveAnswers(applicationId, { cv: { [g]: next.filter((r) => r.checked).map((r) => r.id) } }), `cv-${g}`);
  };
  const add = async (g: CvGroup, form: HTMLFormElement) => {
    const fd = new FormData(form), v = (k: string) => String(fd.get(k) || "").trim();
    if (!v("title")) return;
    let item: Awaited<ReturnType<typeof addCvItem>> | null = null;
    const ok = await save(addCvItem({ kind: (v("kind") || GROUP_KINDS[g][0]) as CvKind, title: v("title"), org: v("org"), year: v("year"), until: v("until") }).then((c) => { item = c; }), `cv-add-${g}`);
    if (!ok || !item) return;   // the form keeps what was typed
    const c = item as Awaited<ReturnType<typeof addCvItem>>;
    persist(g, (rows) => [{ id: c.id, title: c.title, org: c.org, year: c.year, until: c.until ?? null, checked: true }, ...rows]);
    setAdding(null);
  };
  // a line that landed in the wrong group (a course read as a degree) is dragged, or moved with the selector, to the right one
  const [over, setOver] = useState<CvGroup | null>(null);
  const move = (id: string, from: CvGroup, to: CvGroup) => {
    const row = current.current[from].find((r) => r.id === id);
    if (!row || from === to) return;
    // the kind changes first: if that fails, the answers stay as they were and the line stays where it is
    void save(moveCvItem(id, to), `cv-move-${id}`).then((ok) => {
      if (!ok) return;
      persist(from, (rows) => rows.filter((r) => r.id !== id));
      persist(to, (rows) => [row, ...rows]);
    });
  };
  return (
    <div className="space-y-4">
      <p className="text-xs muted">{t("Si algo quedó en el grupo equivocado, arrastralo al que corresponde (o usá «Mover a»): se corrige también en tu CV.", "If something landed in the wrong group, drag it to the right one (or use “Move to”): your CV is fixed too.")}</p>
      {groups.map((g) => (
        <div key={g.key} className={`-mx-2 rounded-lg px-2 py-1 ${over === g.key ? "bg-[var(--paper-2)] outline-dashed outline-1 outline-[var(--line)]" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setOver(g.key); }} onDragLeave={() => setOver((o) => (o === g.key ? null : o))}
          onDrop={(e) => { e.preventDefault(); setOver(null); try { const d = JSON.parse(e.dataTransfer.getData("text/plain")); move(d.id, d.from, g.key); } catch {} }}>
          <p className="text-sm font-medium">{g.label}{g.columns.length > 0 && <span className="font-normal muted"> · {g.columns.join(" / ")}</span>}</p>
          {rows[g.key].length === 0 && <p className="text-sm muted">{t("Nada cargado todavía.", "Nothing yet.")}</p>}
          <ul className="mt-1 space-y-1">
            {rows[g.key].map((r) => (
              <li key={r.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", JSON.stringify({ id: r.id, from: g.key }))} className="flex cursor-grab items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={r.checked} onChange={(e) => { const on = e.target.checked; persist(g.key, (rows) => rows.map((x) => (x.id === r.id ? { ...x, checked: on } : x))); }} />
                    <span>{[r.title, r.org, [r.year, r.until].filter(Boolean).join("–")].filter(Boolean).join(" · ")}</span>
                  </label>
                  {r.checked && <Note applicationId={applicationId} noteKey={`cv:${r.id}`} initial={r.note ?? ""} save={save} toggle />}
                </div>
                {groups.length > 1 && (
                  <select className="shrink-0 bg-transparent text-xs muted" value="" aria-label={t(`Mover «${r.title}» a otro grupo`, `Move “${r.title}” to another group`)} onChange={(e) => move(r.id, g.key, e.target.value as CvGroup)}>
                    <option value="">{t("Mover a…", "Move to…")}</option>
                    {groups.filter((o) => o.key !== g.key).map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
          {adding === g.key ? (
            <form onSubmit={(e) => { e.preventDefault(); void add(g.key, e.currentTarget); }} className="mt-2 grid gap-2 sm:grid-cols-[2fr_2fr_1fr_1fr_auto]">
              {GROUP_KINDS[g.key].length > 1 && (
                <select name="kind" className="input sm:col-span-5" aria-label={t("Tipo", "Kind")}>
                  {GROUP_KINDS[g.key].map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              )}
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
  const [assembling, setAssembling] = useState(false);
  const busy = writing || assembling;
  const last = useRef(s.text);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);   // saves a pause after typing too, so closing the tab mid-text loses at most two seconds
  const store = async (v: string) => {
    if (v === last.current) return;
    let fixed = v;   // the text as stored, accents included: shown unless the artist kept typing
    if (await save(saveAnswers(applicationId, { texts: { [s.index]: v } }).then((r) => { fixed = r.texts[s.index] ?? v; }), `text-${s.index}`)) {
      last.current = fixed;
      setText((now) => (now === v ? fixed : now));
    }
  };
  const n = words(text);
  const draft = () => start(async () => {
    setMsg("");
    const r = await draftText(applicationId, s.index, text || undefined, note || undefined).catch(() => ({ ok: false as const, error: "ai" as const }));
    if (r.ok) { setText(r.text); last.current = r.text; setNote(""); return; }
    setMsg(r.error === "limit" ? t("Llegaste al límite de ayudas de IA de hoy.", "You reached today's AI limit.") : t("No pudimos escribirlo ahora. Probá de nuevo en un momento.", "We couldn't write it now. Try again in a moment."));
  });
  return (
    <>
      {s.prompts.length > 0 && <ul className="mb-2 list-disc pl-5 text-sm muted">{s.prompts.map((p) => <li key={p}>{p}</li>)}</ul>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {text && <input className="input min-w-0 flex-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Indicación para otra versión: más corto, menos académico, hablá más del proceso…", "A note for another version: shorter, less academic, more about process…")} />}
        {s.past.length > 0 && (
          <select className="input w-auto" value="" disabled={busy} aria-label={t("Usar un texto anterior", "Use an earlier text")}
            onChange={(e) => {
              const v = s.past[Number(e.target.value)]?.text;
              if (!v || (text.trim() && !window.confirm(t("¿Reemplazar lo que escribiste por ese texto?", "Replace what you wrote with that text?")))) return;
              setText(v); void store(v);
            }}>
            <option value="">{t("Usar un texto anterior…", "Use an earlier text…")}</option>
            {s.past.map((p, i) => <option key={i} value={i}>{p.label}</option>)}
          </select>
        )}
        <button type="button" className="btn btn-ghost" disabled={busy} aria-busy={writing} onClick={draft}>{writing ? t("Escribiendo…", "Writing…") : text ? t("Rehacer con IA", "Redo with AI") : t("Escribir un borrador con IA", "Write a draft with AI")}</button>
      </div>
      {msg && <p className="mb-2 text-sm text-[var(--warn)]">{msg}</p>}
      <p className="mb-2 text-xs muted">{t("La IA parte de tu statement, tus obras, tu CV, el programa y lo que hace el jurado en otros lados. Es un borrador: el texto final es tuyo.", "The AI starts from your statement, works, CV, the program and what the jury does elsewhere. It's a draft: the final text is yours.")}</p>
      <ThinkWith applicationId={applicationId} s={s} save={save} busy={writing} hasText={!!text.trim()} onBusy={setAssembling}
        onText={(v) => { clearTimeout(timer.current); setText(v); last.current = v; }} />
      <textarea className="input min-h-64 w-full leading-relaxed" aria-label={s.title} value={text} readOnly={busy} onChange={(e) => { const v = e.target.value; setText(v); clearTimeout(timer.current); timer.current = setTimeout(() => void store(v), 2000); }}
        onBlur={() => { clearTimeout(timer.current); void store(text); }} />
      {/\[completar:/i.test(text) && <p role="status" className="mt-1 text-xs text-[var(--warn)]">{t("Hay partes entre corchetes [completar: …]: la IA no tenía ese dato. Completalas antes de enviar.", "There are parts in brackets [completar: …]: the AI didn't have that information. Fill them in before sending.")}</p>}
      <p className={`mt-1 text-right text-xs tabular-nums ${s.max_words && n > s.max_words ? "text-[var(--warn)]" : "muted"}`}>{n}{s.max_words ? ` / ${s.max_words}` : ""} {t("palabras", "words")}</p>
    </>
  );
}

/** "Pensarlo conmigo", off until the artist opens it: tips on what the program takes and small questions answered in a
 *  line; the text is then put together from those answers only. The AI asks and orders; the artist thinks. */
function ThinkWith({ applicationId, s, save, busy, hasText, onBusy, onText }: { applicationId: string; s: Extract<FormSection, { kind: "text" }>; save: Save; busy: boolean; hasText: boolean; onBusy: (b: boolean) => void; onText: (v: string) => void }) {
  const t = useTr();
  const [open, setOpen] = useState(!!s.guide);
  const [guide, setGuide] = useState<GuideState | null>(s.guide);
  const [msg, setMsg] = useState("");
  const [working, start] = useTransition();
  const fail = (e: string) => setMsg(e === "limit" ? t("Llegaste al límite de ayudas de IA de hoy.", "You reached today's AI limit.") : t("No pudimos hacerlo ahora. Probá de nuevo en un momento.", "We couldn't do it now. Try again in a moment."));
  const ask = () => start(async () => {
    setMsg("");
    const r = await guideText(applicationId, s.index).catch(() => ({ ok: false as const, error: "ai" as const }));
    if (r.ok) setGuide(r.guide); else fail(r.error);
  });
  const assemble = () => {
    if (hasText && !window.confirm(t("¿Reemplazar lo que escribiste por el texto armado con tus respuestas?", "Replace what you wrote with the text built from your answers?"))) return;
    start(async () => {
      setMsg("");
      onBusy(true);   // the main text stays read-only meanwhile: a keystroke's delayed save would land after this one
      try {
        if (!guide || !(await save(saveAnswers(applicationId, { guide: { [s.index]: guide } }), `guide-${s.index}`))) return;   // the replies as typed, before reading them
        const r = await assembleText(applicationId, s.index).catch(() => ({ ok: false as const, error: "ai" as const }));
        if (r.ok) onText(r.text); else fail(r.error);
      } finally { onBusy(false); }
    });
  };
  const reply = (i: number, v: string) => setGuide((g) => g && { ...g, replies: g.questions.map((_, j) => (j === i ? v : g.replies[j] ?? "")) });
  if (!open) return <button type="button" className="mb-3 text-sm underline muted" onClick={() => setOpen(true)}>{t("Pensarlo conmigo: consejos y preguntas más chicas", "Think it through: tips and smaller questions")}</button>;
  return (
    <div className="mb-3 rounded-lg border border-[var(--line)] p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow">{t("Pensarlo conmigo", "Think it through")}</p>
        <button type="button" className="text-xs underline muted" onClick={() => setOpen(false)}>{t("Cerrar", "Close")}</button>
      </div>
      {!guide ? (
        <>
          <p className="mt-1 muted">{t("Te damos algunos consejos sobre qué busca este programa y preguntas más chicas para responder en una línea. La IA no escribe por vos: después ordena tus respuestas.", "We give you a few tips on what this program looks for and smaller questions to answer in a line. The AI doesn't write for you: it then orders your answers.")}</p>
          <button type="button" className="btn btn-ghost mt-2" disabled={working || busy} aria-busy={working} onClick={ask}>{working ? t("Pensando…", "Thinking…") : t("Empezar", "Start")}</button>
        </>
      ) : (
        <>
          {guide.tips.length > 0 && <ul className="mt-2 list-disc pl-5 muted">{guide.tips.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          <div className="mt-3 grid gap-2">
            {guide.questions.map((q, i) => (
              <label key={i} className="grid gap-1">
                <span>{q}</span>
                <textarea className="input min-h-12 w-full" maxLength={600} value={guide.replies[i] ?? ""} onChange={(e) => reply(i, e.target.value)}
                  onBlur={() => void save(saveAnswers(applicationId, { guide: { [s.index]: guide } }), `guide-${s.index}`)} />
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-ghost" disabled={working || busy || !guide.replies.some((r) => r.trim())} aria-busy={working} onClick={assemble}>
              {working ? t("Armando…", "Putting it together…") : t("Armar el texto con mis respuestas", "Build the text from my answers")}
            </button>
            <button type="button" className="text-xs underline muted" disabled={working || busy} onClick={ask}>{t("Otras preguntas", "Other questions")}</button>
            <span className="text-xs muted">{t("Solo usa lo que respondiste, con tus palabras. Revisalo: el texto es tuyo.", "It only uses what you answered, in your words. Review it: the text is yours.")}</span>
          </div>
        </>
      )}
      {msg && <p role="status" className="mt-2 text-[var(--warn)]">{msg}</p>}
    </div>
  );
}

function Works({ applicationId, s, save }: { applicationId: string; s: Extract<FormSection, { kind: "works" }>; save: Save }) {
  const t = useTr();
  const [chosen, setChosen] = useState(s.chosen);
  const persist = (next: WorkCard[]) => { setChosen(next); void save(saveAnswers(applicationId, { works: next.map((w) => w.id) }), "works"); };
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

function Links({ applicationId, items, suggestions, save, failed }: { applicationId: string; items: (LinkItem & { value: string; note?: string })[]; suggestions: { label: string; url: string }[]; save: Save; failed: Set<string> }) {
  const list = useId();
  return (
    <div className="grid gap-2">
      {/* the links already on the artist's works, offered as they type: they can still write any other */}
      {suggestions.length > 0 && <datalist id={list}>{suggestions.map((x) => <option key={x.url} value={x.url} label={x.label} />)}</datalist>}
      {items.map((x) => <LinkInput key={x.label} applicationId={applicationId} x={x} list={suggestions.length ? list : undefined} save={save} failed={failed.has(`link-${x.label}`)} />)}
    </div>
  );
}

function LinkInput({ applicationId, x, list, save, failed }: { applicationId: string; x: LinkItem & { value: string; note?: string }; list?: string; save: Save; failed: boolean }) {
  const t = useTr();
  const last = useRef(x.value);
  return (
    <label className="grid gap-1 text-sm">
      <span>{x.label}{x.max_minutes ? ` (${t("hasta", "up to")} ${x.max_minutes} min)` : ""}{x.optional ? <span className="muted"> · {t("opcional", "optional")}</span> : null}{failed ? <span className="text-[var(--warn)]"> · {t("no se guardó", "not saved")}</span> : null}</span>
      <input className="input" type="url" placeholder={list ? t("https:// o elegí uno de tus links", "https:// or pick one of your links") : "https://"} list={list} defaultValue={x.value} aria-invalid={failed || undefined}
        onBlur={async (e) => { const v = e.target.value.trim(); if (v !== last.current && await save(saveAnswers(applicationId, { links: { [x.label]: v } }), `link-${x.label}`)) last.current = v; }} />
      <Note applicationId={applicationId} noteKey={`link:${x.label}`} initial={x.note ?? ""} save={save} />
    </label>
  );
}

/** A short description printed under a link or a CV line in the PDF: what it is and why it matters to this call. */
function Note({ applicationId, noteKey, initial, save, toggle }: { applicationId: string; noteKey: string; initial: string; save: Save; toggle?: boolean }) {
  const t = useTr();
  const [open, setOpen] = useState(!toggle || !!initial);
  const [v, setV] = useState(initial);
  const last = useRef(initial);
  if (!open) return <button type="button" className="ml-6 text-xs underline muted" onClick={() => setOpen(true)}>+ {t("descripción", "description")}</button>;
  return (
    <textarea className={`input min-h-14 w-full text-sm ${toggle ? "ml-6 mt-1 w-[calc(100%-1.5rem)]" : ""}`} maxLength={toggle ? CV_NOTE_MAX : 400} value={v} onChange={(e) => setV(e.target.value)}
      placeholder={t("Descripción breve (opcional): qué es y por qué importa para esta convocatoria", "Short description (optional): what it is and why it matters for this call")}
      aria-label={t("Descripción", "Description")}
      onBlur={async () => {
        const sent = v.trim();
        if (sent === last.current) return;
        let fixed = sent;
        if (await save(saveAnswers(applicationId, { notes: { [noteKey]: sent } }).then((r) => { fixed = r.notes[noteKey] ?? sent; }), `note-${noteKey}`)) {
          last.current = fixed;
          setV((now) => (now.trim() === sent ? fixed : now));
        }
      }} />
  );
}

/** Builds the PDF on the server once pending saves land, downloads it with the call's file name, and says what may be off. */
function DownloadPdf({ applicationId, maxMb, fileName, settle, unsaved }: { applicationId: string; maxMb?: number; fileName: string; settle: () => Promise<unknown>; unsaved: boolean }) {
  const t = useTr();
  const [busy, start] = useTransition();
  const [info, setInfo] = useState<{ name: string; mb: number; fields: number; texts: number; images: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const get = () => start(async () => {
    setFailed(false);
    try {
      await settle();
      const r = await fetch(`/api/arte/formato/${applicationId}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      const n = (h: string) => Number(r.headers.get(h) || 0);
      const name = decodeURIComponent(r.headers.get("x-formato-file-name") || fileName);
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      setInfo({ name, mb: blob.size / 1e6, fields: n("x-formato-missing-fields"), texts: n("x-formato-empty-texts"), images: n("x-formato-missing-images") });
    } catch { setFailed(true); }
  });
  // calls count MB in decimal bytes and some check strictly: stay a little under
  const over = info && maxMb ? info.mb > maxMb * 0.98 : false;
  const gaps = info ? [
    info.fields ? t(`${info.fields} datos obligatorios vacíos`, `${info.fields} required fields blank`) : "",
    info.texts ? t(`${info.texts} texto(s) sin escribir o con [completar: …]`, `${info.texts} text(s) not written or with [completar: …]`) : "",
    info.images ? t(`${info.images} obra(s) sin imagen: el archivo no se pudo leer o no entra en el peso; probá con menos obras o revisá la imagen`, `${info.images} work(s) without image: the file couldn't be read or doesn't fit the size; try fewer works or check the image`) : "",
    unsaved ? t("algo de lo que cambiaste no se guardó y no está en el PDF", "something you changed didn't save and isn't in the PDF") : "",
  ].filter(Boolean) : [];
  return (
    <section className="card p-5">
      <button type="button" className="btn btn-primary" disabled={busy} aria-busy={busy} onClick={get}>{busy ? t("Armando el PDF…", "Building the PDF…") : `${t("Descargar PDF", "Download PDF")} · ${fileName}`}</button>
      {info && <div role="status" className="mt-2 space-y-1 text-sm">
        <p className={over ? "text-[var(--warn)]" : "muted"}>{info.name} · {info.mb.toFixed(1)} MB{maxMb ? (over ? t(` · supera o roza el máximo de ${maxMb} MB: sacá alguna imagen`, ` · at or over the ${maxMb} MB limit: remove an image`) : t(` · dentro del máximo de ${maxMb} MB`, ` · within the ${maxMb} MB limit`)) : ""}</p>
        {gaps.length > 0 && <p className="text-[var(--warn)]">{t("Ojo: ", "Note: ")}{gaps.join(" · ")}.</p>}
      </div>}
      {failed && <p role="status" className="mt-2 text-sm text-[var(--warn)]">{t("No pudimos armar el PDF. Probá de nuevo.", "We couldn't build the PDF. Try again.")}</p>}
    </section>
  );
}
