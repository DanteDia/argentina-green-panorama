// A call's rules in words, and how the pages say that a rule is unknown: never a guess, never "it has no conditions".
import { DISCIPLINES } from "./disciplines";
import { minAge, restricted } from "./eligibility";
import { tr, type Lang } from "./i18n";
import type { CareerStage, Program } from "./types";

type Rules = Pick<Program, "eligibility" | "evidence" | "for_argentines">;
export type Condition = { key: "nationality" | "residence" | "age" | "disciplines" | "career_stage"; text: string; quote?: string };

/** The pipeline read the call's own page (escena-arte, bases.py): what is missing was looked for there. */
export const pageRead = (p: Pick<Program, "evidence">) => !!p.evidence?.bases_leidas;

export function unknownText(p: Pick<Program, "evidence">, lang: Lang): string {
  const t = tr(lang);
  return `${pageRead(p) ? t("No lo encontramos en su página", "We did not find it on its page") : t("Todavía no leímos sus bases", "We have not read its guidelines yet")}${t(": confirmalo en las bases oficiales.", ": check the official guidelines.")}`;
}

/** How long it takes to prepare. A minimum while nobody read the whole rules: there may be more to send. */
export function effortText(days: number | null, p: Pick<Program, "evidence">, lang: Lang): string {
  const t = tr(lang);
  if (days === null) return pageRead(p) ? t("no lo dice", "not stated") : t("sin leer todavía", "not read yet");
  return pageRead(p) ? t(`~${days} días`, `~${days} days`) : t(`al menos ~${days} días`, `at least ~${days} days`);
}

const STAGES: Record<CareerStage, [string, string]> = { emerging: ["emergente", "emerging"], mid: ["media carrera", "mid-career"], established: ["consolidada", "established"] };
const MANY = 4;

/** Who can apply, one line per condition the call states, with the sentence that says it. */
export function whoCanApply(p: Rules, lang: Lang): Condition[] {
  const t = tr(lang), e = p.eligibility || {}, out: Condition[] = [];
  const add = (key: Condition["key"], text: string, quote: string | undefined = p.evidence?.[key]) => out.push({ key, text, quote });
  const names = new Intl.DisplayNames([lang], { type: "region", fallback: "code" });
  const country = (c: string) => (c === "LATAM" ? t("América Latina y el Caribe", "Latin America and the Caribbean") : /^[A-Z]{2}$/.test(c) ? names.of(c) ?? c : c);
  // Argentina first: it is what most readers look for in a list of forty
  const countries = (cs: string[]) => {
    const list = [...cs].sort((a, b) => Number(b === "AR") - Number(a === "AR")).map(country);
    if (list.length <= MANY) return list.join(", ");
    const shown = cs.includes("AR") ? 1 : 3, rest = list.length - shown;
    return `${list.slice(0, shown).join(", ")} ${t(`y ${rest} países más`, `and ${rest} more countries`)}`;
  };
  const quotes = (...keys: string[]) => [...new Set(keys.map((k) => p.evidence?.[k]).filter(Boolean))].join(" · ") || undefined;
  const from = e.nationality?.length && !e.nationality.includes("ANY") ? e.nationality : null;
  if (from && e.residence?.length) {   // either one is enough (checkEligibility)
    add("nationality", `${t("Nacionalidad", "Nationality")}: ${countries(from)}, ${t("o residencia en", "or living in")}: ${countries(e.residence)}`, quotes("nationality", "residence"));
  } else if (e.nationality?.length) add("nationality", e.nationality.includes("ANY") ? t("Cualquier nacionalidad", "Any nationality") : `${t("Nacionalidad", "Nationality")}: ${countries(e.nationality)}`);
  if (restricted(p) && !from) add("nationality", t("Restringida a artistas de otra nacionalidad", "Restricted to artists of another nationality"));
  if (e.residence?.length && !from) add("residence", `${t("Residencia en", "Living in")}: ${countries(e.residence)}`);
  const least = minAge(p);
  if (least || e.age_max) add("age", least && e.age_max ? t(`De ${least} a ${e.age_max} años`, `${least} to ${e.age_max} years old`)
    : least ? t(`Desde ${least} años`, `From ${least} years old`) : t(`Hasta ${e.age_max} años`, `Up to ${e.age_max} years old`), quotes(...(least ? ["age_min"] : []), ...(e.age_max ? ["age_max"] : [])));
  const kinds = (e.disciplines ?? []).flatMap((d) => (Object.hasOwn(DISCIPLINES, d) ? [DISCIPLINES[d][lang === "en" ? 1 : 0]] : []));
  if (kinds.length) add("disciplines", `${t("Disciplinas", "Disciplines")}: ${kinds.join(", ")}${e.disciplines!.includes("otra") ? t(" y otras", " and others") : ""}`);
  else if (e.disciplines?.includes("otra")) add("disciplines", t("Otras disciplinas", "Other disciplines"));
  if (e.career_stage?.length) add("career_stage", `${t("Momento de carrera", "Career stage")}: ${e.career_stage.map((s) => STAGES[s]?.[lang === "en" ? 1 : 0] ?? s).join(", ")}`);
  return out;
}
