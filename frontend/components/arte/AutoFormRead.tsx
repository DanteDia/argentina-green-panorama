"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { autoTemplate } from "@/app/arte/[lang]/(app)/postulaciones/[id]/formato/actions";
import { InstructionsUpload } from "./InstructionsUpload";
import { useTr } from "./LangProvider";

/** Opening the format of an application with none reads the call's online form by itself. When the call has no
 *  readable form (or the read fails), the artist uploads or pastes the instructions as before. A failed attempt is
 *  not repeated in the same browser session, so reloading the page never spends the AI cap twice. */
export function AutoFormRead({ applicationId }: { applicationId: string }) {
  const t = useTr(), router = useRouter();
  const key = `arte-auto-form:${applicationId}`;
  const [state, setState] = useState<"reading" | "noform" | "limit" | "read" | "unavailable">("reading");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const before = sessionStorage.getItem(key) as "noform" | "limit" | "read" | "unavailable" | null;
    (before ? Promise.resolve({ ok: false as const, error: before }) : autoTemplate(applicationId))
      .then((r) => {
        if (r.ok) { router.refresh(); return; }
        const s = r.error;
        sessionStorage.setItem(key, s);
        setState(s);
      })
      .catch(() => { sessionStorage.setItem(key, "read"); setState("read"); });
  }, [applicationId, key, router]);

  if (state === "reading") return (
    <div className="space-y-3">
      <p role="status" aria-busy="true" className="text-sm muted">
        {t("Leyendo el formulario de la convocatoria en su sitio… puede tardar un minuto. Si ya tenés el instructivo, podés subirlo.", "Reading the call's application form on its site… this can take a minute. If you have the instructions, you can upload them.")}
      </p>
      <InstructionsUpload applicationId={applicationId} />
    </div>
  );
  return (
    <div className="space-y-3">
      <p role="status" className="text-sm text-[var(--warn)]">{
        state === "unavailable" ? t("La lectura con IA no está disponible acá.", "AI reading isn't available here.")
        : state === "limit" ? t("Llegaste al límite de ayudas de IA de hoy. Probá mañana o subí el instructivo.", "You reached today's AI limit. Try tomorrow or upload the instructions.")
        : state === "read" ? t("Encontramos el formulario pero no pudimos leerlo.", "We found the form but couldn't read it.")
        : t("No encontramos un formulario en el sitio de la convocatoria.", "We didn't find a form on the call's site.")}</p>
      <InstructionsUpload applicationId={applicationId} />
    </div>
  );
}
