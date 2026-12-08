"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setTemplate } from "@/app/arte/[lang]/(app)/postulaciones/[id]/formato/actions";
import { useTr } from "./LangProvider";

/** Upload a call's instructions (PDF) or paste them; Claude turns them into the application's template. */
export function InstructionsUpload({ applicationId, again = false }: { applicationId: string; again?: boolean }) {
  const t = useTr(), router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [paste, setPaste] = useState(false);
  const submit = (form: FormData) => start(async () => {
    setNote("");
    const file = form.get("file");
    // the server refuses bodies over 4 MB before the action runs: say why here instead of "couldn't read"
    if (file instanceof File && file.size > 3.9 * 1024 * 1024) { setNote(t("El PDF pesa más de 4 MB. Pegá el texto del instructivo.", "The PDF is over 4 MB. Paste the instructions' text.")); setPaste(true); return; }
    const r = await setTemplate(applicationId, form).catch(() => ({ ok: false as const, error: "read" as const }));
    if (r.ok) { router.refresh(); return; }
    setNote(r.error === "unavailable" ? t("La lectura con IA no está disponible acá.", "AI reading isn't available here.")
      : r.error === "limit" ? t("Llegaste al límite de ayudas de IA de hoy. Probá mañana.", "You reached today's AI limit. Try tomorrow.")
      : r.error === "input" ? t("Subí un PDF de hasta 4 MB o pegá el texto del instructivo.", "Upload a PDF up to 4 MB or paste the instructions' text.")
      : t("No pudimos leer el instructivo. Probá pegando su texto.", "We couldn't read the instructions. Try pasting their text."));
    if (r.error === "read") setPaste(true);
  });
  return (
    <form action={submit} className="space-y-3">
      <p className="text-sm muted">{again
        ? t("Volvé a leer el instructivo si cambió o si algo quedó mal.", "Read the instructions again if they changed or something came out wrong.")
        : t("Subí el instructivo de la convocatoria (el PDF que dice qué incluir y en qué orden). Lo leemos y armamos la postulación con ese formato.", "Upload the call's instructions (the PDF saying what to include and in what order). We read it and build the application in that format.")}</p>
      {paste
        ? <textarea name="text" rows={8} className="input w-full" aria-label={t("Texto del instructivo", "Instructions' text")} placeholder={t("Pegá acá el texto del instructivo", "Paste the instructions' text here")} />
        : <input type="file" name="file" accept="application/pdf" className="block text-sm" required aria-label={t("Instructivo en PDF", "Instructions PDF")} />}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={pending} aria-busy={pending}>{pending ? t("Leyendo el instructivo…", "Reading the instructions…") : t("Leer instructivo", "Read instructions")}</button>
        <button type="button" className="text-sm muted underline" onClick={() => setPaste(!paste)}>{paste ? t("Subir un PDF", "Upload a PDF") : t("Prefiero pegar el texto", "I'd rather paste the text")}</button>
      </div>
      {note && <p role="status" className="text-sm text-[var(--warn)]">{note}</p>}
    </form>
  );
}
