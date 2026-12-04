// Public: the art scene map as a directory. No account needed; only what the map shows publicly.
// Search (?q=) renders here per request. Without a search, proxy.ts rewrites to the cached /arte/escena/tipo/[tipo].
import type { Metadata } from "next";
import { Directory, isTipo, loadRows } from "./Directory";

export const metadata: Metadata = {
  title: "La escena del arte argentino · Escena",
  description: "Galerías, museos, espacios, artistas, curadores y coleccionistas de la escena argentina, y quién trabaja con quién.",
};

export default async function Escena({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q || "").trim().slice(0, 80);
  const tipo = isTipo(sp.tipo) ? sp.tipo : "";
  return <Directory tipo={tipo} q={q} rows={await loadRows(tipo || null, q)} />;
}
