import { describe, expect, it } from "vitest";
import { createMcpHandler } from "mcp-handler";
import { INSTRUCTIONS, registerTools, SERVER_INFO } from "../mcp/server";
import { stubDb } from "./db-stub";

const HEADERS = { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" };

async function rpc(handler: (r: Request) => Promise<Response>, method: string, params: Record<string, unknown> = {}) {
  const res = await handler(new Request("http://localhost/api/arte/mcp/x", { method: "POST", headers: HEADERS, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }));
  const body = await res.text();
  // a streamable-HTTP answer may come as JSON or as one SSE event
  const json = body.trim().startsWith("{") ? body : body.split("\n").find((l) => l.startsWith("data:"))!.slice(5);
  return { status: res.status, msg: JSON.parse(json) };
}

function serverFor(userId: string, tables: Parameters<typeof stubDb>[0]) {
  const { db } = stubDb(tables);
  return createMcpHandler((s) => registerTools(s, db, userId, `hash-${userId}-${Math.random()}`), { serverInfo: SERVER_INFO, instructions: INSTRUCTIONS });
}

describe("MCP server", () => {
  it("answers initialize with the bilingual instructions and lists the tools", async () => {
    const h = serverFor("a", {});
    const init = await rpc(h, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    expect(init.status).toBe(200);
    expect(init.msg.result.instructions).toContain("ask them to confirm");
    expect(init.msg.result.instructions).toContain("pedile que lo confirme");
    const list = await rpc(h, "tools/list");
    expect(list.msg.result.tools.map((t: { name: string }) => t.name).sort()).toEqual([
      "add_cv_items", "add_work_image_from_url", "create_work", "escena_status", "get_call", "get_profile", "get_upload_link", "list_calls", "list_works", "update_profile", "update_work",
    ]);
  });

  it("runs a tool as the token's artist only", async () => {
    const h = serverFor("a", { arte_works: [{ id: "wa", user_id: "a", title: "Mía", images: [] }, { id: "wb", user_id: "b", title: "Ajena", images: [] }] });
    const r = await rpc(h, "tools/call", { name: "list_works", arguments: {} });
    const out = JSON.parse(r.msg.result.content[0].text);
    expect(out.works.map((w: { id: string }) => w.id)).toEqual(["wa"]);
    const bad = await rpc(h, "tools/call", { name: "update_work", arguments: { id: "wb", title: "x" } });
    expect(bad.msg.result.isError).toBe(true);
  });
});
