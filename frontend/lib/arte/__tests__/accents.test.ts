import { describe, expect, it } from "vitest";
import { fixAccents } from "../accents";

describe("fixAccents", () => {
  it("accents every word ending in -cion, keeping its case", () => {
    expect(fixAccents("exposicion de Instalacion, ACCION")).toBe("exposición de Instalación, ACCIÓN");
  });

  it("leaves plurals alone, they carry no accent", () => {
    expect(fixAccents("exposiciones colectivas")).toBe("exposiciones colectivas");
  });

  it("fixes unambiguous words from the list", () => {
    expect(fixAccents("Estudie economia, tambien fotografia y ceramica")).toBe("Estudie economía, también fotografía y cerámica");
  });

  it("never touches words that are right both ways", () => {
    const s = "esta obra, como el publico la practica";
    expect(fixAccents(s)).toBe(s);
  });

  it("accents -sion only when the text is known to be Spanish", () => {
    expect(fixAccents("vision y pasion")).toBe("vision y pasion");
    expect(fixAccents("vision y pasion", "es")).toBe("visión y pasión");
  });

  it("leaves English text untouched", () => {
    expect(fixAccents("a vision of the exposicion", "en")).toBe("a vision of the exposicion");
  });

  it("skips links, emails and handles", () => {
    const s = "ver https://dantearola.com/exposicion o mail@exposicion.com o @mi_exposicion";
    expect(fixAccents(s)).toBe(s);
  });

  it("never reads object built-ins as words", () => {
    expect(fixAccents("El constructor de la obra")).toBe("El constructor de la obra");
    expect(fixAccents("Constructor")).toBe("Constructor");
  });

  it("leaves words that are also verbs or English", () => {
    const s = "Catalogo y grafico, linea el papel, musica el poema. Suspicion and Coercion, the Scion";
    expect(fixAccents(s)).toBe(s);
    expect(fixAccents("mission statement", "es")).toBe("mission statement");
  });

  it("skips any domain, hashtags and mixed case", () => {
    const s = "fundacion.es #ArteYCreacion McCion";
    expect(fixAccents(s)).toBe(s);
  });

  it("leaves capitalized names inside a sentence: Portuguese and Italian spell them unaccented", () => {
    const s = "Expuse en Galeria Vermelho y en la Fondazione per la Fotografia. Os pais";
    expect(fixAccents(s)).toBe(s);
    expect(fixAccents("Fotografia y ceramica. Tambien en Japon")).toBe("Fotografía y cerámica. También en Japón");
  });

  it("passes null and empty through", () => {
    expect(fixAccents(null)).toBe(null);
    expect(fixAccents("")).toBe("");
  });
});
