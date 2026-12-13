import Link from "next/link";
import { FollowsButton } from "@/components/arte/FollowsButton";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/arte/supabase-server";
import { loadStudio } from "@/lib/arte/data";
import { loadDiscover } from "@/lib/arte/discover-data";
import { discoverArtists, discoverVenues, sceneBlurb, type Affine } from "@/lib/arte/discover";
import { asLang, tr, type Lang } from "@/lib/arte/i18n";
import { say } from "@/lib/arte/en";

const KIND: Record<string, [string, string]> = { galeria: ["Galería", "Gallery"], museo: ["Museo", "Museum"], institucion: ["Institución", "Institution"], fundacion: ["Fundación", "Foundation"], espacio: ["Espacio", "Space"], centro_cultural: ["Centro cultural", "Cultural centre"], programa: ["Programa", "Program"], artista: ["Artista", "Artist"] };

function Lista({ items, rows, lang }: { lang: Lang; items: Affine[]; rows: Map<string, { link: string | null; descripcion: string | null; en?: string | null; contact_info?: { ig_bio?: string } | null }> }) {
  const t = tr(lang), L = say(lang);
  return (
    <ul className="mt-3 grid gap-3 md:grid-cols-2">
      {items.map((a) => {
        const r = rows.get(a.nodeId);
        const blurb = sceneBlurb((lang === "en" && r?.en) || (r?.descripcion ?? null), r?.contact_info);
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-3"><span className="display text-lg leading-snug">{a.name}</span><span className="shrink-0 text-xs muted">{KIND[a.kind] ? t(...KIND[a.kind]) : a.kind}</span></div>
            {blurb && <p className="mt-1 line-clamp-2 text-sm text-[var(--ink-2)]">{blurb}</p>}
            <ul className="mt-2 space-y-0.5 text-sm">{a.reasons.slice(0, 3).map((x) => <li key={x} className="flex gap-2"><span className="text-[var(--accent)]">→</span>{L(x)}</li>)}</ul>
          </>
        );
        return <li key={a.nodeId}>{r?.link ? <a href={r.link} target="_blank" rel="noreferrer" className="card block p-4 hover:shadow-sm">{body}</a> : <div className="card p-4">{body}</div>}</li>;
      })}
    </ul>
  );
}

export default async function Descubrir({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = tr(lang);
  const { user, supabase } = await requireUser();
  const studio = await loadStudio(supabase, user.id);
  if (!studio.profile) redirect("/arte/onboarding");
  const ctx = await loadDiscover(supabase, user.id, studio.profile, studio.cv);
  const artists = discoverArtists(ctx).slice(0, 24);
  const venues = discoverVenues(ctx).slice(0, 16);
  // every stored follow, matched to the scene graph or not: an artist whose follows are simply not in the graph is not asked again as if nothing was read
  const { count } = await supabase.from("arte_follows").select("handle", { count: "exact", head: true }).eq("user_id", user.id);
  const storedFollows = count ?? 0;
  const vacio = !ctx.follows.length && !studio.profile.node_id && !studio.profile.themes.length && !artists.length && !venues.length;

  return (
    <div className="max-w-5xl">
      <p className="eyebrow">{t("Descubrir", "Discover")}</p>
      <h1 className="display mt-2 text-4xl">{t("Tu escena", "Your scene")}</h1>
      <p className="mt-2 muted">{t("Artistas y espacios cercanos a tu práctica, a partir de tus disciplinas, de a quién seguís, dónde expusiste y de qué trata tu obra.", "Artists and spaces close to your practice, based on your disciplines, who you follow, where you have shown and what your work is about.")}</p>
      {vacio && <p className="card mt-6 p-5 text-sm">{t("Cargá tu Instagram, tus disciplinas y los temas de tu obra en tu", "Add your Instagram, your disciplines and the themes of your work to your")} <Link href="/arte/perfil" className="underline">{t("perfil", "profile")}</Link> {t("para ver recomendaciones.", "to see recommendations.")}</p>}
      {!storedFollows && studio.profile.instagram && (
        <div className="card mt-6 flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
          <span>{t("Todavía no sabemos a quién seguís. Con eso encontramos los espacios y artistas más cercanos a vos.", "We don't know who you follow yet. With that we find the spaces and artists closest to you.")}</span><FollowsButton />
        </div>
      )}
      {venues.length > 0 && <section className="mt-8"><h2 className="display text-2xl">{t("Espacios para acercarte", "Spaces to approach")}</h2><Lista items={venues} rows={ctx.rows} lang={lang} /></section>}
      {artists.length > 0 && <section className="mt-10"><h2 className="display text-2xl">{t("Artistas afines", "Kindred artists")}</h2><Lista items={artists} rows={ctx.rows} lang={lang} /></section>}
      {storedFollows > 0 && studio.profile.instagram && <div className="mt-10 text-sm"><FollowsButton again /></div>}
      <p className="mt-4 text-sm muted">{t("¿Querés verlo como red?", "Want to see it as a network?")} <Link href="/arte/mapa" className="underline">{t("Abrí el mapa", "Open the map")}</Link>.</p>
    </div>
  );
}
