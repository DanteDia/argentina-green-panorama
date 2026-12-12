// Public page of one space or person in the art scene map: who they work with, recent shows, and a way for the people
// behind it to join as co-authors of the map, with the contact data they publish and a way to ask for its removal.
import type { Metadata } from "next";
import Link from "next/link";
import { asLang, clusterName, tr } from "@/lib/arte/i18n";
import { notFound } from "next/navigation";
import { loadFicha } from "@/lib/arte/ficha-data";
import { baseCity, contactLines, decodeEntities, PRIVATE_PEOPLE, publicLink, linkNames, redactContacts, relationSections, shownEdges, SHOWN_TYPES } from "@/lib/arte/escena";
import { careerLines, entryRole, mergeTies, practice } from "@/lib/arte/career";
import { formatDay, todayAR } from "@/lib/arte/dates";
import { showTitle, venueShows } from "@/lib/arte/hoy";
import { Suspense } from "react";
import { Career } from "./Career";
import { ClaimForm, ClaimFormView } from "./ClaimForm";

type Diderot = { url: string; trayectoria?: string | null; visto?: string; obras?: { url: string; titulo: string; precio?: string | null; disponible?: boolean; fuente: string; credito?: string }[] };
type Perfil = { bio?: string; linea?: string; imagenes?: { url: string; que?: string; credito?: string; fuente: string }[]; fuentes?: string[] };
type Node = { id: string; nombre: string; cluster: string | null; categoria: string | null; link: string | null; descripcion: string | null; contact_info: Record<string, unknown> | null; extra: { perfil?: Perfil; diderot?: Diderot; en?: English } | null };
// the pipeline's English (traducir.py), only for texts unchanged since they were translated; a tie's rides on its source node
type English = { descripcion?: string; linea?: string; rel?: Record<string, string> };
const TRAYECTORIA_EN: Record<string, string> = { emergente: "emerging", "carrera joven": "early career", "carrera media": "mid-career", "carrera consolidada": "established" };
const SHOW = 60;
const CITED = new Set(["perfil-investigado", "lectura-manual"]);

// built on the first visit and kept a day (the pipeline syncs weekly-to-daily); the claim form reads its ?gracias itself
export const revalidate = 86400;
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: { params: Promise<{ id: string; lang: string }> }): Promise<Metadata> {
  const { id, lang } = await params;
  const n = (await loadFicha(id))?.node as Node | undefined;
  const t = tr(asLang(lang));
  return n ? { title: t(`${decodeEntities(n.nombre)} en la escena del arte argentino · Escena`, `${decodeEntities(n.nombre)} in the Argentine art scene · Escena`), description: t(`${n.cluster ?? ""}: con quién trabaja, muestras y vínculos en el mapa de la escena.`, `${clusterName(n.cluster ?? "", asLang(lang))}: who they work with, shows and ties on the scene map.`) } : {};
}

