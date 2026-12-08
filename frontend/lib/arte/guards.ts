import { MAX_BULK, UNTITLED, YEAR } from "./works";
import { BlockList, isIP } from "node:net";
import type { ArteProfile } from "./types";

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const)
  blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) blocked.addSubnet(net, bits, "ipv6");

/** True only for routable public IPs: server-side fetches of user URLs must never reach internal networks. */
export function isPublicAddress(ip: string): boolean {
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  const addr = mapped ?? ip;
  const v = isIP(addr);
  if (!v) return false;
  return !blocked.check(addr, v === 4 ? "ipv4" : "ipv6");
}

/** Storage paths a user may reference: only their own folder. */
export const ownPaths = (paths: string[], userId: string) => paths.filter((p) => p.startsWith(`${userId}/`) && !p.includes(".."));

export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

const PROFILE_FIELDS = ["name", "birth_year", "birth_place", "base_city", "website", "instagram", "email_public", "mediums", "themes", "node_id"] as const;
const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/** Profile fields to save from an import draft: the artist's existing values win, the draft only fills blanks
 *  and adds to lists, so re-running onboarding never overwrites what they curated. */
export function mergeProfile(existing: ArteProfile | null, draft: Partial<ArteProfile>): Partial<ArteProfile> {
  const out: Record<string, unknown> = {};
  for (const k of PROFILE_FIELDS) {
    const have = existing?.[k];
    if (k === "mediums" || k === "themes") out[k] = [...new Set([...((have as string[]) ?? []), ...((draft[k] as string[]) ?? [])])];
    else out[k] = !empty(have) ? have : empty(draft[k]) ? null : draft[k];
  }
  return out as Partial<ArteProfile>;
}

/** What the server accepts from the browser for a bulk upload: images in the artist's own folder, with a sane title and year. */
export function cleanWorkItems(items: unknown[], userId: string): { path: string; title: string; year: string | null }[] {
  const out: { path: string; title: string; year: string | null }[] = [];
  for (const raw of Array.isArray(items) ? items : []) {
    const i = (raw ?? {}) as { path?: unknown; title?: unknown; year?: unknown };
    if (typeof i.path !== "string" || !ownPaths([i.path], userId).length) continue;
    const title = typeof i.title === "string" ? i.title.trim().slice(0, 200) : "";
    out.push({ path: i.path, title: title || UNTITLED.title, year: typeof i.year === "string" && YEAR.test(i.year) ? i.year : null });
    if (out.length === MAX_BULK) break;
  }
  return out;
}

/** An http(s) link for a public page, normalised; null for anything else (javascript:, data:, junk). */
export function webLink(raw: string | null | undefined): string | null {
  const s = raw?.trim();
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.href : null;
  } catch { return null; }
}
