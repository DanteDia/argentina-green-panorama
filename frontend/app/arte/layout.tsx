import type { Metadata } from "next";
import "./arte.css";

export const metadata: Metadata = {
  title: "Escena · IndustriesVerified",
  description: "Una herramienta que acompaña tu carrera artística: research de convocatorias, ayuda con cada postulación y todo el seguimiento en un lugar.",
};

export default function ArteLayout({ children }: { children: React.ReactNode }) {
  return <div className="arte min-h-screen">{children}</div>;
}
