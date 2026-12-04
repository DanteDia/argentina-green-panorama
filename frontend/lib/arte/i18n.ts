// Escena in Spanish (default) or English. The language lives in the `arte_lang` cookie; proxy.ts serves
// /arte/<path> from app/arte/[lang]/<path>, so URLs stay the same and each language keeps its own cached pages.
export type Lang = "es" | "en";
export const LANGS: Lang[] = ["es", "en"];
export const LANG_COOKIE = "arte_lang";
export const isLang = (x: unknown): x is Lang => x === "es" || x === "en";
export const asLang = (x: unknown): Lang => (x === "en" ? "en" : "es");

/** Pick the text for the language: `const t = tr(lang); t("Hoy", "Today")`. Both texts sit side by side in the code. */
export const tr = (lang: Lang) => (es: string, en: string) => (lang === "en" ? en : es);

// The art map's clusters are stored in Spanish (nodes.cluster)
const CLUSTER_EN: Record<string, string> = {
  "Galerías": "Galleries", "Museos": "Museums", "Espacios independientes": "Independent spaces", "Centros culturales": "Cultural centers",
  "Fundaciones": "Foundations", "Instituciones": "Institutions", "Ferias y circuitos": "Fairs and art routes", "Programas": "Programs",
  "Artistas": "Artists", "Curaduría": "Curators", "Coleccionistas": "Collectors", "Medios": "Media", "Personas": "People",
  "Convocatorias": "Open calls", "Premios": "Prizes", "Gestión cultural": "Cultural management", "Crítica": "Critics",
};
export const clusterName = (c: string, lang: Lang) => (lang === "en" ? CLUSTER_EN[c] ?? c : c);
