// The clusters of the one big map: every industry and every event the site covers. This registry is the single place a
// cluster is added; the landing (banner, "Industries and events" section, the counter) is rendered from it. Each cluster
// keeps its own experience behind `href`, because the people it serves differ: an artist does not use the map the way
// a conference attendee does.
//   - a new industry: add an entry to INDUSTRIES below.
//   - a new event: add it to EVENT_CONFIGS in ./event-configs.ts (its map is served at /event/<slug>); it appears here by itself.
// All clusters share the tables `nodes` and `edges`; a node belongs to a cluster through its `industries` tag. The live
// map on the landing shows one cluster at a time, chosen with a toggle built from the clusters that name their tag.
import { EVENT_CONFIGS } from "./event-configs";

type Copy = { es: string; en: string };

export interface Cluster {
  slug: string;
  kind: "industry" | "event";
  name: string;
  href: string;      // where this cluster's own experience starts
  blurb: Copy;       // what is mapped
  audience: Copy;    // who it is built for
  cta: Copy;
  stat?: Copy;       // a short figure shown on its card
  industries?: string[];   // the `industries` tag(s) of its nodes
  liveMap?: boolean;       // offered in the landing's live map toggle (needs `industries`, and a graph /api/graph can load whole)
  edgeFilter?: string[];   // relationship types the live map draws for this cluster; without it, every type it has
  maxNodes?: number;       // a big cluster draws only its most connected nodes in the live map
  mapTitle: Copy;    // the live map's heading for this cluster
  since: string;     // YYYY-MM-DD it joined the map; the newest one is announced in the banner
}

const INDUSTRIES: Cluster[] = [
  {
    slug: "green-panorama",
    kind: "industry",
    name: "Green Panorama",
    href: "#prototype",
    blurb: {
      es: "El sector verde, de carbono y sustentabilidad de Argentina: empresas, fondos, ONG y organismos públicos, y cómo se conectan.",
      en: "Argentina's green, carbon and sustainability sector: companies, funds, NGOs and public bodies, and how they connect.",
    },
    audience: { es: "Para quienes trabajan o invierten en el sector", en: "For people working or investing in the sector" },
    cta: { es: "Explorar el mapa", en: "Explore the map" },
    industries: ["green"],
    liveMap: true,
    edgeFilter: ["funds", "partners_with", "client_of", "portfolio", "regulates"],
    mapTitle: { es: "Sector verde · Argentina", en: "Green industry · Argentina" },
    since: "2026-03-21",
  },
  {
    slug: "arte",
    kind: "industry",
    name: "Escena",
    href: "/arte",
    blurb: {
      es: "La escena del arte argentino: galerías, museos, artistas y curadores, y las convocatorias, premios y residencias a las que un artista puede postular.",
      en: "The Argentine art scene: galleries, museums, artists and curators, and the open calls, prizes and residencies an artist can apply to.",
    },
    audience: { es: "Para artistas: postulaciones, dossier e invitados", en: "For artists: applications, dossier and guest lists" },
    cta: { es: "Abrir Escena", en: "Open Escena" },
    stat: { es: "11.000+ actores", en: "11,000+ actors" },
    industries: ["arte"],
    // 6,000 actors and 13,000 links: the live map draws the 500 most connected, and the relationships that shape a
    // scene (who represents, shows, collects, awards whom), not tags in posts or press mentions
    liveMap: true,
    maxNodes: 500,
    edgeFilter: ["representado_por", "expuso_en", "en_coleccion_de", "participo_en", "premiado_en", "organiza", "curo"],
    mapTitle: { es: "Escena del arte · Argentina", en: "Art scene · Argentina" },
    since: "2026-10-30",
  },
];

const EVENTS: Cluster[] = Object.entries(EVENT_CONFIGS).map(([slug, e]) => ({
  slug,
  kind: "event",
  name: e.name,
  href: `/event/${slug}`,
  blurb: {
    es: `${e.dates} · ${e.location}. Las empresas que participan y quién trabaja con quién.`,
    en: `${e.dates} · ${e.location}. The companies attending and who works with whom.`,
  },
  audience: { es: "Para asistentes y organizadores", en: "For attendees and organisers" },
  cta: { es: "Ver mapa", en: "View map" },
  stat: slug === "blockchainrio-2026" ? { es: "65+ actores", en: "65+ actors" } : undefined,
  industries: e.industries,
  liveMap: !!e.industries?.length,
  mapTitle: { es: `${e.name} · ${e.location}`, en: `${e.name} · ${e.location}` },
  since: "2026-04-17",   // the day the events registry was added; an event has no date of its own there
}));

export const CLUSTERS: Cluster[] = [...INDUSTRIES, ...EVENTS];

/** The clusters the landing's live map can show, in registry order; the first one is shown first. */
export const mapClusters = (): (Cluster & { industries: string[] })[] =>
  CLUSTERS.filter((c): c is Cluster & { industries: string[] } => !!c.liveMap && !!c.industries?.length);

/** Relationship types the live map draws for a cluster: its own filter when it has one, otherwise every type present
 *  (an event's "sponsors" would be hidden by the green map's list). */
export const edgeTypesToShow = (present: string[], filter?: string[]): string[] => filter ?? [...new Set(present)];

export const newestCluster = (): Cluster | undefined => [...CLUSTERS].sort((a, b) => b.since.localeCompare(a.since))[0];
