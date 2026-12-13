import { describe, expect, it } from "vitest";
import { careerLines } from "../career";
import { cleanCvLines, draftCv, newCvLines } from "../cv-draft";
import { pickEntry, sameAccount } from "../graph-match";
import { mapImport, type GraphEdgeImport, type GraphNodeImport } from "../import-map";

const node = (lectura: object | null, edges: Partial<GraphEdgeImport>[] = [], categoria = "artista"): GraphNodeImport => ({
  id: "n1", nombre: "Ana Prueba", categoria, descripcion: null, link: "https://ana.example", contact_info: { instagram: "ana.prueba" },
  extra: lectura ? { lectura } : {}, edges: edges.map((e) => ({ relationship_type: "expuso_en", target_nombre: "X", target_tipo: "galeria", fecha: null, ...e })),
});
const entry = (tipo: string, nombre: string, fecha: string | null = null, lugar: string | null = null, post = "AbCdE12345") => ({ tipo, nombre, fecha, lugar, post });
const short = (n: GraphNodeImport) => draftCv(n).map((c) => [c.kind, c.title, c.org, c.year]);

describe("draftCv from a reading", () => {
  it("tells solo from group shows, with the year, the place and the post it was read in", () => {
    const cv = draftCv(node({ trayectoria: [entry("muestra_colectiva", "Trama", "2023-05", "Galería Uno"), entry("muestra_individual", "Río arriba", "2024-03", "Museo Dos")] }));
    expect(cv).toEqual([
      { kind: "solo", title: "Río arriba", org: "Museo Dos", year: "2024", until: null, source: "graph", evidence: "https://instagram.com/p/AbCdE12345" },
      { kind: "group", title: "Trama", org: "Galería Uno", year: "2023", until: null, source: "graph", evidence: "https://instagram.com/p/AbCdE12345" },
    ]);
  });

  it("drafts prizes, grants, residencies, fairs, collections and periods", () => {
    expect(short(node({ trayectoria: [entry("premio", "Primer Premio, Salón de Prueba", "2022"), entry("premio", "Beca Creación", "2021"), entry("residencia", "Casa Río", "2020-2021"),
      entry("feria", "arteBA 2023", "2023"), entry("coleccion", "Museo Tres")] }))).toEqual([
      ["group", "arteBA 2023", null, "2023"], ["prize", "Primer Premio, Salón de Prueba", null, "2022"], ["grant", "Beca Creación", null, "2021"],
      ["residency", "Casa Río", null, "2020"], ["collection", "Museo Tres", null, null]]);
    expect(draftCv(node({ trayectoria: [entry("residencia", "Casa Río", "2020-2021")] }))[0].until).toBe("2021");
  });

  it("sorts what they studied into degrees, postgraduate studies and courses; the public page still leaves it out", () => {
    const n = node({ trayectoria: [entry("formacion", "Licenciatura en Artes Visuales", "2010", "UNA"), entry("formacion", "Maestría en Curaduría", "2015"), entry("formacion", "Clínica de obra con Ma. Juana Prueba, BA", "2022"),
      entry("formacion", "Programa de Artistas 2019, Universidad Torcuato Di Tella", "2019"), entry("formacion", "Beca de estudios", "2012")] });
    expect(draftCv(n).map((c) => [c.kind, c.year])).toEqual([["grant", "2012"], ["education", "2010"], ["postgrad", "2015"], ["course", "2022"], ["course", "2019"]]);
    expect(careerLines(n, "es")).toEqual([]);
  });

  it("does not draft a show they curated as one of their own", () => {
    expect(short(node({ trayectoria: [entry("muestra", "Coro (curaduría)", "2022", "Galería Uno")] }))).toEqual([["project", "Coro (curaduría)", "Galería Uno", "2022"]]);
    expect(short(node({ trayectoria: [entry("muestra_colectiva", "Coro", "2022")] }, [], "curador"))).toEqual([["project", "Coro", null, "2022"]]);
  });

  it("names a show without a title by its place", () => {
    expect(short(node({ trayectoria: [entry("muestra_individual", "Muestra individual", "2022", "Galería Uno")] }))).toEqual([["solo", "Galería Uno", "Galería Uno", "2022"]]);
  });

  it("gives nothing for a reading with empty or broken lists, or a place's reading", () => {
    for (const r of [null, {}, { trayectoria: [] }, { trayectoria: null }, { trayectoria: [null, {}, { tipo: "premio" }] }]) expect(draftCv(node(r))).toEqual([]);
    expect(draftCv(node({ trayectoria: [entry("premio", "Premio", "2020")] }, [], "galeria"))).toEqual([]);
  });
});

