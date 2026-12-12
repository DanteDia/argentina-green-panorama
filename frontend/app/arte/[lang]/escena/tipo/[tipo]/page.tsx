// One cached page per directory type: the list changes at most twice a week (the pipeline runs Mon and Thu).
import type { Metadata } from "next";
import { asLang, tr } from "@/lib/arte/i18n";
import { notFound } from "next/navigation";
import { DEFAULT_TIPO, Directory, isTipo, loadDirectory, TIPOS } from "../../Directory";

export const revalidate = 86400;
// built at deploy time, so no visitor waits for the first render; other public types render on first visit
export const generateStaticParams = () => TIPOS.map(([v]) => ({ tipo: v || DEFAULT_TIPO }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string; tipo: string }> }): Promise<Metadata> {
  const t = tr(asLang((await params).lang));
  return {
    title: t("La escena del arte argentino · Escena", "The Argentine art scene · Escena"),
    description: t("Galerías, museos, espacios, artistas, curadores y coleccionistas de la escena argentina, y quién trabaja con quién.", "Galleries, museums, spaces, artists, curators and collectors of the Argentine art scene, and who works with whom."),
    alternates: { canonical: "/arte/escena" },   // reached through /arte/escena?tipo=; this path is an internal rewrite target
  };
}

export default async function EscenaTipo({ params }: { params: Promise<{ tipo: string; lang: string }> }) {
  const { tipo, lang } = await params;
  if (tipo !== DEFAULT_TIPO && !isTipo(tipo)) notFound();
  const t = tipo === DEFAULT_TIPO ? "" : tipo;
  return <Directory tipo={t} q="" {...await loadDirectory(t || null, "", asLang(lang))} lang={asLang(lang)} />;
}
