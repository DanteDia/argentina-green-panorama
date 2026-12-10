import { describe, expect, it } from "vitest";
import { cvRows, fileNameFor, frozenFields, parseAnswers, parseTemplate, pickWorks, resolveFields } from "../template";
import type { ArteProfile, ArteWork, CvItem } from "../types";

const f = (key: string, label = key) => ({ key, label });
const UTDT = {
  file_name: "PA - {LAST}, {FIRST}",
  max_mb: 10,
  notes: ["Cada imagen debe incluir su información técnica correspondiente."],
  sections: [
    {
      kind: "fields", title: "Carátula", new_page: true,
      fields: ["legal_name", "chosen_name", "age", "id_type", "id_number", "birth_date", "birth_country", "birth_province", "birth_city", "address", "city", "province", "postal_code", "phone", "mobile", "email"].map((k) => f(k)),
    },
    {
      kind: "cv", title: "1.ª página", new_page: true,
      groups: [
        { key: "degree", label: "Estudios de grado", columns: ["Universidad", "Título", "Período"] },
        { key: "postgrad", label: "Estudios de posgrado", columns: ["Universidad", "Título", "Período"] },
        { key: "course", label: "Cursos / Talleres / Clínicas / Residencias", columns: ["Nombre", "Período"] },
        { key: "award", label: "Distinciones / Becas / Premios", columns: ["Nombre", "Fecha"] },
        { key: "solo", label: "Exposiciones individuales", columns: ["Nombre", "Espacio", "Fecha"] },
        { key: "group", label: "Principales exposiciones colectivas", columns: ["Nombre", "Espacio", "Fecha"] },
        { key: "project", label: "Trabajos, investigaciones, proyectos en colaboración", columns: [] },
      ],
    },
    { kind: "text", title: "2.ª página", new_page: true, prompts: ["Una breve descripción de tu práctica", "Áreas de interés / obsesiones presentes", "Proyecciones y deseos"] },
    { kind: "works", title: "3.ª página en adelante", new_page: true, max_images: 10, since_years: 3, sheet: true },
    { kind: "links", title: "Material optativo", new_page: false, items: [{ label: "Video para el jurado", max_minutes: 1, optional: true }] },
  ],
};

const profile = { name: "Dante Arola", instagram: "dantearola", website: null, email_public: null, nationality: "AR", birth_place: null, base_city: "Buenos Aires" } as unknown as ArteProfile;

describe("parseTemplate", () => {
  it("[caso:utdt-2027] keeps a valid template as read", () => {
    const t = parseTemplate(UTDT);
    expect(t?.sections.map((s) => s.kind)).toEqual(["fields", "cv", "text", "works", "links"]);
    expect(t?.file_name).toBe("PA - {LAST}, {FIRST}");
    expect(t?.max_mb).toBe(10);
  });
  it("drops unknown sections, fields and groups but keeps custom fields", () => {
    const t = parseTemplate({ notes: [], sections: [
      { kind: "dance", title: "x", new_page: false },
      { kind: "fields", title: "Datos", new_page: true, fields: [f("legal_name"), f("shoe_size"), f("custom:CUIT (si aplica)", "CUIT"), f("custom:!!", "x")] },
      { kind: "cv", title: "CV", new_page: true, groups: [{ key: "hobbies", label: "x", columns: [] }, { key: "solo", label: "Individuales", columns: [] }] },
    ] });
    expect(t?.sections).toHaveLength(2);
    expect(t?.sections[0]).toMatchObject({ kind: "fields", fields: [{ key: "legal_name" }, { key: "custom:cuit_si_aplica", label: "CUIT" }] });
    expect(t?.sections[1]).toMatchObject({ kind: "cv", groups: [{ key: "solo" }] });
  });
  it("is null when nothing usable is left", () => {
    expect(parseTemplate({})).toBeNull();
    expect(parseTemplate("x")).toBeNull();
    expect(parseTemplate({ sections: [{ kind: "dance" }] })).toBeNull();
  });
});