describe("draftCv from ties", () => {
  it("maps residencies, prizes and teachers", () => {
    expect(short(node(null, [
      { relationship_type: "residencia_en", target_nombre: "Casa Río", target_tipo: "institucion" }, { relationship_type: "premiado_por", target_nombre: "Premio Azul", target_tipo: "premio" },
      { relationship_type: "alumno_de", target_nombre: "Juan Prueba", target_tipo: "artista" }, { relationship_type: "alumno_de", target_nombre: "Universidad del Río", target_tipo: "medio" },
    ]))).toEqual([["prize", "Premio Azul", "Premio Azul", null], ["residency", "Casa Río", "Casa Río", null], ["education", "Universidad del Río", "Universidad del Río", null], ["course", "Formación con Juan Prueba", null, null]]);
  });

  it("does not call a salon or a prize they entered a residency, nor a prize won", () => {
    const t = (target_nombre: string, description: string | null, target_tipo = "convocatoria") => short(node(null, [{ relationship_type: "participo_en", target_nombre, target_tipo, description, fecha: "2025" }]))[0]?.slice(0, 2);
    expect(t("Salón Nacional de Rosario", null)).toEqual(["group", "Salón Nacional de Rosario"]);
    expect(t("Salón Nacional de Artes Visuales", "Seleccionado/a (2025)")).toEqual(["group", "Salón Nacional de Artes Visuales"]);
    expect(t("Premio Klemm", "Seleccionado/a (2025)")).toEqual(["prize", "Premio Klemm (seleccionado/a)"]);
    expect(t("Centro Cultural Prueba", null, "centro_cultural")).toEqual(["group", "Centro Cultural Prueba"]);
    expect(t("Yaddo", "Residente (2025)")).toEqual(["residency", "Yaddo"]);
    expect(t("Fondo Metropolitano", "Seleccionado/a: Fondo Metropolitano 2025 (2025)")).toEqual(["grant", "Fondo Metropolitano"]);
  });

  it("offers what a scraped page suggests only when there is nothing better, and unticked", () => {
    const bio = (relationship_type: string, target_nombre: string, lectura: object | null = null) =>
      draftCv(node(lectura, [{ relationship_type, target_nombre, target_tipo: "institucion", discovery_method: "bio", fecha: "2017" }])).map((l) => [l.kind, l.unsure]);
    expect(bio("premiado_en", "Museo Dos")).toEqual([]);
    expect(bio("participo_en", "Centro Dos")).toEqual([]);
    expect(bio("premiado_en", "Premio Azul")).toEqual([["prize", true]]);
    expect(bio("participo_en", "Bienal del Río")).toEqual([["group", true]]);
    expect(bio("participo_en", "Bienal del Río", { trayectoria: [entry("premio", "Premio Verde", "2020")] })).toEqual([["prize", undefined]]);
  });

  it("never drafts a person as a prize, and keeps the prize won at a salon already listed as a show", () => {
    expect(short(node(null, [{ relationship_type: "premiado_por", target_nombre: "Juana Prueba", target_tipo: "curador" }]))).toEqual([]);
    expect(short(node({ trayectoria: [entry("muestra_colectiva", "Salón Verde", "2023")] }, [{ relationship_type: "premiado_en", target_nombre: "Salón Verde", target_tipo: "convocatoria", fecha: "2023" }])).map((l) => l[0])).toEqual(["group", "prize"]);
  });

  it("says a mention is a mention", () => {
    expect(short(node(null, [{ relationship_type: "premiado_en", target_nombre: "Salón Nacional", target_tipo: "convocatoria", description: "Mención (2022)", fecha: "2022" }]))).toEqual([["prize", "Salón Nacional (mención)", "Salón Nacional", "2022"]]);
  });

  it("leaves out what a tie does not say: mentions, people and media as venues, prizes won at a venue, shows read in a post", () => {
    expect(draftCv(node(null, [
      { relationship_type: "mencionado_con", target_nombre: "Museo Dos", target_tipo: "museo" }, { target_nombre: "Juan Prueba", target_tipo: "artista" }, { target_nombre: "Revista", target_tipo: "medio" },
      { relationship_type: "premiado_en", target_nombre: "Museo Dos", target_tipo: "museo", fecha: "2021" }, { relationship_type: "formado_en", target_nombre: "Galería Uno" },
      { target_nombre: "Galería Uno", discovery_method: "lectura-ig" },
    ]))).toEqual([]);
  });

  it("does not repeat what the career already tells, but keeps another year", () => {
    const career = { trayectoria: [entry("muestra_individual", "Río arriba", "2024", "Galería Uno, Rosario"), entry("premio", "Beca del Fondo Nacional de las Artes", "2019")] };
    expect(short(node(career, [
      { target_nombre: "Galería Uno", fecha: "2024-05" }, { target_nombre: "Galería Uno" }, { target_nombre: "Galería Uno", fecha: "2018" },
      { relationship_type: "premiado_en", target_nombre: "Fondo Nacional de las Artes", target_tipo: "institucion" },
    ]))).toEqual([["solo", "Río arriba", "Galería Uno, Rosario", "2024"], ["group", "Galería Uno", "Galería Uno", "2018"], ["grant", "Beca del Fondo Nacional de las Artes", null, "2019"]]);
  });

  it("takes a tie read in the post of a career line of its kind as the same fact: the organiser, the tutors, the grant's other name", () => {
    const post = "https://instagram.com/p/AbCdE12345", career = { trayectoria: [entry("premio", "Segundo Premio, Salón Verde", "2026"), entry("formacion", "Programa de Artistas Azul", "2024")] };
    expect(short(node(career, [
      { relationship_type: "premiado_por", target_nombre: "Academia del Río", target_tipo: "institucion", source: post }, { relationship_type: "alumno_de", target_nombre: "Juan Prueba", target_tipo: "artista", source: post },
      { relationship_type: "residencia_en", target_nombre: "Casa Río", target_tipo: "institucion", source: post }, { relationship_type: "premiado_en", target_nombre: "Otro premio", target_tipo: "convocatoria", source: post, fecha: "2019" },
    ])).map((l) => l[1])).toEqual(["Segundo Premio, Salón Verde", "Otro premio", "Casa Río", "Programa de Artistas Azul"]);
  });

  it("puts the teachers named in one post in one line", () => {
    const with_ = (target_nombre: string, source: string) => ({ relationship_type: "alumno_de", target_nombre, target_tipo: "artista", source });
    expect(short(node(null, [with_("Ana Uno", "https://instagram.com/p/aaaaa1"), with_("Beto Dos", "https://instagram.com/p/aaaaa1"), with_("Caro Tres", "https://instagram.com/p/bbbbb2")])).map((l) => l[1]))
      .toEqual(["Formación con Ana Uno, Beto Dos", "Formación con Caro Tres"]);
  });

  it("leaves out a venue without a year when the career already has shows", () => {
    expect(short(node({ trayectoria: [entry("muestra_individual", "Río arriba", "2024")] }, [{ target_nombre: "Museo Dos", target_tipo: "museo" }, { target_nombre: "Museo Tres", target_tipo: "museo", fecha: "2020" }])).map((l) => l[1])).toEqual(["Río arriba", "Museo Tres"]);
    expect(short(node(null, [{ target_nombre: "Museo Dos", target_tipo: "museo" }]))).toHaveLength(1);
  });

  it("drafts one line when two ties tell one fact: the prize, not also taking part", () => {
    expect(short(node(null, [{ relationship_type: "participo_en", target_nombre: "Salón Nacional", target_tipo: "convocatoria", fecha: "2025" }, { relationship_type: "premiado_en", target_nombre: "Salón Nacional", target_tipo: "convocatoria", fecha: "2025" }]))).toEqual([["prize", "Salón Nacional", "Salón Nacional", "2025"]]);
  });
});

