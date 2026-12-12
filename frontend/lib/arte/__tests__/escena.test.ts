import { describe, expect, it } from "vitest";
import { baseCity, contactLines, decodeEntities, igHandle, publicLink, redactContacts, relationSections, shownEdges, SHOWN_TYPES } from "../escena";

const e = (source_id: string, target_id: string, relationship_type: string) => ({ source_id, target_id, relationship_type });
const names = new Map([["gal", "Galería Sur"], ["a1", "Ana"], ["a2", "Beto"], ["mus", "Museo Norte"], ["ig", "Cuenta"]]);

describe("relationSections", () => {
  it("names each relationship from the side of the page's node, in both directions", () => {
    const s = relationSections("gal", [e("a1", "gal", "representado_por"), e("a2", "gal", "representado_por"), e("gal", "mus", "participo_en")], names);
    expect(s).toEqual([
      { title: "Representa a", items: [{ id: "a1", name: "Ana", type: "representado_por" }, { id: "a2", name: "Beto", type: "representado_por" }] },
      { title: "Participó en", items: [{ id: "mus", name: "Museo Norte", type: "participo_en" }] },
    ]);
    expect(relationSections("a1", [e("a1", "gal", "representado_por")], names)).toEqual([
      { title: "Representado por", items: [{ id: "gal", name: "Galería Sur", type: "representado_por" }] },
    ]);
  });

  it("leaves out Instagram tags and press mentions, nodes it cannot name, and repeats", () => {
    const s = relationSections("gal", [
      e("ig", "gal", "etiquetado_en"), e("ig", "gal", "mencionado_con"),
      e("zz", "gal", "expuso_en"), e("a1", "gal", "expuso_en"), e("a1", "gal", "expuso_en"),
    ], names);
    expect(s).toEqual([{ title: "Expusieron acá", items: [{ id: "a1", name: "Ana", type: "expuso_en" }] }]);
  });

  it("orders sections by how much they say about a space: who it represents and shows first", () => {
    const s = relationSections("gal", [e("gal", "mus", "participo_en"), e("a1", "gal", "expuso_en"), e("a2", "gal", "representado_por")], names);
    expect(s.map((x) => x.title)).toEqual(["Representa a", "Expusieron acá", "Participó en"]);
  });

  it("puts every way of working together in one section, each person once, with the type its details are kept under", () => {
    const edges = [e("a1", "a2", "colaboro_con"), e("a2", "a1", "comparte_taller"), e("mus", "a1", "comparte_taller"), e("a1", "gal", "colabora_con")];
    expect(relationSections("a1", edges, names)).toEqual([
      { title: "Trabajó con", items: [{ id: "gal", name: "Galería Sur", type: "colabora_con" }, { id: "a2", name: "Beto", type: "colaboro_con" }, { id: "mus", name: "Museo Norte", type: "comparte_taller" }] },
    ]);
    expect(relationSections("a1", edges, names, "en").map((s) => s.title)).toEqual(["Worked with"]);
  });

  it("reads 'curated' the same whichever of the two told it", () => {
    const edges = [e("a1", "a2", "curo_a"), e("a2", "a1", "curado_por")];
    expect(relationSections("a1", edges, names).map((s) => [s.title, s.items.length])).toEqual([["Curó a", 1]]);
    expect(relationSections("a2", edges, names).map((s) => [s.title, s.items.length])).toEqual([["Curado por", 1]]);
  });

  it("names studies, residencies and teaching from each side", () => {
    const edges = [e("a1", "a2", "alumno_de"), e("a1", "mus", "residencia_en"), e("a1", "gal", "docente_de")];
    expect(relationSections("a1", edges, names).map((s) => s.title)).toEqual(["Residencia en", "Estudió con", "Dio clases en"]);
    expect(["a2", "mus", "gal"].map((id) => relationSections(id, edges, names)[0].title)).toEqual(["Alumnos", "Hicieron residencia acá", "Dieron clases acá"]);
  });
});

describe("decodeEntities", () => {
  it("turns the HTML entities scraped descriptions carry back into letters", () => {
    expect(decodeEntities("contempor&#225;neo, librer&#237;a &amp; caf&eacute; &#x27;sur&#x27;")).toBe("contemporáneo, librería & café 'sur'");
    expect(decodeEntities("sin entidades")).toBe("sin entidades");
  });
});

