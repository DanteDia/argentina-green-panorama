"use client";
import { useRef, useState, useTransition } from "react";
import { createBrowserSupabase } from "@/lib/arte/supabase-browser";
import { deleteWork, upsertWork } from "@/app/arte/[lang]/(app)/perfil/actions";
import type { ArteWork } from "@/lib/arte/types";
import { useTr } from "./LangProvider";

/** Technical-sheet editor for one work; images go straight to the artist's private storage folder. */
export function WorkForm({ userId, work, previews, onDone }: { userId: string; work?: ArteWork; previews?: Record<string, string>; onDone?: () => void }) {
  const [images, setImages] = useState<string[]>(work?.images || []);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [subiendo, setSubiendo] = useState(false);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const t = useTr();
  const [confirmDel, setConfirmDel] = useState(false);
  const [delFailed, setDelFailed] = useState(false);

  async function subir(files: FileList | null) {
    if (!files?.length) return;
    setSubiendo(true);
    const supabase = createBrowserSupabase();
    for (const f of Array.from(files)) {
      const path = `${userId}/works/${crypto.randomUUID()}.${(f.name.split(".").pop() || "jpg").toLowerCase()}`;
      const { error } = await supabase.storage.from("arte-private").upload(path, f, { contentType: f.type, upsert: false });
      if (!error) { setImages((x) => [...x, path]); setLocal((m) => ({ ...m, [path]: URL.createObjectURL(f) })); }
    }
    setSubiendo(false);
  }

  return (
    <form action={(fd) => start(async () => { fd.set("images", images.join(",")); await upsertWork(fd); onDone?.(); })} className="card space-y-3 p-5">
      {work && <input type="hidden" name="id" value={work.id} />}
      <div className="flex flex-wrap gap-2">
        {images.map((p, i) => (
          <div key={p} className="relative h-24 w-24 overflow-hidden rounded-lg bg-[var(--paper-2)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {(local[p] || previews?.[p]) && <img src={local[p] || previews?.[p]} alt="" className="h-full w-full object-cover" />}
            {/* the first image is the cover everywhere (portfolio, cards, dossier) */}
            {i === 0
              ? images.length > 1 && <span className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-center text-[11px] text-white">{t("Portada", "Cover")}</span>
              : <button type="button" onClick={() => setImages((xs) => [p, ...xs.filter((x) => x !== p)])} aria-label={t(`Usar imagen ${i + 1} de portada`, `Make image ${i + 1} the cover`)} className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-center text-[11px] text-white hover:bg-black/80 focus-visible:bg-black/80 focus-visible:underline">{t("Usar de portada", "Make cover")}</button>}
            <button type="button" onClick={() => setImages((xs) => xs.filter((x) => x !== p))} className="absolute right-1 top-1 rounded-full bg-black/60 px-1.5 text-xs text-white" aria-label={t("Quitar imagen", "Remove image")}>×</button>
          </div>
        ))}
        <button type="button" onClick={() => fileRef.current?.click()} className="flex h-24 w-24 items-center justify-center rounded-lg border border-dashed border-[var(--line)] text-sm muted">
          {subiendo ? t("Subiendo…", "Uploading…") : t("+ Imagen", "+ Image")}
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => subir(e.target.files)} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <input className="input" name="title" placeholder={t("Título", "Title")} defaultValue={work?.title} required aria-label={t("Título", "Title")} />
        <input className="input" name="year" placeholder={t("Año", "Year")} defaultValue={work?.year ?? ""} aria-label={t("Año", "Year")} />
        <input className="input" name="technique" placeholder={t("Técnica (ej. óleo sobre tela)", "Technique (e.g. oil on canvas)")} defaultValue={work?.technique ?? ""} aria-label={t("Técnica", "Technique")} />
        <input className="input" name="dimensions" placeholder={t("Medidas (ej. 100 x 80 cm)", "Size (e.g. 100 x 80 cm)")} defaultValue={work?.dimensions ?? ""} aria-label={t("Medidas", "Size")} />
        <input className="input md:col-span-2" name="series" placeholder={t("Serie (opcional)", "Series (optional)")} defaultValue={work?.series ?? ""} aria-label={t("Serie", "Series")} />
      </div>
      <input className="input" type="text" inputMode="url" name="link" placeholder={t("Link para experimentarla (3D, web, video) — opcional", "Link to experience it (3D, web, video) — optional")} defaultValue={work?.link ?? ""} aria-label={t("Link", "Link")} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="experiential" defaultChecked={work?.experiential} /> {t("La obra se experimenta en el link (digital, video, 3D, web)", "The work is experienced at the link (digital, video, 3D, web)")}</label>
      <textarea className="input min-h-24" name="concept" placeholder={t("Descripción conceptual: qué pregunta, de qué trata — opcional, se ve en tu portfolio público", "Conceptual description: what it asks, what it is about — optional, shown on your public portfolio")} defaultValue={work?.concept ?? ""} aria-label={t("Descripción conceptual", "Conceptual description")} />
      <textarea className="input min-h-24" name="description" placeholder={t("Descripción técnica: qué es, cómo se hizo — opcional", "Technical description: what it is, how it was made — optional")} defaultValue={work?.description ?? ""} aria-label={t("Descripción", "Description")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="public" defaultChecked={work?.public} /> {t("Mostrar en mi portfolio público", "Show on my public portfolio")}</label>
        <div className="flex gap-2">
          {onDone && <button type="button" className="btn btn-ghost" disabled={pending} onClick={onDone}>{work ? t("Cerrar sin guardar", "Close without saving") : t("Cancelar", "Cancel")}</button>}
          <button className="btn btn-primary" disabled={pending || subiendo}>{pending ? t("Guardando…", "Saving…") : t("Guardar obra", "Save work")}</button>
        </div>
      </div>
      {/* deleting is small, apart, and asks first: one stray tap used to remove a work for good */}
      {work && (
        <p className="border-t border-[var(--line)] pt-3 text-right text-xs muted" aria-live="polite">
          {confirmDel
            ? <>{t("¿Borrar esta obra? No se puede deshacer.", "Delete this work? This can't be undone.")}{" "}
                <button type="button" className="underline text-[var(--warn)]" disabled={pending} onClick={() => start(async () => {
                  try { await deleteWork(work.id); onDone?.(); } catch { setDelFailed(true); }
                })}>{pending ? t("Borrando…", "Deleting…") : delFailed ? t("No se pudo, reintentar", "Failed, retry") : t("Sí, borrar", "Yes, delete")}</button>{" · "}
                <button type="button" className="underline" autoFocus onClick={() => setConfirmDel(false)}>{t("No", "No")}</button></>
            : <button type="button" className="underline hover:text-[var(--warn)]" onClick={() => setConfirmDel(true)}>{t("Borrar obra", "Delete work")}</button>}
        </p>
      )}
    </form>
  );
}
