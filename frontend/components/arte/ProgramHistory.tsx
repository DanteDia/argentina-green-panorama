import Link from "next/link";
import type { History, Person } from "@/lib/arte/history";

const EDITIONS = 3, SELECTED = 40;

function Name({ p }: { p: Person }) {
  return p.linked ? <Link href={`/arte/escena/${p.id}`} className="underline decoration-[var(--line)] underline-offset-2 hover:decoration-current">{p.name}</Link> : <>{p.name}</>;
}

function Juror({ p }: { p: Person }) {
  return (
    <li className="text-sm">
      <span className="font-medium"><Name p={p} /></span>{p.roles[0] && <span className="muted"> · {p.roles[0]}</span>}
      {p.yours.length > 0 && <span className="mt-0.5 block text-[var(--accent)]">Se cruza con tu escena: {p.yours.join(", ")}</span>}
      {p.context.length > 0 && <span className="mt-0.5 block text-xs muted">{p.context.join(" · ")}</span>}
    </li>
  );
}

/** The call's past juries and who they chose, to study before applying. `compact` is the version for an application. */
export function ProgramHistory({ h, now, compact = false }: { h: History; now: Date; compact?: boolean }) {
  const juryEditions = h.editions.filter((e) => e.jury.length).slice(0, compact ? 1 : EDITIONS);
  const alumniEditions = h.editions.filter((e) => e.awarded.length || e.selected.length).slice(0, compact ? 1 : EDITIONS);
  const stale = h.latestJuryYear && Number(h.latestJuryYear) < now.getFullYear();
  return (
    <section id="historial" className="card mt-4 scroll-mt-6 p-5">
      <h2 className="display text-xl">Quién elige y quién quedó antes</h2>
      <p className="mt-1 text-sm muted">Estudiar al jurado y a los artistas que ya quedaron es lo que más ayuda a decidir qué obra mandar y cómo presentarla.</p>
      {h.process && <p className="mt-3 text-sm text-[var(--ink-2)]">{h.process}</p>}

      {juryEditions.length > 0 && (
        <div className="mt-4">
          {stale && <p className="text-sm text-[var(--warn)]">El jurado de la próxima edición todavía no está publicado. El de la última y los que repiten son la mejor pista.</p>}
          {juryEditions.map((e) => (
            <div key={e.year} className="mt-3">
              <h3 className="eyebrow">Jurado {e.year}</h3>
              <ul className="mt-2 space-y-2">{e.jury.map((p) => <Juror key={p.id} p={p} />)}</ul>
            </div>
          ))}
          {h.repeatJurors.length > 0 && (
            <p className="mt-3 text-sm"><span className="font-medium">Repitieron como jurado:</span>{" "}
              {h.repeatJurors.map((p, i) => <span key={p.id}>{i > 0 && ", "}<Name p={p} /> ({p.years.join(", ")})</span>)}</p>
          )}
        </div>
      )}

      {alumniEditions.length > 0 && (
        <div className="mt-5">
          {alumniEditions.map((e) => (
            <div key={e.year} className="mt-3">
              <h3 className="eyebrow">Quedaron en {e.year}</h3>
              {e.awarded.length > 0 && <ul className="mt-2 space-y-1 text-sm">{e.awarded.map((p) => <li key={p.id}><span className="font-medium"><Name p={p} /></span>{p.roles[0] && <span className="muted"> · {p.roles[0]}</span>}</li>)}</ul>}
              {e.selected.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
                  {e.selected.slice(0, SELECTED).map((p) => <li key={p.id} className="pill"><Name p={p} /></li>)}
                  {e.selected.length > SELECTED && <li className="pill">y {e.selected.length - SELECTED} más</li>}
                </ul>
              )}
            </div>
          ))}
          {h.repeatAlumni.length > 0 && (
            <p className="mt-3 text-sm"><span className="font-medium">Quedaron más de una vez:</span>{" "}
              {h.repeatAlumni.slice(0, 12).map((p, i) => <span key={p.id}>{i > 0 && ", "}<Name p={p} /> ({p.years.join(", ")})</span>)}</p>
          )}
          {h.galleries.length > 0 && (
            <p className="mt-2 text-sm"><span className="font-medium">Galerías que más se repiten entre los que quedaron:</span> {h.galleries.map(([g, n]) => `${g} (${n})`).join(", ")}</p>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs muted">
        {compact && <span>Más ediciones en la ficha de la convocatoria.</span>}
        {h.callNodeId && <Link href={`/arte/escena/${h.callNodeId}`} className="underline">Ver en el mapa de la escena</Link>}
        {h.sources.slice(0, 4).map((s, i) => <a key={s} href={s} target="_blank" rel="noopener noreferrer nofollow" className="underline">Fuente {i + 1}</a>)}
      </div>
    </section>
  );
}