describe("what a public page never shows", () => {
  it("removes emails, phones, WhatsApp links and handles from a bio", () => {
    expect(redactContacts("Artista visual. Contacto: ana.perez@gmail.com · WhatsApp +54 9 11 5555-1234 · wa.me/5491155551234 · @ana.arte. Buenos Aires"))
      .toBe("Artista visual. Contacto: · WhatsApp · · Buenos Aires");
    expect(redactContacts("Pintura y grabado desde 2010")).toBe("Pintura y grabado desde 2010");
    expect(redactContacts("Residencias 2010 - 2020, taller 2019-2023")).toBe("Residencias 2010 - 2020, taller 2019-2023");
    expect(redactContacts("Abierto 1998-2024 - 2025")).toBe("Abierto 1998-2024 - 2025");
    for (const bio of ["Escribinos 4555-1234", "Tel:4555-1234", "tel 4555 1234 int 12", "(011) 4555-1234", "11 5555 1234 / 4555 1234",
                       "info [at] galeria.com", "info(at)galeria.com", "IG:@galeria", "Seguinos (@galeria)"]) {
      expect(redactContacts(bio)).not.toMatch(/\d{4}|galeria/);
    }
  });

  it("shows a link only when it is a web address", () => {
    expect(publicLink("https://proa.org")).toBe("https://proa.org");
    expect(publicLink("https://wa.me/5491155551234")).toBeNull();
    expect(publicLink("mailto:a@b.com")).toBeNull();
    expect(publicLink(null)).toBeNull();
  });

  it("shows who acquired or donated whose work only when a source said it", () => {
    for (const t of ["adquirio_obra_de", "dono_a", "miembro_comite_adquisiciones"]) expect(SHOWN_TYPES).toContain(t);
    const e = (relationship_type: string, confidence: number) => ({ source_id: "a", target_id: "b", relationship_type, confidence });
    expect(shownEdges([e("en_coleccion_de", 0.6), e("vendio_obra_de", 0.6), e("es_titular_de", 0.6), e("adquirio_obra_de", 1), e("expuso_en", 0.6)]).map((x) => x.relationship_type)).toEqual(["adquirio_obra_de", "expuso_en"]);
  });

  // measured by hand on 2026-12-12 (escena-arte docs/casos): a kind of tie under 90% right is not shown
  describe("ties read from an artist's posts", () => {
    const tie = (relationship_type: string, target_id = "x", discovery_method = "lectura-ig") => ({ source_id: "a", target_id, relationship_type, confidence: 0.9, discovery_method });
    const cat = new Map<string, string | null>([["a", "artista"], ["x", "galeria"], ["p", "curador"]]);
    const kept = (edges: ReturnType<typeof tie>[], c: Map<string, string | null> | undefined = cat) => shownEdges(edges, c).map((x) => `${x.relationship_type}:${x.target_id}`);
    it("leaves out shows and representation, which other sources still give", () => {
      expect(kept([tie("expuso_en"), tie("representado_por", "x", "lectura-web"), tie("expuso_en", "x", "perfil-investigado"), tie("representado_por", "x", "lectura-manual")])).toEqual(["expuso_en:x", "representado_por:x"]);
      expect(shownEdges([tie("expuso_en"), tie("expuso_en", "x", "bio")], cat)[0].discovery_method).toBe("bio");
    });
    it("shows who someone curated only when it is a person, and where someone teaches only when it is a place", () => {
      expect(kept([tie("curo_a"), tie("curo_a", "p"), tie("docente_de"), tie("docente_de", "p"), tie("docente_de", "unknown")])).toEqual(["curo_a:p", "docente_de:x"]);
      expect(kept([tie("curo_a", "p"), tie("docente_de")], new Map())).toEqual([]);
    });
    it("reads a place 'curated by' someone as that person curating there, and never a place as the curator", () => {
      const all = new Map([["x", "Museo"], ["p", "Pía"], ["a", "Ana"]]);
      const there = { ...tie("curado_por", "p"), source_id: "x" };
      const titles = (id: string, edges: ReturnType<typeof tie>[]) => relationSections(id, shownEdges(edges, cat), all).map((s) => `${s.title}: ${s.items.map((i) => i.name)}`);
      expect(titles("p", [there, tie("curado_por", "p")])).toEqual(["Curó: Museo", "Curó a: Ana"]);
      expect(titles("x", [there])).toEqual(["Curado por: Pía"]);
      expect(kept([tie("curado_por", "x"), tie("curado_por", "unknown")])).toEqual([]);
    });
    it("never asks for the kinds that were wrong too often, nor for tags and mentions", () => {
      for (const t of ["expuso_con", "premiado_por", "coautor", "menciona", "etiquetado"]) expect(SHOWN_TYPES).not.toContain(t);
      for (const t of ["comparte_taller", "curado_por", "alumno_de", "residencia_en", "colaboro_con", "curo_a", "docente_de"]) expect(SHOWN_TYPES).toContain(t);
    });
  });
});

describe("igHandle", () => {
  it("reads a handle however it was typed or scraped, and nothing else", () => {
    for (const v of ["ana_luz", "@Ana_Luz", "https://www.instagram.com/ana_luz/", "instagram.com/ana_luz?igsh=abc", "m.instagram.com/ana_luz", " @ana_luz "]) {
      expect(igHandle(v)).toBe("ana_luz");
    }
    expect(igHandle("ana.luz")).not.toBe(igHandle("ana_luz"));
    for (const v of ["", "*", "a*", "ana luz", "a,b", "https://example.com/ana", null, 12]) expect(igHandle(v)).toBe("");
  });
});

