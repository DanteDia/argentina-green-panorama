// The scene directory: one list of the map's public nodes, by type or by name.
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { escapeLike } from "@/lib/arte/guards";
import { decodeEntities, PUBLIC_CATEGORIES } from "@/lib/arte/escena";
export { DEFAULT_TIPO, isTipo } from "@/lib/arte/escena";

export const TIPOS = [["", "Espacios"], ["galeria", "Galerías"], ["museo", "Museos"], ["espacio", "Espacios independientes"], ["artista", "Artistas"], ["curador", "Curaduría"], ["coleccionista", "Coleccionistas"], ["convocatoria", "Convocatorias"]] as const;
const SPACES = ["galeria", "museo", "espacio", "centro_cultural", "fundacion", "institucion"];

export type Row = { id: string; nombre: string; cluster: string | null; categoria: string | null };



export async function loadRows(tipo: string | null, q: string): Promise<Row[]> {
  if (!supabase) return [];
  let query = supabase.from("nodes").select("id, nombre, cluster, categoria").overlaps("industries", ["arte"]);
  query = tipo ? query.eq("categoria", tipo) : query.in("categoria", q ? PUBLIC_CATEGORIES : SPACES);
  if (q) query = query.ilike("nombre", `%${escapeLike(q)}%`);
  const { data, error } = await query.order("scene_degree", { ascending: false }).order("followers", { ascending: false, nullsFirst: false }).limit(q ? 60 : 48);
  if (error) throw new Error(`scene directory: ${error.message}`);   // never cache an empty list for a day
  return (data as Row[]) || [];
}

export function Directory({ tipo, q, rows }: { tipo: string; q: string; rows: Row[] }) {
  const href = (tipo: string) => `/arte/escena?${new URLSearchParams({ ...(q ? { q } : {}), ...(tipo ? { tipo } : {}) })}`;

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 md:py-16">
      <SceneHeader vista="lista" />
      <form action="/arte/escena" className="mt-6 flex gap-2">
        {tipo && <input type="hidden" name="tipo" value={tipo} />}
        <input name="q" defaultValue={q} placeholder="Buscar una galería, un museo, un artista…" className="input" aria-label="Buscar en la escena" />
        <button className="btn btn-primary shrink-0">Buscar</button>
      </form>
      <div className="mt-4 flex flex-wrap gap-2">
        {TIPOS.map(([v, l]) => (
          <Link key={v} href={href(v)} aria-current={tipo === v ? "page" : undefined}
            className={`pill ${tipo === v ? "bg-[var(--ink)] text-[#f1f7f2] border-transparent" : ""}`}>{l}</Link>
        ))}
      </div>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/arte/escena/${r.id}`} className="card block p-4 transition hover:shadow-sm">
              <p className="font-medium leading-snug">{decodeEntities(r.nombre)}</p>
              {r.cluster && <p className="mt-1 text-sm muted">{r.cluster}</p>}
            </Link>
          </li>
        ))}
      </ul>
      {!rows.length && <p className="card mt-6 p-6 muted">No encontramos a nadie con ese nombre. Probá con una parte del nombre.</p>}
      <p className="mt-10 text-sm muted">¿Aparecés en el mapa? <Link href="/arte/datos" className="underline">Cómo armamos estos datos y cómo pedir una corrección o una baja</Link>.</p>
    </main>
  );
}

// Shared by the list and the map: title, intro and the List | Map switch.
export function SceneHeader({ vista }: { vista: "lista" | "mapa" }) {
  const tab = (v: "lista" | "mapa", href: string, label: string) => (
    <Link href={href} aria-current={vista === v ? "page" : undefined}
      className={`pill ${vista === v ? "bg-[var(--ink)] text-[#f1f7f2] border-transparent" : ""}`}>{label}</Link>
  );
  return (
    <>
      <div className="flex items-center justify-between">
        <Link href="/arte" className="eyebrow">← Escena</Link>
        <Link href="/arte/login" className="btn btn-ghost">Entrar</Link>
      </div>
      <h1 className="display mt-8 text-4xl md:text-5xl">La escena del arte argentino</h1>
      <p className="mt-3 max-w-2xl text-[var(--ink-2)]">
        Más de 10.000 artistas, 300 galerías, 300 museos, espacios, curadores y coleccionistas, y quién trabaja con quién. Lo armamos con fuentes públicas y lo
        mantenemos al día cada semana. Si sos parte de un espacio, podés sumarte a corregirlo.
      </p>
      <nav className="mt-5 flex gap-2" aria-label="Vista">{tab("lista", "/arte/escena", "Lista")}{tab("mapa", "/arte/escena/mapa", "Mapa")}</nav>
    </>
  );
}
