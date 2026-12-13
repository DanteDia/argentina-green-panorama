import { beforeEach, describe, expect, it, vi } from "vitest";
import { affineVenues, discoverArtists, discoverVenues, type DiscoverCtx } from "../discover";
import { en } from "../en";
import { nextVenues, startOf, type Scene } from "../next-step";
import { perfil } from "./fixtures";

type Rows = [string, string, number][];
const similar = (...ids: string[]) => new Map(ids.map((id) => [id, { id, name: `Artista ${id}`, score: 0.6, disciplines: ["ceramica"] }]));
const shows = (muestras: Rows, o: Partial<Scene["shows"]> = {}): Scene["shows"] => ({ muestras, iguales: {}, argentina: {}, inicio: {}, ...o });
const scene = (o: Partial<Scene> = {}): Scene => ({
  shows: shows([["a", "v1", 2026], ["b", "v1", 2025], ["a", "v2", 2026], ["z", "v3", 2026]]), similar: similar("a", "b"), cerca: {}, since: null, here: true, year: 2026, ...o,
});
const order = (s: Scene, mine: string[] = []) => nextVenues(s, new Set(mine)).map((v) => v.id);

describe("the next place", () => {
  it("is where artists of a similar practice showed lately, and says how many and since when", () => {
    const r = nextVenues(scene(), new Set());
    expect(r.map((v) => [v.id, v.reason])).toEqual([["v1", "2 artistas de práctica parecida mostraron acá desde 2025"], ["v2", "Artista a, de práctica parecida, mostró acá en 2026"]]);
    expect(r.map((v) => en(v.reason))).toEqual(["2 artists with a similar practice have shown here since 2025", "Artista a, with a similar practice, showed here in 2026"]);
  });

  it("counts an artist once, by their latest show there", () => {
    expect(nextVenues(scene({ shows: shows([["a", "v1", 2024], ["a", "v1", 2026], ["b", "v1", 2026]]) }), new Set())[0].reason).toBe("2 artistas de práctica parecida mostraron acá en 2026");
  });

  it("is never one where the artist already showed, not even under its other name", () => {
    expect(order(scene(), ["v1"])).toEqual(["v2"]);
    expect(order(scene({ shows: shows(scene().shows.muestras, { iguales: { otro: "v1" } }) }), ["otro"])).toEqual(["v2"]);
  });

  it("is sooner one that shows artists at the same point of their career", () => {
    const s = shows([["a", "v1", 2026], ["b", "v2", 2026]], { inicio: { a: 1985, b: 2021 } });
    expect(order(scene({ shows: s, since: 2022 }))).toEqual(["v2", "v1"]);
    expect(order(scene({ shows: s, since: 1984 }))).toEqual(["v1", "v2"]);
  });

  it("is sooner one at home than one abroad", () => {
    const s = shows([["a", "v1", 2026], ["b", "v2", 2026]], { argentina: { v1: 0, v2: 1 } });
    expect(order(scene({ shows: s }))).toEqual(["v2", "v1"]);
    expect(order(scene({ shows: s, here: false }))).toEqual(["v1", "v2"]);
    // nobody who showed there is known to live here: more likely abroad, so after one where half of them do
    expect(order(scene({ shows: shows([["a", "v1", 2026], ["b", "v2", 2026]], { argentina: { v2: 0.5 } }) }))).toEqual(["v2", "v1"]);
  });

  it("is not simply the museum where everybody shows", () => {
    const crowd: Rows = Array.from({ length: 100 }, (_, i) => [`x${i}`, "v1", 2026]);
    expect(order(scene({ shows: shows([["a", "v1", 2026], ...crowd, ["b", "v2", 2026]]) }))).toEqual(["v2", "v1"]);
  });

  it("does not say somebody showed where they will next year", () => {
    expect(order(scene({ shows: shows([["a", "v1", 2027], ["b", "v2", 2026]]) }))).toEqual(["v2"]);
  });

  it("is moved up by who follows whom, but that alone names no place and is never said", () => {
    const r = nextVenues(scene({ shows: shows([["a", "v1", 2026], ["b", "v2", 2026]]), cerca: { v2: 0.3, v9: 1 } }), new Set());
    expect(r.map((v) => v.id)).toEqual(["v2", "v1"]);
    expect(JSON.stringify(r)).not.toMatch(/segu/);
  });
});

describe("startOf", () => {
  it("is the first year of the CV or of the reading, without impossible ones", () => {
    expect(startOf(["2019", "2017-2018", null, "1066"], 2018)).toBe(2017);
    expect(startOf([], 2018)).toBe(2018);
    expect(startOf([null], undefined)).toBeNull();
  });
});

