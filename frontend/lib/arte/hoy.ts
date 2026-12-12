import type { ArteEvent } from "./types";
import { formatDay } from "./dates";
import { tr, type Lang } from "./i18n";

/** Where a venue is, as the map knows it: the city on its Instagram profile, and the map's region. */
export type Place = { city?: string | null; region?: string | null };

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const CABA = new Set(["caba", "caba/amba", "buenos aires", "ciudad de buenos aires", "capital federal", "ciudad autonoma de buenos aires"]);
const cityKey = (s: string) => { const c = fold(s.split(",")[0]); return CABA.has(c) ? "caba" : c; };
// the profile's city wins: some galleries on the map are the branch or the namesake of one abroad
const inArgentina = ({ city, region }: Place) =>
  city?.trim() ? /,\s*argentina\s*$/.test(fold(city)) : !!region && region !== "Internacional" && !region.includes(",");
// rows from before the pipeline read captions carry the post's date as if it were the show's
const readFromCaption = (e: ArteEvent) => !!e.source?.includes("leída del texto");

/** Open today or opening later. A show that opened before today with no known end may be over: it does not count. */
const isOnOrComing = (e: ArteEvent, today: string) => (e.ends_on ? e.ends_on >= today : !!e.starts_on && e.starts_on >= today);

/** The shows for Today: venues in the artist's scene, then in their city, then in the rest of Argentina. */
export function showsForToday(events: ArteEvent[], me: { scene: Set<string>; city: string | null }, places: Map<string, Place>, today: string, max = 6): ArteEvent[] {
  const scene = new Set([...me.scene].map(fold));
  const mine = me.city ? cityKey(me.city) : "";
  const tier = (e: ArteEvent) => {
    if (e.venue_name && scene.has(fold(e.venue_name))) return 0;
    const place = places.get(e.venue_node_id ?? "");
    if (!place) return 3;
    const where = place.city?.trim() || place.region;
    if (mine && where && cityKey(where) === mine) return 1;
    return inArgentina(place) ? 2 : 3;
  };
  // what comes first on the calendar: the opening if it is still to come, else the closing
  const next = (e: ArteEvent) => (e.starts_on && e.starts_on >= today ? e.starts_on : e.ends_on) ?? "";
  const seen = new Set<string>();
  return events.filter((e) => readFromCaption(e) && isOnOrComing(e, today))
    .map((e) => ({ e, t: tier(e) })).filter((x) => x.t < 3)
    .sort((a, b) => a.t - b.t || next(a.e).localeCompare(next(b.e)) || a.e.id.localeCompare(b.e.id))
    .map((x) => x.e)
    // the same show under two posts looks the same on a card
    .filter((e) => { const k = [e.venue_name, e.title, e.starts_on, e.ends_on].join("|"); return !seen.has(k) && !!seen.add(k); })
    .slice(0, max);
}

/** "Inaugura 17 dic · hasta 28 feb", "Hasta 19 dic". */
export function showDates(e: Pick<ArteEvent, "starts_on" | "ends_on">, today: string, lang: Lang): string {
  const t = tr(lang);
  const opens = !e.starts_on || e.starts_on < today ? "" : e.starts_on === today ? t("Inaugura hoy", "Opens today") : `${t("Inaugura", "Opens")} ${formatDay(e.starts_on, lang)}`;
  const until = e.ends_on ? `${t("hasta", "until")} ${formatDay(e.ends_on, lang)}` : "";
  const s = [opens, until].filter(Boolean).join(" · ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The pipeline names a show it could not name "Muestra en <venue>", in Spanish. */
export const showTitle = (e: Pick<ArteEvent, "title" | "venue_name">, lang: Lang) =>
  e.title === `Muestra en ${e.venue_name}` ? tr(lang)(e.title, `Show at ${e.venue_name}`) : e.title;
