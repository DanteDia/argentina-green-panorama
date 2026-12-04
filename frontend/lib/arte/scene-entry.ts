import "server-only";
import { escapeLike } from "./guards";
import { igHandle, PRIVATE_PEOPLE, PUBLIC_CATEGORIES } from "./escena";
import type { createAdminSupabase } from "./supabase-server";
import type { ArteProfile } from "./types";

/** The artist's entry in the scene map, only when its Instagram is exactly theirs: never by name, never a namesake.
 *  node_id (set at onboarding, possibly by name, and writable by the artist) is trusted only under the same check. */
export async function sceneEntry(db: ReturnType<typeof createAdminSupabase>, profile: ArteProfile): Promise<string | null> {
  const handle = igHandle(profile.instagram);
  if (!handle) return null;
  const q = db.from("nodes").select("id, ig:contact_info->>instagram").overlaps("industries", ["arte"]).in("categoria", PUBLIC_CATEGORIES.filter((c) => c !== "convocatoria" && c !== "premio" && !PRIVATE_PEOPLE.has(c) && c !== "coleccion"));   // an artist's entry is never a call, a collector's page or a collection
  const { data } = await (profile.node_id ? q.eq("id", profile.node_id) : q.ilike("contact_info->>instagram", `%${escapeLike(handle)}%`).limit(20));
  const hits = (data || []).filter((n) => igHandle(n.ig) === handle);
  if (hits.length === 1) return hits[0].id;
  return profile.node_id && !hits.length ? sceneEntry(db, { ...profile, node_id: null }) : null;   // two entries with one handle: no guess
}
