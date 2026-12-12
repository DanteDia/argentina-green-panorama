// The scene directory: one list of the map's public nodes, by type or by name.
import Link from "next/link";
import { cityLabel, decodeEntities, SEARCH_CAP } from "@/lib/arte/escena";
import { DISCIPLINES } from "@/lib/arte/disciplines";
import type { Filters, Options, Row } from "@/lib/arte/directorio";
import { clusterName, tr, type Lang } from "@/lib/arte/i18n";
export { DEFAULT_TIPO, isTipo } from "@/lib/arte/escena";
export { loadDirectory } from "@/lib/arte/directorio";

export const TIPOS = [["", "Espacios", "Spaces"], ["galeria", "Galerías", "Galleries"], ["museo", "Museos", "Museums"], ["espacio", "Espacios independientes", "Independent spaces"], ["artista", "Artistas", "Artists"], ["curador", "Curaduría", "Curators"], ["coleccionista", "Coleccionistas", "Collectors"], ["convocatoria", "Convocatorias", "Open calls"]] as const;
export function Directory({ tipo, q, rows, options, filters, lang }: { tipo: string; q: string; rows: Row[]; options: Options; filters: Filters; lang: Lang }) {
  const t = tr(lang);
  const { disciplina = "", ciudad = "" } = filters;
  // the city goes along to another type; a discipline only between artists and curators, the ones who have it
  const href = (tipo: string) => `/arte/escena?${new URLSearchParams({ ...(q ? { q } : {}), ...(tipo ? { tipo } : {}), ...(ciudad ? { ciudad } : {}), ...(disciplina && (tipo === "artista" || tipo === "curador") ? { disciplina } : {}) })}`;
  const select = (name: string, value: string, all: string, label: string, list: Options["ciudades"]) => (!!list.length || !!value) && (
    <select name={name} defaultValue={value} key={`${name}:${tipo}:${value}`} aria-label={label} className="input sm:!w-auto sm:max-w-56">
      <option value="">{all}</option>
      {value && !list.some(([v]) => v === value) && <option value={value}>{DISCIPLINES[value]?.[lang === "en" ? 1 : 0] ?? value.split("|")[0]}</option>}
      {list.map(([v, text, n]) => <option key={v} value={v}>{text} ({n})</option>)}
    </select>
  );

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 md:py-16">
      <SceneHeader vista="lista" lang={lang} />
      <form action="/arte/escena" className="mt-6 flex flex-wrap gap-2 sm:flex-nowrap">
        {tipo && <input type="hidden" name="tipo" value={tipo} />}
        <input name="q" defaultValue={q} placeholder={t("Buscar una galería, un museo, un artista…", "Search for a gallery, a museum, an artist…")} className="input" aria-label={t("Buscar en la escena", "Search the scene")} />
        {select("disciplina", disciplina, t("Toda disciplina", "Any discipline"), t("Disciplina", "Discipline"), options.disciplinas)}
        {select("ciudad", ciudad, t("Toda ciudad", "Any city"), t("Ciudad", "City"), options.ciudades)}
        <button className="btn btn-primary shrink-0">{t("Buscar", "Search")}</button>
      </form>
      <div className="mt-4 flex flex-wrap gap-2">
        {TIPOS.map(([v, es, en]) => (
          <Link key={v} href={href(v)} aria-current={tipo === v ? "page" : undefined}
            className={`pill ${tipo === v ? "bg-[var(--ink)] text-[#f1f7f2] border-transparent" : ""}`}>{t(es, en)}</Link>
        ))}
      </div>
      {(disciplina || ciudad) && <p className="mt-4 text-sm muted">{t("Filtra solo a quienes ya leímos, y la ciudad solo si la nombran en su perfil: puede faltar gente.", "This filters only the accounts we have read, and by city only those who name it in their profile: some people may be missing.")} <Link href={`/arte/escena?${new URLSearchParams({ ...(q ? { q } : {}), ...(tipo ? { tipo } : {}) })}`} className="underline">{t("Quitar filtros", "Clear filters")}</Link></p>}
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/arte/escena/${r.id}`} className="card block p-4 transition hover:shadow-sm">
              <p className="font-medium leading-snug">{decodeEntities(r.nombre)}</p>
              {(r.cluster || r.ciudad) && <p className="mt-1 text-sm muted">{[r.cluster && clusterName(r.cluster, lang), r.ciudad && cityLabel(r.ciudad, r.pais ?? null, lang)].filter(Boolean).join(" · ")}</p>}
            </Link>
          </li>
        ))}
      </ul>
      {rows.length === SEARCH_CAP && <p className="mt-4 text-sm muted">{t(`Mostramos los ${SEARCH_CAP} más conectados. Afiná la búsqueda para ver otros.`, `Showing the ${SEARCH_CAP} most connected. Narrow the search to see others.`)}</p>}
      {!rows.length && <p className="card mt-6 p-6 muted">{disciplina || ciudad ? t("No encontramos a nadie con esos filtros. Probá sacando uno.", "We found no one with those filters. Try removing one.") : t("No encontramos a nadie con ese nombre. Probá con una parte del nombre.", "We found no one with that name. Try part of the name.")}</p>}
      <p className="mt-10 text-sm muted">{t("¿Aparecés en el mapa?", "Are you on the map?")} <Link href="/arte/datos" className="underline">{t("Cómo armamos estos datos y cómo pedir una corrección o una baja", "How we build this data and how to ask for a correction or removal")}</Link>.</p>
    </main>
  );
}

// Shared by the list and the map: title, intro and the List | Map switch.
export function SceneHeader({ vista, lang }: { vista: "lista" | "mapa"; lang: Lang }) {
  const t = tr(lang);
  const tab = (v: "lista" | "mapa", href: string, label: string) => (
    <Link href={href} aria-current={vista === v ? "page" : undefined}
      className={`pill ${vista === v ? "bg-[var(--ink)] text-[#f1f7f2] border-transparent" : ""}`}>{label}</Link>
  );
  return (
    <>
      <div className="flex items-center justify-between">
        <Link href="/arte" className="eyebrow">← Escena</Link>
        <Link href="/arte/login" className="btn btn-ghost">{t("Entrar", "Log in")}</Link>
      </div>
      <h1 className="display mt-8 text-4xl md:text-5xl">{t("La escena del arte argentino", "The Argentine art scene")}</h1>
      <p className="mt-3 max-w-2xl text-[var(--ink-2)]">
        {t("Más de 10.000 artistas, 300 galerías, 300 museos, espacios, curadores y coleccionistas, y quién trabaja con quién. Lo armamos con fuentes públicas y lo mantenemos al día cada semana. Si sos parte de un espacio, podés sumarte a corregirlo.",
          "More than 10,000 artists, 300 galleries, 300 museums, spaces, curators and collectors, and who works with whom. We build it from public sources and keep it up to date every week. If you are part of a space, you can help correct it.")}
      </p>
      <nav className="mt-5 flex gap-2" aria-label={t("Vista", "View")}>{tab("lista", "/arte/escena", t("Lista", "List"))}{tab("mapa", "/arte/escena/mapa", t("Mapa", "Map"))}</nav>
    </>
  );
}
