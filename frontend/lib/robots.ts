import type { MetadataRoute } from "next";

// What crawlers are asked not to walk, and how fast they may go.
// On 2026-12-31 one verified crawler made 101k requests in a morning: every request under /arte runs the proxy,
// and every page of the scene links to a form that is a new URL per page.
export const DISALLOW = [
  "/api/",                      // routes for the app, some of them paid per call
  "/arte/datos?",               // the correction form, linked from every page of the scene with ?ficha=<id>
  "/arte/escena?*q=",           // searches and filters of the directory: endless combinations of the same rows
  "/arte/escena?*ciudad=",
  "/arte/escena?*disciplina=",
  "/arte/login",
  "/arte/auth/",
  "/arte/subir/",               // private upload links
];

// Seconds between two requests of one crawler: at most 86,400 pages a day each.
export const CRAWL_DELAY = 1;

export const robots = (): MetadataRoute.Robots => ({ rules: { userAgent: "*", disallow: DISALLOW, crawlDelay: CRAWL_DELAY } });
