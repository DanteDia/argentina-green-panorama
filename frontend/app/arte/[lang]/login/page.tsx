"use client";
import { useState } from "react";
import Link from "next/link";
import { createBrowserSupabase } from "@/lib/arte/supabase-browser";
import { useTr } from "@/components/arte/LangProvider";

export default function Login() {
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<"idle" | "enviando" | "enviado" | "error">("idle");
  const [error, setError] = useState("");
  const t = useTr();

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEstado("enviando");
    const supabase = createBrowserSupabase();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/arte/auth/callback` },
    });
    if (error) { setError(error.message); setEstado("error"); } else setEstado("enviado");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <Link href="/arte" className="eyebrow">← Escena</Link>
      <h1 className="display mt-6 text-4xl">{t("Entrá a tu estudio", "Enter your studio")}</h1>
      <p className="mt-2 text-[var(--ink-2)]">{t("Te mandamos un link a tu mail. Sin contraseñas.", "We send a link to your email. No passwords.")}</p>
      {estado === "enviado" ? (
        <div className="card mt-8 p-5">
          <p className="font-medium">{t("Listo, revisá tu mail.", "Done, check your email.")}</p>
          <p className="mt-1 text-sm muted">{t("El link vence en una hora. Si no llega, mirá en spam.", "The link expires in an hour. If it doesn't arrive, check spam.")}</p>
        </div>
      ) : (
        <form onSubmit={enviar} className="mt-8 space-y-3">
          <input className="input" type="email" required placeholder={t("tu@mail.com", "you@email.com")} value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
          <button className="btn btn-primary w-full justify-center" disabled={estado === "enviando"}>
            {estado === "enviando" ? t("Enviando…", "Sending…") : t("Enviarme el link", "Send me the link")}
          </button>
          {estado === "error" && <p className="text-sm text-[var(--warn)]">{t("No pudimos enviar el link:", "We couldn't send the link:")} {error}</p>}
        </form>
      )}
    </main>
  );
}
