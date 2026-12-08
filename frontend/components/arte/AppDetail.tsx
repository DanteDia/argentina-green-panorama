"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { saveNotes, setStatus, toggleItem } from "@/app/arte/[lang]/(app)/postulaciones/actions";
import type { AppStatus } from "@/lib/arte/types";
import { useLang, useTr } from "./LangProvider";
import { say } from "@/lib/arte/en";

const ESTADOS: [AppStatus, string, string][] = [["preparing", "Preparando", "Preparing"], ["sent", "Enviada", "Sent"], ["selected", "Seleccionado", "Selected"], ["rejected", "No quedé", "Not selected"], ["withdrawn", "La dejé", "Withdrawn"]];

export function Checklist({ items }: { items: { id: string; label: string; done: boolean; due_at: string | null; href?: string | null }[] }) {
  const [estado, setEstado] = useState(Object.fromEntries(items.map((i) => [i.id, i.done])));
  const [, start] = useTransition();
  const lang = useLang(), t = useTr(), L = say(lang);
  return (
    <ul className="divide-y divide-[var(--line)]">
      {items.map((i) => (
        <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={estado[i.id]} onChange={(e) => { const v = e.target.checked; setEstado({ ...estado, [i.id]: v }); start(() => toggleItem(i.id, v)); }} />
            <span className={estado[i.id] ? "line-through muted" : ""}>{L(i.label)}</span>
          </label>
          <span className="flex shrink-0 items-center gap-3">
          {i.href && !estado[i.id] && (/^https?:\/\//i.test(i.href)
            ? <a href={i.href} target="_blank" rel="noreferrer" className="text-xs underline">{t("Abrir ↗", "Open ↗")}</a>
            : <Link href={i.href} className="text-xs underline">{t("Hacerlo →", "Do it →")}</Link>)}
          {i.due_at && <span className="text-xs muted tabular-nums">{new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-AR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(i.due_at + "T00:00:00Z"))}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function StatusPicker({ id, status }: { id: string; status: AppStatus }) {
  const [s, setS] = useState(status);
  const [pending, start] = useTransition();
  const t = useTr();
  return (
    <div className="flex flex-wrap gap-2">
      {ESTADOS.map(([v, es, en]) => (
        <button key={v} type="button" disabled={pending} onClick={() => { setS(v); start(() => setStatus(id, v)); }}
          className={`pill ${s === v ? "bg-[var(--ink)] text-[var(--paper)] border-transparent" : ""}`}>{t(es, en)}</button>
      ))}
    </div>
  );
}

export function Notes({ id, initial }: { id: string; initial: string }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [, start] = useTransition();
  const t = useTr();
  return (
    <textarea className="input min-h-28" value={v} placeholder={t("Notas: contactos, dudas, lo que te dijeron…", "Notes: contacts, questions, what they told you…")} aria-label={t("Notas", "Notes")}
      onChange={(e) => setV(e.target.value)} onBlur={() => { if (v !== saved) start(async () => { const fixed = await saveNotes(id, v); setV((now) => (now === v ? fixed : now)); setSaved(fixed); }); }} />
  );
}
