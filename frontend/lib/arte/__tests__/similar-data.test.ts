import { describe, expect, it } from "vitest";
import { near } from "../similar-data";
import { perfil } from "./fixtures";

const artist = (id: string, ...disciplines: string[]) => ({ id, name: id, disciplines, themes: [], venues: [], city: null });
const pool = [artist("clay", "ceramica"), artist("photo", "fotografia"), artist("three", "ceramica", "dibujo", "grabado"), artist("me", "ceramica", "fotografia"), ...Array.from({ length: 8 }, (_, i) => artist(`v${i}`, "video"))];
const reading = { disciplinas: ["fotografia", "video"] };
const of = (mediums: string[], read: object | null = null, self: string | null = null, node_id: string | null = null) =>
  near(perfil({ mediums, themes: [], base_city: null, node_id }), read, [], pool, self);

describe("what a call is compared with", () => {
  it("is what the artist declared and also what was read in their posts", () => {
    expect(of(["cerámica"], reading).disciplines).toEqual(["ceramica", "fotografia", "video"]);
    expect(of([], null)).toMatchObject({ disciplines: [], sure: true });
  });

  it("is not a full picture when a medium they wrote is not recognised", () => {
    expect(of(["cerámica"]).sure).toBe(true);
    expect(of(["cerámica", "land art"]).sure).toBe(false);
  });
});

describe("artists like this one", () => {
  it("are looked for with what the artist declared, or with the reading when they declared nothing", () => {
    expect([...of(["cerámica"], reading).similar.keys()]).toContain("clay");
    expect([...of(["cerámica"], reading).similar.keys()]).not.toContain("photo");
    expect([...of([], { disciplinas: ["fotografia"] }).similar.keys()]).toContain("photo");
  });

  it("do not disappear when the artist lists many disciplines", () => {
    expect(of(["cerámica", "dibujo", "grabado", "collage", "bioarte", "animación", "muralismo"]).similar.has("three")).toBe(true);
  });

  it("never include the artist, by the confirmed entry or by the one their profile names", () => {
    expect(of(["cerámica", "fotografía"]).similar.has("me")).toBe(true);
    expect(of(["cerámica", "fotografía"], null, "me").similar.has("me")).toBe(false);
    expect(of(["cerámica", "fotografía"], null, null, "me").similar.has("me")).toBe(false);
  });
});
