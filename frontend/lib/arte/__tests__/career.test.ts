import { describe, expect, it } from "vitest";
import { careerLines, entryRole, mergeTies, practice } from "@/lib/arte/career";

// shapes as the readings store them; names are invented
const node = (lectura: object | null, over = {}) => ({ categoria: "artista", link: "https://ejemplo.invalid", contact_info: { instagram: "artista.ejemplo" }, extra: lectura && { lectura }, ...over });
const entry = (tipo: string, nombre: string, lugar: string | null = null, fecha: string | null = "2025-06", post: string | null = "DAbc123_-x") => ({ tipo, nombre, lugar, fecha, post });
const career = (es: object[], over = {}, lang: "es" | "en" = "es") => careerLines(node({ trayectoria: es }, over), lang);
const texts = (es: object[], over = {}) => career(es, over).map((l) => l.text);

describe("practice", () => {
  it("is empty without a reading, with empty lists, and on a place's page", () => {
    const none = { disciplines: [], themes: [] };
    expect(practice(node(null), "es")).toEqual(none);
    expect(practice(node({ disciplinas: [], temas: [] }), "es")).toEqual(none);
    expect(practice(node({ disciplinas: ["pintura"], temas: ["la luz"] }, { categoria: "galeria" }), "es")).toEqual(none);
    expect(practice(node({ disciplinas: ["pintura"] }, { categoria: "coleccionista" }), "es")).toEqual(none);
  });
  it("names the first three disciplines in words, in both languages, without 'otra'", () => {
    const n = node({ disciplinas: ["otra", "arte_textil", "instalacion", "diseno", "video"] });
    expect(practice(n, "es").disciplines).toEqual(["arte textil", "instalación", "diseño"]);
    expect(practice(n, "en").disciplines).toEqual(["textile art", "installation", "design"]);
  });
  it("hides a family's loss and where the person is from, though each word alone is fine", () => {
    expect(practice(node({ temas: ["pérdida familiar", "muerte familiar", "ausencia en la familia", "artista tucumano", "memoria familiar", "naturaleza muerta", "paisaje patagónico"] }), "es").themes)
      .toEqual(["memoria familiar", "naturaleza muerta", "paisaje patagónico"]);
  });
  it("shows up to six short themes", () => {
    const temas = ["montañas", "memoria de los objetos de la casa familiar", "Montañas.", "la luz", "perros", "ruinas", "el río", "autorretrato", "escritura"];
    expect(practice(node({ temas }), "es").themes).toEqual(["montañas", "la luz", "perros", "ruinas", "el río", "autorretrato"]);
  });
  it("shows a theme only when every word is in the reviewed list, so a personal trait nobody foresaw stays hidden", () => {
    const personal = ["identidad trans", "deseo queer", "salud mental", "fe", "peronismo", "migración y memoria", "epilepsia", "sordera y sonido", "vida sin alcohol", "herencia siria", "comunidad latina", "sufismo", "homenaje al padre", "duelo familiar", "palabra inventada"];
    const fine = ["transformación de la materia", "memoria familiar", "cuerpo y paisaje", "la ciudad", "geometría"];
    expect(practice(node({ temas: personal }), "es").themes).toEqual([]);
    expect(practice(node({ temas: fine }), "es").themes).toEqual(fine);
  });
});

