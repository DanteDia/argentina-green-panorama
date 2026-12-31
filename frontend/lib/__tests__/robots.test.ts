import { describe, expect, it } from "vitest";
import { robots } from "@/lib/robots";
import { TIPOS } from "@/app/arte/[lang]/escena/Directory";

// robots.txt as crawlers read it: a rule is a prefix of path + query, * stands for any run of characters,
// and between an allow and a disallow that both match, the longer rule wins
const rule = robots().rules as { allow: string[]; disallow: string[]; crawlDelay: number };
const longest = (rules: string[], url: string) => Math.max(-1, ...rules
  .filter((r) => new RegExp("^" + r.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")).test(url))
  .map((r) => r.length));
const blocked = (url: string) => longest(rule.disallow, url) > longest(rule.allow, url);

const ID = "00000000-0000-0000-0000-000000000000";

describe("robots.txt", () => {
  it("keeps crawlers off the URLs that multiply and the ones that are not content", () => {
    for (const url of [
      `/arte/datos?ficha=${ID}`,
      "/arte/escena?q=example",
      "/arte/escena?tipo=artista&q=example",
      "/arte/escena?tipo=artista&ciudad=Rosario",
      "/arte/escena?tipo=artista&disciplina=pintura",
      "/api/verify",
      "/api/chat",
      "/api/arte/import",
      "/api/event/example/opportunities",
      "/arte/login",
      "/arte/auth/callback",
      "/arte/subir/000000",
      "/arte/baja?u=0&t=0",
    ]) expect(blocked(url), url).toBe(true);
  });

  it("leaves the scene open: the directory, each of its types and every page", () => {
    for (const url of ["/", "/arte", "/arte/escena", "/arte/escena?", `/arte/escena/${ID}`, "/arte/escena/mapa", "/arte/datos", "/arte/a/example",
      ...TIPOS.map(([tipo]) => `/arte/escena?tipo=${tipo}`)])
      expect(blocked(url), url).toBe(false);
  });

  it("leaves open the data the public maps and the landing load in the browser", () => {
    for (const url of ["/api/graph", "/api/stats", "/api/event/example/graph"]) expect(blocked(url), url).toBe(false);
  });

  it("asks crawlers to wait between requests", () => {
    expect(rule.crawlDelay).toBeGreaterThanOrEqual(1);
  });
});
