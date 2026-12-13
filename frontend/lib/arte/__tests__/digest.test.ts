import { describe, expect, it } from "vitest";
import { buildDigest, renderDigestEmail, unsubscribeToken, validUnsubscribe } from "../digest";
import { bestReason, rankPrograms, type MatchContext, type Ranked } from "../match";
import { perfil, programa } from "./fixtures";

const r = (id: string, o: Parameters<typeof programa>[0] = {}, score = 50, label = "abierta"): Ranked => ({
  program: programa({ id, name: id, ...o }),
  score,
  reasons: [],
  similar: [], effortDays: 3,
  state: { label: label as Ranked["state"]["label"], text: "" },
  eligibilityNotes: [],
});

const SINCE = "2026-11-23T00:00:00Z";
const TODAY = "2026-11-30";

describe("buildDigest", () => {
  it("lists what appeared since the last mail that the artist can still send, best fit first", () => {
    const d = buildDigest([
      r("nueva-buena", { first_seen_at: "2026-11-24T10:00:00Z", closes_at: "2027-02-01" }, 90),
      r("nueva-proxima", { first_seen_at: "2026-11-25T10:00:00Z", closes_at: "2027-03-01" }, 70, "próxima"),
      r("vieja", { first_seen_at: "2026-11-01T00:00:00Z", closes_at: "2027-02-01" }, 99),
      r("nueva-recurrente", { first_seen_at: "2026-11-24T10:00:00Z", closes_at: null }, 95, "recurrente"),
    ], SINCE, TODAY)!;
    expect(d.nuevas.map((x) => x.program.id)).toEqual(["nueva-buena", "nueva-proxima"]);
  });

  it("adds the calls closing in the next three weeks that are already open, soonest first, without repeating the new ones", () => {
    const d = buildDigest([
      r("nueva", { first_seen_at: "2026-11-24T10:00:00Z", closes_at: "2026-12-05" }, 90),
      r("cierra-pronto", { first_seen_at: "2026-10-01T00:00:00Z", closes_at: "2026-12-10" }, 40),
      r("cierra-ya", { first_seen_at: "2026-10-01T00:00:00Z", closes_at: "2026-12-02" }, 30),
      r("cierra-lejos", { first_seen_at: "2026-10-01T00:00:00Z", closes_at: "2027-01-30" }, 80),
      r("abre-despues", { first_seen_at: "2026-10-01T00:00:00Z", opens_at: "2026-12-15", closes_at: "2026-12-20" }, 80, "próxima"),
    ], SINCE, TODAY)!;
    expect(d.cierran.map((x) => x.program.id)).toEqual(["cierra-ya", "cierra-pronto"]);
  });

  it("picks the closing calls that fit best, not the first five to close, which are the same for everybody", () => {
    const closing = (id: string, day: number, score: number) => r(id, { first_seen_at: "2026-10-01T00:00:00Z", closes_at: `2026-12-${String(day).padStart(2, "0")}` }, score);
    const fit = [closing("mia-tarde", 18, 90), closing("mia-pronto", 12, 85)], others = [1, 2, 3, 4, 5].map((n) => closing(`otra-${n}`, n, 40 - n));
    expect(buildDigest([...fit, ...others], SINCE, TODAY)!.cierran.map((x) => x.program.id)).toEqual(["otra-1", "otra-2", "otra-3", "mia-pronto", "mia-tarde"]);
  });

  it("keeps apart the calls that close within three days and were not among the best fits: next week's mail is too late for them", () => {
    const closing = (id: string, day: number, score: number) => r(id, { first_seen_at: "2026-10-01T00:00:00Z", closes_at: `2026-12-${String(day).padStart(2, "0")}` }, score);
    const fit = [1, 2, 3, 4, 5].map((n) => closing(`mejor-${n}`, n === 5 ? 2 : 10 + n, 90 - n)), urgent = [closing("cierra-3", 3, 50), closing("cierra-1", 1, 40)];
    const d = buildDigest([...fit, ...urgent, closing("cierra-4", 4, 30)], SINCE, TODAY)!;   // TODAY is 30 November
    expect(d.cierran.map((x) => x.program.id)).toEqual(["mejor-5", "mejor-1", "mejor-2", "mejor-3", "mejor-4"]);
    expect(d.ultimos.map((x) => x.program.id)).toEqual(["cierra-1", "cierra-3"]);
    expect(buildDigest([...fit, ...Array.from({ length: 9 }, (_, i) => closing(`u${i}`, 2, 50 - i))], SINCE, TODAY)!.ultimos.map((x) => x.program.id)).toEqual(["u0", "u1", "u2", "u3", "u4"]);
  });

  it("sends nothing when there is nothing new and nothing closing", () => {
    expect(buildDigest([r("vieja", { first_seen_at: "2026-11-01T00:00:00Z", closes_at: "2027-05-01" })], SINCE, TODAY)).toBeNull();
  });

  it("keeps each list short", () => {
    const many = Array.from({ length: 12 }, (_, i) => r(`n${i}`, { first_seen_at: "2026-11-24T10:00:00Z", closes_at: "2027-02-01" }, 100 - i));
    expect(buildDigest(many, SINCE, TODAY)!.nuevas).toHaveLength(5);
  });
});

