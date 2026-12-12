import { describe, expect, it } from "vitest";
import { showDates, showsForToday, showTitle, venueShows, type Place } from "../hoy";
import type { ArteEvent } from "../types";

const today = "2026-12-12";
const ev = (id: string, o: Partial<ArteEvent> = {}): ArteEvent => ({
  id, title: `Show ${id}`, venue_node_id: `v-${id}`, venue_name: `Venue ${id}`, starts_on: null, ends_on: "2027-01-30", url: null, image_url: null, artists: [],
  source: "Instagram de la sede (fecha leída del texto)", ...o,
} as ArteEvent);
const at = (o: Record<string, Place>) => new Map(Object.entries(o).map(([k, v]) => [`v-${k}`, v]));
const nobody = { scene: new Set<string>(), city: null };
const ids = (xs: ArteEvent[]) => xs.map((e) => e.id);

describe("shows in Today", () => {
  it("puts the artist's venues first, then their city, then Argentina, and leaves out the rest", () => {
    const events = ["abroad", "country", "city", "scene", "unknown", "branch", "lisbon"].map((id) => ev(id));
    const places = at({ abroad: { region: "Internacional" }, country: { region: "CABA" }, city: { city: "Rosario, Argentina" }, scene: { city: "Paris, France" }, unknown: {},
      branch: { city: "New York, New York", region: "CABA" }, lisbon: { region: "Lisboa, Portugal" } });
    expect(ids(showsForToday(events, { scene: new Set(["VENUE SCENE"]), city: "Rosario" }, places, today))).toEqual(["scene", "city", "country"]);
  });

  it("knows Buenos Aires under its names, and leaves out a show without a place", () => {
    const events = [ev("salta", { ends_on: "2026-12-20" }), ev("caba"), ev("nowhere", { venue_node_id: null })];
    const places = at({ salta: { region: "Salta" }, caba: { region: "CABA/AMBA" } });
    expect(ids(showsForToday(events, { ...nobody, city: "Buenos Aires" }, places, today))).toEqual(["caba", "salta"]);
  });

  it("reads the ways a profile writes an Argentine city", () => {
    const cities = ["Rosario, Argentina", "Rosario, Santa Fe", "La Plata, Buenos Aires", "City Bell", "Santa Fe, New Mexico", "San Juan, Puerto Rico", "Lima, Peru"];
    const events = cities.map((c) => ev(c));
    const places = at(Object.fromEntries(cities.map((c) => [c, { city: c, region: "CABA" }])));
    expect(ids(showsForToday(events, { ...nobody, city: "San Juan" }, places, today)).sort()).toEqual(["City Bell", "La Plata, Buenos Aires", "Rosario, Argentina", "Rosario, Santa Fe"]);
    expect(ids(showsForToday(events, { ...nobody, city: "Lima, Peru" }, places, today))[0]).toBe("Lima, Peru");
  });

  it("shows only what is open or to come, by date", () => {
    const events = [
      ev("ended", { ends_on: "2026-12-11" }), ev("opened-no-end", { starts_on: "2026-12-11", ends_on: null }), ev("no-dates", { ends_on: null }),
      ev("soon", { starts_on: "2026-12-17", ends_on: "2027-03-01" }), ev("opens-now", { starts_on: today, ends_on: null }), ev("last-day", { ends_on: today }),
    ];
    const places = at(Object.fromEntries(events.map((e) => [e.id, { region: "CABA" }])));
    expect(ids(showsForToday(events, nobody, places, today))).toEqual(["last-day", "opens-now", "soon"]);
  });

  it("ignores posts stored before captions were read, repeats, and more than fit", () => {
    const caba = (id: string, o: Partial<ArteEvent> = {}) => ev(id, { venue_node_id: "v-x", ...o });
    const places = at({ x: { region: "CABA" } });
    const old = caba("old", { source: "Instagram de la sede (fecha de publicación)", starts_on: today });
    const a = caba("a");
    expect(ids(showsForToday([old, a, { ...a, id: "b" }, { ...a, id: "c", artists: ["Another"] }], nobody, places, today))).toEqual(["a"]);
    const many = Array.from({ length: 9 }, (_, i) => ev(`n${i}`)), all = at(Object.fromEntries(many.map((e) => [e.id, { region: "CABA" }])));
    expect(showsForToday(many, nobody, all, today)).toHaveLength(6);
    expect(showsForToday(Array.from({ length: 9 }, (_, i) => caba(`m${i}`)), nobody, places, today)).toHaveLength(2);
  });

  it("says when it opens, until when, and its name", () => {
    expect(showDates({ starts_on: "2026-12-17", ends_on: "2027-02-28" }, today, "es")).toBe("Inaugura 17 dic · hasta 28 feb");
    expect(showDates({ starts_on: "2026-11-01", ends_on: "2026-12-19" }, today, "es")).toBe("Hasta 19 dic");
    expect(showDates({ starts_on: today, ends_on: null }, today, "en")).toBe("Opens today");
    expect(showTitle({ title: "Muestra en Sala X", venue_name: "Sala X" }, "en")).toBe("Show at Sala X");
    expect(showTitle({ title: "Bordes", venue_name: "Sala X" }, "en")).toBe("Bordes");
  });
});

describe("shows on a venue's page", () => {
  const show = (id: string, starts_on: string | null, ends_on?: string | null) => ({ id, title: id, starts_on, ends_on });
  it("lists what is on or coming first, nearest date first, then what is over, latest first", () => {
    const events = [show("no-dates", null, null), show("old", "2026-06-01", "2026-07-01"), show("opened", "2026-12-01", null), show("ended", null, "2026-12-11"),
      show("coming", "2026-12-20", "2027-03-01"), show("last-day", null, today), show("opens-today", today, null), show("published-before-ends-on", "2026-11-20")];
    expect(venueShows(events, today, "es").map((e) => [e.id, e.when])).toEqual([
      ["last-day", "Hasta 12 dic"], ["opens-today", "Inaugura 12 dic"], ["coming", "Inaugura 20 dic · hasta 1 mar"], ["ended", "Terminó 11 dic"], ["opened", "Inauguró 1 dic"],
      ["published-before-ends-on", "20 nov"], ["old", "Terminó 1 jul"], ["no-dates", ""],
    ]);
    expect(venueShows(events, today, "en").map((e) => e.when).slice(3, 5)).toEqual(["Ended Dec 11", "Opened Dec 1"]);
  });
  it("lists once a show two posts announced, and at most eight", () => {
    expect(venueShows([show("a", null, today), { ...show("b", null, today), title: "a" }], today, "es")).toHaveLength(1);
    expect(venueShows(Array.from({ length: 12 }, (_, i) => show(`s${i}`, null, today)), today, "es")).toHaveLength(8);
  });
});
