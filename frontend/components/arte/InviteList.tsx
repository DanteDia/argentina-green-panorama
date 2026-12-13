"use client";
import { useState, useTransition } from "react";
import { markInvited, unmarkInvited } from "@/app/arte/[lang]/(app)/invitar/actions";
import { VENUES } from "@/lib/arte/discover";
import { useLang, useTr } from "./LangProvider";
import { say } from "@/lib/arte/en";
import { contactOf, gmailComposeUrl, inviteText, instagramDmUrl, type Contact, type Show } from "@/lib/arte/invite";

const KIND: Record<string, [string, string]> = { galeria: ["Galería", "Gallery"], museo: ["Museo", "Museum"], institucion: ["Institución", "Institution"], fundacion: ["Fundación", "Foundation"], espacio: ["Espacio", "Space"], centro_cultural: ["Centro cultural", "Cultural centre"], programa: ["Programa", "Program"], artista: ["Artista", "Artist"], persona: ["Persona", "Person"], curador: ["Curaduría", "Curator"], coleccionista: ["Coleccionista", "Collector"], gestor: ["Gestión cultural", "Cultural manager"] };

export interface Guest { nodeId: string | null; name: string; kind: string; reasons: string[]; contact: Contact }
export interface Sent { id: string; name: string; email: string | null; instagram: string | null }

function Send({ show, guest, from }: { show: Show; guest: Guest; from: { name: string; link: string | null } }) {
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  const [error, setError] = useState(false);
  const t = useTr();
  const { subject, body } = inviteText(show, guest.name, from.name, from.link, !VENUES.has(guest.kind));
  const done = () => start(async () => {
    try { setError(false); await markInvited(show.id, { nodeId: guest.nodeId, name: guest.name, email: guest.contact.email, instagram: guest.contact.instagram }); }
    catch { setError(true); }
  });
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {guest.contact.channel === "email" ? (
        <a className="btn btn-primary !py-1.5" target="_blank" rel="noreferrer" href={gmailComposeUrl({ to: guest.contact.email!, subject, body })}>{t("Abrir en Gmail", "Open in Gmail")}</a>
      ) : (
        // a real link, not window.open after an await: Safari / Instagram's browser block late popups
        <a className="btn btn-primary !py-1.5" target="_blank" rel="noreferrer" href={instagramDmUrl(guest.contact.instagram!)}
          onClick={() => { navigator.clipboard.writeText(body).then(() => setCopied("ok"), () => setCopied("fail")); }}>
          {copied === "ok" ? t("Copiado: pegalo en el DM", "Copied: paste it in the DM") : t("Copiar y abrir DM", "Copy and open DM")}</a>
      )}
      <button type="button" className="btn btn-ghost !py-1.5" disabled={pending} onClick={done}>{pending ? t("Guardando…", "Saving…") : t("Ya la mandé", "I sent it")}</button>
      {error && <span className="text-sm text-[var(--warn)]">{t("No se pudo guardar, probá de nuevo.", "Couldn't save, try again.")}</span>}
      {copied === "fail" && <pre className="w-full whitespace-pre-wrap font-[inherit] text-sm text-[var(--ink-2)]">{t("No se pudo copiar; copiá este texto:", "Couldn't copy; copy this text:")}{"\n\n"}{body}</pre>}
    </div>
  );
}

function Card({ show, guest, from }: { show: Show; guest: Guest; from: { name: string; link: string | null } }) {
  const t = useTr(), L = say(useLang());
  return (
    <li className="card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="display text-lg leading-snug">{guest.name}</span>
        <span className="shrink-0 text-xs muted">{KIND[guest.kind] ? t(...KIND[guest.kind]) : guest.kind}{guest.contact.channel === "email" ? " · mail" : ` · @${guest.contact.instagram}`}</span>
      </div>
      {guest.reasons.length > 0 && <ul className="mt-2 space-y-0.5 text-sm">{guest.reasons.slice(0, 2).map((x) => <li key={x} className="flex gap-2"><span className="text-[var(--accent)]">→</span>{L(x)}</li>)}</ul>}
      <Send show={show} guest={guest} from={from} />
    </li>
  );
}

/** Someone outside the scene graph (a collector, a friend): typed by hand. */
function Manual({ show, from }: { show: Show; from: { name: string; link: string | null } }) {
  const [name, setName] = useState("");
  const [to, setTo] = useState("");
  const t = useTr();
  const c = to.includes("@") && !to.startsWith("@") ? contactOf({ email: to }) : contactOf({ instagram: to });
  return (
    <div className="card p-4" data-testid="invitado-manual">
      <p className="text-sm font-medium">{t("Invitar a alguien más", "Invite someone else")}</p>
      <p className="text-sm muted">{t("Coleccionistas, amigos o quien no esté en el mapa.", "Collectors, friends or anyone not on the map.")}</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <input className="input" placeholder={t("Nombre", "Name")} aria-label={t("Nombre del invitado", "Guest name")} value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input" placeholder={t("mail@ejemplo.com o @instagram", "mail@example.com or @instagram")} aria-label={t("Mail o Instagram", "Email or Instagram")} value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {c.channel && <Send key={to} show={show} from={from} guest={{ nodeId: null, name, kind: "", reasons: [], contact: c }} />}
    </div>
  );
}

function Undo({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const t = useTr();
  return (
    <span className="flex items-center gap-2">
      {error && <span className="text-xs text-[var(--warn)]">{t("No se pudo", "Failed")}</span>}
      <button type="button" className="text-xs underline muted" disabled={pending}
        onClick={() => start(async () => { try { setError(false); await unmarkInvited(id); } catch { setError(true); } })}>{pending ? "…" : t("Deshacer", "Undo")}</button>
    </span>
  );
}

export function InviteList({ show, guests, sent, from }: { show: Show; guests: Guest[]; sent: Sent[]; from: { name: string; link: string | null } }) {
  const t = useTr();
  const preview = inviteText(show, "Nombre", from.name, from.link);
  return (
    <div className="space-y-8">
      <details className="card p-4">
        <summary className="cursor-pointer text-sm">{t("Ver el mensaje que se va a mandar", "See the message that will be sent (in Spanish, for local guests)")}</summary>
        <p className="mt-3 text-sm font-medium">{preview.subject}</p>
        <pre className="mt-2 whitespace-pre-wrap font-[inherit] text-sm text-[var(--ink-2)]">{preview.body}</pre>
      </details>
      <Manual show={show} from={from} />
      <section>
        <h2 className="display text-2xl">{t("Sugeridos de tu escena", "Suggested from your scene")}</h2>
        {guests.length ? (
          <ul className="mt-3 grid gap-3 md:grid-cols-2">{guests.map((g) => <Card key={g.nodeId} show={show} guest={g} from={from} />)}</ul>
        ) : (
          <p className="mt-2 text-sm muted">{t("No encontramos contactos con mail o Instagram en tu escena todavía. Sumá temas en tu perfil o conectá tu Instagram.", "We haven't found contacts with email or Instagram in your scene yet. Add themes to your profile or connect your Instagram.")}</p>
        )}
      </section>
      {sent.length > 0 && (
        <section>
          <h2 className="display text-2xl">{t("Ya invitaste", "Already invited")} ({sent.length})</h2>
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {sent.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{s.name || s.email || `@${s.instagram}`}<span className="muted">{s.email ? ` · ${s.email}` : s.instagram ? ` · @${s.instagram}` : ""}</span></span>
                <Undo id={s.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
