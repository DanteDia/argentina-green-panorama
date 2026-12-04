import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

function client(results: { data: unknown; error: unknown }[]) {
  const limit = vi.fn(async () => results.shift()!);
  return { sb: { from: () => ({ select: () => ({ limit }) }) } as unknown as SupabaseClient, limit };
}

describe("loadPrograms", () => {
  it("downloads the table once, and never keeps a failed read", async () => {
    vi.resetModules();
    const { loadPrograms } = await import("@/lib/arte/context");
    const bad = client([{ data: null, error: new Error("down") }]);
    await expect(loadPrograms(bad.sb)).rejects.toThrow("down");
    const ok = client([{ data: [{ id: "a" }], error: null }]);
    expect(await loadPrograms(ok.sb)).toEqual([{ id: "a" }]);
    expect(await loadPrograms(ok.sb)).toEqual([{ id: "a" }]);
    expect(ok.limit).toHaveBeenCalledTimes(1);
  });
});
