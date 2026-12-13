"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { DraftProfile } from "@/lib/arte/import-map";
import { cvKinds } from "@/lib/arte/cv";
import { useLang, useTr } from "@/components/arte/LangProvider";
import { say } from "@/lib/arte/en";
import { applyDraft } from "./actions";

const MAX_WORKS = 12;   // what applyDraft imports
const PASOS: [string, string][] = [["Leyendo tu Instagram y tus últimas publicaciones", "Reading your Instagram and latest posts"], ["Leyendo tu web", "Reading your website"], ["Buscándote en el mapa de la escena", "Looking for you on the scene map"], ["Armando tu borrador", "Building your draft"]];

export default function Onboarding() {
  const router = useRouter();
  const [web, setWeb] = useState("");
  const [ig, setIg] = useState("");
  const [nombre, setNombre] = useState("");
  const [paso, setPaso] = useState(-1);
  const [draft, setDraft] = useState<DraftProfile | null>(null);
  const [cvOn, setCvOn] = useState<boolean[]>([]);
  const [tags, setTags] = useState<{ mediums: string[]; themes: string[] }>({ mediums: [], themes: [] });   // what we found; the draft holds the ones kept
  const [worksOn, setWorksOn] = useState<boolean[]>([]);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [follows, setFollows] = useState("");
  const lang = useLang(), t = useTr();
  const FOLLOWS_LATER = t("No pudimos leer a quién seguís ahora. Podés reintentarlo después desde Descubrir.", "We couldn't read who you follow now. You can retry later from Discover.");

  async function importar(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setPaso(0);
    const tick = setInterval(() => setPaso((p) => Math.min(p + 1, PASOS.length - 1)), 1800);
    try {
      const r = await fetch("/api/arte/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ website: web || undefined, instagram: ig || undefined, name: nombre || undefined }) });
      const d = (await r.json()) as DraftProfile;
      if (!r.ok) throw new Error((d as unknown as { error: string }).error);
      if (nombre && !d.profile.name) d.profile.name = nombre;
      setTags({ mediums: d.profile.mediums ?? [], themes: d.profile.themes ?? [] });
      setDraft(d.onboarded ? { ...d, profile: { ...d.profile, mediums: [], themes: [] } } : d); setCvOn(d.cv.map((c) => !d.hasCv && !c.unsure)); setWorksOn(d.works.map((_, i) => !d.returning && i < 8));
      // Slow part, in the background while the artist reviews the draft: who they follow seeds Descubrir and Invitar
      if (d.igPk) {
        setFollows(t("Leyendo a quién seguís en Instagram para armar tu escena…", "Reading who you follow on Instagram to build your scene…"));
        fetch("/api/arte/import/follows", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pk: d.igPk }), keepalive: true })
          .then((x) => x.json()).then((f: { total?: number; inMap?: number; skipped?: boolean; error?: string }) =>
            setFollows(f.error ? FOLLOWS_LATER : f.total && !f.skipped ? t(`Leímos ${f.total} cuentas que seguís: ${f.inMap ?? 0} están en el mapa de la escena.`, `We read ${f.total} accounts you follow: ${f.inMap ?? 0} are on the scene map.`) : ""))
          .catch(() => setFollows(FOLLOWS_LATER));
      }
    } catch (err) { setError(String(err instanceof Error ? err.message : err)); }
    finally { clearInterval(tick); setPaso(-1); }
  }

  function confirmar() {
    if (!draft) return;
    const elegido: DraftProfile = { ...draft, cv: draft.cv.filter((_, i) => cvOn[i]), works: draft.works.filter((_, i) => worksOn[i]) };
    start(async () => {
      try { setError(""); await applyDraft(elegido); router.push(draft.returning ? "/arte/perfil/obras" : "/arte/hoy"); }
      catch { setError(t("No pudimos guardar tu perfil. Tu borrador sigue acá: probá de nuevo.", "We couldn't save your profile. Your draft is still here: try again.")); }   // keep the draft on screen
    });
  }

  if (!draft) return (
    <div className="max-w-xl">
      <p className="eyebrow">{t("Bienvenida", "Welcome")}</p>
      <h1 className="display mt-2 text-4xl md:text-5xl">{t("Empecemos por lo que ya hiciste.", "Let's start with what you have already done.")}</h1>
      <p className="mt-3 text-[var(--ink-2)]">{t("Pegá tu web y tu Instagram. Leemos tu bio, tus obras y tu trayectoria en la escena, y armamos un borrador para que lo revises.", "Paste your website and Instagram. We read your bio, your works and your career in the scene, and build a draft for you to review.")}</p>
      <form onSubmit={importar} className="mt-8 space-y-3">
        <input className="input" placeholder={t("Tu nombre artístico", "Your artist name")} value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label={t("Nombre", "Name")} />
        <input className="input" placeholder={t("Tu web (ej. tunombre.com)", "Your website (e.g. yourname.com)")} value={web} onChange={(e) => setWeb(e.target.value)} aria-label="Web" />
        <input className="input" placeholder={t("Tu Instagram (ej. @tunombre)", "Your Instagram (e.g. @yourname)")} value={ig} onChange={(e) => setIg(e.target.value)} aria-label="Instagram" />
        <button className="btn btn-primary" disabled={paso >= 0 || (!web && !ig && !nombre)}>{paso >= 0 ? t("Leyendo…", "Reading…") : t("Armar mi perfil", "Build my profile")}</button>
        <button type="button" className="btn btn-ghost ml-2" onClick={() => { setTags({ mediums: [], themes: [] }); setDraft({ profile: { name: nombre }, texts: {}, cv: [], works: [], graphNodeId: null, warnings: [], sources: [] }); }}>{t("Prefiero cargarlo a mano", "I'd rather fill it in by hand")}</button>
      </form>
      {paso >= 0 && <ol className="mt-8 space-y-2 text-sm">{PASOS.map((p, i) => <li key={p[0]} className={i <= paso ? "" : "muted"}>{i < paso ? "✓" : i === paso ? "…" : "·"} {t(...p)}</li>)}</ol>}
      {error && <p className="mt-4 text-sm text-[var(--warn)]">{say(lang)(error)}</p>}
    </div>
  );

  return (
    <div className="max-w-4xl">
      <p className="eyebrow">{t("Revisá tu borrador", "Review your draft")}</p>
      <h1 className="display mt-2 text-4xl">{t("Esto es lo que encontramos", "This is what we found")}</h1>
      {draft.sources.length > 0 && <p className="mt-2 text-sm muted">{t("Fuentes", "Sources")}: {draft.sources.join(" · ")}</p>}
      {draft.warnings.map((w) => <p key={w} className="mt-2 text-sm text-[var(--warn)]">{say(lang)(w)}</p>)}
      {follows && <p className="mt-2 text-sm muted" role="status">{follows}</p>}

      <section className="card mt-6 grid gap-3 p-5 md:grid-cols-2">
        {([["name", t("Nombre", "Name")], ["birth_year", t("Año de nacimiento", "Year of birth")], ["base_city", t("Ciudad", "City")], ["website", t("Web", "Website")], ["instagram", "Instagram"], ["email_public", t("Email de contacto", "Contact email")]] as const).map(([k, l]) => (
          <label key={k} className="text-sm"><span className="muted">{l}</span>
            <input className="input mt-1" value={(draft.profile[k] as string | number | undefined) ?? ""} onChange={(e) => setDraft({ ...draft, profile: { ...draft.profile, [k]: k === "birth_year" ? Number(e.target.value) || undefined : e.target.value } })} aria-label={l} />
          </label>
        ))}
      </section>

      {tags.mediums.length + tags.themes.length > 0 && (
        <section className="card mt-4 p-5">
          <h2 className="display text-xl">{t("Tu práctica", "Your practice")}</h2>
          <p className="text-sm muted">{draft.onboarded ? t("Lo leímos en tus publicaciones. Tocá lo que quieras sumar.", "Read in your posts. Tap what you want to add.") : t("Lo leímos en tus publicaciones. Tocá lo que no corresponda para sacarlo.", "Read in your posts. Tap what doesn't belong to leave it out.")}</p>
          {([["mediums", t("Disciplinas", "Disciplines")], ["themes", t("Temas", "Themes")]] as const).map(([k, l]) => tags[k].length > 0 && (
            <div key={k} className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label={l}>
              <span className="muted">{l}</span>
              {tags[k].map((x) => {
                const on = !!draft.profile[k]?.includes(x);
                return <button key={x} type="button" aria-pressed={on} className={`pill min-h-9 px-3 ${on ? "" : draft.onboarded ? "opacity-60" : "line-through opacity-50"}`}
                  onClick={() => setDraft({ ...draft, profile: { ...draft.profile, [k]: tags[k].filter((y) => (y === x ? !on : draft.profile[k]?.includes(y))) } })}>{x}</button>;
              })}
            </div>
          ))}
        </section>
      )}

      <section className="card mt-4 p-5">
        <h2 className="display text-xl">Bio</h2>
        <textarea className="input mt-2 min-h-32" value={draft.texts.bio_long || ""} onChange={(e) => setDraft({ ...draft, texts: { ...draft.texts, bio_long: e.target.value } })} placeholder={t("Todavía no tenemos tu bio: escribila o pegala acá.", "We don't have your bio yet: write it or paste it here.")} aria-label="Bio" />
      </section>

      {draft.cv.length > 0 && (
        <section className="card mt-4 p-5">
          <h2 className="display text-xl">{t("Trayectoria encontrada", "Career found")} <span className="text-sm muted">({draft.cv.length})</span></h2>
          <p className="text-sm muted">{draft.hasCv ? t("Tildá lo que quieras sumar a tu CV.", "Tick what you want to add to your CV.") : t("Destildá lo que no corresponda.", "Untick what doesn't belong.")}{!draft.hasCv && draft.cv.some((c) => c.unsure) && ` ${t("Lo que no pudimos confirmar está sin tildar.", "What we could not confirm is unticked.")}`}</p>
          <ul className="mt-3 grid gap-x-8 gap-y-1 text-sm md:grid-cols-2">
            {draft.cv.map((c, i) => (
              <li key={i} className="flex items-start gap-2"><label className="flex flex-1 items-start gap-2"><input type="checkbox" checked={cvOn[i]} onChange={() => setCvOn(cvOn.map((v, j) => (j === i ? !v : v)))} className="mt-1" />
                <span><span className="muted">{[c.year, c.until].filter(Boolean).join("–") || "—"}</span> {c.title}{c.org && c.org !== c.title && <span className="muted">, {c.org}</span>} <span className="pill ml-1">{cvKinds(lang).find(([k]) => k === c.kind)?.[1]}</span></span></label>
                {c.evidence && <a href={c.evidence} target="_blank" rel="noreferrer" className="shrink-0 text-xs underline muted" aria-label={`${t("Ver de dónde salió", "See where it comes from")}: ${c.title}`}>{t("fuente", "source")}</a>}</li>
            ))}
          </ul>
        </section>
      )}

      {draft.returning && draft.works.length === 0 && <p className="card mt-4 p-5 text-sm">{t("No encontramos imágenes nuevas: lo que hay en tu Instagram y tu web ya está en tus obras.", "We found no new images: what is on your Instagram and website is already in your works.")}</p>}
      {draft.works.length > 0 && (
        <section className="card mt-4 p-5">
          <h2 className="display text-xl">{t("Tus imágenes", "Your images")}</h2>
          <p className="text-sm muted">{t("De tu Instagram y tu web.", "From your Instagram and website.")} {draft.returning ? t("Tocá las que quieras sumar", "Tap the ones you want to add") : t("Elegí cuáles son obras", "Choose which ones are works")} {t("(hasta 12): las importamos con el texto de la publicación y después ajustás la ficha.", "(up to 12): we import them with the post's text and you adjust the details later.")}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-6">
            {draft.works.map((w, i) => (
              <button key={i} type="button" disabled={!worksOn[i] && worksOn.filter(Boolean).length >= MAX_WORKS} onClick={() => setWorksOn(worksOn.map((v, j) => (j === i ? !v : v)))} className={`relative aspect-square overflow-hidden rounded-lg border-2 ${worksOn[i] ? "border-[var(--ink)]" : "border-transparent opacity-50"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.image_url} alt={w.title} title={w.title} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                {/* a sheet read from the caption is shown before it is saved, so a wrong one can be left out or fixed later */}
                {w.technique && <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-1.5 py-0.5 text-left text-[10px] text-white">{[w.technique, w.dimensions].filter(Boolean).join(" · ")}</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="mt-6 flex gap-3">
        <button className="btn btn-primary" onClick={confirmar} disabled={pending || !draft.profile.name}>{pending ? t("Guardando…", "Saving…") : t("Confirmar y entrar", "Confirm and enter")}</button>
        <button className="btn btn-ghost" onClick={() => setDraft(null)}>{t("Volver", "Back")}</button>
      </div>
      {error && <p className="mt-3 text-sm text-[var(--warn)]" role="alert">{error}</p>}
    </div>
  );
}
