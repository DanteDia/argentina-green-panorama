import Link from "next/link";

const PILARES = [
  { t: "Tu perfil, sin empezar de cero", d: "Pegás tu Instagram y tu web: traemos tus obras, lo que ya se sabe de tu trayectoria y a quién seguís. Pegás tu CV como lo tengas y te ayudamos a ordenarlo. Para tu statement y tus bios tenés un punto de partida que después escribís con tu voz." },
  { t: "Research de convocatorias", d: "Becas, residencias, premios y open calls de Argentina y del mundo: cuáles están abiertas hoy, cuáles conviene agendar y qué tiene que ver cada una con tu obra. La decisión es tuya." },
  { t: "Tu dossier, con menos fricción", d: "Cargás tu obra, tu bio y tu CV una sola vez. Para cada convocatoria te proponemos una carta y una selección de obras: vos las ajustás y descargás el PDF." },
  { t: "Nada se te pasa", d: "Plan de temporada, checklist por postulación con cada paso a un clic, y tus cierres de la semana apenas entrás." },
  { t: "Tu lugar en la escena", d: "Galerías, curadores y artistas afines a tu obra, sobre un mapa vivo de 300 galerías, 300 museos y más de 10.000 artistas." },
  { t: "Quién elige y quién quedó", d: "En cada convocatoria ves quién fue jurado, qué otros espacios dirige o cura, dónde se cruza con tu escena y quiénes quedaron en ediciones anteriores. Contexto para que decidas si es para vos." },
  { t: "Un resumen los lunes", d: "Si aparece una convocatoria nueva para tu perfil o alguna cierra en las próximas semanas, te llega un mail corto. Si no hay nada, no te escribimos." },
  { t: "Invitá a tu muestra", d: "Te sugerimos a quién invitar de tu escena y te dejamos un borrador para tu mail o tu Instagram. Lo ajustás y lo mandás vos." },
];

export default function ArteLanding() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-14 md:py-24">
      <div className="flex items-center justify-between">
        <Link href="/" className="eyebrow">IndustriesVerified</Link>
        <Link href="/arte/login" className="btn btn-ghost">Entrar</Link>
      </div>

      <section className="mt-16 md:mt-24 max-w-3xl">
        <p className="eyebrow">Cluster · Escena</p>
        <h1 className="display mt-4 text-5xl md:text-7xl leading-[1.02]">
          Hacé obra.<br />Te acompañamos en el resto.
        </h1>
        <p className="mt-6 text-lg md:text-xl text-[var(--ink-2)] max-w-2xl">
          Una herramienta para artistas que están creciendo: acompaña tu trayectoria y te ayuda a investigar a qué postularte y a preparar cada postulación.
        </p>
        <p className="mt-3 text-[var(--ink-2)] max-w-2xl">
          Postular, escribir sobre tu obra, armar el dossier, invitar: lo que más hace crecer una carrera es lo que más cuesta sentarse a hacer. Escena te da contexto y borradores para que ese tiempo vuelva a tu obra. Las decisiones y la voz siguen siendo tuyas.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/arte/login" className="btn btn-primary">Crear mi perfil</Link>
          <Link href="/arte/escena" className="btn btn-ghost">Explorar la escena</Link>
          <a href="#como" className="btn btn-ghost">Cómo funciona</a>
        </div>
      </section>

      <section id="como" className="mt-20 grid gap-4 md:grid-cols-2">
        {PILARES.map((p) => (
          <div key={p.t} className="card p-6">
            <h2 className="display text-2xl">{p.t}</h2>
            <p className="mt-2 text-[var(--ink-2)]">{p.d}</p>
          </div>
        ))}
      </section>

      <p className="mt-16 text-sm muted">
        Datos de la escena: Mapa Cultural (SINCA), Cancillería · Directorio Argentina Creativa, Meridiano, arteBA, Wikidata, prensa y redes públicas. Cada fecha con su fuente.
      </p>
    </main>
  );
}
