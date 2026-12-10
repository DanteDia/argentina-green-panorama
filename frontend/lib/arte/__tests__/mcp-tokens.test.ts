import { describe, expect, it } from "vitest";
import { hashToken, newToken, resolveToken } from "../mcp/tokens";
import { stubDb } from "./db-stub";

describe("MCP connector tokens", () => {
  it("hashes a token the same way every time, as sha256 hex", () => {
    const { token, hash } = newToken();
    expect(hashToken(token)).toBe(hash);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);   // 32 bytes as base64url
  });

  it("never draws the same token twice in 1000 draws", () => {
    const seen = new Set(Array.from({ length: 1000 }, () => newToken().token));
    expect(seen.size).toBe(1000);
  });

  it("resolves a live token to its user and marks it used", async () => {
    const { token, hash } = newToken();
    const { db, tables } = stubDb({ arte_mcp_tokens: [{ id: "t1", user_id: "u1", token_hash: hash, revoked_at: null, last_used_at: null }] });
    expect(await resolveToken(db, token)).toBe("u1");
    expect(tables.arte_mcp_tokens[0].last_used_at).toBeTruthy();
  });

  it("returns null for a revoked token and for an unknown one", async () => {
    const live = newToken(), revoked = newToken();
    const { db } = stubDb({ arte_mcp_tokens: [
      { id: "t1", user_id: "u1", token_hash: live.hash, revoked_at: null },
      { id: "t2", user_id: "u2", token_hash: revoked.hash, revoked_at: "2026-12-01T00:00:00Z" },
    ] });
    expect(await resolveToken(db, revoked.token)).toBeNull();
    expect(await resolveToken(db, newToken().token)).toBeNull();
    expect(await resolveToken(db, "")).toBeNull();
    expect(await resolveToken(db, "x".repeat(500))).toBeNull();
  });
});
