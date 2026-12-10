// One-time photo upload links (/arte/subir/<code>) for photos that are not online. The code is the only credential, so it
// is stored hashed on the connector's token row, bound to one artist and one work, valid 30 minutes and consumed on use.
// A token holds one code at a time: asking for a new link replaces the previous one.
import type { SupabaseClient } from "@supabase/supabase-js";
import { ownPaths } from "../guards";
import { hashToken, newToken } from "./tokens";

export const UPLOAD_MINUTES = 30;
const CODE = /^[A-Za-z0-9_-]{43}$/;

/** Issues a code for one of the artist's works on their token row. Throws when the work is not theirs. */
export async function issueUploadCode(db: SupabaseClient, userId: string, tokenHash: string, workId: string, now = new Date()) {
  const { data: w } = await db.from("arte_works").select("id, title").eq("id", workId).eq("user_id", userId).maybeSingle();
  if (!w) throw new Error("Work not found");
  const { token: code, hash } = newToken();
  const expires = new Date(now.getTime() + UPLOAD_MINUTES * 60_000).toISOString();
  const { data, error } = await db.from("arte_mcp_tokens").update({ upload_code_hash: hash, upload_work_id: w.id, upload_expires_at: expires, upload_prepared_at: null })
    .eq("token_hash", tokenHash).eq("user_id", userId).select("id").maybeSingle();
  if (error || !data) throw new Error("Could not create the upload link");
  return { code, expires_at: expires, title: w.title as string };
}

async function workOf(db: SupabaseClient, userId: string, workId: string) {
  const { data } = await db.from("arte_works").select("id, title, images").eq("id", workId).eq("user_id", userId).maybeSingle();
  return data as { id: string; title: string; images: string[] | null } | null;
}

/** Who and which work a live code is for, or null (unknown, used, expired, or its connection revoked). Does not consume it. */
export async function checkUploadCode(db: SupabaseClient, code: string, now = new Date()): Promise<{ userId: string; workId: string; title: string } | null> {
  if (!CODE.test(code)) return null;
  const { data: row } = await db.from("arte_mcp_tokens").select("user_id, upload_work_id, revoked_at, upload_expires_at")
    .eq("upload_code_hash", hashToken(code)).is("revoked_at", null).gt("upload_expires_at", now.toISOString()).maybeSingle();
  if (!row?.upload_work_id) return null;
  const w = await workOf(db, row.user_id as string, row.upload_work_id as string);
  return w ? { userId: row.user_id as string, workId: w.id, title: w.title } : null;
}

/** Consumes a live code and appends the uploaded paths that are in the artist's own folder to the work.
 *  The update that clears the code is conditional, so two concurrent uses can't both succeed. Null when the code is not live. */
export async function consumeUploadCode(db: SupabaseClient, code: string, paths: string[], now = new Date()): Promise<{ added: number; title: string } | null> {
  if (!CODE.test(code)) return null;
  const { data: row } = await db.from("arte_mcp_tokens").update({ upload_code_hash: null, upload_expires_at: null })
    .eq("upload_code_hash", hashToken(code)).is("revoked_at", null).gt("upload_expires_at", now.toISOString())
    .select("user_id, upload_work_id").maybeSingle();
  if (!row?.upload_work_id) return null;
  const userId = row.user_id as string;
  const w = await workOf(db, userId, row.upload_work_id as string);
  if (!w) return null;
  // the work keeps at most 20 images, as add_work_image_from_url does
  const room = Math.max(0, 20 - (w.images ?? []).length);
  const add = ownPaths(paths.filter((p) => typeof p === "string"), userId).filter((p) => p.startsWith(`${userId}/works/`)).slice(0, room);
  if (add.length) {
    const { error } = await db.from("arte_works").update({ images: [...(w.images ?? []), ...add] }).eq("id", w.id).eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
  return { added: add.length, title: w.title };
}

/** Marks a live code's upload URLs as handed out, once: true only the first time, so a code can't mint URLs again and
 *  again while it lives. The update is conditional, so two concurrent requests can't both get them. */
export async function claimUploadUrls(db: SupabaseClient, code: string, now = new Date()): Promise<boolean> {
  if (!CODE.test(code)) return false;
  const { data } = await db.from("arte_mcp_tokens").update({ upload_prepared_at: now.toISOString() })
    .eq("upload_code_hash", hashToken(code)).is("revoked_at", null).is("upload_prepared_at", null).gt("upload_expires_at", now.toISOString())
    .select("id").maybeSingle();
  return !!data;
}