describe("careerLines", () => {
  it("lists the checked kinds newest first with their year, label and source, undated last", () => {
    const es = [entry("premio", "Premio Ejemplo", null, null), entry("residencia", "Residencia Monte", "Salta", "2019-2021", "web"), entry("muestra_individual", "Lluvia", "Museo Sur", "2026"),
      entry("feria", "Feria Norte", "Rosario", "2026-03", "perfil"), entry("publicacion", "Una nota"), entry("otro", "Un taller"), entry("formacion", "Una carrera")];
    expect(career(es)).toEqual([
      { type: "feria", label: "Feria", year: "2026", text: "Feria Norte · Rosario", href: "https://instagram.com/artista.ejemplo", name: "feria norte" },
      { type: "muestra_individual", label: "Muestra individual", year: "2026", text: "Lluvia · Museo Sur", href: "https://instagram.com/p/DAbc123_-x", name: "lluvia" },
      { type: "residencia", label: "Residencia", year: "2019–2021", text: "Residencia Monte · Salta", href: "https://ejemplo.invalid", name: "residencia monte" },
      { type: "premio", label: "Premio", year: "", text: "Premio Ejemplo", href: "https://instagram.com/p/DAbc123_-x", name: "premio ejemplo" },
    ]);
    expect(career(es, {}, "en").map((l) => l.label)).toEqual(["Fair", "Solo show", "Residency", "Prize"]);
  });
  it("is empty without a reading, with an empty or broken one, and on a place's page", () => {
    expect(careerLines(node(null), "es")).toEqual([]);
    expect(career([])).toEqual([]);
    expect(careerLines(node({ trayectoria: [null, { tipo: "premio" }, { tipo: "toString", nombre: "x", post: "web" }] }), "es")).toEqual([]);
    expect(career([entry("premio", "Premio Ejemplo")], { categoria: "galeria" })).toEqual([]);
  });
  it("leaves out a line with no public source", () => {
    expect(texts([entry("premio", "Uno", null, "2025", null)])).toEqual([]);
    expect(texts([entry("premio", "Uno", null, "2025", "web")], { link: "https://wa.me/123" })).toEqual([]);
    expect(texts([entry("premio", "Uno", null, "2025", "perfil")], { contact_info: null })).toEqual([]);
  });
  it("never calls a show someone curated their own", () => {
    const es = [entry("muestra_individual", "Lluvia, de Otra Persona (curaduría)", null, "2026"), entry("muestra_colectiva", "Coro (curadora)", null, "2025"), entry("muestra_colectiva", "Río", null, "2024")];
    expect(career(es).map((l) => [l.label, l.text])).toEqual([["Muestra", "Coro (curadora)"], ["Muestra colectiva", "Río"]]);
    expect(career(es, { categoria: "curador" }).map((l) => l.label)).toEqual(["Muestra", "Muestra", "Muestra"]);
  });
  it("keeps a solo show someone else curated, and one whose title only sounds like it", () => {
    const own = { nombre: "Ana Ruiz" };
    expect(career([entry("muestra_individual", "Lluvia (curaduría de Juan Sosa)"), entry("muestra_individual", "Curada de espanto"), entry("muestra_colectiva", "Río, curada por Juan Sosa")], own).map((l) => l.label))
      .toEqual(["Muestra individual", "Muestra individual", "Muestra colectiva"]);
    expect(texts([entry("muestra_individual", "Lluvia, curaduría de Ana Ruiz"), entry("muestra_individual", "Curaduría de «Lluvia»"), entry("muestra_individual", "Coro, curada por ella")], own)).toEqual([]);
  });
  it("never shows another role as their own prize, residency, fair, collection or show", () => {
    expect(texts([entry("premio", "Jurado del Premio Ejemplo"), entry("residencia", "Monte (cofundadora y coordinadora)"), entry("residencia", "Río (docente)"), entry("coleccion", "Curador de la colección Ejemplo"), entry("feria", "Feria Sur (cobertura para una revista)"),
      entry("muestra_individual", "Eco, de Otra Persona (producción)"), entry("muestra_colectiva", "Coro (montaje de la muestra en equipo)"), entry("premio", "Premio Sur (participación)"), entry("premio", "Premio Norte (preselección)")])).toEqual([]);
    expect(texts([entry("premio", "Mención del jurado, Salón Sur"), entry("premio", "Finalista, Premio Norte"), entry("residencia", "Base, organizada por la Dirección Nacional"), entry("residencia", "Residencia curatorial del museo")])).toHaveLength(4);
  });
  it("names no private collector and no undated announcement, and keeps an @ that is not a handle", () => {
    expect(texts([entry("coleccion", "Colección particular de Otra Persona"), entry("muestra_individual", "Muestra próxima en Museo Sur", null, null), entry("premio", "Collide@CERN")])).toEqual(["Collide@CERN"]);
  });
  it("says the venue once, names an untitled show by its venue, and shows no handle", () => {
    expect(texts([entry("muestra_colectiva", "Coro en Galería Sur", "Galería Sur", "2026"), entry("muestra_individual", "Muestra individual", "Museo Norte", "2025"), entry("muestra_individual", "Muestra individual", null, "2024"),
      entry("muestra_colectiva", "Eco", "Casa Ejemplo (@casaejemplo)", "2023"), entry("coleccion", "Obra adquirida por @alguien", null, "2022")]))
      .toEqual(["Coro en Galería Sur", "Museo Norte", "Eco · Casa Ejemplo"]);
  });
  it("joins two readings of one fact, not two editions, two volumes or two venues", () => {
    expect(texts([entry("feria", "arteBA", null, "2026"), entry("feria", "arteBA 2026", "La Rural", "2026-10")])).toEqual(["arteBA 2026 · La Rural"]);
    expect(texts([entry("muestra_colectiva", "Talleres Abiertos", "El Patio", "2026-03"), entry("muestra_individual", "Talleres abiertos", "El Patio, Salta", "2026-10")])).toEqual(["Talleres abiertos · El Patio, Salta"]);
    expect(texts([entry("feria", "arteBA", null, "2026"), entry("feria", "arteBA", null, "2025")])).toHaveLength(2);
    expect(texts([entry("muestra_colectiva", "Episodio II"), entry("muestra_colectiva", "Episodio I")])).toHaveLength(2);
    expect(texts([entry("muestra_colectiva", "Polvareda", "Museo Uno"), entry("muestra_colectiva", "Polvareda", "Museo Dos")])).toHaveLength(2);
  });
});

