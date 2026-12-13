import { describe, expect, it } from "vitest";
import { addCvItems, createWork, escenaStatus, getCall, getProfile, getUploadLink, listWorks, updateProfile, updateWork } from "../mcp/tools";
import type { History } from "../history";
import { stubDb, type Call } from "./db-stub";
import { checkUploadCode, claimUploadUrls, consumeUploadCode } from "../mcp/upload";
import { hashToken } from "../mcp/tokens";

const A = "user-a", B = "user-b";
const profile = (user_id: string, extra: Record<string, unknown> = {}) => ({
  user_id, name: "Ana Pérez", slug: "ana-perez", base_city: "Rosario", birth_year: 1990, website: "https://ana.example", instagram: "ana",
  mediums: ["pintura"], themes: ["paisaje"], nationality: "AR", residence: "AR", career_stage: "emerging", ...extra,
});
const work = (id: string, user_id: string, extra: Record<string, unknown> = {}) => ({
  id, user_id, title: "Obra", year: "2024", technique: null, dimensions: null, series: null, description: null, concept: null, link: null,
  images: [], sort: 1, public: false, ...extra,
});
/** Every query a handler sends to a user-owned table must be scoped to that user. */
const scoped = (calls: Call[], userId: string) =>
  calls.filter((c) => c.table.startsWith("arte_") && !["arte_programs"].includes(c.table) && c.op !== "insert" && c.op !== "upsert")
    .every((c) => c.filters.some(([op, col, v]) => op === "eq" && col === "user_id" && v === userId));

describe("update_work", () => {
  it("refuses another artist's work and leaves it untouched", async () => {
    const { db, tables, calls } = stubDb({ arte_works: [work("w-b", B, { title: "De B" })] });
    await expect(updateWork(db, A, { id: "w-b", title: "Robada" })).rejects.toThrow(/not found/i);
    expect(tables.arte_works[0].title).toBe("De B");
    expect(scoped(calls, A)).toBe(true);
  });

  it("updates only the fields given, trimmed, on the artist's own work", async () => {
    const { db, tables } = stubDb({ arte_works: [work("w-a", A, { technique: "Óleo" })] });
    const out = await updateWork(db, A, { id: "w-a", dimensions: "  100 x 80 cm  ", series: "   " });
    expect(out.dimensions).toBe("100 x 80 cm");
    expect(tables.arte_works[0].technique).toBe("Óleo");
    expect(tables.arte_works[0].series).toBeNull();   // an empty value clears, never stores whitespace
  });
});

describe("create_work", () => {
  it("drops a javascript: link, caps the title and the texts", async () => {
    const { db, tables } = stubDb();
    const out = await createWork(db, A, { title: "x".repeat(500), link: "javascript:alert(1)", concept: "c".repeat(9000), year: "2023" });
    expect(out.title).toHaveLength(200);
    expect(tables.arte_works[0].link).toBeNull();
    expect((tables.arte_works[0].concept as string).length).toBe(4000);
    expect(tables.arte_works[0].user_id).toBe(A);
    expect(tables.arte_works[0].images).toEqual([]);
  });

  it("keeps a good link and names an untitled work", async () => {
    const { db, tables } = stubDb();
    await createWork(db, A, { title: "  ", link: "ana.example/obra", year: "hace mucho" });
    expect(tables.arte_works[0].link).toBe("https://ana.example/obra");
    expect(tables.arte_works[0].title).toBe("Obra sin título");
    expect(tables.arte_works[0].year).toBeNull();
  });
});

describe("list_works", () => {
  it("lists only the artist's own works", async () => {
    const { db, calls } = stubDb({ arte_works: [work("w-a", A), work("w-b", B)] });
    const out = await listWorks(db, A);
    expect(out.works.map((w) => w.id)).toEqual(["w-a"]);
    expect(scoped(calls, A)).toBe(true);
  });
});

describe("add_cv_items", () => {
  it("skips an entry with the same kind and title, ignoring case, and duplicates within the batch", async () => {
    const { db, tables } = stubDb({ arte_cv_items: [{ id: "c1", user_id: A, kind: "solo", title: "Luz Mala", year: "2022" }] });
    const out = await addCvItems(db, A, { items: [
      { kind: "solo", title: "  luz mala ", year: "2023" },
      { kind: "group", title: "Luz Mala" },
      { kind: "prize", title: "Salón Nacional", org: "Palais de Glace", year: "2021" },
      { kind: "prize", title: "SALÓN NACIONAL" },
    ] });
    expect(out).toEqual({ added: 2, skipped: 2 });
    const added = tables.arte_cv_items.slice(1);
    expect(added.map((c) => c.kind)).toEqual(["group", "prize"]);
    expect(added.every((c) => c.user_id === A && c.source === "mcp" && c.confirmed === true)).toBe(true);
  });

  it("calling it twice adds nothing the second time", async () => {
    const { db, tables } = stubDb();
    const items = [{ kind: "education" as const, title: "IUNA", year: "2010", until: "2014" }];
    await addCvItems(db, A, { items });
    expect(await addCvItems(db, A, { items })).toEqual({ added: 0, skipped: 1 });
    expect(tables.arte_cv_items).toHaveLength(1);
  });

  it("only compares against the artist's own CV", async () => {
    const { db, tables } = stubDb({ arte_cv_items: [{ id: "c1", user_id: B, kind: "solo", title: "Luz Mala" }] });
    expect(await addCvItems(db, A, { items: [{ kind: "solo", title: "Luz Mala" }] })).toEqual({ added: 1, skipped: 0 });
    expect(tables.arte_cv_items[1].user_id).toBe(A);
  });
});

