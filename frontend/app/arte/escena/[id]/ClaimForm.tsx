"use client";
// The "Sumate" form of a public profile. Client side so the profile page itself can be cached: the action redirects
// back with ?gracias / ?falta / ?error and only this part reads it.
import { useSearchParams } from "next/navigation";
import { claimNode } from "../actions";

/** The form as the server renders it (no message yet), also the fallback while the client reads the query string. */
export function ClaimFormView({ nodeId, sp }: { nodeId: string; sp: { get(k: string): string | null } | null }) {
  return (
    <>{sp?.get("gracias") ? (
      <p className="mt-4 text-sm font-medium">¡Gracias! Te escribimos en estos días.</p>
    ) : (
      <form action={claimNode} className="mt-4 space-y-2">
        <input type="hidden" name="node_id" value={nodeId} />
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <input name="name" required placeholder="Tu nombre" className="input !text-[var(--ink)]" aria-label="Tu nombre" />
        <input name="email" type="email" required placeholder="Tu mail" className="input !text-[var(--ink)]" aria-label="Tu mail" />
        <select name="role" className="input !text-[var(--ink)]" aria-label="Tu rol" defaultValue="">
          <option value="" disabled>Tu rol</option>
          <option>Trabajo en este espacio</option><option>Soy esta persona</option><option>Curaduría</option><option>Otro</option>
        </select>
        <textarea name="message" rows={3} placeholder="¿Qué querés corregir o sumar? (opcional)" className="input !text-[var(--ink)]" aria-label="Mensaje" />
        {sp?.get("falta") && <p className="text-sm">Falta tu nombre o un mail válido.</p>}
        {sp?.get("error") && <p className="text-sm">No pudimos guardarlo, probá de nuevo.</p>}
        <button className="btn w-full justify-center bg-white text-[var(--accent)]">Sumarme</button>
      </form>
    )}</>
  );
}

export function ClaimForm({ nodeId }: { nodeId: string }) {
  return <ClaimFormView nodeId={nodeId} sp={useSearchParams()} />;
}