describe("mergeTies", () => {
  const names = [{ id: "m", name: "Museo Norte" }, { id: "r", name: "Residencia Monte" }, { id: "f", name: "Feria Sur" }, { id: "g", name: "Galería Sur" }];
  const item = (type: string, id: string) => ({ type, id, name: names.find((n) => n.id === id)!.name });
  const sections = [{ title: "Expuso en", items: [item("expuso_en", "m"), item("expuso_en", "g")] }, { title: "Residencia en", items: [item("residencia_en", "r")] }, { title: "Trabaja en", items: [item("trabaja_en", "m")] }];
  const lines = career([entry("muestra_colectiva", "Eco", "Museo Norte", "2025"), entry("residencia", "Residencia Monte", null, "2024")]);

  it("links the names with a page and drops the tie the line already tells, and a section left empty", () => {
    const r = mergeTies(lines, sections, names, () => null);
    expect(r.career.map((l) => l.pieces)).toEqual([["Eco · ", { id: "m", name: "Museo Norte" }], [{ id: "r", name: "Residencia Monte" }]]);
    expect(r.sections.map((s) => [s.title, s.items.map((i) => i.id)])).toEqual([["Expuso en", ["g"]], ["Trabaja en", ["m"]]]);
  });
  it("keeps a tie with its own cited text, and drops the line only when that text has its title and year", () => {
    const cited = (text: string) => (type: string, id: string) => (type === "expuso_en" && id === "m" ? text : null);
    expect(mergeTies(lines, sections, names, cited("Eco (2025), con otros")).career).toHaveLength(1);
    for (const other of ["Eco (2018)", "Otra muestra (2025)"]) {
      const r = mergeTies(lines, sections, names, cited(other));
      expect(r.career).toHaveLength(2);
      expect(r.sections[0].items.map((i) => i.id)).toContain("m");
    }
  });
  it("says a fair once, whichever tie it came as", () => {
    const fair = career([entry("feria", "Feria Sur 2026", null, "2026")]);
    for (const type of ["participo_en", "participa_en"]) expect(mergeTies(fair, [{ title: "Participa en", items: [item(type, "f")] }], names, () => null).sections).toEqual([]);
  });
  it("says a residency or a prize once when the tie goes to the open call", () => {
    const told = career([entry("residencia", "Residencia Monte", null, "2024"), entry("premio", "Premio Río 2023 (seleccionada)", null, "2023")]);
    const calls = [{ id: "r", name: "Residencia Monte" }, { id: "p", name: "Premio Río" }];
    const tied = [{ title: "Participó en", items: calls.map((c) => ({ type: "participo_en", ...c })) }];
    const r = mergeTies(told, tied, calls.map((c) => ({ ...c, call: true })), () => null);
    expect(r.career).toHaveLength(2);
    expect(r.sections).toEqual([]);
    expect(mergeTies(told, tied, calls, () => null).sections).toEqual(tied);   // a venue, not a call: they took part in something else there
  });
  it("changes nothing without a career", () => {
    expect(mergeTies([], sections, names, () => null)).toEqual({ career: [], sections });
  });
});

describe("entryRole", () => {
  it("says what happened and when, in the page's language", () => {
    expect(entryRole("Premio (2025) · Mención (2021)", "es")).toBe("Premio (2025) · Mención (2021)");
    expect(entryRole("Premio (2025) · Mención (2021)", "en")).toBe("Award (2025) · Honourable mention (2021)");
    expect(entryRole("Residente", "en")).toBe("Resident");
  });
  it("prints nothing but the pipeline's own words", () => {
    for (const x of [null, "", "Gané! escribime al mail", "Premio (2025) · cualquier cosa", "constructor (2020)"]) expect(entryRole(x, "es")).toBeNull();
  });
});