describe("resolveFields", () => {
  const src = { profile, priv: { id_number: "30111222", birth_date: "1991-12-09" }, authEmail: "a@b.c", closesAt: "2026-12-08" };
  const by = (fields: ReturnType<typeof resolveFields>) => Object.fromEntries(fields.map((x) => [x.key, x]));
  it("reads private, profile and derived values", () => {
    const r = by(resolveFields(["age", "id_number", "email", "instagram", "birth_date", "nationality", "city"].map((k) => f(k)), src));
    expect(r.age).toMatchObject({ value: "34", source: "derived" });
    expect(r.id_number).toMatchObject({ value: "30111222", source: "private" });
    expect(r.email).toMatchObject({ value: "a@b.c", source: "profile" });
    expect(r.instagram).toMatchObject({ value: "@dantearola", source: "profile" });
    expect(r.birth_date).toMatchObject({ value: "09/12/1991", source: "saved" });
    expect(r.nationality).toMatchObject({ value: "Argentina", source: "profile" });
    expect(r.city).toMatchObject({ value: "Buenos Aires", source: "profile" });
  });
  it("leaves age missing without a usable birth date", () => {
    expect(resolveFields([f("age")], { ...src, priv: {} })[0]).toMatchObject({ value: "", source: "missing" });
    expect(resolveFields([f("age")], { ...src, priv: { birth_date: "09/12/1991" } })[0]).toMatchObject({ source: "missing" });
    expect(resolveFields([f("age")], { ...src, priv: { birth_date: "2030-01-01" } })[0]).toMatchObject({ source: "missing" });
  });
  it("[caso:utdt-2027] never guesses the chosen name from the artistic name", () => {
    expect(resolveFields([f("chosen_name")], { ...src, priv: { legal_name: "Arola, Dante" } })[0]).toMatchObject({ source: "missing" });
  });
  it("[caso:utdt-2027] fills the obvious identity fields from the public profile, and private data still wins", () => {
    const keys = ["legal_name", "id_type", "birth_country", "birth_province", "province"];
    const r = by(resolveFields(keys.map((k) => f(k)), { ...src, priv: {}, profile: { ...profile, name: "Dante Arola", nationality: "AR", birth_place: "Buenos Aires, Argentina", base_city: "Buenos Aires" } }));
    expect(r.legal_name).toMatchObject({ value: "Dante Arola", source: "guess" });
    expect(r.id_type).toMatchObject({ value: "DNI", source: "guess" });
    expect(r.birth_country).toMatchObject({ value: "Argentina", source: "guess" });
    // a city alone names no province: Buenos Aires is CABA or the province
    expect(r.birth_province).toMatchObject({ source: "missing" });
    expect(r.province).toMatchObject({ source: "missing" });
    expect(resolveFields([f("legal_name")], { ...src, priv: { legal_name: "Arola, Dante Ezequiel" } })[0]).toMatchObject({ value: "Arola, Dante Ezequiel", source: "saved" });
  });
  it("[caso:utdt-2027] reads the province from a three-part birth place, and guesses no ID type abroad", () => {
    const r = by(resolveFields(["birth_province", "id_type"].map((k) => f(k)), { ...src, priv: {}, profile: { ...profile, nationality: "UY", birth_place: "Rosario, Santa Fe, Argentina" } }));
    expect(r.birth_province).toMatchObject({ value: "Santa Fe" });
    expect(r.id_type).toMatchObject({ source: "missing" });
  });
  it("[caso:glogauair-online] a custom answer belongs to its application; another call's answer only comes back to confirm", () => {
    // «Do you have scheduling conflicts? no» or «Referral» answered for one call must never fill the next one silently
    const k = "custom:scheduling_conflicts";
    expect(resolveFields([f(k)], { ...src, priv: { [k]: "no" }, app: { [k]: "no" } })[0]).toMatchObject({ value: "no", source: "saved" });
    expect(resolveFields([f(k)], { ...src, priv: { [k]: "no" }, app: {} })[0]).toMatchObject({ value: "no", source: "previous" });
    expect(resolveFields([f(k)], { ...src, priv: {} })[0]).toMatchObject({ source: "missing" });
  });
  it("[caso:glogauair-online] an application from before per-application answers keeps its call's answers, once", () => {
    const tpl = parseTemplate({ sections: [{ kind: "fields", title: "Data", fields: [{ key: "custom:referral", label: "Referral" }, { key: "custom:period", label: "Period" }, { key: "address", label: "Address" }] }] })!;
    const priv = { "custom:referral": "industriesverified.com", address: "Calle 1" };
    expect(frozenFields(tpl, {}, priv)).toEqual({ "custom:referral": "industriesverified.com" });
    expect(frozenFields(tpl, { fields: {} }, priv), "an application that has its own answers is never touched").toBeNull();
    expect(frozenFields(tpl, {}, {})).toBeNull();
  });
  it("[caso:glogauair-online] a practice question is answered from the profile's disciplines, to confirm", () => {
    const k = "custom:fields_of_artistic_practice";
    const r = resolveFields([f(k, "Fields of artistic practice (Painting / Sculpture / Installation / Video / Other)")],
      { ...src, priv: {}, profile: { ...profile, mediums: ["Instalación"] }, techniques: ["Cerámica"] })[0];
    expect(r).toMatchObject({ value: "Sculpture, Installation", source: "guess" });
  });
  it("[caso:glogauair-online] only the address and the ID number are private; the rest of an artist's data is just saved", () => {
    const r = by(resolveFields(["address", "id_number", "postal_code", "phone", "birth_date", "city"].map((k) => f(k)),
      { ...src, priv: { address: "Calle 1", id_number: "1", postal_code: "1428", phone: "+54", birth_date: "1997-01-08", city: "CABA" } }));
    expect(r.address.source).toBe("private");
    expect(r.id_number.source).toBe("private");
    for (const k of ["postal_code", "phone", "birth_date", "city"]) expect(r[k].source).toBe("saved");
  });
  it("[caso:glogauair-online] the artist name, and the country of residence, come from the profile", () => {
    const r = by(resolveFields(["artist_name", "country", "chosen_name"].map((k) => f(k)), { ...src, priv: {}, profile: { ...profile, name: "Dante Arola", residence: "AR" } }));
    expect(r.artist_name).toMatchObject({ value: "Dante Arola", source: "profile" });
    expect(r.country).toMatchObject({ value: "Argentina", source: "profile" });
    expect(r.chosen_name.source).toBe("missing");   // still never the artistic name
  });
});

