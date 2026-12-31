import { describe, expect, it } from "vitest";
import { CRAWL_DELAY, DISALLOW, robots } from "@/lib/robots";

// robots.txt matching: a rule is a prefix of path + query, and * stands for any run of characters
const blocked = (url: string) => DISALLOW.some((rule) =>
  new RegExp("^" + rule.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")).test(url));

const ID = "00000000-0000-0000-0000-000000000000";

describe("robots.txt", () => {
  it("keeps crawlers off the URLs that multiply", () => {
    for (const url of [
      `/arte/datos?ficha=${ID}`,
      "/arte/escena?q=example",
      "/arte/escena?tipo=artista&ciudad=Rosario",
      "/arte/escena?tipo=artista&disciplina=pintura",
      "/api/verify",
      "/arte/login",
      "/arte/auth/callback",
      "/arte/subir/000000",
    ]) expect(blocked(url), url).toBe(true);
  });

  it("leaves the scene open: the directory, its types and every page", () => {
    for (const url of ["/", "/arte", "/arte/escena", "/arte/escena?tipo=artista", `/arte/escena/${ID}`, "/arte/escena/mapa", "/arte/datos", "/arte/a/example"])
      expect(blocked(url), url).toBe(false);
  });

  it("asks every crawler to wait between requests", () => {
    expect(CRAWL_DELAY).toBeGreaterThanOrEqual(1);
    expect(robots().rules).toEqual({ userAgent: "*", disallow: DISALLOW, crawlDelay: CRAWL_DELAY });
  });
});
