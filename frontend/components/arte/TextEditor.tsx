"use client";
import { useState, useTransition } from "react";
import { aiDraft, aiTranslate, saveText } from "@/app/arte/[lang]/(app)/perfil/actions";
import { AI_ERROR } from "@/lib/arte/ai-answer";
import type { Lang } from "@/lib/arte/types";
import { useLang, useTr } from "./LangProvider";
import { say } from "@/lib/arte/en";

type Kind = "bio_short" | "bio_long" | "statement";
const LABEL: Record<Kind, { t: [string, string]; hint: [string, string]; max: number }> = {
  statement: { t: ["Statement", "Statement"], hint: ["Qué investiga tu obra y por qué. Es la base de todas tus cartas.", "What your work investigates and why. It is the basis of all your letters."], max: 2500 },
  bio_short: { t: ["Bio corta", "Short bio"], hint: ["~80 palabras, en tercera persona. La que piden casi todas las convocatorias.", "~80 words, in the third person. The one almost every call asks for."], max: 700 },
  bio_long: { t: ["Bio larga", "Long bio"], hint: ["Trayectoria completa: formación, muestras, premios, residencias.", "Full career: education, shows, prizes, residencies."], max: 4000 },
};

export function TextEditor({ kind, initial }: { kind: Kind; initial: Partial<Record<Lang, string>> }) {
  const [lang, setLang] = useState<Lang>("es");
  const [val, setVal] = useState<Record<Lang, string>>({ es: initial.es || "", en: initial.en || "" });
  const [saved, setSaved] = useState<Record<Lang, string>>({ es: initial.es || "", en: initial.en || "" });
  const [pending, start] = useTransition();
  const [writing, startAI] = useTransition();
  const [note, setNote] = useState("");
  const [undo, setUndo] = useState<{ lang: Lang; text: string } | null>(null);
  const t = useTr(), L = say(useLang());
  const title = t(...LABEL[kind].t);
  const dirty = val[lang] !== saved[lang];
  // The AI draft only fills the box: nothing is saved (or shown on a public portfolio) until the artist reads it and hits Guardar
  const ai = () => startAI(async () => {
    setNote("");
    const before = val[lang];
    const r = await (lang === "es" ? aiDraft(kind, before) : aiTranslate(val.es)).catch(() => ({ error: "unavailable" as const }));
    if ("error" in r) { setNote(L(AI_ERROR[r.error])); return; }
    const text = r.value;
    setVal((v) => ({ ...v, [lang]: text }));
    setUndo({ lang, text: before });
    setNote(lang === "es" ? t("Borrador listo: leelo, hacelo tuyo y tocá Guardar.", "Draft ready: read it, make it yours and press Save.") : t("Traducción lista: leela y tocá Guardar.", "Translation ready: read it and press Save."));
  });
  const aiLabel = lang === "en" ? t("Traducir del español", "Translate from Spanish") : val.es.trim() ? t("Pulir con IA", "Polish with AI") : t("Escribir con IA", "Write with AI");
  const words = val[lang].trim() ? val[lang].trim().split(/\s+/).length : 0;
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="display text-xl">{title}</h3>
        <div className="flex gap-1">
          {(["es", "en"] as Lang[]).map((l) => (
            <button key={l} type="button" onClick={() => setLang(l)} className={`pill ${lang === l ? "bg-[var(--ink)] text-[var(--paper)] border-transparent" : ""}`}>{l.toUpperCase()}</button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm muted">{t(...LABEL[kind].hint)}</p>
      <textarea className="input mt-3 min-h-36 leading-relaxed" maxLength={LABEL[kind].max} value={val[lang]} readOnly={writing}
        onChange={(e) => setVal({ ...val, [lang]: e.target.value })} aria-label={`${title} (${lang})`}
        placeholder={lang === "en" ? t("Versión en inglés: escribila o traducí la de español con un clic.", "English version: write it, or translate the Spanish one with one click.") : t("Escribilo con tus palabras, o partí de un borrador armado con lo que ya cargaste.", "Write it in your own words, or start from a draft built from what you already uploaded.")} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-ghost !py-1.5 text-sm" disabled={writing || pending || (lang === "en" && !val.es.trim())} onClick={ai}>{writing ? t("Escribiendo…", "Writing…") : aiLabel}</button>
        {undo && undo.lang === lang && !writing && <button type="button" className="text-xs underline muted" onClick={() => { setVal((v) => ({ ...v, [undo.lang]: undo.text })); setUndo(null); setNote(""); }}>{t("Deshacer", "Undo")}</button>}
        {note && <span className="text-xs text-[var(--ink-2)]" role="status">{note}</span>}
        {lang === "es" && !val.es.trim() && !note && <span className="text-xs muted">{t("o tirá dos líneas sueltas y tocá el botón: te ayudamos a ordenarlas.", "or jot down two loose lines and press the button: we help you shape them.")}</span>}
      </div>
      <div className="mt-2 flex items-center justify-between text-xs muted">
        <span>{words} {t("palabras", "words")}</span>
        <button type="button" disabled={!dirty || pending} className="btn btn-primary !py-1.5 disabled:opacity-40"
          onClick={() => start(async () => { const sent = val[lang]; const fixed = await saveText(kind, lang, sent); setVal((v) => (v[lang] === sent ? { ...v, [lang]: fixed } : v)); setSaved((s) => ({ ...s, [lang]: fixed })); setUndo(null); setNote(""); })}>
          {pending ? t("Guardando…", "Saving…") : dirty ? t("Guardar", "Save") : t("Guardado", "Saved")}
        </button>
      </div>
    </div>
  );
}