describe("renderDigestEmail", () => {
  const d = buildDigest([
    r("<b>Beca</b>", { first_seen_at: "2026-11-24T10:00:00Z", closes_at: "2026-12-10", organizer: "Fundación & Co" }, 90),
  ], SINCE, TODAY)!;
  const m = renderDigestEmail(d, { name: "Dante Arola", baseUrl: "https://iv.test", unsubscribeUrl: "https://iv.test/arte/baja?u=1&t=x" });

  it("says how many there are in the subject and greets by first name", () => {
    expect(m.subject).toBe("1 convocatoria nueva para vos");
    expect(m.text).toContain("Hola, Dante");
  });

  it("escapes names taken from listings and links each call to its page in the tool", () => {
    expect(m.html).not.toContain("<b>Beca</b>");
    expect(m.html).toContain("&lt;b&gt;Beca&lt;/b&gt;");
    expect(m.html).toContain("Fundación &amp; Co");
    expect(m.html).toContain('href="https://iv.test/arte/oportunidades/%3Cb%3EBeca%3C%2Fb%3E"');
  });

  it("always carries the unsubscribe link", () => {
    expect(m.html).toContain('href="https://iv.test/arte/baja?u=1&amp;t=x"');
    expect(m.text).toContain("https://iv.test/arte/baja?u=1&t=x");
  });

  it("is written in English for an artist who uses Escena in English, links to the English site included", () => {
    const soon = buildDigest([r("Premio", { closes_at: "2026-12-10" }, 50)], SINCE, TODAY)!;
    const en = renderDigestEmail(d, { name: "Dante Arola", baseUrl: "https://iv.test", unsubscribeUrl: "https://iv.test/arte/baja?u=1&t=x", lang: "en" });
    expect(en.subject).toBe("1 new open call for you");
    expect(en.text).toContain("Hi, Dante");
    expect(en.text).toContain("NEW FOR YOU");
    expect(en.text).toContain("closes Dec 10");
    expect(en.text).toContain("https://iv.test/arte/en/oportunidades/");
    expect(en.html).toContain("Unsubscribe");
    expect(en.html).not.toMatch(/Hola|para vos|Cierran|cierra el/);
    expect(renderDigestEmail(soon, { name: "", baseUrl: "https://iv.test", unsubscribeUrl: "u", lang: "en" }).subject).toBe("1 call closing in the coming weeks");
    // a call with no closing date says its state, translated
    const undated = { nuevas: [{ ...d.nuevas[0], program: { ...d.nuevas[0].program, closes_at: null }, state: { label: "abierta" as const, text: "Cierra mañana" } }], cierran: [], ultimos: [] };
    expect(renderDigestEmail(undated, { name: "", baseUrl: "https://iv.test", unsubscribeUrl: "u", lang: "en" }).text).toContain("Closes tomorrow");
  });
});

