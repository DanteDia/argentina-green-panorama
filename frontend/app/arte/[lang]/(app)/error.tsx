"use client";
import { useTr } from "@/components/arte/LangProvider";
// A failed read (Supabase down for a moment) shows this instead of Next's generic error page.
export default function Error({ reset }: { error: Error; reset: () => void }) {
  const t = useTr();
  return (
    <div className="card p-6">
      <h1 className="display text-2xl">{t("No pudimos cargar esta página", "We couldn't load this page")}</h1>
      <p className="mt-2 text-sm muted">{t("Suele ser un corte de un momento. Probá de nuevo.", "It is usually a brief outage. Please try again.")}</p>
      <button onClick={reset} className="btn btn-primary mt-4">{t("Reintentar", "Try again")}</button>
    </div>
  );
}
