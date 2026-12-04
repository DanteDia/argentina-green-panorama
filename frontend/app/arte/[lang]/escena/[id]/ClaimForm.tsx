"use client";
// The "Sumate" form of a public profile. Client side so the profile page itself can be cached: the action redirects
// back with ?gracias / ?falta / ?error and only this part reads it.
import { useSearchParams } from "next/navigation";
import { claimNode } from "../actions";
import { useTr } from "@/components/arte/LangProvider";

/** The form as the server renders it (no message yet), also the fallback while the client reads the query string. */
export function ClaimFormView({ nodeId, sp }: { nodeId: string; sp: { get(k: string): string | null } | null }) {
  const t = useTr();
  return (
    <>{sp?.get("gracias") ? (
      <p className="mt-4 text-sm font-medium">{t("¡Gracias! Te escribimos en estos días.", "Thank you! We'll write to you in the coming days.")}</p>
    ) : (
      <form action={claimNode} className="mt-4 space-y-2">
        <input type="hidden" name="node_id" value={nodeId} />
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <input name="name" required placeholder={t("Tu nombre", "Your name")} className="input !text-[var(--ink)]" aria-label={t("Tu nombre", "Your name")} />
        <input name="email" type="email" required placeholder={t("Tu mail", "Your email")} className="input !text-[var(--ink)]" aria-label={t("Tu mail", "Your email")} />
        <select name="role" className="input !text-[var(--ink)]" aria-label={t("Tu rol", "Your role")} defaultValue="">
          <option value="" disabled>{t("Tu rol", "Your role")}</option>
          {/* the stored value stays in Spanish: the team reads the requests */}
          <option value="Trabajo en este espacio">{t("Trabajo en este espacio", "I work at this space")}</option><option value="Soy esta persona">{t("Soy esta persona", "I am this person")}</option><option value="Curaduría">{t("Curaduría", "Curator")}</option><option value="Otro">{t("Otro", "Other")}</option>
        </select>
        <textarea name="message" rows={3} placeholder={t("¿Qué querés corregir o sumar? (opcional)", "What would you like to correct or add? (optional)")} className="input !text-[var(--ink)]" aria-label={t("Mensaje", "Message")} />
        {sp?.get("falta") && <p className="text-sm">{t("Falta tu nombre o un mail válido.", "Your name or a valid email is missing.")}</p>}
        {sp?.get("error") && <p className="text-sm">{t("No pudimos guardarlo, probá de nuevo.", "We couldn't save it, please try again.")}</p>}
        <button className="btn w-full justify-center bg-white text-[var(--accent)]">{t("Sumarme", "Join")}</button>
      </form>
    )}</>
  );
}

export function ClaimForm({ nodeId }: { nodeId: string }) {
  return <ClaimFormView nodeId={nodeId} sp={useSearchParams()} />;
}