describe("the calls in their last days", () => {
  const late = (id: string) => r(id, { first_seen_at: "2026-10-01T00:00:00Z", closes_at: "2026-12-02", organizer: "A & B" }, 10);
  const best = Array.from({ length: 5 }, (_, i) => r(`m${i}`, { first_seen_at: "2026-10-01T00:00:00Z", closes_at: "2026-12-15" }, 90));
  const mail = (list: Ranked[], lang: "es" | "en" = "es") => renderDigestEmail(buildDigest(list, SINCE, TODAY)!, { name: "Ana", baseUrl: "https://iv.test", unsubscribeUrl: "u", lang });

  it("go last, one line each with its link, and say they may not all fit", () => {
    const m = mail([...best, late("<tarde>")]);
    expect(m.text).toContain("ÚLTIMOS DÍAS\nCierran en tres días o menos. Puede que no todas sean para vos.\n- <tarde> · A & B · cierra el 2 dic\n  https://iv.test/arte/oportunidades/%3Ctarde%3E");
    expect(m.text.indexOf("ÚLTIMOS DÍAS")).toBeGreaterThan(m.text.indexOf("CIERRAN PRONTO"));
    expect(m.html).toContain("&lt;tarde&gt;</a> · A &amp; B · cierra el 2 dic");
    expect(mail([...best, late("x")], "en").text).toContain("LAST DAYS\nThey close within three days. They may not all be right for you.");
  });

  it("count in the subject, and include one that closes today", () => {
    const today = r("hoy", { first_seen_at: "2026-10-01T00:00:00Z", closes_at: TODAY }, 5, "cierra hoy");
    expect(buildDigest([...best, today], SINCE, TODAY)!.ultimos.map((x) => x.program.id)).toEqual(["hoy"]);
    expect(mail([...best, today, late("x")]).subject).toBe("7 cierres en las próximas semanas");
  });

  it("do not repeat a new call that also closes within three days", () => {
    const fresh = r("nueva", { first_seen_at: "2026-11-24T10:00:00Z", closes_at: "2026-12-01" }, 5);
    const d = buildDigest([...best, fresh], SINCE, TODAY)!;
    expect([d.nuevas.map((x) => x.program.id), d.ultimos]).toEqual([["nueva"], []]);
  });

  it("leave no heading when there are none", () => {
    expect(mail(best).text + mail(best).html).not.toMatch(/últimos días/i);
  });
});

describe("the reason each call carries", () => {
  const why = (reasons: string[], id = "c"): Ranked => ({ ...r(id, { first_seen_at: "2026-11-24T10:00:00Z", closes_at: "2026-12-10" }), reasons });
  const mail = (list: Ranked[], lang: "es" | "en" = "es") => renderDigestEmail(buildDigest(list, SINCE, TODAY)!, { name: "Ana", baseUrl: "https://iv.test", unsubscribeUrl: "u", lang });
  const REASONS = ["Buen tipo de oportunidad para tu momento de carrera", "Programa de referencia internacional", "Conecta con tu obra: archivo", "Cierra hoy"];

  it("is one line, the one that says most about this artist, in text and html", () => {
    const m = mail([why(REASONS)]);
    expect(m.text).toContain("- c · Org · cierra el 10 dic\n  Conecta con tu obra: archivo\n  https://iv.test");
    expect(m.html).toContain("Conecta con tu obra: archivo");
    expect(m.text + m.html).not.toMatch(/Buen tipo|referencia internacional|Cierra hoy/);
  });

  it("is in the mail's language and escaped", () => {
    const m = mail([why(["Pasó por acá alguien de práctica parecida a la tuya: <i>Ana</i>"])], "en");
    expect(m.text).toContain("Someone with a practice like yours has been here: <i>Ana</i>");
    expect(m.html).toContain("has been here: &lt;i&gt;Ana&lt;/i&gt;");
  });

  it("is left out, with no empty line, when nothing but the date speaks for the call", () => {
    const m = mail([why(["Cierra hoy", "Llegás justo: necesitás ~9 días"])]);
    expect(m.text).toContain("cierra el 10 dic\n  https://iv.test");
  });

  it("is never a reason against: calls of another discipline are not mailed, new or closing", () => {
    const d = buildDigest([why(["Es de literatura, no de artes visuales"], "a"), { ...why(["Pide cerámica, que no vemos en tu obra"], "b"), program: programa({ id: "b", closes_at: "2026-12-05" }) }, why([], "c")], SINCE, TODAY)!;
    expect([...d.nuevas, ...d.cierran].map((x) => x.program.id)).toEqual(["c"]);
  });
});

