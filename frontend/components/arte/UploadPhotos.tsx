"use client";
import { useState } from "react";
import { finishUpload, prepareUpload } from "@/app/arte/[lang]/subir/[code]/actions";
import { createBrowserSupabase } from "@/lib/arte/supabase-browser";
import { useTr } from "./LangProvider";

const MAX_FILES = 10, MAX_MB = 15;

/** Picks photos, uploads them straight to storage through signed URLs, then attaches them to the work in one step. */
export function UploadPhotos({ code }: { code: string }) {
  const t = useTr();
  const [files, setFiles] = useState<File[]>([]);
  const [state, setState] = useState<"idle" | "busy" | "done" | "expired" | "failed">("idle");
  const [added, setAdded] = useState(0);

  async function send() {
    if (!files.length) return;
    setState("busy");
    try {
      const slots = await prepareUpload(code, files.map((f) => f.type));
      if (!slots) return setState("expired");
      const supabase = createBrowserSupabase();
      const done: string[] = [];
      for (let i = 0; i < slots.length && i < files.length; i++) {
        const slot = slots[i];   // slots line up with files; null for a file type the server refused
        if (!slot) continue;
        const { error } = await supabase.storage.from("arte-private").uploadToSignedUrl(slot.path, slot.token, files[i], { contentType: files[i].type });
        if (!error) done.push(slot.path);
      }
      if (!done.length) return setState("failed");
      const r = await finishUpload(code, done);
      if (!r) return setState("expired");
      setAdded(r.added);
      setState("done");
    } catch {
      setState("failed");
    }
  }

  if (state === "done") return <p className="mt-4">{t(`Listo: sumamos ${added} foto${added === 1 ? "" : "s"}. Ya podés volver al chat.`, `Done: we added ${added} photo${added === 1 ? "" : "s"}. You can go back to the chat.`)}</p>;
  if (state === "expired") return <p className="mt-4 text-[var(--warn)]">{t("El link venció o ya se usó. Pedile uno nuevo a tu asistente.", "The link expired or was already used. Ask your assistant for a new one.")}</p>;
  const tooBig = files.some((f) => f.size > MAX_MB * 1024 * 1024);
  return (
    <div className="mt-4 space-y-3">
      <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,image/gif" multiple className="block w-full text-sm"
        onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, MAX_FILES))} />
      <p className="text-xs muted">{t(`Hasta ${MAX_FILES} fotos, de ${MAX_MB} MB cada una. El link sirve para una sola subida.`, `Up to ${MAX_FILES} photos, ${MAX_MB} MB each. The link works for one upload only.`)}</p>
      {tooBig && <p className="text-sm text-[var(--warn)]">{t(`Alguna foto pesa más de ${MAX_MB} MB.`, `A photo is over ${MAX_MB} MB.`)}</p>}
      {state === "failed" && <p className="text-sm text-[var(--warn)]">{t("No pudimos subir las fotos. Probá de nuevo.", "We couldn't upload the photos. Try again.")}</p>}
      <button type="button" className="btn btn-primary" disabled={!files.length || tooBig || state === "busy"} onClick={send}>
        {state === "busy" ? t("Subiendo…", "Uploading…") : t("Subir fotos", "Upload photos")}
      </button>
    </div>
  );
}
