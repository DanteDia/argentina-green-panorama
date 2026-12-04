import { tr, type Lang } from "@/lib/arte/i18n";
import Link from "next/link";

/** Shown once per page while the artist hasn't said what their work is about: matching is generic until then. */
export function StatementNotice({ className = "", lang = "es" }: { className?: string; lang?: Lang }) {
  const t = tr(lang);
  return (
    <p className={`text-sm ${className}`}>{t("Todavía no sabemos de qué va tu obra, así que lo que te recomendamos es general.", "We don't know what your work is about yet, so our recommendations are general.")} <Link href="/arte/perfil#textos" className="underline">{t("Escribí tu statement", "Write your statement")}</Link> {t("(dos líneas alcanzan, te ayudamos a ordenarlas) y se afina.", "(two lines are enough, we help you shape them) and they get sharper.")}</p>
  );
}
