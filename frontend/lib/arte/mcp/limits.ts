// Brakes for a runaway chat loop, not billing: 60 tool calls a minute per token, counted in this instance's memory,
// and 200 image fetches a day per token, counted on the token row.
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayAR } from "../dates";

export const CALLS_PER_MINUTE = 60;
export const IMAGES_PER_DAY = 200;

const windows = new Map<string, number[]>();

/** True when this token may make another call now; records the call. */
export function allowCall(key: string, now = Date.now()): boolean {
  const recent = (windows.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= CALLS_PER_MINUTE) { windows.set(key, recent); return false; }
  recent.push(now);
  windows.set(key, recent);
  if (windows.size > 5000) for (const [k, v] of windows) if (!v.some((t) => now - t < 60_000)) windows.delete(k);   // keep the map small
  return true;
}

/** Claims one image fetch for today on the token row; false once the day's 200 are used.
 *  ponytail: read-then-write, so two parallel calls can both pass at 199. Enough for a brake; make it an RPC if it must be exact. */
export async function claimImageFetch(db: SupabaseClient, tokenHash: string, now = new Date()): Promise<boolean> {
  const day = todayAR(now);
  const { data, error } = await db.from("arte_mcp_tokens").select("day, day_count").eq("token_hash", tokenHash).maybeSingle();
  if (error || !data) return false;
  const used = data.day === day ? Number(data.day_count) || 0 : 0;
  if (used >= IMAGES_PER_DAY) return false;
  const { error: e } = await db.from("arte_mcp_tokens").update({ day, day_count: used + 1 }).eq("token_hash", tokenHash);
  return !e;
}