describe("bestReason", () => {
  const ctx = (o: Partial<MatchContext> = {}): MatchContext => ({ profile: perfil({ mediums: ["fotografía"], themes: [] }), works: [], cv: [], statement: "", appliedProgramIds: new Set(), now: new Date("2026-11-30T15:00:00Z"), ...o });
  const best = (c: MatchContext, o: Parameters<typeof programa>[0]) => bestReason(rankPrograms(c, [programa(o)])[0].reasons);

  it("picks, from what the ranking really says, people first, then their spaces, their work, and only then the call itself", () => {
    const similar = new Map([["n1", { id: "n1", name: "Ana Paz", score: 0.6, disciplines: ["fotografia"] }]]);
    const all = { alumni_node_ids: ["n1"], organizer: "Acéfala Galería", discipline: "Fotografía", cost: "funded" as const, type: "Residencia" };
    const full = { similar, disciplines: ["fotografia"], disciplinesSure: true, sceneNames: new Set(["Acéfala"]) };
    expect(best(ctx(full), all)).toMatch(/Ana Paz$/);
    expect(best(ctx({ ...full, similar: undefined }), all)).toMatch(/^La organiza Acéfala/);
    expect(best(ctx({ ...full, similar: undefined, sceneNames: undefined }), all)).toBe("Es para tu disciplina: fotografía");
    expect(best(ctx(), { cost: "funded", type: "Residencia" })).toMatch(/^Con apoyo económico/);
    expect(best(ctx(), { type: "Residencia" })).toMatch(/^Buen tipo de oportunidad/);
  });

  it("says art and technology only when both are: an installation is not technology, nor is a 'candidato' data", () => {
    const said = (mediums: string[], o: Parameters<typeof programa>[0]) => rankPrograms(ctx({ profile: perfil({ mediums, themes: [] }) }), [programa(o)])[0];
    const tech = { digital_focus: true, description: "Residencia de arte y tecnología." };
    expect(said(["arte textil", "instalación"], tech).reasons.join()).not.toContain("tecnología");
    expect(said(["arte digital"], { description: "Los candidatos presentan una instalación." }).reasons.join()).not.toContain("tecnología");
    // [real call] flagged by the pipeline only because it is held online
    expect(said(["arte digital"], { name: "MANGLAR", digital_focus: true, discipline: "Artes Visuales · Arte y tecnología", description: "Convocatoria para el Programa MANGLAR Virtual 2027" }).reasons.join()).not.toContain("tecnología");
    expect(said(["arte digital"], { name: "Prix Ars Electronica", digital_focus: true, source: "curaduría + verificación web" }).reasons.join()).toContain("tecnología");
    expect(said(["arte digital"], tech).reasons).toContain("Tiene foco en arte y tecnología, como tu obra");
    expect(said(["instalación"], tech).score).toBe(said(["arte digital"], tech).score);   // only the sentence: the weights were tested as they are
  });

  it.each([
    [/^Conecta con tu obra: archivo/, { profile: perfil({ mediums: [], themes: ["archivo"], career_stage: "established" }), statement: "memoria barrio costura familia" }, { description: "Obras sobre archivo." }],
    [/^Tiene foco/, { profile: perfil({ mediums: ["arte digital"], themes: [] }) }, { name: "Premio de Arte Digital" }],
    [/^Programa de referencia/, {}, { name: "Rijksakademie Residency" }],
    [/^Referencia en la escena/, {}, { name: "Premio Klemm", organizer: "Fundación Klemm" }],
    [/^Sin costo/, {}, { cost: "free" as const }],
  ])("recognises the sentence as the ranking writes it: %s", (want, c, o) => { expect(best(ctx(c), o)).toMatch(want); });

  it("is null when the only thing to say is when it closes or that it is not for them", () => {
    expect(bestReason(["Cierra hoy", "Abre pronto: podés prepararla con tiempo", "Es de danza, no de artes visuales"])).toBeNull();
  });
});

describe("unsubscribe token", () => {
  it("is valid only for the user it was made for", () => {
    const t = unsubscribeToken("user-1", "secret");
    expect(validUnsubscribe("user-1", t, "secret")).toBe(true);
    expect(validUnsubscribe("user-2", t, "secret")).toBe(false);
    expect(validUnsubscribe("user-1", t, "other")).toBe(false);
    expect(validUnsubscribe("user-1", "", "secret")).toBe(false);
  });
});