describe("newCvLines", () => {
  const l = (title: string, year: string | null, kind = "group") => ({ kind, title, year });
  it("keeps another year of the same title and drops what the CV has, with or without its year", () => {
    expect(newCvLines([l("Salón", "2023"), l("trama ", "2020"), l("Trama", null), l("Nueva", "2024"), l("Nueva", "2024")], [l("Salón", "2019"), l("Trama", null)])).toEqual([l("Salón", "2023"), l("Nueva", "2024")]);
  });
});

describe("cleanCvLines", () => {
  it("keeps only what a CV can store: the draft comes back from the browser", () => {
    const ok = { kind: "solo", title: " Río ", org: null, year: "2024", source: "graph" };
    expect(cleanCvLines([ok, { ...ok, kind: "x" }, { ...ok, title: null }, null, { ...ok, title: "a".repeat(300), year: "pronto", org: 3, source: "otro", evidence: "javascript:alert(1)" }])).toEqual([
      { kind: "solo", title: "Río", org: null, year: "2024", until: null, link: null, source: "graph" }, { kind: "solo", title: "a".repeat(200), org: null, year: null, until: null, link: null, source: "import" }]);
    expect(cleanCvLines("x")).toEqual([]);
  });
});

describe("draftCv, a prize and a show of one salon", () => {
  const salon = { trayectoria: [entry("muestra_colectiva", "Salón Azul", "2023", "Museo Dos")] };
  it("keeps the prize when the career tells only the show, whichever tie says it", () => {
    for (const relationship_type of ["premiado_en", "premiado_por"])
      expect(short(node(salon, [{ relationship_type, target_nombre: "Salón Azul", target_tipo: "premio", fecha: "2023" }])).map((l) => l[0])).toEqual(["group", "prize"]);
  });
  it("does not add a prize named after its organiser", () => {
    const n = node({ trayectoria: [entry("muestra_colectiva", "Finalistas Fundación Azul", "2023", "Museo Dos")] }, [{ relationship_type: "premiado_por", target_nombre: "Fundación Azul", target_tipo: "fundacion", fecha: "2023" }]);
    expect(short(n).map((l) => l[0])).toEqual(["group"]);
  });
  it("does not let a scraped tie hide a reliable one", () => {
    const tie = { relationship_type: "premiado_en", target_nombre: "Premio Azul", target_tipo: "premio", fecha: "2020" };
    const cv = draftCv(node(null, [{ ...tie, discovery_method: "bio" }, { ...tie, relationship_type: "premiado_por", discovery_method: "perfil-investigado" }]));
    expect(cv.map((l) => [l.title, l.unsure])).toEqual([["Premio Azul", undefined]]);
  });
});

