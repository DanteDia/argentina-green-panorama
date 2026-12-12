import "server-only";
import { createAdminSupabase } from "./supabase-server";
import type { ArteEvent } from "./types";
import type { Place } from "./hoy";

/** Where the events' venues are. contact_info is closed to the artist's own client: only the city is read from it. */
export async function venuePlaces(events: Pick<ArteEvent, "venue_node_id">[]): Promise<Map<string, Place>> {
  const ids = [...new Set(events.map((e) => e.venue_node_id).filter((x): x is string => !!x))];
  if (!ids.length) return new Map();
  const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100)); // a long id list overflows the URL
  const admin = createAdminSupabase();
  const pages = await Promise.all(chunks.map((c) => admin.from("nodes").select("id, region, city:contact_info->>ig_ciudad").in("id", c)));
  for (const { error } of pages) if (error) console.error("[arte/hoy] venue places:", error.message);
  return new Map(pages.flatMap(({ data }) => data ?? []).map((n) => [n.id as string, { region: n.region, city: n.city } as Place]));
}
