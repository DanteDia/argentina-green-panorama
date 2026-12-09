"use client";
import { useState, useTransition } from "react";
import { createToken, revokeToken } from "@/app/arte/[lang]/(app)/perfil/conectar/actions";
import { useLang, useTr } from "./LangProvider";

export interface TokenRow { id: string; label: string | null; created_at: string; last_used_at: string | null }

const when = (iso: string | null, lang: "es" | "en") =>
  iso ? new Date(iso).toLocaleString(lang === "en" ? "en-GB" : "es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }) : null;

/** Issues a connector URL (shown once), lists the live ones with a revoke button, and explains how to add it to each chat. */
export function ConnectAssistant({ tokens }: { tokens: TokenRow[] }) {
  const t = useTr();
  const lang = useLang();
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const create = () => start(async () => {
    setError(null); setCopied(null);
    const r = await createToken(label).catch(() => ({ ok: false as const, error: "failed" as const }));
    if (r.ok) { setUrl(r.url); setLabel(""); }
    else setError(r.error === "limit"
      ? t("Ya tenés 5 conexiones activas. Revocá una para crear otra.", "You already have 5 active connections. Revoke one to create another.")
      : t("No pudimos crear la conexión. Probá de nuevo.", "We couldn't create the connection. Try again."));
  });
  const revoke = (row: TokenRow) => {
    if (!window.confirm(t(`¿Revocar "${row.label || "Asistente"}"? El asistente conectado con ese link deja de tener acceso.`, `Revoke "${row.label || "Assistant"}"? The assistant connected with that link loses access.`))) return;
    start(async () => { if (!(await revokeToken(row.id).catch(() => false))) setError(t("No pudimos revocarla. Probá de nuevo.", "We couldn't revoke it. Try again.")); });
  };
  const sample = t("Conectate a Escena y cargá mi portfolio desde <link a tu web, Instagram o PDF>", "Connect to Escena and load my portfolio from <link to your website, Instagram or PDF>");

  return (
    <div className="mt-6 space-y-6">
      <section className="card space-y-3 p-5">
        <h2 className="display text-2xl">{t("1. Creá tu link", "1. Create your link")}</h2>
        {url ? (
          <div className="space-y-2">
            <p className="text-sm">{t("Este es tu link. Copialo ahora: por seguridad no lo vamos a mostrar de nuevo.", "This is your link. Copy it now: for security we won't show it again.")}</p>
            <div className="flex gap-2">
              <input readOnly className="input font-mono text-xs" value={url} onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className="btn btn-primary shrink-0" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied("ok"), () => setCopied("fail"))}>
                {copied === "ok" ? t("Copiado", "Copied") : t("Copiar", "Copy")}
              </button>
            </div>
            {copied === "fail" && <p className="text-xs text-[var(--warn)]">{t("No se pudo copiar: seleccionalo y copialo a mano.", "Couldn't copy: select it and copy it by hand.")}</p>}
            <p className="text-xs muted">{t("Quien tenga este link puede editar tu perfil de Escena. No lo compartas.", "Anyone with this link can edit your Escena profile. Don't share it.")}</p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <input className="input max-w-xs" placeholder={t("Nombre (ej.: Claude de mi compu)", "Name (e.g. Claude on my laptop)")} value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
            <button type="button" className="btn btn-primary" disabled={pending} onClick={create}>{pending ? t("Creando…", "Creating…") : t("Crear link", "Create link")}</button>
          </div>
        )}
        {error && <p className="text-sm text-[var(--warn)]">{error}</p>}
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="display text-2xl">{t("2. Agregalo a tu chat", "2. Add it to your chat")}</h2>
        <div>
          <p className="font-medium">Claude (claude.ai)</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-[var(--ink-2)]">
            <li>{t("Abrí Configuración → Conectores.", "Open Settings → Connectors.")}</li>
            <li>{t("Tocá \"Agregar conector personalizado\".", "Click \"Add custom connector\".")}</li>
            <li>{t("Nombre: Escena. URL: pegá tu link. Sin autenticación.", "Name: Escena. URL: paste your link. No authentication.")}</li>
            <li>{t("En un chat nuevo, activá Escena desde el menú de herramientas.", "In a new chat, turn Escena on from the tools menu.")}</li>
          </ol>
        </div>
        <div>
          <p className="font-medium">ChatGPT</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-[var(--ink-2)]">
            <li>{t("Abrí Configuración → Apps y conectores → Configuración avanzada y activá el modo desarrollador.", "Open Settings → Apps & Connectors → Advanced settings and turn on developer mode.")}</li>
            <li>{t("Volvé a Apps y conectores y tocá \"Crear\".", "Go back to Apps & Connectors and click \"Create\".")}</li>
            <li>{t("Nombre: Escena. URL del servidor MCP: pegá tu link. Autenticación: ninguna.", "Name: Escena. MCP server URL: paste your link. Authentication: none.")}</li>
            <li>{t("En un chat nuevo, elegí Escena desde el botón +.", "In a new chat, pick Escena from the + button.")}</li>
          </ol>
        </div>
        <div>
          <p className="font-medium">{t("Primer mensaje", "First message")}</p>
          <p className="mt-1 rounded bg-[var(--paper-2)] p-3 text-sm">{sample}</p>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="display text-2xl">{t("Conexiones activas", "Active connections")}</h2>
        {tokens.length === 0 ? <p className="mt-2 text-sm muted">{t("Todavía no conectaste ningún asistente.", "You haven't connected any assistant yet.")}</p> : (
          <ul className="mt-3 divide-y divide-[var(--line)] text-sm">
            {tokens.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-medium">{row.label || t("Asistente", "Assistant")}</span>
                  <span className="block text-xs muted">{row.last_used_at
                    ? t(`Último uso: ${when(row.last_used_at, lang)}`, `Last used: ${when(row.last_used_at, lang)}`)
                    : t(`Creada el ${when(row.created_at, lang)} · sin uso todavía`, `Created ${when(row.created_at, lang)} · not used yet`)}</span>
                </span>
                <button type="button" className="btn btn-ghost text-xs" disabled={pending} onClick={() => revoke(row)}>{t("Revocar", "Revoke")}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