export default async function Ficha({ params }: { params: Promise<{ id: string; lang: string }> }) {
  const { id } = await params;
  const lang = asLang((await params).lang);
  const t = tr(lang);
  const f = await loadFicha(id);
  if (!f) notFound();
  const n = f.node as Node, { edges, events } = f;
  const shows = venueShows(events || [], todayAR(new Date()), lang);
  const names = new Map<string, string>();
  const relEn = new Map<string, Record<string, string>>([[id, n.extra?.en?.rel ?? {}]]);
  for (const v of f.vecinos) { names.set(v.id, decodeEntities(v.nombre)); if (v.rel) relEn.set(v.id, v.rel); }
  const ties = shownEdges(edges || [], new Map([[id, n.categoria], ...f.vecinos.map((v) => [v.id, v.categoria] as const)]));
  // what each tie is ("Directora artística (2015)", the show's name) and the page it was read from
  const detail = new Map<string, { desc: string | null; cited: string | null; src: string | null }>();
  const shown = ties.filter((e) => SHOWN_TYPES.includes(e.relationship_type) && names.has(e.source_id === id ? e.target_id : e.source_id));
  for (const e of shown) {
    const other = e.source_id === id ? e.target_id : e.source_id;
    const src = e.source?.split(" | ").find((u: string) => /^https?:\/\//.test(u)) ?? null;
    // only text a person read and cited (a hand-read list, a researched profile); scraped captions and snippets stay out
    const text = (lang === "en" && relEn.get(e.source_id)?.[`${e.target_id}|${e.relationship_type}`]) || e.description;
    const cited = CITED.has(e.discovery_method ?? "") && text ? redactContacts(decodeEntities(text)) : null;
    const desc = cited ?? (e.discovery_method === "trayectoria" ? entryRole(e.description, lang) : null);   // not `cited`: the career already tells it
    if (!detail.has(`${e.relationship_type}:${other}`)) detail.set(`${e.relationship_type}:${other}`, { desc, cited, src });
  }
  const perfil = n.extra?.perfil;
  const calls = new Set(f.vecinos.filter((v) => v.categoria === "convocatoria" || v.categoria === "premio").map((v) => v.id));
  const linked = [...names].map(([nid, name]) => ({ id: nid, name, call: calls.has(nid) }));
  const { career, sections } = mergeTies(careerLines(n, lang), relationSections(id, ties, names, lang), linked, (type, other) => detail.get(`${type}:${other}`)?.cited);
  const { disciplines, themes } = practice(n, lang);
  const fuentes = [...new Set([...(perfil?.fuentes || []), ...(n.extra?.diderot?.url ? [n.extra.diderot.url] : []), ...shown.flatMap((e) => (e.source || "").split(" | "))].filter((u) => /^https?:\/\//.test(u)))];
  const privado = PRIVATE_PEOPLE.has(n.categoria || "");
  const obras = (n.extra?.diderot?.obras || []).filter((o) => /^https:\/\//.test(o.url) && /^https:\/\//.test(o.fuente));
  const imagenes = (perfil?.imagenes || []).filter((im) => /^https:\/\//.test(im.url) && /^https?:\/\//.test(im.fuente) && !(privado && im.que === "retrato"));   // no portraits of private people
  const site = publicLink(n.link);
  // a collector or a critic is a private person: their Instagram, never a scraped phone, mail or address
  const contacto = contactLines(n.contact_info, lang).filter((l) => !PRIVATE_PEOPLE.has(n.categoria || "") || l.label === "Instagram");
  const nombre = decodeEntities(n.nombre);
  const en = lang === "en" ? n.extra?.en : undefined;
  const descripcion = en?.descripcion || n.descripcion;
  const linea = en?.linea || perfil?.linea;
  const title = (e: { title: string }) => showTitle({ title: e.title, venue_name: nombre }, lang);
  const bio = descripcion ? redactContacts(decodeEntities(descripcion)) : "";

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 md:py-16">
      <Link href="/arte/escena" className="eyebrow">← {t("La escena", "The scene")}</Link>
      <p className="mt-8 text-sm muted">{[n.cluster && clusterName(n.cluster, lang), baseCity(n, lang)].filter(Boolean).join(" · ")}</p>
      <h1 className="display mt-1 text-4xl md:text-5xl">{nombre}</h1>
      {bio && <p className="mt-3 max-w-2xl text-[var(--ink-2)]">{linkNames(bio, linked).map((x, i) => typeof x === "string" ? x : <Link key={i} href={`/arte/escena/${x.id}`} className="underline decoration-[var(--line)] underline-offset-2 hover:decoration-current">{x.name}</Link>)}</p>}
      {linea && <p className="mt-3 max-w-2xl text-sm"><span className="eyebrow mr-2">{t("Su línea", "Their line")}</span>{linkNames(redactContacts(linea), linked).map((x, i) => typeof x === "string" ? x : <Link key={i} href={`/arte/escena/${x.id}`} className="underline decoration-[var(--line)] underline-offset-2">{x.name}</Link>)}</p>}
      {!!disciplines.length && <p className="mt-3 max-w-2xl text-sm"><span className="eyebrow mr-2">{t("Disciplinas", "Disciplines")}</span>{disciplines.join(", ")}</p>}
      {!!themes.length && <p className="mt-1.5 max-w-2xl text-sm"><span className="eyebrow mr-2">{t("Temas", "Themes")}</span><span lang="es">{themes.join(" · ")}</span></p>}
      {!!imagenes.length && (
        <div className="mt-6 flex snap-x gap-3 overflow-x-auto pb-2">
          {imagenes.map((im, k) => (
            <figure key={k} className="w-56 shrink-0 snap-start">
              {/* eslint-disable-next-line @next/next/no-img-element -- images from many outside sites, shown with credit and source */}
              <img src={im.url} alt={[im.que, im.credito].filter(Boolean).join(" · ") || nombre} loading="lazy" referrerPolicy="no-referrer" className="h-40 w-56 rounded-2xl bg-[var(--line)] object-cover" />
              <figcaption className="mt-1 text-[11px] leading-snug muted">{im.credito && <>{im.credito} · </>}<a href={im.fuente} target="_blank" rel="noopener noreferrer nofollow" className="underline">{t("fuente", "source")}</a></figcaption>
            </figure>
          ))}
        </div>
      )}
      {site && <a href={site} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-block text-sm underline">{site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a>}

      {!privado && !!obras.length && (
        <section className="mt-8">
          <h2 className="eyebrow">{t("Obra", "Work")}{n.extra?.diderot?.trayectoria && <> · {t(`${n.extra.diderot.trayectoria} según Diderot.art`, `${TRAYECTORIA_EN[n.extra.diderot.trayectoria] ?? n.extra.diderot.trayectoria} according to Diderot.art`)}</>}{n.extra?.diderot?.visto && <> · {t("precios al", "prices as of")} {formatDay(n.extra.diderot.visto, lang)}</>}</h2>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {obras.slice(0, 12).map((o) => (
              <figure key={o.fuente}>
                <a href={o.fuente} target="_blank" rel="noopener noreferrer nofollow">
                  {/* eslint-disable-next-line @next/next/no-img-element -- outside images, shown with credit and a link to their page */}
                  <img src={o.url} alt={o.titulo} loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full rounded-2xl bg-[var(--line)] object-cover" />
                </a>
                <figcaption className="mt-1.5 text-xs leading-snug">
                  <span className="block">{o.titulo.startsWith(`${nombre}. `) ? o.titulo.slice(nombre.length + 2) : o.titulo}</span>
                  <span className="muted">{o.disponible === false ? t("No disponible", "Not available") : o.precio}{" · "}<a href={o.fuente} target="_blank" rel="noopener noreferrer nofollow" className="underline">{o.credito || "Diderot.art"}</a></span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {contacto.length > 0 && (
            <section className="card p-5">
              <h2 className="eyebrow">{t("Contacto", "Contact")}</h2>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                {contacto.map((c, i) => (
                  <div key={i} className="contents">
                    <dt className="muted">{c.label}</dt>
                    <dd className="min-w-0 break-words">{c.href ? <a href={c.href} className="underline" rel="nofollow">{c.text}</a> : c.text}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs muted">{t("¿Son tus datos?", "Is this your data?")} <Link href={`/arte/datos?ficha=${n.id}#pedido`} className="underline">{t("Pedí que los corrijamos o los saquemos", "Ask us to correct or remove it")}</Link>.</p>
            </section>
          )}
          {!!career.length && <Career lines={career} lang={lang} />}
          {sections.map((s) => (
            <section key={s.title} className="card p-5">
              <h2 className="eyebrow">{s.title} · {s.items.length}</h2>
              {s.items.some((i) => detail.get(`${i.type}:${i.id}`)?.desc) ? (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {s.items.slice(0, SHOW).map((i) => {
                    const d = detail.get(`${i.type}:${i.id}`);
                    return (
                      <li key={i.id}><Link href={`/arte/escena/${i.id}`} className="font-medium underline decoration-[var(--line)] underline-offset-2 hover:decoration-current">{i.name}</Link>
                        {d?.desc && <span className="muted"> · {d.desc}</span>}
                        {d?.src && <a href={d.src} target="_blank" rel="noopener noreferrer nofollow" className="ml-1 text-[11px] muted underline">{t("fuente", "source")}</a>}</li>
                    );
                  })}
                  {s.items.length > SHOW && <li className="muted">{t(`y ${s.items.length - SHOW} más`, `and ${s.items.length - SHOW} more`)}</li>}
                </ul>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {s.items.slice(0, SHOW).map((i) => <li key={i.id}><Link href={`/arte/escena/${i.id}`} className="pill hover:bg-white">{i.name}</Link></li>)}
                  {s.items.length > SHOW && <li className="pill">{t(`y ${s.items.length - SHOW} más`, `and ${s.items.length - SHOW} more`)}</li>}
                </ul>
              )}
            </section>
          ))}
          {!sections.length && !career.length && <p className="card p-5 muted">{t("Todavía no tenemos vínculos cargados para esta ficha.", "We have no ties loaded for this page yet.")}</p>}
          {!!shows.length && (
            <section className="card p-5">
              <h2 className="eyebrow">{t("Muestras y actividades", "Shows and events")}</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {shows.map((e) => (
                  <li key={e.id}>{e.when && <span className="muted">{e.when} · </span>}
                    {e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{title(e)}</a> : title(e)}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside id="sumate" className="card-deep h-fit p-5 lg:sticky lg:top-6">
          <h2 className="display text-xl">{t(`¿Sos parte de ${nombre}?`, `Are you part of ${nombre}?`)}</h2>
          <p className="mt-2 text-sm opacity-90">{t("Este mapa lo armamos con fuentes públicas. Sumate como coautor: corregí la ficha, sumá a tus artistas y tus muestras, y aparecé ante los artistas que buscan dónde mostrar.", "We build this map from public sources. Join as a co-author: correct this page, add your artists and your shows, and show up for the artists looking for where to exhibit.")}</p>
          <Suspense fallback={<ClaimFormView nodeId={n.id} sp={null} />}><ClaimForm nodeId={n.id} /></Suspense>
          <Link href={`/arte/datos?ficha=${n.id}#pedido`} className="mt-4 block text-xs underline opacity-80">{t("¿Preferís que saquemos esta ficha?", "Would you rather we take this page down?")}</Link>
        </aside>
      </div>
      {fuentes.length > 0 && (
        <p className="mt-10 text-[11px] leading-relaxed muted">{t("Fuentes:", "Sources:")}{" "}
          {fuentes.slice(0, 30).map((u, i) => <span key={u}>{i > 0 && " · "}<a href={u} target="_blank" rel="noopener noreferrer nofollow" className="underline">{u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "").slice(0, 48)}</a></span>)}
          {fuentes.length > 30 && <> · {t(`y ${fuentes.length - 30} más`, `and ${fuentes.length - 30} more`)}</>}
        </p>
      )}
    </main>
  );
}
