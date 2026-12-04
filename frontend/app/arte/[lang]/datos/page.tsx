// Public: where the scene map's data comes from, and how to ask for a correction or a removal (Ley 25.326).
import type { Metadata } from "next";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { decodeEntities, PUBLIC_CATEGORIES, UUID } from "@/lib/arte/escena";
import { requestCorrection } from "../escena/actions";
import { asLang, tr } from "@/lib/arte/i18n";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = tr(asLang((await params).lang));
  return {
    title: t("Tus datos en Escena", "Your data on Escena"),
    description: t("De dónde salen los datos del mapa de la escena y cómo pedir que los corrijamos o los saquemos.", "Where the scene map's data comes from and how to ask us to correct or remove it."),
  };
}

export default async function Datos({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = tr(asLang((await params).lang));
  const ficha = sp.ficha && UUID.test(sp.ficha) ? sp.ficha : null;
  const { data: node } = ficha && supabase ? await supabase.from("nodes").select("nombre").eq("id", ficha).overlaps("industries", ["arte"]).in("categoria", PUBLIC_CATEGORIES).maybeSingle() : { data: null };

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 md:py-16">
      <Link href={ficha ? `/arte/escena/${ficha}` : "/arte/escena"} className="eyebrow">← {node ? decodeEntities(node.nombre) : t("La escena", "The scene")}</Link>
      <h1 className="display mt-8 text-4xl md:text-5xl">{t("Tus datos en la escena", "Your data on the scene map")}</h1>

      <div className="mt-6 space-y-4 text-[var(--ink-2)]">
        <p>
          {t("El mapa de la escena reúne galerías, museos, espacios, artistas, curadores y coleccionistas del arte argentino para que los artistas sepan dónde mostrar y a quién escribir. Lo armamos con información que ya es pública: los sitios de cada espacio, sus perfiles de Instagram, prensa especializada y las bases de convocatorias y premios.",
            "The scene map brings together galleries, museums, spaces, artists, curators and collectors of Argentine art so artists know where to show and whom to write to. We build it from information that is already public: each space's website, their Instagram profiles, specialised press and the databases of open calls and prizes.")}
        </p>
        <p>
          {t("En cada ficha mostramos el nombre, una descripción, con quién trabaja y los datos de contacto que el espacio o la persona publica. De los coleccionistas mostramos sólo lo que museos, ferias y la prensa publicaron: adquisiciones, donaciones y comités.",
            "Each page shows the name, a description, who they work with and the contact details the space or person publishes. For collectors we only show what museums, fairs and the press published: acquisitions, donations and committees.")}
        </p>
        <p>
          {t("Si una ficha es tuya o habla de vos, podés pedir saber qué datos tenemos, que corrijamos algo, que saquemos tus datos de contacto o que borremos la ficha entera. Es tu derecho según la Ley 25.326 de Protección de Datos Personales, y lo resolvemos dentro de los 5 días hábiles.",
            "If a page is yours or is about you, you can ask what data we hold, ask us to correct something, remove your contact details or delete the whole page. It is your right under Argentina's Personal Data Protection Law 25.326, and we resolve it within 5 business days.")}
        </p>
      </div>

      <section id="pedido" className="card mt-8 p-5">
        <h2 className="display text-xl">{t("Pedir una corrección o una baja", "Ask for a correction or removal")}</h2>
        {sp.gracias ? (
          <p className="mt-3 font-medium">{t("Recibimos tu pedido. Te escribimos al mail que dejaste cuando esté hecho.", "We got your request. We'll write to the email you left once it is done.")}</p>
        ) : (
          <form action={requestCorrection} className="mt-4 space-y-2">
            {ficha && <input type="hidden" name="node_id" value={ficha} />}
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
            {node && <p className="text-sm muted">{t("Sobre la ficha de", "About the page of")} {decodeEntities(node.nombre)}</p>}
            <input name="name" required placeholder={t("Tu nombre", "Your name")} className="input" aria-label={t("Tu nombre", "Your name")} />
            <input name="email" type="email" required placeholder={t("Tu mail", "Your email")} className="input" aria-label={t("Tu mail", "Your email")} />
            <select name="kind" className="input" aria-label={t("Qué querés pedir", "What you are asking for")} defaultValue="Corregir datos">
              {/* values stay in Spanish: they are the request kinds the action accepts */}
              <option value="Corregir datos">{t("Corregir datos", "Correct data")}</option><option value="Sacar mis datos de contacto">{t("Sacar mis datos de contacto", "Remove my contact details")}</option><option value="Borrar la ficha">{t("Borrar la ficha", "Delete the page")}</option><option value="Saber qué datos tienen de mí">{t("Saber qué datos tienen de mí", "Know what data you hold about me")}</option>
            </select>
            <textarea name="message" rows={4} required placeholder={node ? t("Contanos qué necesitás.", "Tell us what you need.") : t("Contanos qué ficha es y qué necesitás.", "Tell us which page it is and what you need.")}
              className="input" aria-label={t("Qué necesitás", "What you need")} />
            {sp.falta && <p className="text-sm">{t("Falta tu nombre, un mail válido o el pedido.", "Your name, a valid email or the request is missing.")}</p>}
            {sp.error && <p className="text-sm">{t("No pudimos guardarlo, probá de nuevo.", "We couldn't save it, please try again.")}</p>}
            <button className="btn btn-primary">{t("Enviar pedido", "Send request")}</button>
          </form>
        )}
      </section>

      <p className="mt-8 text-sm muted">
        {t("La Agencia de Acceso a la Información Pública, órgano de control de la Ley 25.326, atiende las denuncias y reclamos de quienes consideren que no se respetan sus derechos sobre sus datos personales.",
          "Argentina's Agency for Access to Public Information, the authority that enforces Law 25.326, handles complaints from anyone who believes their rights over their personal data are not being respected.")}
      </p>
    </main>
  );
}
