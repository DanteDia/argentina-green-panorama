// The first products of this site (the green map and the event map) are paused by the owner since 2026-12-12.
// Their pages stay up, read-only: the maps, filters and details work, and everything that verified, chatted or matched is off.
// The code is kept. Before turning this back to false, review each route it covers as if it were new.
export const OLD_PRODUCTS_PAUSED: boolean = true;

/** The answer of a paused route, or null when it is not paused. Call it before reading the request. */
export function pausedAnswer(): Response | null {
  return OLD_PRODUCTS_PAUSED ? Response.json({ error: "paused" }, { status: 410 }) : null;
}
