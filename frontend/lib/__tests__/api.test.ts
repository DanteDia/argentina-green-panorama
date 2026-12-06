import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGraph } from "../api";

afterEach(() => vi.unstubAllGlobals());

describe("fetchGraph slim", () => {
  it("asks for the slim graph and turns [source, target, type] back into edges between node ids", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({
      nodes: [{ id: "a", nombre: "A" }, { id: "b", nombre: "B" }, { id: "c", nombre: "C" }],
      links: [[0, 2, "expuso_en"], [1, 0, "curo"]],
    })));
    vi.stubGlobal("fetch", fetch);
    const g = await fetchGraph(["arte"], 4000, ["expuso_en", "curo"], true);
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toContain("slim=1");
    expect(g.edges.map((e) => [e.source_id, e.target_id, e.relationship_type])).toEqual([["a", "c", "expuso_en"], ["b", "a", "curo"]]);
    expect(new Set(g.edges.map((e) => e.id)).size).toBe(2);
  });
});