describe("pickEntry", () => {
  it("prefers a person over a venue with the same account, then the first, which has more ties", () => {
    const e = (id: string, categoria: string) => ({ id, categoria });
    expect(pickEntry([e("g", "galeria"), e("a", "artista"), e("b", "artista")])?.id).toBe("a");
    expect(pickEntry([e("g", "galeria"), e("m", "museo")])?.id).toBe("g");
    expect(pickEntry([])).toBeNull();
  });
});

describe("sameAccount", () => {
  it("tells a namesake by the account the artist gave", () => {
    expect([sameAccount("@Ana.Uno", "ana.uno"), sameAccount(null, "ana.uno"), sameAccount("ana.dos", null), sameAccount("ana.dos", "ana.uno")]).toEqual([true, true, true, false]);
  });
});

describe("mapImport with a reading", () => {
  it("drafts disciplines, themes and the city their own profile names", () => {
    const d = mapImport({ graphNode: node({ disciplinas: ["pintura", "arte_textil", "otra"], temas: ["paisaje", "salud mental"], base: { ciudad: "Rosario", pais: "AR", evidencia: "perfil" } }) });
    expect(d.profile).toMatchObject({ mediums: ["pintura", "arte textil"], themes: ["paisaje"], base_city: "Rosario" });
  });
  it("keeps only the city of a scraped sentence", () => {
    const city = (vive_en: string) => mapImport({ graphNode: { ...node(null), extra: { vive_en } } }).profile.base_city;
    expect(["Buenos Aires donde da clases", "la ciudad de San Miguel de Tucumán", "Buenos Aires desde 1994", "Río Cuarto, Córdoba"].map(city)).toEqual(["Buenos Aires", "San Miguel de Tucumán", "Buenos Aires", "Río Cuarto"]);
    expect(["Buenos Aires. Estudió Bellas Artes", "Madrid and Havana", "Buenos Aires de la", "la Ciudad Autónoma de Buenos Aires", "Salta hace 23 años", "San Martín de los Andes"].map(city))
      .toEqual(["Buenos Aires", "Madrid", "Buenos Aires", "Buenos Aires", "Salta", "San Martín de los Andes"]);
    for (const s of ["el desarrollo de su obra", "Argentina Premios ganados 110", "Argentina", "Europa", "Galería Azul", "Premio Azul"]) expect(city(s)).toBeUndefined();
  });
  it("does not draft a city guessed from posts, nor empty lists", () => {
    const d = mapImport({ graphNode: node({ disciplinas: [], base: { ciudad: "Salta", evidencia: "posts" } }) });
    expect(d.profile.base_city).toBeUndefined();
    expect(d.profile.mediums).toBeUndefined();
    expect(d.profile.themes).toBeUndefined();
  });
});
