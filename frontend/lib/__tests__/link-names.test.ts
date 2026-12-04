import { describe, expect, it } from "vitest";
import { linkNames } from "@/lib/arte/escena";

describe("linkNames", () => {
  const people = [{ id: "b", name: "BIENALSUR" }, { id: "m", name: "MUNTREF" }, { id: "mc", name: "MUNTREF Centro de Arte Contemporáneo" }];
  it("links each known name once, longest first, whole words only", () => {
    expect(linkNames("Dirige BIENALSUR y curó en MUNTREF Centro de Arte Contemporáneo; BIENALSUR crece.", people)).toEqual([
      "Dirige ", { id: "b", name: "BIENALSUR" }, " y curó en ", { id: "mc", name: "MUNTREF Centro de Arte Contemporáneo" }, "; BIENALSUR crece.",
    ]);
    expect(linkNames("MUNTREFS no es MUNTREF", people)).toEqual(["MUNTREFS no es ", { id: "m", name: "MUNTREF" }]);
    expect(linkNames("Sin nombres", [])).toEqual(["Sin nombres"]);
    expect(linkNames("Curó en Bienalsur", [{ id: "b", name: "BIENALSUR" }])).toEqual(["Curó en ", { id: "b", name: "Bienalsur" }]);   // any case
    expect(linkNames("arte del Sur", [{ id: "s", name: "Sur" }, { id: "a", name: "Arte" }])).toEqual(["arte del Sur"]);   // short and common words never link
    expect(linkNames("no es nada, Nada sí", [{ id: "n", name: "Nada" }])).toEqual(["no es nada, ", { id: "n", name: "Nada" }, " sí"]);   // one-word names only capitalised
  });
});