describe("contactLines", () => {
  it("lists a space's contact data with links, one line each, without repeats or internal ids", () => {
    expect(contactLines({ email: "info@sur.com", emails: "info@sur.com, prensa@sur.com", telefono: "4555-1234", instagram: "galeriasur",
                          direccion: "Defensa 1200, CABA", horarios: "Mar a sáb 14 a 19", ig_pk: "123", ig_bio: "bio" })).toEqual([
      { label: "Mail", text: "info@sur.com", href: "mailto:info@sur.com" },
      { label: "Mail", text: "prensa@sur.com", href: "mailto:prensa@sur.com" },
      { label: "Teléfono", text: "4555-1234", href: "tel:45551234" },
      { label: "Instagram", text: "@galeriasur", href: "https://instagram.com/galeriasur" },
      { label: "Dirección", text: "Defensa 1200, CABA" },
      { label: "Horarios", text: "Mar a sáb 14 a 19" },
    ]);
  });

  it("copes with how scraped fields arrive: lists of phones, URLs, mailto:, arrays and numbers", () => {
    expect(contactLines({ telefono: "4555-1234 / 4555-5678" })).toEqual([{ label: "Teléfono", text: "4555-1234 / 4555-5678", href: "tel:45551234" }]);
    expect(contactLines({ telefono: "consultar" })).toEqual([{ label: "Teléfono", text: "consultar" }]);
    expect(contactLines({ telefono: 1145551234 })).toEqual([{ label: "Teléfono", text: "1145551234", href: "tel:1145551234" }]);
    expect(contactLines({ instagram: "https://www.instagram.com/galeriasur/" })[0]).toEqual({ label: "Instagram", text: "@galeriasur", href: "https://instagram.com/galeriasur" });
    expect(contactLines({ email: "mailto:info@sur.com.", emails: ["prensa@sur.com"] }).map((c) => c.text)).toEqual(["info@sur.com", "prensa@sur.com"]);
    expect(contactLines({ email: "a@b.com?body=hola" })).toEqual([]);
  });

  it("is empty with no contact data", () => {
    expect(contactLines(null)).toEqual([]);
    expect(contactLines({ ig_pk: "1" })).toEqual([]);
  });
});

describe("baseCity", () => {
  const node = (base: unknown, categoria = "artista") => ({ categoria, extra: { lectura: { base: base && typeof base === "object" ? { evidencia: "perfil", ...base } : base } } });
  it("shows the city a reading found, with the country when it is not Argentina", () => {
    expect(baseCity(node({ ciudad: "Rosario", pais: "AR" }), "es")).toBe("Rosario");
    expect(baseCity(node({ ciudad: "Vaqueros, Salta", pais: "AR" }), "en")).toBe("Vaqueros, Salta");
    expect(baseCity(node({ ciudad: "Nueva York", pais: "US" }), "es")).toBe("Nueva York, Estados Unidos");
    expect(baseCity(node({ ciudad: "Madrid", pais: "ES" }), "en")).toBe("Madrid, Spain");
    expect(baseCity(node({ ciudad: "Madrid", pais: null }), "es")).toBe("Madrid");
  });
  it("shows nothing without a city, for private people, or for a badly shaped value", () => {
    for (const base of [null, undefined, {}, { ciudad: null, pais: "AR" }, { ciudad: " ", pais: "AR" }, { ciudad: ["Rosario"] }, "Rosario"]) expect(baseCity(node(base), "es")).toBeNull();
    expect(baseCity({ categoria: "artista", extra: null }, "es")).toBeNull();
    expect(baseCity({ categoria: "artista", extra: { perfil: {} } }, "es")).toBeNull();
    for (const c of ["coleccionista", "critico", "gestor"]) expect(baseCity(node({ ciudad: "Rosario", pais: "AR" }, c), "es")).toBeNull();
  });
  it("shows only a city the account's own profile says, never one inferred from a post", () => {
    expect(baseCity(node({ ciudad: "Salta", pais: "AR", evidencia: "P1" }), "es")).toBeNull();
    expect(baseCity(node({ ciudad: "Salta", pais: "AR", evidencia: undefined }), "es")).toBeNull();   // stored before the evidence was kept
  });
  it("never breaks on a country that is not a code", () => {
    expect(baseCity(node({ ciudad: "Lima", pais: "Perú" }), "es")).toBe("Lima");
    expect(baseCity(node({ ciudad: "Singapur", pais: "SG" }), "es")).toBe("Singapur");   // not "Singapur, Singapur"
  });
});
