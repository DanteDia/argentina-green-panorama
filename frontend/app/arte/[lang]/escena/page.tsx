// Public: the art scene map as a directory. No account needed; only what the map shows publicly.
// Search (?q=) renders here per request. Without a search, proxy.ts rewrites to the cached /arte/escena/tipo/[tipo].
import type { Metadata } from "next";
import { asLang, tr } from "@/lib/arte/i18n";
import { Directory, isTipo, loadRows } from "./Directory";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = tr(asLang((await params).lang));
  return {
    title: t("La escena del arte argentino · Escena", "The Argentine art scene · Escena"),
    description: t("Galerías, museos, espacios, artistas, curadores y coleccionistas de la escena argentina, y quién trabaja con quién.", "Galleries, museums, spaces, artists, curators and collectors of the Argentine art scene, and who works with whom."),
  };
}

export default async function Escena({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const lang = asLang((await params).lang);
  const q = (sp.q || "").trim().slice(0, 80);
  const tipo = isTipo(sp.tipo) ? sp.tipo : "";
  return <Directory tipo={tipo} q={q} rows={await loadRows(tipo || null, q)} lang={lang} />;
}
