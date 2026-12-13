import type { ArteProfile, Program } from "./types";

export const LATAM = new Set(["AR", "BO", "BR", "CL", "CO", "CR", "CU", "DO", "EC", "SV", "GT", "HN", "MX", "NI", "PA", "PY", "PE", "PR", "UY", "VE", "HT", "JM", "TT"]);

const CLOSED_TO_US = /restringid/i;
/** Only for artists of another nationality, as whoever loaded the call wrote it. */
export const restricted = (prog: Pick<Program, "for_argentines">) => CLOSED_TO_US.test(prog.for_argentines ?? "");

const COUNTED = /\b(?:over|more than|m[aá]s de)\s+\d+\s+(?:artists?|residents?|artistas?|residentes)\b/i;
/** The minimum age, unless its sentence counts people: "Over 80 artists will be selected" was read as an age. */
export const minAge = (prog: Pick<Program, "eligibility" | "evidence">): number | null =>
  COUNTED.test(prog.evidence?.age_min ?? "") ? null : prog.eligibility?.age_min ?? null;

/** Hard filter. Missing artist data never excludes: it becomes a 'confirmá …' reason instead. */
export function checkEligibility(p: ArteProfile, prog: Program, now: Date): { ok: boolean; reasons: string[] } {
  const e = prog.eligibility || {};
  const reasons: string[] = [];
  let ok = true;
  const nat = (p.nationality || "AR").toUpperCase();
  const res = (p.residence || "AR").toUpperCase();

  if (restricted(prog)) {
    ok = false; reasons.push("Restringida a artistas de otra nacionalidad");
  }
  const fromThere = e.nationality?.some((n) => n === nat || (n === "LATAM" && LATAM.has(nat))) ?? false;
  if (e.nationality?.length && !e.nationality.includes("ANY")) {
    const pasa = fromThere || (e.residence?.includes(res) ?? false);
    if (!pasa) { ok = false; reasons.push("Pide otra nacionalidad"); }
  }
  if (e.residence?.length && !e.residence.includes(res) && !fromThere) {
    ok = false; reasons.push("Pide residencia en otro país");
  }
  const youngest = minAge(prog);
  if (youngest || e.age_max) {
    if (!p.birth_year) reasons.push("Confirmá tu año de nacimiento: tiene límite de edad");
    else {
      const age = now.getUTCFullYear() - p.birth_year;
      if (youngest && age < youngest) { ok = false; reasons.push(`Pide edad mínima de ${youngest}`); }
      if (e.age_max && age > e.age_max) { ok = false; reasons.push(`Supera la edad máxima (${e.age_max})`); }
    }
  }
  if (e.career_stage?.length && !e.career_stage.includes(p.career_stage)) {
    ok = false; reasons.push("Es para otro momento de carrera");
  }
  return { ok, reasons };
}
