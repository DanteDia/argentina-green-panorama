import { describe, expect, it } from "vitest";
import { closestFirst, edgesAmong, edgesTouching } from "../discover-data";
import { en } from "../en";
import { affineArtists, affinePeople, affineVenues, sceneBlurb, yourVenues, type DiscoverCtx } from "../discover";
import { perfil } from "./fixtures";

const ctx = (o: Partial<DiscoverCtx> = {}): DiscoverCtx => ({
  profile: perfil({ themes: ["identidad", "tecnología"] }),
  myNodeId: "me",
  follows: [],
  nodes: [
    { id: "me", name: "Yo", kind: "artista", text: "" },
    { id: "a1", name: "Artista Seguida", kind: "artista", text: "pintura" },
    { id: "a2", name: "Comparte Galería", kind: "artista", text: "escultura" },
    { id: "a3", name: "Mismos Temas", kind: "artista", text: "Su obra explora la identidad y la tecnología." },
    { id: "a4", name: "Sin Relación", kind: "artista", text: "acuarela" },
    { id: "g1", name: "Acéfala", kind: "galeria", text: "" },
    { id: "g2", name: "Galería Lejana", kind: "galeria", text: "" },
  ],
  edges: [
    { source: "me", target: "g1" },
    { source: "a2", target: "g1" },
    { source: "a1", target: "g2" },
  ],
  ...o,
});

describe("affineArtists", () => {
  it("ranks artists you follow on Instagram first, and says so", () => {
    const r = affineArtists(ctx({ follows: ["a1"] }));
    expect(r[0].nodeId).toBe("a1");
    expect(r[0].reasons).toContain("lo seguís en Instagram");
  });

  it("explains a shared gallery by name", () => {
    const r = affineArtists(ctx());
    expect(r.find((x) => x.nodeId === "a2")!.reasons).toContain("comparten galería Acéfala");
  });

  it("finds theme overlap, never returns yourself or unrelated artists", () => {
    const ids = affineArtists(ctx()).map((x) => x.nodeId);
    expect(ids).toContain("a3");
    expect(ids).not.toContain("me");
    expect(ids).not.toContain("a4");
  });
});

describe("affineVenues", () => {
  it("suggests venues where artists you follow show, excluding ones you already showed at", () => {
    const r = affineVenues(ctx({ follows: ["a1"] }));
    expect(r.map((x) => x.nodeId)).toEqual(["g2"]);
    expect(r[0].reasons[0]).toMatch(/1 artista que seguís/);
  });
});

describe("affineVenues wording", () => {
  it("says 'expuso 1 artista' and 'expusieron 2 artistas'", () => {
    const c = ctx({ follows: ["a1", "a2"], edges: [...ctx().edges, { source: "a2", target: "g2" }] });
    expect(affineVenues(c).find((v) => v.nodeId === "g2")!.reasons[0]).toBe("expusieron 2 artistas que seguís");
    expect(affineVenues(ctx({ follows: ["a1"] })).find((v) => v.nodeId === "g2")!.reasons[0]).toBe("expuso 1 artista que seguís");
  });
});

describe("independent spaces and cultural centres", () => {
  const c = ctx({ follows: ["a1"], nodes: [...ctx().nodes, { id: "e1", name: "Taller Abierto", kind: "espacio", text: "" }, { id: "c1", name: "Recoleta", kind: "centro_cultural", text: "" }],
    edges: [...ctx().edges, { source: "a1", target: "e1" }, { source: "a1", target: "c1" }] });

  it("are recommended like galleries", () => {
    expect(affineVenues(c).map((v) => v.nodeId).sort()).toEqual(["c1", "e1", "g2"]);
  });

  it("are named by their kind, in both languages", () => {
    const mine = { ...c, edges: [{ source: "me", target: "e1" }, { source: "a2", target: "e1" }, { source: "me", target: "c1" }, { source: "a2", target: "c1" }] };
    const reasons = affineArtists(mine).find((a) => a.nodeId === "a2")!.reasons;
    expect(reasons).toEqual(["comparten espacio Taller Abierto", "comparten centro cultural Recoleta"]);
    expect(reasons.map(en)).toEqual(["you share the space Taller Abierto", "you share the cultural centre Recoleta"]);
    expect(yourVenues(mine).flatMap((v) => v.reasons)).toEqual(["ya trabajaste con este centro cultural", "ya trabajaste con este espacio"]);
    expect(["ya trabajaste con esta galería", "expuso 1 artista que seguís", "expusieron 3 artistas que seguís"].map(en)).toEqual(["you already worked with this gallery", "1 artist you follow showed there", "3 artists you follow showed there"]);
  });
});

