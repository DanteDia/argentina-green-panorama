// The scene as a network. Static shell: the graph loads in the browser from the CDN-cached /api/graph.
import type { Metadata } from "next";
import { PublicSceneMap } from "@/components/arte/PublicSceneMap";
import { SceneHeader } from "../Directory";

export const metadata: Metadata = {
  title: "Mapa de la escena del arte argentino · Escena",
  description: "Quién expone, representa, colecciona, premia y cura a quién en la escena del arte argentino.",
};

export default function EscenaMapa() {
  return (
    <main className="mx-auto max-w-5xl px-5 py-10 md:py-16">
      <SceneHeader vista="mapa" />
      <PublicSceneMap />
    </main>
  );
}
