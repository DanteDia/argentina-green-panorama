import Link from "next/link";
import { asLang, tr } from "@/lib/arte/i18n";

const PILARES = {
  es: [
    { t: "Tu perfil, sin empezar de cero", d: "Pegás tu Instagram y tu web: traemos tus obras, lo que ya se sabe de tu trayectoria y a quién seguís. Pegás tu CV como lo tengas y te ayudamos a ordenarlo. Para tu statement y tus bios tenés un punto de partida que después escribís con tu voz." },
    { t: "Research de convocatorias", d: "Becas, residencias, premios y open calls de Argentina y del mundo: cuáles están abiertas hoy, cuáles conviene agendar y qué tiene que ver cada una con tu obra. La decisión es tuya." },
    { t: "Tu dossier, con menos fricción", d: "Cargás tu obra, tu bio y tu CV una sola vez. Para cada convocatoria te proponemos una carta y una selección de obras: vos las ajustás y descargás el PDF." },
    { t: "Nada se te pasa", d: "Plan de temporada, checklist por postulación con cada paso a un clic, y tus cierres de la semana apenas entrás." },
    { t: "Tu lugar en la escena", d: "Galerías, curadores y artistas afines a tu obra, sobre un mapa vivo de 300 galerías, 300 museos y más de 10.000 artistas." },
    { t: "Quién elige y quién quedó", d: "En cada convocatoria ves quién fue jurado, qué otros espacios dirige o cura, dónde se cruza con tu escena y quiénes quedaron en ediciones anteriores. Contexto para que decidas si es para vos." },
    { t: "Un resumen los lunes", d: "Si aparece una convocatoria nueva para tu perfil o alguna cierra en las próximas semanas, te llega un mail corto. Si no hay nada, no te escribimos." },
    { t: "Invitá a tu muestra", d: "Te sugerimos a quién invitar de tu escena y te dejamos un borrador para tu mail o tu Instagram. Lo ajustás y lo mandás vos." },
  ],
  en: [
    { t: "Your profile, without starting from scratch", d: "Paste your Instagram and your website: we bring in your works, what is already known about your career and who you follow. Paste your CV as you have it and we help you put it in order. For your statement and bios you get a starting point that you then write in your own voice." },
    { t: "Open call research", d: "Grants, residencies, prizes and open calls in Argentina and worldwide: which are open today, which are worth scheduling and how each one relates to your work. The decision is yours." },
    { t: "Your dossier, with less friction", d: "Upload your work, bio and CV once. For each call we suggest a letter and a selection of works: you adjust them and download the PDF." },
    { t: "Nothing slips through", d: "A season plan, a checklist for each application with every step one click away, and this week's deadlines as soon as you log in." },
    { t: "Your place in the scene", d: "Galleries, curators and artists close to your work, on a live map of 300 galleries, 300 museums and more than 10,000 artists." },
    { t: "Who chooses and who got in", d: "For each call you see who sat on the jury, which other spaces they run or curate, where they cross your own scene and who was selected in past editions. Context so you can decide whether it is for you." },
    { t: "A Monday summary", d: "If a new call fits your profile or one closes in the coming weeks, you get a short email. If there is nothing, we don't write." },
    { t: "Invite people to your show", d: "We suggest who to invite from your scene and leave you a draft for your email or Instagram. You adjust it and send it yourself." },
  ],
};

export default async function ArteLanding({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = tr(lang);
  return (
    <main className="mx-auto max-w-5xl px-6 py-14 md:py-24">
      <div className="flex items-center justify-between">
        <Link href="/" className="eyebrow">IndustriesVerified</Link>
        <Link href="/arte/login" className="btn btn-ghost">{t("Entrar", "Log in")}</Link>
      </div>

      <section className="mt-16 md:mt-24 max-w-3xl">
        <p className="eyebrow">Cluster · Escena</p>
        <h1 className="display mt-4 text-5xl md:text-7xl leading-[1.02]">
          {t("Hacé obra.", "Make work.")}<br />{t("Te acompañamos en el resto.", "We'll walk with you through the rest.")}
        </h1>
        <p className="mt-6 text-lg md:text-xl text-[var(--ink-2)] max-w-2xl">
          {t("Una herramienta para artistas que están creciendo: acompaña tu trayectoria y te ayuda a investigar a qué postularte y a preparar cada postulación.",
            "A tool for artists who are growing: it accompanies your career and helps you research what to apply to and prepare each application.")}
        </p>
        <p className="mt-3 text-[var(--ink-2)] max-w-2xl">
          {t("Postular, escribir sobre tu obra, armar el dossier, invitar: lo que más hace crecer una carrera es lo que más cuesta sentarse a hacer. Escena te da contexto y borradores para que ese tiempo vuelva a tu obra. Las decisiones y la voz siguen siendo tuyas.",
            "Applying, writing about your work, putting the dossier together, inviting people: what grows a career the most is what is hardest to sit down and do. Escena gives you context and drafts so that time goes back to your work. The decisions and the voice stay yours.")}
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/arte/login" className="btn btn-primary">{t("Crear mi perfil", "Create my profile")}</Link>
          <Link href="/arte/escena" className="btn btn-ghost">{t("Explorar la escena", "Explore the scene")}</Link>
          <a href="#como" className="btn btn-ghost">{t("Cómo funciona", "How it works")}</a>
        </div>
      </section>

      <section id="como" className="mt-20 grid gap-4 md:grid-cols-2">
        {PILARES[lang].map((p) => (
          <div key={p.t} className="card p-6">
            <h2 className="display text-2xl">{p.t}</h2>
            <p className="mt-2 text-[var(--ink-2)]">{p.d}</p>
          </div>
        ))}
      </section>

      <p className="mt-16 text-sm muted">
        {t("Datos de la escena: Mapa Cultural (SINCA), Cancillería · Directorio Argentina Creativa, Meridiano, arteBA, Wikidata, prensa y redes públicas. Cada fecha con su fuente.",
          "Scene data: Mapa Cultural (SINCA), Argentine Foreign Ministry · Argentina Creativa directory, Meridiano, arteBA, Wikidata, press and public social media. Every date with its source.")}
      </p>
    </main>
  );
}