describe("edgesTouching", () => {
  it("reads every page in a fixed order: a cut result changed the recommendations between two visits", async () => {
    const rows = Array.from({ length: 2300 }, (_, i) => ({ source_id: "a", target_id: `t${i}` }));
    const orders: string[] = [];
    const q = { select: () => q, or: () => q, order: (c: string) => { orders.push(c); return q; }, range: async (a: number, b: number) => ({ data: rows.slice(a, Math.min(b + 1, a + 1000)), error: null }) };
    const edges = await edgesTouching({ from: () => q } as never, ["a"]);
    expect(edges).toHaveLength(2300);
    expect(new Set(orders)).toEqual(new Set(["id"]));
  });

  it("keeps each address short: for an artist who follows 200 accounts the server answered 'URI too long', read as no ties at all", async () => {
    const asked: string[] = [];
    const q = { select: () => q, or: (f: string) => { asked.push(f); return q; }, order: () => q, range: async () => ({ data: [], error: null }) };
    await edgesTouching({ from: () => q } as never, Array.from({ length: 200 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`));
    expect(Math.max(...asked.map((f) => encodeURIComponent(f).length))).toBeLessThan(6000);
  });
});

describe("closestFirst", () => {
  it("keeps the artist's own ties, then whoever is tied to most of the accounts they follow, when not everybody fits", () => {
    const hop1 = [{ source: "f1", target: "once" }, { source: "f1", target: "twice" }, { source: "f2", target: "twice" }, { source: "f2", target: "also" }];
    expect(closestFirst(["f1", "f2"], hop1, [{ source: "peer", target: "mine" }])).toEqual(["f1", "f2", "peer", "mine", "twice", "also", "once"]);
  });
});

describe("edgesAmong", () => {
  it("reads the ties between two recommended nodes, which no list of the artist's own ties has", async () => {
    const asked: [string, string[]][] = [];
    const q = { select: () => q, in: (c: string, ids: string[]) => { asked.push([c, ids]); return q; }, order: () => q, range: async () => ({ data: [{ source_id: "t", target_id: "g" }], error: null }) };
    expect(await edgesAmong({ from: () => q } as never, ["t", "g"])).toEqual([{ source: "t", target: "g" }]);
    expect(asked).toEqual([["source_id", ["t", "g"]], ["target_id", ["t", "g"]]]);
  });
});

describe("affinePeople", () => {
  const people = (follows: string[]) => ctx({
    follows,
    nodes: [...ctx().nodes,
      { id: "c1", name: "Coleccionista Seguido", kind: "coleccionista", text: "" },
      { id: "p1", name: "Curadora de Acéfala", kind: "persona", text: "" },
      { id: "p2", name: "Famoso Seguido", kind: "persona", text: "" },
      { id: "p3", name: "Cerca De Seguidos", kind: "persona", text: "" }],
    edges: [...ctx().edges, { source: "p1", target: "g1" }, { source: "p3", target: "a1" }],
  });

  it("suggests collectors you follow and people tied to your spaces or to artists you follow", () => {
    const r = affinePeople(people(["c1", "p2", "a1"]));
    expect(r.map((x) => x.nodeId).sort()).toEqual(["c1", "p1", "p3"]);
    expect(en(r.find((x) => x.nodeId === "c1")!.reasons[0])).toBe("you follow them on Instagram");
    expect(r.find((x) => x.nodeId === "p1")!.reasons).toContain("vínculo con galería Acéfala");
    expect(r.find((x) => x.nodeId === "p3")!.reasons).toContain("conexión con 1 artista que seguís");
  });

  it("never suggests a generic person only because you follow them", () => {
    expect(affinePeople(people(["p2"])).map((x) => x.nodeId)).not.toContain("p2");
  });
});

describe("yourVenues", () => {
  it("lists the spaces you already worked with, first in line for an invitation", () => {
    const r = yourVenues(ctx());
    expect(r.map((x) => x.nodeId)).toEqual(["g1"]);
    expect(r[0].reasons).toContain("ya trabajaste con esta galería");
  });
});

describe("sceneBlurb", () => {
  it("prefers the person's own Instagram bio over scraped page text", () => {
    expect(sceneBlurb("Menu Obra Bio Contacto", { ig_bio: "Artista visual\nBuenos Aires" })).toBe("Artista visual · Buenos Aires");
  });
  it("drops text that is site navigation, not a description", () => {
    expect(sceneBlurb("bio – Mene Savasta Ir al contenido Bio / english version Mene Savasta works in sound art", null)).toBeNull();
    expect(sceneBlurb("INMEDIACION | Nicolás Pontón ⟶ ⟶ Todo ARTEINFORMADO Exposiciones Premios", {})).toBeNull();
    expect(sceneBlurb("Valeries Factory Artistas Exhibiciones Ferias Contacto Samantha Ferro Obra Biografía Statement", {})).toBeNull();
  });
  it("keeps a real sentence", () => {
    const t = "Cursó estudios de Curaduría en la Universidad Nacional de las Artes y dirige La Escuelita.";
    expect(sceneBlurb(t, {})).toBe(t);
  });
  it("keeps real descriptions, long or short, including ones that mention exhibitions or contact", () => {
    for (const t of ["Ha participado en numerosas exposiciones y ferias internacionales.", "Su práctica pone en contacto la obra con el público.",
      "Curadora del Museo de Arte Moderno de Buenos Aires.", "Nicolás Pontón (Buenos Aires, 1984) es artista visual.", "Artista visual y docente.",
      "Arquitecto. Artista visual. Santa Maria (Cat.) - Tucumán | Arg."]) expect(sceneBlurb(t, {})).toBe(t);
  });
  it("drops menus and page chrome in any language", () => {
    for (const t of ["Menú Obra Bio Contacto", "Inicio Obra Bio CV Contacto", "Home About Works Exhibitions Contact", "inicio obra bio cv contacto sobre mí",
      "Home About Works Contact Jane Doe is a visual artist based in Rosario", "Este sitio utiliza cookies para mejorar tu experiencia de navegación.",
      "--> María Blanco top of page << < > MARÍA BLANCO BIO STATEMENT OBRAS EXPOSICIONES PRENSA", "Silvina Lacarra - Wikipedia, la enciclopedia libre"]) expect(sceneBlurb(t, {})).toBeNull();
  });
});
