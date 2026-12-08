import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const readR2 = vi.fn();
const rpc = vi.fn();
vi.mock("@/lib/arte/r2", () => ({ readR2 }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc } }));

const TYPES = ["expuso_en", "curo"];
const graph = { nodes: [{ id: "a", nombre: "A" }, { id: "b", nombre: "B" }], links: [[0, 1, "curo"]] };
const ask = (q: string) => import("@/app/api/graph/route").then(({ GET }) => GET(new NextRequest(`https://x.test/api/graph?${q}`)));

describe("GET /api/graph, public art map", () => {
  beforeEach(() => { readR2.mockReset(); rpc.mockReset(); });

  it("draws the published map without touching the database when it was made with these arguments", async () => {
    readR2.mockResolvedValue({ args: { p_industries: ["arte"], p_types: TYPES, p_max: 4000, p_slim: true }, data: graph });
    const body = await (await ask(`slim=1&industries=arte&max=4000&types=${TYPES.join(",")}`)).json();
    expect(readR2).toHaveBeenCalledWith("mapa/arte.json");
    expect(rpc).not.toHaveBeenCalled();
    expect(body.nodes.map((n: { id: string }) => n.id)).toEqual(["a", "b"]);
    expect(typeof body.nodes[0].x).toBe("number");
  });

  it("asks the database when the published map was made with other arguments", async () => {
    readR2.mockResolvedValue({ args: { p_industries: ["arte"], p_types: ["curo"], p_max: 4000, p_slim: true }, data: { nodes: [], links: [] } });
    rpc.mockResolvedValue({ data: graph, error: null });
    const body = await (await ask(`slim=1&industries=arte&max=4000&types=${TYPES.join(",")}`)).json();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(body.nodes).toHaveLength(2);
  });

  it("asks the database when R2 fails", async () => {
    readR2.mockRejectedValue(new Error("R2 ficha: 503"));
    rpc.mockResolvedValue({ data: graph, error: null });
    const res = await ask(`slim=1&industries=arte&max=4000&types=${TYPES.join(",")}`);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect((await res.json()).nodes).toHaveLength(2);
  });

  it("never reads R2 for other maps", async () => {
    rpc.mockResolvedValue({ data: { nodes: [], edges: [] }, error: null });
    await ask("industries=green");
    expect(readR2).not.toHaveBeenCalled();
  });
});