describe("Discover with the scene", () => {
  const ctx = (o: Partial<DiscoverCtx> = {}): DiscoverCtx => ({
    profile: perfil({ themes: [] }), myNodeId: "me", follows: [], edges: [],
    nodes: [{ id: "me", name: "Yo", kind: "artista", text: "" }, { id: "a", name: "Ana", kind: "artista", text: "" }, { id: "b", name: "Beto", kind: "artista", text: "" },
      { id: "v1", name: "Uno", kind: "espacio", text: "" }, { id: "v2", name: "Dos", kind: "galeria", text: "" }, { id: "g", name: "Asociación", kind: "institucion", text: "" }], scene: scene(), ...o,
  });

  it("gives places and artists to somebody who follows nobody and has no CV", () => {
    expect(discoverVenues(ctx()).map((v) => v.nodeId)).toEqual(["v1", "v2"]);
    const artists = discoverArtists(ctx());
    expect(artists.map((a) => a.nodeId)).toEqual(["a", "b"]);
    expect(artists[0].reasons).toEqual(["también trabaja en cerámica"]);
    expect(en("también trabaja en cerámica, arte textil")).toBe("also works in ceramics, textile art");
  });

  it("puts a place that artists like this one reached before one that is only followed", () => {
    const r = discoverVenues(ctx({ follows: ["g", "v2"] }));
    expect(r.map((v) => v.nodeId)).toEqual(["v1", "v2", "g"]);
    expect(r[1].reasons).toEqual(["Artista a, de práctica parecida, mostró acá en 2026", "la seguís en Instagram"]);
  });

  it("puts an artist who started with them before one of another generation", () => {
    const s = scene({ shows: shows([], { inicio: { a: 1951, b: 2020 } }), since: 2019 });
    expect(discoverArtists(ctx({ scene: s })).map((a) => a.nodeId)).toEqual(["b", "a"]);
  });

  it("shows first the artists they do not follow yet", () => {
    expect(discoverArtists(ctx({ follows: ["a"] })).map((a) => a.nodeId)).toEqual(["b", "a"]);
  });

  it("orders artists by closeness too, without saying it and without naming somebody for that alone", () => {
    const c = ctx({ scene: scene({ cerca: { b: 0.4, x: 1 } }), nodes: [...ctx().nodes, { id: "x", name: "Equis", kind: "artista", text: "" }] });
    const r = discoverArtists(c);
    expect(r.map((a) => a.nodeId)).toEqual(["b", "a"]);
    expect(r[0].reasons).toEqual(["también trabaja en cerámica"]);
  });

  it("never offers them the entry their profile names, even when it could not be confirmed as theirs", () => {
    expect(discoverArtists(ctx({ myNodeId: "me:u", profile: perfil({ themes: [], node_id: "a" }) })).map((a) => a.nodeId)).toEqual(["b"]);
  });

  it("works as before without the scene", () => {
    expect(affineVenues(ctx({ scene: undefined, follows: ["v2"] })).map((v) => v.nodeId)).toEqual(["v2"]);
  });
});

describe("loading the scene", () => {
  const readR2 = vi.fn(), loadSimilar = vi.fn(), sceneEntry = vi.fn();
  const load = async () => (await import("../discover-data")).loadScene({} as never, perfil(), []);
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.doMock("../r2", () => ({ readR2 }));
    vi.doMock("../similar-data", () => ({ loadSimilar, all: vi.fn() }));
    vi.doMock("../scene-entry", () => ({ sceneEntry }));
    loadSimilar.mockResolvedValue({ self: "me", similar: similar("a") });
    sceneEntry.mockResolvedValue("me");
  });

  it("reads the closeness of the confirmed entry", async () => {
    readR2.mockImplementation(async (key: string) => (key === "muestras.json" ? shows([], { inicio: { me: 2019 } }) : { cerca: { v1: 0.2 } }));
    expect(await load()).toMatchObject({ self: "me", scene: { since: 2019, cerca: { v1: 0.2 } } });
    expect(readR2).toHaveBeenCalledWith("ficha/me.json");
  });

  it("keeps knowing who the artist is and who works alike when the files cannot be read", async () => {
    readR2.mockRejectedValue(new Error("R2: 503"));
    const r = await load();
    expect(r.self).toBe("me");
    expect([...r.scene!.similar.keys()]).toEqual(["a"]);
    expect(r.scene!.shows.muestras).toEqual([]);
  });

  it("keeps knowing who the artist is when the other artists cannot be read", async () => {
    loadSimilar.mockRejectedValue(new Error("timeout"));
    expect(await load()).toEqual({ self: "me" });
  });
});
