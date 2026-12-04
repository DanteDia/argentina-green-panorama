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
    expect(linkNames("muntref y Sur", [...people, { id: "s", name: "Sur" }])).toEqual(["muntref y Sur"]);   // case and length guard
  });
});
