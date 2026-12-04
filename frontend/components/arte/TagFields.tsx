"use client";
import { useState, useTransition } from "react";
import { aiTags } from "@/app/arte/[lang]/(app)/perfil/actions";
import { AI_ERROR } from "@/lib/arte/ai-answer";
import { useLang, useTr } from "./LangProvider";
import { say } from "@/lib/arte/en";

/** Disciplines and themes of the profile form, with a button that reads them from the artist's works and texts. */
export function TagFields({ mediums, themes }: { mediums: string; themes: string }) {
  const [m, setM] = useState(mediums);
  const [t, setT] = useState(themes);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const tx = useTr(), L = say(useLang());
  const suggest = () => start(async () => {
    const r = await aiTags().catch(() => ({ error: "unavailable" as const }));
    if ("error" in r) { setNote(r.error === "limit" ? L(AI_ERROR.limit) : tx("No pudimos leerlas ahora. Probá de nuevo en un momento.", "We couldn't read them now. Try again in a moment.")); return; }
    if (r.value.mediums.length) setM(r.value.mediums.join(", "));
    if (r.value.themes.length) setT(r.value.themes.join(", "));
    setNote(tx("Revisalas y tocá Guardar datos.", "Review them and press Save details."));
  });
  return (
    <>
      <label className="block text-sm"><span className="text-[var(--ink-2)]">{tx("Disciplinas (separadas por coma)", "Disciplines (comma separated)")}</span>
        <input className="input mt-1" name="mediums" value={m} onChange={(e) => setM(e.target.value)} placeholder={tx("instalación, fotografía, cerámica", "installation, photography, ceramics")} /></label>
      <label className="block text-sm"><span className="text-[var(--ink-2)]">{tx("Temas de tu obra", "Themes of your work")}</span>
        <input className="input mt-1" name="themes" value={t} onChange={(e) => setT(e.target.value)} placeholder={tx("identidad, tecnología, materia", "identity, technology, matter")} /></label>
      <p className="-mt-2 flex flex-wrap items-center gap-2 text-xs md:col-span-2">
        <button type="button" className="underline" disabled={pending} onClick={suggest}>{pending ? tx("Leyendo tu obra…", "Reading your work…") : tx("Sugerir disciplinas y temas con IA", "Suggest disciplines and themes with AI")}</button>
        {note && <span className="muted" role="status">{note}</span>}
      </p>
    </>
  );
}