describe("profile", () => {
  it("get_profile reads only the artist's own public fields", async () => {
    const { db, calls } = stubDb({ arte_profiles: [profile(B, { name: "Bea" }), profile(A)] });
    const out = await getProfile(db, A);
    expect(out.name).toBe("Ana Pérez");
    expect(out).not.toHaveProperty("birth_year");
    expect(scoped(calls, A)).toBe(true);
  });

  it("update_profile writes the artist's own row, keeps what is not given, and saves a statement as a new version", async () => {
    const { db, tables } = stubDb({ arte_profiles: [profile(A), profile(B, { name: "Bea" })], arte_texts: [{ user_id: A, kind: "statement", lang: "es", body: "viejo", version: 2, application_id: null }] });
    await updateProfile(db, A, { base_city: " Córdoba ", website: "javascript:x", texts: [{ kind: "statement", lang: "es", body: "nuevo statement" }] });
    const a = tables.arte_profiles.find((p) => p.user_id === A)!;
    expect(a.base_city).toBe("Córdoba");
    expect(a.website).toBeNull();
    expect(a.name).toBe("Ana Pérez");
    expect(tables.arte_profiles.find((p) => p.user_id === B)!.name).toBe("Bea");
    const st = tables.arte_texts.filter((t) => t.kind === "statement");
    expect(st.at(-1)).toMatchObject({ user_id: A, body: "nuevo statement", version: 3 });
  });

  it("update_profile renames without changing the public portfolio link", async () => {
    const { db, tables } = stubDb({ arte_profiles: [profile(A)] });
    await updateProfile(db, A, { name: "Ana P. Rossi" });
    expect(tables.arte_profiles.find((p) => p.user_id === A)).toMatchObject({ name: "Ana P. Rossi", slug: "ana-perez" });
  });
});

describe("escena_status", () => {
  it("lists the statement as missing when it is empty, counts works and points to the next steps", async () => {
    const { db, calls } = stubDb({
      arte_profiles: [profile(A)],
      arte_works: [work("w1", A, { images: ["a/works/1.jpg"], technique: "Óleo", dimensions: "10 x 10 cm" }), work("w2", A), work("w3", B)],
      arte_cv_items: [{ id: "c", user_id: A, kind: "solo", title: "X", year: "2020" }],
      arte_texts: [{ user_id: A, kind: "statement", lang: "es", body: "", version: 1, application_id: null }],
    });
    const s = await escenaStatus(db, A);
    expect(s.missing).toContain("statement");
    expect(s.counts).toMatchObject({ works: 2, works_without_images: 1, works_missing_details: 1, cv_items: 1 });
    expect(s.next.length).toBeGreaterThan(0);
    expect(s.next.length).toBeLessThanOrEqual(3);
    expect(s.next.every((n) => n.url.startsWith("https://industriesverified.com/arte/"))).toBe(true);
    expect(scoped(calls, A)).toBe(true);
  });
});

describe("get_call", () => {
  it("returns the call with its requirements and the latest jury, and never reads private data", async () => {
    const { db, calls } = stubDb({
      arte_programs: [{ id: "p1", name: "Salón", requirements: { cv: true, images_n: 5 }, eligibility: {}, closes_at: "2099-01-10", opens_at: null, window_text: null, url: "https://salon.example" }],
      arte_profiles: [profile(A)],
    });
    const history = { editions: [{ year: "2025", jury: [{ name: "Jurado Uno", context: ["Curó X"] }], awarded: [], selected: [] }], latestJuryYear: "2025" } as unknown as History;
    const out = await getCall(db, A, { id: "p1" }, async () => history);
    expect(out.requirements).toEqual({ cv: true, images_n: 5 });
    expect(out.unknown).toEqual({ eligibility: "We have not read its guidelines yet: check the official guidelines." });   // an empty list is not "anyone can apply"
    expect(out.guidelines_read).toBe(false);
    expect(out.who_can_apply).toEqual([]);
    expect(out.jury).toEqual({ year: "2025", people: [{ name: "Jurado Uno", context: ["Curó X"] }] });
    expect(out.url).toBe("https://industriesverified.com/arte/oportunidades/p1");
    expect(calls.some((c) => c.table === "arte_private")).toBe(false);
    const { db: other } = stubDb({
      arte_programs: [{ id: "p2", name: "Beca", requirements: { fee: { amount: 10, currency: "USD" } }, eligibility: { nationality: ["ES"], residence: ["ES"] }, closes_at: "2099-01-10", opens_at: null, window_text: null, url: "https://beca.example" }],
      arte_profiles: [profile(A)],
    });
    const second = await getCall(other, A, { id: "p2" }, async () => null);
    expect(second.who_can_apply).toEqual(["Nationality: Spain, or living in: Spain"]);   // alternatives: the raw lists read as both
    expect(Object.keys(second.unknown)).toEqual(["requirements"]);   // a fee alone does not say what to send
    await expect(getCall(db, A, { id: "nope" }, async () => null)).rejects.toThrow(/not found/i);
  });
});

