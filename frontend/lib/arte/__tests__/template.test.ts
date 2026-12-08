import { describe, expect, it } from "vitest";
import { fileNameFor, parseTemplate, resolveFields } from "../template";
import type { ArteProfile } from "../types";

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
  it("keeps a valid template as read", () => {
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
    expect(r.birth_date).toMatchObject({ value: "09/12/1991", source: "private" });
    expect(r.nationality).toMatchObject({ value: "Argentina", source: "profile" });
    expect(r.city).toMatchObject({ value: "Buenos Aires", source: "profile" });
  });
  it("leaves age missing without a usable birth date", () => {
    expect(resolveFields([f("age")], { ...src, priv: {} })[0]).toMatchObject({ value: "", source: "missing" });
    expect(resolveFields([f("age")], { ...src, priv: { birth_date: "09/12/1991" } })[0]).toMatchObject({ source: "missing" });
    expect(resolveFields([f("age")], { ...src, priv: { birth_date: "2030-01-01" } })[0]).toMatchObject({ source: "missing" });
  });
  it("never guesses the chosen name from the artistic name", () => {
    expect(resolveFields([f("chosen_name")], { ...src, priv: { legal_name: "Arola, Dante" } })[0]).toMatchObject({ source: "missing" });
  });
  it("reads custom fields from the private store", () => {
    expect(resolveFields([f("custom:cuit", "CUIT")], { ...src, priv: { "custom:cuit": "20-1" } })[0]).toMatchObject({ value: "20-1", source: "private" });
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
