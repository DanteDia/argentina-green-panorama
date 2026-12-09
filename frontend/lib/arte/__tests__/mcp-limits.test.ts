import { describe, expect, it } from "vitest";
import { allowCall, CALLS_PER_MINUTE, claimImageFetch, IMAGES_PER_DAY } from "../mcp/limits";
import { addWorkImageFromUrl } from "../mcp/tools";
import { stubDb } from "./db-stub";

describe("allowCall", () => {
  it("allows 60 calls a minute per token, then refuses until the minute passes", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < CALLS_PER_MINUTE; i++) expect(allowCall("tok-a", t0 + i)).toBe(true);
    expect(allowCall("tok-a", t0 + 100)).toBe(false);
    expect(allowCall("tok-b", t0 + 100)).toBe(true);   // another token has its own count
    expect(allowCall("tok-a", t0 + 60_001)).toBe(true);
  });
});

describe("claimImageFetch", () => {
  it("counts per day on the token row and stops at 200", async () => {
    const now = new Date("2026-12-09T15:00:00Z");
    const { db, tables } = stubDb({ arte_mcp_tokens: [{ token_hash: "h", day: "2026-12-08", day_count: 200 }] });
    expect(await claimImageFetch(db, "h", now)).toBe(true);   // a new day starts at zero
    expect(tables.arte_mcp_tokens[0]).toMatchObject({ day: "2026-12-09", day_count: 1 });
    tables.arte_mcp_tokens[0].day_count = IMAGES_PER_DAY;
    expect(await claimImageFetch(db, "h", now)).toBe(false);
    expect(await claimImageFetch(db, "unknown", now)).toBe(false);
  });
});

describe("add_work_image_from_url", () => {
  const jpeg = Buffer.from("jpeg");
  it("stores the image in the artist's folder and appends it to their work", async () => {
    const { db, tables, uploads } = stubDb({ arte_works: [{ id: "w1", user_id: "a", title: "Obra", images: ["a/works/old.jpg"] }] });
    const out = await addWorkImageFromUrl(db, "a", { work_id: "w1", url: "https://x.example/a.jpg" }, async () => jpeg);
    expect(uploads).toHaveLength(1);
    expect(uploads[0].bucket).toBe("arte-private");
    expect(uploads[0].path).toMatch(/^a\/works\/[0-9a-f-]{36}\.jpg$/);
    expect(tables.arte_works[0].images).toEqual(["a/works/old.jpg", uploads[0].path]);
    expect(out.images).toBe(2);
  });

  it("refuses another artist's work before fetching anything", async () => {
    const { db, tables, uploads } = stubDb({ arte_works: [{ id: "w1", user_id: "b", title: "Obra", images: [] }] });
    let fetched = false;
    await expect(addWorkImageFromUrl(db, "a", { work_id: "w1", url: "https://x.example/a.jpg" }, async () => { fetched = true; return jpeg; })).rejects.toThrow(/not found/i);
    expect(fetched).toBe(false);
    expect(uploads).toHaveLength(0);
    expect(tables.arte_works[0].images).toEqual([]);
  });
});
