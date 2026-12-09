"use server";
import { revalidatePath } from "next/cache";
import { createAdminSupabase, requireUser } from "@/lib/arte/supabase-server";
import { newToken } from "@/lib/arte/mcp/tokens";
import { SITE } from "@/lib/arte/mcp/tools";

const MAX_ACTIVE = 5;

/** Issues a connector URL. The plain token is returned once and never stored: only its hash is.
 *  Inserted with the service role (the table takes no inserts from users), always for the signed-in user. */
export async function createToken(label: string): Promise<{ ok: true; url: string } | { ok: false; error: "limit" | "failed" }> {
  const { user, supabase } = await requireUser();
  const { count } = await supabase.from("arte_mcp_tokens").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("revoked_at", null);
  if ((count ?? 0) >= MAX_ACTIVE) return { ok: false, error: "limit" };
  const { token, hash } = newToken();
  const { error } = await createAdminSupabase().from("arte_mcp_tokens")
    .insert({ user_id: user.id, token_hash: hash, label: label.trim().slice(0, 60) || null });
  if (error) return { ok: false, error: "failed" };
  revalidatePath("/arte/[lang]/(app)/perfil/conectar", "page");
  return { ok: true, url: `${SITE}/api/arte/mcp/${token}` };
}

/** Revokes one of the user's own tokens (RLS and the column grant allow only revoked_at on their rows). */
export async function revokeToken(id: string): Promise<boolean> {
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("arte_mcp_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/arte/[lang]/(app)/perfil/conectar", "page");
  return !error;
}
