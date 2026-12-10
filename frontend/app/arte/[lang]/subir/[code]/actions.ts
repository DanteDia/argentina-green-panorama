"use server";
import { randomUUID } from "node:crypto";
import { createAdminSupabase } from "@/lib/arte/supabase-server";
import { checkUploadCode, claimUploadUrls, consumeUploadCode } from "@/lib/arte/mcp/upload";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif" };
const MAX_FILES = 10;   // a "use server" file may only export async functions

/** Signed upload URLs into the artist's own folder, one per image, while the code is live. The page has no session:
 *  the code is the credential. Nothing is attached to the work until finishUpload consumes the code.
 *  A code gets its URLs once (at most 10); the bucket takes only images. Files never attached stay as orphans in storage. */
export async function prepareUpload(code: string, types: string[]): Promise<({ path: string; token: string } | null)[] | null> {
  const db = createAdminSupabase();
  const live = await checkUploadCode(db, code);
  if (!live || !(await claimUploadUrls(db, code))) return null;
  const out: ({ path: string; token: string } | null)[] = [];   // one entry per type, in order: null for a type refused
  for (const type of types.slice(0, MAX_FILES)) {
    const ext = EXT[type];
    if (!ext) { out.push(null); continue; }
    const path = `${live.userId}/works/${randomUUID()}.${ext}`;
    const { data, error } = await db.storage.from("arte-private").createSignedUploadUrl(path);
    out.push(!error && data ? { path, token: data.token } : null);
  }
  return out;
}

/** Checks the code again, consumes it, and adds the uploaded paths (only those in the artist's folder) to the work. */
export async function finishUpload(code: string, paths: string[]): Promise<{ added: number; title: string } | null> {
  return consumeUploadCode(createAdminSupabase(), code, Array.isArray(paths) ? paths.slice(0, MAX_FILES) : []);
}