describe("one-time upload link", () => {
  const T0 = new Date("2026-12-09T12:00:00Z");
  const later = (min: number) => new Date(T0.getTime() + min * 60_000);
  const setup = () => stubDb({
    arte_mcp_tokens: [{ id: "t1", user_id: A, token_hash: "hash-a", revoked_at: null }],
    arte_works: [work("w-a", A, { title: "Río", images: ["user-a/works/old.jpg"] }), work("w-b", B)],
  });

  it("is bound to the artist's own work and refused for someone else's", async () => {
    const { db } = setup();
    await expect(getUploadLink(db, A, { work_id: "w-b" }, "hash-a", T0)).rejects.toThrow(/not found/i);
    const { url, expires_at } = await getUploadLink(db, A, { work_id: "w-a" }, "hash-a", T0);
    expect(url).toMatch(/^https:\/\/industriesverified\.com\/arte\/subir\/[A-Za-z0-9_-]{43}$/);
    expect(expires_at).toBe(later(30).toISOString());
  });

  it("stores only the code's hash", async () => {
    const { db, tables } = setup();
    const { url } = await getUploadLink(db, A, { work_id: "w-a" }, "hash-a", T0);
    const code = url.split("/").pop()!;
    expect(tables.arte_mcp_tokens[0].upload_code_hash).toBe(hashToken(code));
    expect(JSON.stringify(tables.arte_mcp_tokens)).not.toContain(code);
  });

  it("works once: a second use is refused, and the paths must be in the artist's folder", async () => {
    const { db, tables } = setup();
    const code = (await getUploadLink(db, A, { work_id: "w-a" }, "hash-a", T0)).url.split("/").pop()!;
    expect(await checkUploadCode(db, code, later(5))).toEqual({ userId: A, workId: "w-a", title: "Río" });
    const out = await consumeUploadCode(db, code, ["user-a/works/new.jpg", "user-b/works/x.jpg", "user-a/../user-b/y.jpg"], later(6));
    expect(out).toEqual({ added: 1, title: "Río" });
    expect(tables.arte_works[0].images).toEqual(["user-a/works/old.jpg", "user-a/works/new.jpg"]);
    expect(await checkUploadCode(db, code, later(7))).toBeNull();
    expect(await consumeUploadCode(db, code, ["user-a/works/again.jpg"], later(7))).toBeNull();
    expect(tables.arte_works[0].images).toHaveLength(2);
  });

  it("hands out upload URLs once per code, and a new link can ask again", async () => {
    const { db } = setup();
    const code = (await getUploadLink(db, A, { work_id: "w-a" }, "hash-a", T0)).url.split("/").pop()!;
    expect(await claimUploadUrls(db, code, later(1))).toBe(true);
    expect(await claimUploadUrls(db, code, later(2))).toBe(false);
    const next = (await getUploadLink(db, A, { work_id: "w-a" }, "hash-a", later(3))).url.split("/").pop()!;
    expect(await claimUploadUrls(db, next, later(4))).toBe(true);
  });

  it("never takes a work past 20 images", async () => {
    const { db, tables } = setup();
    tables.arte_works[0].images = Array.from({ length: 19 }, (_, i) => `user-a/works/${i}.jpg`);
    const code = (await getUploadLink(db, A, { work_id: "w-a" }, "hash-a", T0)).url.split("/").pop()!;
    const out = await consumeUploadCode(db, code, ["user-a/works/n1.jpg", "user-a/works/n2.jpg"], later(1));
    expect(out?.added).toBe(1);
    expect(tables.arte_works[0].images).toHaveLength(20);
  });

  it("expires after 30 minutes", async () => {
    const { db, tables } = setup();
    const code = (await getUploadLink(db, A, { work_id: "w-a" }, "hash-a", T0)).url.split("/").pop()!;
    expect(await checkUploadCode(db, code, later(31))).toBeNull();
    expect(await consumeUploadCode(db, code, ["user-a/works/new.jpg"], later(31))).toBeNull();
    expect(tables.arte_works[0].images).toHaveLength(1);
  });

  it("stops working when its connection is revoked", async () => {
    const { db, tables } = setup();
    const code = (await getUploadLink(db, A, { work_id: "w-a" }, "hash-a", T0)).url.split("/").pop()!;
    tables.arte_mcp_tokens[0].revoked_at = later(1).toISOString();
    expect(await checkUploadCode(db, code, later(2))).toBeNull();
    expect(await checkUploadCode(db, "garbage", later(2))).toBeNull();
  });
});
