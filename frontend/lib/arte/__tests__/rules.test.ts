import { describe, expect, it } from "vitest";
import { checkEligibility } from "../eligibility";
import { effortText, unknownText, whoCanApply } from "../rules";
import type { Eligibility } from "../types";
import { perfil, programa } from "./fixtures";

const read = { bases_leidas: "2026-12-12" };

describe("what a call does not say", () => {
  it("tells a page that was read and does not say it from one nobody read yet", () => {
    expect(unknownText(programa({ evidence: read }), "es")).toBe("No lo encontramos en su página: confirmalo en las bases oficiales.");
    expect(unknownText(programa(), "es")).toBe("Todavía no leímos sus bases: confirmalo en las bases oficiales.");
    expect(unknownText(programa({ evidence: read }), "en")).toBe("We did not find it on its page: check the official guidelines.");
  });

  it("gives the preparation time as a minimum when the rules were not read, and as unknown when nothing is known", () => {
    expect(effortText(5, programa({ evidence: read }), "es")).toBe("~5 días");
    expect(effortText(5, programa(), "es")).toBe("al menos ~5 días");
    expect(effortText(5, programa(), "en")).toBe("at least ~5 days");
    expect(effortText(null, programa({ evidence: read }), "es")).toBe("no lo dice");
    expect(effortText(null, programa({ evidence: read }), "en")).toBe("not stated");
    expect(effortText(null, programa(), "es")).toBe("sin leer todavía");   // nobody looked: the call may well say it
  });
});

describe("who can apply", () => {
  const lines = (eligibility: Eligibility, evidence = {}, lang: "es" | "en" = "es") => whoCanApply(programa({ eligibility, evidence }), lang);

  it("says each condition in words, with the call's own sentence", () => {
    expect(lines({ nationality: ["LATAM"], age_min: 18, age_max: 35, disciplines: ["grabado", "dibujo"], career_stage: ["emerging"] }, { age_max: "hasta 35 años" })).toEqual([
      { key: "nationality", text: "Nacionalidad: América Latina y el Caribe", quote: undefined },
      { key: "age", text: "De 18 a 35 años", quote: "hasta 35 años" },
      { key: "disciplines", text: "Disciplinas: grabado, dibujo", quote: undefined },
      { key: "career_stage", text: "Momento de carrera: emergente", quote: undefined },
    ]);
  });

  it("names countries in the page's language, shortens a long list, and says when any nationality can apply", () => {
    expect(lines({ nationality: ["ANY"] })[0].text).toBe("Cualquier nacionalidad");
    expect(lines({ residence: ["AR", "BR"] }, {}, "en")[0].text).toBe("Living in: Argentina, Brazil");
    expect(lines({ residence: ["DZ", "EG", "JO", "LB", "MA", "PS", "AR"] })[0].text).toBe("Residencia en: Argentina y 6 países más");
    expect(lines({ age_min: 21 })[0].text).toBe("Desde 21 años");
  });

  it("does not close a list that also takes other disciplines", () => {
    expect(lines({ disciplines: ["ceramica", "otra"] })[0].text).toBe("Disciplinas: cerámica y otras");
    expect(lines({ disciplines: ["ceramica", "otra"] }, {}, "en")[0].text).toBe("Disciplines: ceramics and others");
  });

  it("joins nationality and residence when either is enough, as the eligibility check reads them", () => {
    expect(lines({ nationality: ["ES"], residence: ["ES"] }, { nationality: "artistas españoles", residence: "residentes en España" }))
      .toEqual([{ key: "nationality", text: "Nacionalidad: España, o residencia en: España", quote: "artistas españoles · residentes en España" }]);
    expect(lines({ nationality: ["ES"], residence: ["ES"] }, { nationality: "españoles o residentes", residence: "españoles o residentes" })[0].quote).toBe("españoles o residentes");
    expect(lines({ nationality: ["ANY"], residence: ["AR"] }).map((l) => l.text)).toEqual(["Cualquier nacionalidad", "Residencia en: Argentina"]);
  });

  it("says when a call is for other disciplines, and skips an age nobody would ask for", () => {
    expect(lines({ disciplines: ["otra"] }, { disciplines: "obras de teatro" })).toEqual([{ key: "disciplines", text: "Otras disciplinas", quote: "obras de teatro" }]);
    expect(lines({ age_min: 80 }, { age_min: "Over 80 artists" })).toEqual([]);
    expect(lines({ age_min: 60 }, { age_min: "personas mayores de 60 años" })[0].text).toBe("Desde 60 años");
  });

  it("quotes both sentences when each end of the age range has its own", () => {
    expect(lines({ age_min: 18, age_max: 35 }, { age_min: "mayores de 18", age_max: "hasta 35 años" })[0].quote).toBe("mayores de 18 · hasta 35 años");
  });

  it("never disagrees with the eligibility check shown on the same page", () => {
    const now = new Date("2026-12-12T12:00:00Z"), me = perfil({ nationality: "AR", residence: "AR", birth_year: 1990 });
    const ok = (over: Parameters<typeof programa>[0]) => checkEligibility(me, programa(over), now).ok;
    expect(ok({ eligibility: { nationality: ["LATAM"], residence: ["ES"] } })).toBe(true);   // "Latin America, or living in Spain"
    expect(ok({ eligibility: { age_min: 80 }, evidence: { age_min: "Over 80 artists" } })).toBe(true);
    expect(ok({ eligibility: { age_min: 60 }, evidence: { age_min: "mayores de 60 años" } })).toBe(false);
    const closed = { eligibility: {}, for_argentines: "restringido a otra nacionalidad" };
    expect(ok(closed)).toBe(false);
    expect(whoCanApply(programa(closed), "es").map((l) => l.text)).toEqual(["Restringida a artistas de otra nacionalidad"]);
  });

  it("is empty when the call says nothing about it", () => {
    expect(lines({})).toEqual([]);
    expect(lines({ nationality: [] })).toEqual([]);
  });
});
