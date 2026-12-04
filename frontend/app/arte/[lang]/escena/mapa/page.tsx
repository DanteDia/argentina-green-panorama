// The scene as a network. Static shell: the graph loads in the browser from the CDN-cached /api/graph.
import type { Metadata } from "next";
import { asLang, tr } from "@/lib/arte/i18n";
import { PublicSceneMap } from "@/components/arte/PublicSceneMap";
import { SceneHeader } from "../Directory";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = tr(asLang((await params).lang));
  return {
    title: t("Mapa de la escena del arte argentino · Escena", "Map of the Argentine art scene · Escena"),
    description: t("Quién expone, representa, colecciona, premia y cura a quién en la escena del arte argentino.", "Who exhibits, represents, collects, awards and curates whom in the Argentine art scene."),
  };
}

export default async function EscenaMapa({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  return (
    <main className="mx-auto max-w-5xl px-5 py-10 md:py-16">
      <SceneHeader vista="mapa" lang={lang} />
      <PublicSceneMap />
    </main>
  );
}