describe("fileNameFor", () => {
  const p = "PA - {LAST}, {FIRST}";
  it("fills surname and name, uppercase", () => {
    expect(fileNameFor(p, "Arola, Dante", "x")).toBe("PA - AROLA, DANTE.pdf");
    expect(fileNameFor(p, "Dante Arola", "x")).toBe("PA - AROLA, DANTE.pdf");
    expect(fileNameFor(p, "García Vázquez, Julieta María", "x")).toBe("PA - GARCÍA VÁZQUEZ, JULIETA MARÍA.pdf");
  });
  it("falls back to the profile name, and to the name alone without a pattern", () => {
    expect(fileNameFor(p, undefined, "Dante Arola")).toBe("PA - AROLA, DANTE.pdf");
    expect(fileNameFor(undefined, "Arola, Dante", "Dante Arola")).toBe("Dante Arola.pdf");
    expect(fileNameFor(p, "Dante", "x")).toBe("PA - DANTE.pdf");
  });
});

describe("cvRows", () => {
  const item = (id: string, kind: string, year: string | null, confirmed = true) => ({ id, kind, year, confirmed, title: id }) as unknown as CvItem;
  const cv = [item("p1", "prize", "2021"), item("g1", "grant", "2024"), item("s1", "solo", "2025"), item("p0", "prize", null, false)];
  it("answers a group with every kind it covers, newest first, confirmed ones ticked", () => {
    expect(cvRows(cv, "award").map((r) => [r.item.id, r.checked])).toEqual([["g1", true], ["p1", true], ["p0", false]]);
  });
  it("puts residencies with courses when the call has no residency group of its own", () => {
    const withRes = [...cv, item("c1", "course", "2022"), item("r1", "residency", "2023")];
    expect(cvRows(withRes, "course", undefined, ["course", "solo"]).map((r) => r.item.id)).toEqual(["r1", "c1"]);
    expect(cvRows(withRes, "course", undefined, ["course", "residency"]).map((r) => r.item.id)).toEqual(["c1"]);
  });
  it("ticks only the chosen ones once the artist chose", () => {
    expect(cvRows(cv, "award", ["p1"]).map((r) => [r.item.id, r.checked])).toEqual([["g1", false], ["p1", true], ["p0", false]]);
  });
});

describe("pickWorks", () => {
  const w = (id: string, year: string | null, images = ["a.jpg"], sort = 0) => ({ id, year, images, sort, title: id }) as unknown as ArteWork;
  const works = [w("w2026", "2026"), w("w2023", "2023"), w("w2019", "2019"), w("noimg", "2025", []), w("w2024", "2024"), w("w2025", "c. 2025")];
  it("keeps the works inside the window, newest first, up to the limit", () => {
    const r = pickWorks(works, { max_images: 3, since_years: 3 }, "2026-12-08");
    expect(r.works.map((x) => x.id)).toEqual(["w2026", "w2025", "w2024"]);
    expect(r.outsideWindow).toBe(false);
  });
  it("follows the artist's choice and order", () => {
    expect(pickWorks(works, { max_images: 10, since_years: 3 }, "2026-12-08", ["w2019", "w2026", "gone"]).works.map((x) => x.id)).toEqual(["w2019", "w2026"]);
  });
  it("keeps an empty choice empty", () => {
    expect(pickWorks(works, { max_images: 10, since_years: 3 }, "2026-12-08", []).works).toEqual([]);
  });
  it("falls back to the most recent works when none is inside the window", () => {
    const r = pickWorks([w("old", "2010"), w("older", "2005"), w("undated", null)], { max_images: 10, since_years: 3 }, "2026-12-08");
    expect(r.works.map((x) => x.id)).toEqual(["old", "older", "undated"]);
    expect(r.outsideWindow).toBe(true);
  });
});

describe("parseAnswers", () => {
  it("keeps what has the right shape and drops the rest", () => {
    expect(parseAnswers({ texts: { 2: "hola", 3: 5 }, cv: { solo: ["a", 1], hobbies: ["x"] }, works: ["w1", null], links: { Video: "https://v" } }))
      .toEqual({ texts: { 2: "hola" }, cv: { solo: ["a"] }, works: ["w1"], links: { Video: "https://v" } });
    expect(parseAnswers(null)).toEqual({ texts: undefined, cv: undefined, works: undefined, links: undefined });
  });
});
