// The artist's personal and ID data (DNI, birth date, address, phones): one owner-only row (RLS), never public, never
// sent to a model. Keys are template field keys (lib/arte/template.ts).
import type { SupabaseClient } from "@supabase/supabase-js";

export async function loadPrivate(supabase: SupabaseClient, userId: string): Promise<Record<string, string>> {
  const { data, error } = await supabase.from("arte_private").select("data").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.data as Record<string, string>) || {};
}

/** Merge `patch` into the stored data; an empty value deletes its key. */
export async function savePrivate(supabase: SupabaseClient, userId: string, patch: Record<string, string>): Promise<void> {
  // ponytail: read-merge-write; only the owner writes this row, so a race loses at most their own concurrent edit
  const data = { ...(await loadPrivate(supabase, userId)) };
  for (const [k, v] of Object.entries(patch)) {
    if (v.trim()) data[k] = v.trim(); else delete data[k];
  }
  const { error } = await supabase.from("arte_private").upsert({ user_id: userId, data, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}
