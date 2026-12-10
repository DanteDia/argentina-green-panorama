// Secret connector URLs: https://industriesverified.com/api/arte/mcp/<token>. Only the sha256 of a token is stored;
// whoever holds the URL acts as its artist on the MCP tools, so it is shown once and can be revoked.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** The user id behind a token, or null when it is malformed, unknown or revoked. Also stamps last_used_at.
 *  `db` is the service-role client: the caller has no session. */
export async function resolveToken(db: SupabaseClient, token: string): Promise<string | null> {
  if (!TOKEN.test(token)) return null;
  const hash = hashToken(token);
  const { data, error } = await db.from("arte_mcp_tokens").select("id, user_id, token_hash, revoked_at").eq("token_hash", hash).maybeSingle();
  if (error || !data || data.revoked_at) return null;
  // the lookup already matched on the hash; compare again in constant time so the answer never depends on string timing
  const a = Buffer.from(String(data.token_hash), "hex"), b = Buffer.from(hash, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  await db.from("arte_mcp_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return data.user_id as string;
}
