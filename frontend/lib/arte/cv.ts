import type { CvKind } from "./types";

export const CV_KINDS: [CvKind, string][] = [
  ["solo", "Muestras individuales"], ["group", "Muestras colectivas"], ["prize", "Premios y distinciones"], ["grant", "Becas"],
  ["residency", "Residencias"], ["collection", "Colecciones"], ["education", "Formación"], ["postgrad", "Posgrado"], ["course", "Cursos, talleres y clínicas"], ["project", "Proyectos e investigaciones"], ["press", "Prensa"],
];
const CV_EN: Record<CvKind, string> = { solo: "Solo exhibitions", group: "Group exhibitions", prize: "Prizes and awards", grant: "Grants", residency: "Residencies", collection: "Collections", postgrad: "Postgraduate studies", course: "Courses, workshops and clinics", project: "Projects and research", education: "Education", press: "Press" };
/** The CV sections in the page's language. */
export const cvKinds = (lang: "es" | "en"): [CvKind, string][] => (lang === "en" ? CV_KINDS.map(([k]) => [k, CV_EN[k]]) : CV_KINDS);
