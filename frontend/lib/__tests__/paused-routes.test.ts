import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// The old products (green map, event map) are paused: their pages stay up, the routes behind their buttons answer 410.
const touched: string[] = vi.hoisted(() => []);
const spy = vi.hoisted(() => (name: string) => new Proxy({}, {
  get: (_t, key) => (...args: unknown[]) => { touched.push(`${name}.${String(key)}(${String(args[0])})`); throw new Error("touched"); },
}));

vi.mock("@/lib/supabase", () => ({ supabase: spy("supabase") }));
vi.mock("@/lib/genlayer", () => {
  const call = (name: string) => async () => { touched.push(`genlayer.${name}`); return { txHash: "0x0" }; };
  return {
    DEFAULT_MAP_ID: "map", verifyNode: call("verifyNode"), verifySocial: call("verifySocial"), verifyRelationship: call("verifyRelationship"),
    getTransactionStatus: call("getTransactionStatus"), getVerification: call("getVerification"), getRelationshipVerification: call("getRelationshipVerification"),
  };
});

beforeEach(() => {
  touched.length = 0;
  vi.stubEnv("OPENROUTER_API_KEY", "test");
  vi.stubEnv("OUTBOUND_BACKEND_URL", "https://outbound.example.invalid");
  vi.stubGlobal("fetch", async (url: unknown) => { touched.push(`fetch ${url}`); throw new Error("touched"); });
});

// enough for the old code of every route to get past its own checks
const BODY = {
  nodeId: "1", txHash: "0x0", nombre: "A", platform: "website", socialUrl: "https://a.example.invalid", edgeId: "1", nodeAName: "A", nodeBName: "B",
  count: 1, message: "hi", messages: [{ role: "user", content: "hi" }], companyUrl: "https://a.example.invalid",
};
const ROUTES = [
  ["POST", "nodes/verify"], ["POST", "verify"], ["POST", "verify/batch"], ["POST", "verify/social"], ["POST", "verify/relationship"],
  ["GET", "verify/cron"], ["GET", "verify/cron?type=edges"], ["POST", "chat"], ["POST", "event/[slug]/opportunities"],
] as const;

describe("paused routes", () => {
  it.each(ROUTES.flatMap(([m, r]) => (m === "GET" ? [[m, r, "no body", undefined]] : [[m, r, "full body", JSON.stringify(BODY)], [m, r, "empty body", undefined]]) as [string, string, string, string | undefined][]))(
    "%s /api/%s answers 410 and touches nothing (%s)", async (method, route, _case, body) => {
      const mod = await import(path.resolve(__dirname, "../../app/api", route.split("?")[0], "route.ts"));
      const req = new NextRequest(`https://site.example.invalid/api/${route}`, { method, body });
      const res: Response = await mod[method](req, { params: Promise.resolve({ slug: "blockchainrio-2026" }) });
      expect(touched).toEqual([]);
      expect(res.status).toBe(410);
      expect(await res.json()).toEqual({ error: "paused" });
    });

  it("the routes that stay on only read", () => {
    const src = (r: string) => readFileSync(path.resolve(__dirname, "../../app/api", r, "route.ts"), "utf8");
    for (const r of ["activity", "stats", "graph", "event/[slug]/graph", "event/[slug]/intelligence", "verify/status", "verify/result"])
      expect(src(r), r).not.toMatch(/\.(insert|update|upsert|delete)\(|writeContract|openrouter/i);
  });
});

describe("paused pages", () => {
  const read = (f: string) => readFileSync(path.resolve(__dirname, "../..", f), "utf8");
  it("the chat, the matcher and the verify buttons are mounted only when not paused", () => {
    const landing = read("components/landing/PrototypeSection.tsx"), event = read("components/event/EventMapShell.tsx");
    expect(landing).toMatch(/\{!OLD_PRODUCTS_PAUSED && \(\s*<AIChatPanel/);
    expect(landing.match(/<AIChatPanel/g)).toHaveLength(1);
    expect(landing).toContain("onVerify={OLD_PRODUCTS_PAUSED ? undefined : handleVerify}");
    expect(landing).toContain("onSocialAudit={OLD_PRODUCTS_PAUSED ? undefined : handleSocialAudit}");
    expect(landing).not.toContain("onBatchVerify=");
    // both mounts of the event map (phone and desktop) sit inside the one paused branch
    const [before, after] = event.split("{OLD_PRODUCTS_PAUSED ? null : isMobile ? (");
    expect(before).not.toMatch(/<(AIChatPanel|OpportunityPanel)/);
    expect(after.match(/<(AIChatPanel|OpportunityPanel)/g)).toHaveLength(4);
  });
  it("the sidebar says its agents are active only when not paused", () => {
    expect(read("components/FilterSidebar.tsx")).toMatch(/\{!OLD_PRODUCTS_PAUSED && \(\s*<div[^>]*>\s*<span[^>]*\/>\s*<span[^>]*>\{labels\.agentStatus\}/);
  });
  it("the landing does not promise the paused chat", () => {
    expect(read("components/landing/HowItWorksSection.tsx")).not.toMatch(/natural language|lenguaje natural/i);
  });
});
