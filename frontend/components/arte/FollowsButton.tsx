"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLang, useTr } from "./LangProvider";
import { say } from "@/lib/arte/en";

/** Reads who the artist follows on Instagram (about a minute) so Descubrir and Invitar can use it. */
export function FollowsButton({ again = false }: { again?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "reading" | string>("idle");
  const t = useTr(), lang = useLang();
  const read = async () => {
    setState("reading");
    const r = await fetch("/api/arte/import/follows", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ again }) }).then((x) => x.json()).catch(() => ({ error: t("No pudimos leerlo ahora.", "We couldn't read it now.") }));
    if (r.error) { setState(say(lang)(r.error)); return; }
    setState(t(`Leímos ${r.total} cuentas: ${r.inMap ?? 0} están en el mapa.${r.complete === false ? " Instagram cortó antes del final: podés volver a leer en unos minutos." : ""}`, `We read ${r.total} accounts: ${r.inMap ?? 0} are on the map.${r.complete === false ? " Instagram stopped before the end: you can read again in a few minutes." : ""}`));
    router.refresh();
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-ghost !py-1.5 text-sm" disabled={state === "reading"} onClick={read}>{state === "reading" ? t("Leyendo… (tarda un minuto)", "Reading… (takes a minute)") : again ? t("Volver a leer a quién sigo", "Read who I follow again") : t("Leer a quién sigo en Instagram", "Read who I follow on Instagram")}</button>
      {state !== "idle" && state !== "reading" && <span className="text-sm muted" role="status">{state}</span>}
    </span>
  );
}
