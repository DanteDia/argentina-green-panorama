import { describe, expect, it } from "vitest";
import { renderToBuffer } from "@react-pdf/renderer";
import { TemplateDocument, type PdfSection } from "../pdf/TemplateDocument";

const sections: PdfSection[] = [
  { kind: "fields", title: "Carátula", new_page: true, rows: [["Nombre/s y apellido/s", "Arola, Dante"], ["Edad", "34"]] },
  { kind: "cv", title: "1.ª página", new_page: true, groups: [{ label: "Exposiciones individuales", rows: [{ text: "Interferencias · Galería X", when: "2025", note: "Una nota." }] }, { label: "Estudios de posgrado", rows: [] }] },
  { kind: "text", title: "2.ª página", new_page: true, text: "Primer párrafo.\n\nSegundo párrafo." },
  { kind: "works", title: "3.ª página en adelante", new_page: true, works: [{ src: null, caption: "SOS VOS, 2026", memo: "Una estación que escucha." }, { src: null, caption: "Otra, 2025", memo: null }] },
  { kind: "links", title: "Material optativo", new_page: false, rows: [["Video para el jurado", "https://v"]] },
];

describe("TemplateDocument", () => {
  it("renders the call's sections in order, a page per new_page and one per work", async () => {
    const pdf = await renderToBuffer(TemplateDocument({ title: "PA - AROLA, DANTE", author: "Arola, Dante", sections }));
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    // cover, CV, text, two works (the links share the last work's page)
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBe(5);
  }, 20_000);

  it("keeps a work with a long memo on one page, its heading with it, and skips empty sections", async () => {
    const memo = "Una estación que escucha y responde. ".repeat(22);
    const pdf = await renderToBuffer(TemplateDocument({ title: "x", author: "x", sections: [
      { kind: "text", title: "2.ª página", new_page: true, text: "" },
      { kind: "works", title: "Documentación", new_page: true, works: [{ src: null, caption: "SOS VOS, 2026", memo }] },
      { kind: "links", title: "Material optativo", new_page: true, rows: [] },
    ] }));
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBe(1);
  }, 20_000);

  it("keeps the call's page break when the section that opened it is empty", async () => {
    const pdf = await renderToBuffer(TemplateDocument({ title: "x", author: "x", sections: [
      { kind: "fields", title: "Carátula", new_page: true, rows: [["Nombre", "x"]] },
      { kind: "text", title: "2.ª página", new_page: true, text: "" },
      { kind: "links", title: "Enlaces", new_page: false, rows: [["Video", "https://v"]] },
    ] }));
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBe(2);
  }, 20_000);

  it("[caso:utdt-2027] keeps a digital work's link clickable inside its note", async () => {
    const pdf = await renderToBuffer(TemplateDocument({ title: "x", author: "x", sections: [
      { kind: "works", title: "Obras", new_page: true, works: [{ src: null, caption: "Nubes, 2024", link: "https://dantearola.com/artme/spatial-melty", experiential: true, memo: null }] },
    ] }));
    expect(pdf.toString("latin1")).toContain("/URI (https://dantearola.com/artme/spatial-melty)");
  }, 20_000);
});
