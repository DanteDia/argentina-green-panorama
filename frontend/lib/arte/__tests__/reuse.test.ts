import { describe, expect, it } from "vitest";
import { pastTexts, practiceGuess } from "../reuse";

describe("practiceGuess", () => {
  const label = "Fields of artistic practice (Painting / Drawing / Collage / Sculpture / Object / Installation / Photo / Video / Sound / Performance / New Media / Other)";
  it("[caso:glogauair-online] ticks the call's options that the artist's disciplines and techniques name, in Spanish or English", () => {
    expect(practiceGuess(label, ["Instalación", "arte digital"], ["Cerámica impresa en 3D", "Video monocanal"]))
      .toBe("Sculpture, Installation, Video, New Media");
  });
  it("[caso:glogauair-online] answers only practice questions with options, and nothing when nothing matches", () => {
    expect(practiceGuess("Proficiency of English language (Elementary / Limited working / Native)", ["Instalación"], [])).toBeNull();
    expect(practiceGuess("Fields of artistic practice", ["Instalación"], [])).toBeNull();
    expect(practiceGuess(label, ["tejido"], [])).toBeNull();
  });
  it("reads plurals, and never reads a qualifier as a medium", () => {
    expect(practiceGuess(label, ["Pinturas", "Instalaciones"], [])).toBe("Painting, Installation");
    expect(practiceGuess(label, [], ["Fotografía digital", "Pintura de acción"])).toBe("Painting, Photo");
    expect(practiceGuess("Medium (Painting / Audiovisual / Sound / Other)", ["Música"], [])).toBe("Sound");
  });
  it("does not read short words inside longer ones", () => {
    expect(practiceGuess(label, ["arquitectura", "pedagogía"], ["textil"])).toBeNull();
  });
});

describe("pastTexts", () => {
  const at = (d: string) => `2026-12-${d}T00:00:00Z`;
  it("[caso:glogauair-online] offers texts written before, the ones for the same kind of question first, then the newest", () => {
    const r = pastTexts("Artist statement", [
      { label: "UTDT · Motivación", title: "Motivación", text: "Quiero…", at: at("08") },
      { label: "UTDT · Statement", title: "Statement de artista", text: "Mi obra…", at: at("07") },
      { label: "Perfil · statement (ES)", title: "statement", text: "Trabajo con…", at: at("01") },
      { label: "Vacío", title: "Statement", text: "  ", at: at("09") },
    ]);
    expect(r.map((x) => x.label)).toEqual(["UTDT · Statement", "Perfil · statement (ES)", "UTDT · Motivación"]);
  });
  it("ranks on the words that say what the question is about, not on filler", () => {
    const r = pastTexts("Describe your project", [
      { label: "Practice", title: "Describe your practice", text: "a", at: at("09") },
      { label: "Project", title: "Project description", text: "b", at: at("01") },
    ]);
    expect(r[0].label).toBe("Project");
  });
  it("keeps one copy of a text reused in several applications", () => {
    const r = pastTexts("Bio", [
      { label: "A", title: "Bio", text: "Igual", at: at("08") },
      { label: "B", title: "Bio", text: "Igual", at: at("07") },
    ]);
    expect(r.map((x) => x.label)).toEqual(["A"]);
  });
});
