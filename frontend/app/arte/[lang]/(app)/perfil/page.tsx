import Link from "next/link";
import { countryCode, countryOptions } from "@/lib/arte/countries";
import { requireUser } from "@/lib/arte/supabase-server";
import { loadStudio } from "@/lib/arte/data";
import { completeness } from "@/lib/arte/completeness";
import { Meter, ProfileTabs } from "@/components/arte/ProfileTabs";
import { TextEditor } from "@/components/arte/TextEditor";
import { TagFields } from "@/components/arte/TagFields";
import { saveProfile } from "./actions";
import { asLang, tr, type Lang } from "@/lib/arte/i18n";

// the AI drafts started from this page are server actions that wait up to 45 s for the model (lib/arte/llm.ts)
export const maxDuration = 60;

/** Country as a name; the value saved is the ISO code that calls use for eligibility. */
function Pais({ label, name, def, lang }: { label: string; name: string; def?: string | null; lang: Lang }) {
  return (
    <label className="block text-sm">
      <span className="text-[var(--ink-2)]">{label}</span>
      <select className="input mt-1" name={name} defaultValue={countryCode(def) || "AR"}>
        {countryOptions(def, lang).map(([code, country]) => <option key={code} value={code}>{country}</option>)}
      </select>
    </label>
  );
}

function Campo({ label, name, def, placeholder, type = "text" }: { label: string; name: string; def?: string | number | null; placeholder?: string; type?: string }) {
  return (
    <label className="block text-sm">
      <span className="text-[var(--ink-2)]">{label}</span>
      <input className="input mt-1" name={name} type={type} defaultValue={def ?? ""} placeholder={placeholder} />
    </label>
  );
}

export default async function Perfil({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = tr(lang);
  const { user, supabase } = await requireUser();
  const s = await loadStudio(supabase, user.id);
  const p = s.profile;
  const c = completeness(p ?? ({ name: "", mediums: [], themes: [] } as never), s.works, s.cv, s.texts);
  return (
    <div className="max-w-4xl">
      <p className="eyebrow">{t("Perfil", "Profile")}</p>
      <h1 className="display mt-2 text-4xl">{t("Tu estudio", "Your studio")}</h1>
      <p className="mt-2 muted">{t("Lo cargás una vez. Lo usamos en cada postulación.", "You fill it in once. We use it in every application.")}</p>
      <ProfileTabs />
      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_280px]">
        <form id="datos" action={saveProfile} className="card scroll-mt-6 space-y-4 p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Campo label={t("Nombre artístico", "Artist name")} name="name" def={p?.name} />
            <Campo label={t("Año de nacimiento", "Year of birth")} name="birth_year" type="number" def={p?.birth_year} />
            <Campo label={t("Lugar de nacimiento", "Place of birth")} name="birth_place" def={p?.birth_place} />
            <Campo label={t("Ciudad donde vivís", "City where you live")} name="base_city" def={p?.base_city} placeholder="Buenos Aires" />
            <Campo label={t("Web", "Website")} name="website" def={p?.website} placeholder="https://" />
            <Campo label="Instagram" name="instagram" def={p?.instagram} placeholder={t("@usuario", "@username")} />
            <TagFields mediums={p?.mediums.join(", ") ?? ""} themes={p?.themes.join(", ") ?? ""} />
            <label className="block text-sm"><span className="text-[var(--ink-2)]">{t("Momento de carrera", "Career stage")}</span>
              <select name="career_stage" className="input mt-1" defaultValue={p?.career_stage || "emerging"}>
                <option value="emerging">{t("Emergente", "Emerging")}</option><option value="mid">{t("Media carrera", "Mid-career")}</option><option value="established">{t("Consolidada", "Established")}</option>
              </select>
            </label>
            <Campo label={t("Postulaciones por mes que querés hacer", "Applications you want to make per month")} name="monthly_budget" type="number" def={p?.monthly_budget ?? 2} />
            <Pais label={t("Nacionalidad", "Nationality")} name="nationality" def={p?.nationality} lang={lang} />
            <Pais label={t("País donde vivís", "Country where you live")} name="residence" def={p?.residence} lang={lang} />
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="portfolio_public" defaultChecked={p?.portfolio_public} /> {t("Publicar mi portfolio en un link público", "Publish my portfolio on a public link")}</label>
          <button className="btn btn-primary">{t("Guardar datos", "Save details")}</button>
        </form>
        <div className="space-y-4">
          <Meter score={c.score} todo={c.todo} />
          {p?.slug && p.portfolio_public && <a className="btn btn-ghost w-full justify-center" href={`/arte/a/${p.slug}`} target="_blank">{t("Ver mi portfolio público ↗", "See my public portfolio ↗")}</a>}
          <Link href="/arte/perfil/conectar" className="card block p-4 hover:shadow-sm">
            <p className="eyebrow">{t("Nuevo", "New")}</p>
            <p className="mt-1 font-medium">{t("Conectá tu asistente", "Connect your assistant")}</p>
            <p className="mt-1 text-sm muted">{t("Cargá tu portfolio desde Claude o ChatGPT.", "Load your portfolio from Claude or ChatGPT.")}</p>
          </Link>
        </div>
      </div>
      <div id="textos" className="mt-6 grid scroll-mt-6 gap-4">
        <TextEditor kind="statement" initial={s.texts.statement || {}} />
        <div className="grid gap-4 md:grid-cols-2">
          <TextEditor kind="bio_short" initial={s.texts.bio_short || {}} />
          <TextEditor kind="bio_long" initial={s.texts.bio_long || {}} />
        </div>
      </div>
    </div>
  );
}
