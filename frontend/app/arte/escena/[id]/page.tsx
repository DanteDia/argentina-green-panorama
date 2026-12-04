// Public page of one space or person in the art scene map: who they work with, recent shows, and a way for the people
// behind it to join as co-authors of the map, with the contact data they publish and a way to ask for its removal.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { contactLines, decodeEntities, PRIVATE_PEOPLE, PUBLIC_CATEGORIES, publicLink, redactContacts, relationSections, shownEdges, SHOWN_TYPES, UUID } from "@/lib/arte/escena";
import { formatDay } from "@/lib/arte/dates";
import { cache, Suspense } from "react";
import { ClaimForm, ClaimFormView } from "./ClaimForm";

type Node = { id: string; nombre: string; cluster: string | null; categoria: string | null; link: string | null; descripcion: string | null; contact_info: Record<string, unknown> | null };
const SHOW = 60;

// built on the first visit and kept a day (the pipeline syncs weekly-to-daily); the claim form reads its ?gracias itself
export const revalidate = 86400;
export const generateStaticParams = () => [];

// one query per request even though metadata and the page both ask
const load = cache(async (id: string) => {
  if (!supabase || !UUID.test(id)) return null;
  const { data } = await supabase.from("nodes").select("id, nombre, cluster, categoria, link, descripcion, contact_info")
    .eq("id", id).overlaps("industries", ["arte"]).in("categoria", PUBLIC_CATEGORIES).maybeSingle();
  return data as Node | null;
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const n = await load((await params).id);
  return n ? { title: `${decodeEntities(n.nombre)} en la escena del arte argentino · Escena`, description: `${n.cluster ?? ""}: con quién trabaja, muestras y vínculos en el mapa de la escena.` } : {};
}

export default async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = await load(id);
  if (!n || !supabase) notFound();
  const [{ data: edges }, { data: events }] = await Promise.all([
    supabase.from("edges").select("source_id, target_id, relationship_type, confidence").or(`source_id.eq.${id},target_id.eq.${id}`).in("relationship_type", SHOWN_TYPES).limit(2000),
    supabase.from("arte_events").select("id, title, starts_on, url").eq("venue_node_id", id).order("starts_on", { ascending: false }).limit(8),
  ]);
  const ids = [...new Set((edges || []).flatMap((e) => [e.source_id, e.target_id]))].filter((x) => x !== id);
  const names = new Map<string, string>();
  const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100));   // a long id list overflows the URL
  const pages = await Promise.all(chunks.map((c) => supabase!.from("nodes").select("id, nombre").in("id", c).overlaps("industries", ["arte"]).in("categoria", PUBLIC_CATEGORIES)));
  for (const { data } of pages) for (const r of data || []) names.set(r.id, decodeEntities(r.nombre));
  const sections = relationSections(id, shownEdges(edges || []), names);
  const site = publicLink(n.link);
  // a collector or a critic is a private person: their Instagram, never a scraped phone, mail or address
  const contacto = contactLines(n.contact_info).filter((l) => !PRIVATE_PEOPLE.has(n.categoria || "") || l.label === "Instagram");
  const nombre = decodeEntities(n.nombre);
  const bio = n.descripcion ? redactContacts(decodeEntities(n.descripcion)) : "";

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 md:py-16">
      <Link href="/arte/escena" className="eyebrow">← La escena</Link>
      <p className="mt-8 text-sm muted">{n.cluster}</p>
      <h1 className="display mt-1 text-4xl md:text-5xl">{nombre}</h1>
      {bio && <p className="mt-3 max-w-2xl text-[var(--ink-2)]">{bio}</p>}
      {site && <a href={site} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-block text-sm underline">{site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a>}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {contacto.length > 0 && (
            <section className="card p-5">
              <h2 className="eyebrow">Contacto</h2>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                {contacto.map((c, i) => (
                  <div key={i} className="contents">
                    <dt className="muted">{c.label}</dt>
                    <dd className="min-w-0 break-words">{c.href ? <a href={c.href} className="underline" rel="nofollow">{c.text}</a> : c.text}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs muted">¿Son tus datos? <Link href={`/arte/datos?ficha=${n.id}#pedido`} className="underline">Pedí que los corrijamos o los saquemos</Link>.</p>
            </section>
          )}
          {sections.map((s) => (
            <section key={s.title} className="card p-5">
              <h2 className="eyebrow">{s.title} · {s.items.length}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {s.items.slice(0, SHOW).map((i) => <li key={i.id}><Link href={`/arte/escena/${i.id}`} className="pill hover:bg-white">{i.name}</Link></li>)}
                {s.items.length > SHOW && <li className="pill">y {s.items.length - SHOW} más</li>}
              </ul>
            </section>
          ))}
          {!sections.length && <p className="card p-5 muted">Todavía no tenemos vínculos cargados para esta ficha.</p>}
          {!!events?.length && (
            <section className="card p-5">
              <h2 className="eyebrow">Muestras y actividades</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {events.map((e) => (
                  <li key={e.id}>{e.starts_on && <span className="muted">{formatDay(e.starts_on)} · </span>}
                    {e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{e.title}</a> : e.title}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside id="sumate" className="card-deep h-fit p-5 lg:sticky lg:top-6">
          <h2 className="display text-xl">¿Sos parte de {nombre}?</h2>
          <p className="mt-2 text-sm opacity-90">Este mapa lo armamos con fuentes públicas. Sumate como coautor: corregí la ficha, sumá a tus artistas y tus muestras, y aparecé ante los artistas que buscan dónde mostrar.</p>
          <Suspense fallback={<ClaimFormView nodeId={n.id} sp={null} />}><ClaimForm nodeId={n.id} /></Suspense>
          <Link href={`/arte/datos?ficha=${n.id}#pedido`} className="mt-4 block text-xs underline opacity-80">¿Preferís que saquemos esta ficha?</Link>
        </aside>
      </div>
    </main>
  );
}
