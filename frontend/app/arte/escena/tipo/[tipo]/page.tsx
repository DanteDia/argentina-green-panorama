// One cached page per directory type: the list changes at most twice a week (the pipeline runs Mon and Thu).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_TIPO, Directory, isTipo, loadRows } from "../../Directory";

export const revalidate = 86400;
export const generateStaticParams = () => [];   // rendered on first visit, then served from the CDN

export const metadata: Metadata = {
  title: "La escena del arte argentino · Escena",
  description: "Galerías, museos, espacios, artistas, curadores y coleccionistas de la escena argentina, y quién trabaja con quién.",
};

export default async function EscenaTipo({ params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  if (tipo !== DEFAULT_TIPO && !isTipo(tipo)) notFound();
  const t = tipo === DEFAULT_TIPO ? "" : tipo;
  return <Directory tipo={t} q="" rows={await loadRows(t || null, "")} />;
}
