import type { MetadataRoute } from "next";

// What crawlers are asked not to walk, and how fast they may go.
// Every request under /arte runs the proxy, and every page of the scene links to a form that is a new URL per page:
// a crawler that walks it all fast does twice the work for nothing new.
export const DISALLOW = [
  "/api/",                      // routes for the app, not content
  "/arte/datos?",               // the correction form, linked from every page of the scene with ?ficha=<id>
  "/arte/escena?*q=",           // searches and filters of the directory: endless combinations of the same rows
  "/arte/escena?*ciudad=",
  "/arte/escena?*disciplina=",
  "/arte/login",
  "/arte/auth/",
  "/arte/subir/",               // private links from a mail
  "/arte/baja",
];

// Public pages draw themselves in the browser from these: a crawler that renders the page needs them.
export const ALLOW = ["/api/graph", "/api/stats", "/api/event/*/graph"];

// Seconds a crawler is asked to wait between two requests. Not every crawler honours it.
export const CRAWL_DELAY = 1;

export const robots = (): MetadataRoute.Robots => ({ rules: { userAgent: "*", allow: ALLOW, disallow: DISALLOW, crawlDelay: CRAWL_DELAY } });
