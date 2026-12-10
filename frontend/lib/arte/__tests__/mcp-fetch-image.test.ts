import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

// DNS: a name maps to whatever the test says; literal IPs map to themselves
const hosts: Record<string, string> = {};
vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async (host: string) => [{ address: hosts[host] ?? host, family: host.includes(":") ? 6 : 4 }]),
}));

const { fetchImage, MAX_IMAGE_BYTES } = await import("../mcp/fetch-image");

let png: Buffer;
const fetchMock = vi.fn();
beforeEach(async () => {
  png ||= await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#c33" } }).png().toBuffer();
  for (const k of Object.keys(hosts)) delete hosts[k];
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const ok = (body: BodyInit, type = "image/png") => new Response(body, { status: 200, headers: { "content-type": type } });

describe("fetchImage", () => {
  it.each(["http://localhost/a.jpg", "http://169.254.169.254/latest/meta-data", "http://10.0.0.5/a.png", "http://[::1]/a.png", "file:///etc/passwd"])(
    "refuses %s without fetching it", async (url) => {
      hosts.localhost = "127.0.0.1";
      await expect(fetchImage(url)).rejects.toThrow();
      expect(fetchMock).not.toHaveBeenCalled();
    });

  it("refuses a public name that resolves to a private address", async () => {
    hosts["fotos.example.com"] = "192.168.1.20";
    await expect(fetchImage("https://fotos.example.com/a.png")).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a redirect to 127.0.0.1", async () => {
    hosts["fotos.example.com"] = "93.184.216.34";
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "http://127.0.0.1/admin.png" } }));
    await expect(fetchImage("https://fotos.example.com/a.png")).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses text/html", async () => {
    hosts["fotos.example.com"] = "93.184.216.34";
    fetchMock.mockResolvedValueOnce(ok("<html></html>", "text/html; charset=utf-8"));
    await expect(fetchImage("https://fotos.example.com/a.png")).rejects.toThrow(/image/i);
  });

  it("refuses a body over the cap, even without a content-length", async () => {
    hosts["fotos.example.com"] = "93.184.216.34";
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({ pull(c) { if (sent > MAX_IMAGE_BYTES + chunk.length) return c.close(); sent += chunk.length; c.enqueue(chunk); } });
    fetchMock.mockResolvedValueOnce(ok(stream, "image/jpeg"));
    await expect(fetchImage("https://fotos.example.com/big.jpg")).rejects.toThrow();
    expect(sent).toBeLessThan(MAX_IMAGE_BYTES + 3 * chunk.length);   // stopped reading at the cap
  });

  it("follows a public redirect and returns a JPEG with its longest side at most 2400 px", async () => {
    hosts["fotos.example.com"] = "93.184.216.34";
    hosts["cdn.example.com"] = "93.184.216.35";
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: "https://cdn.example.com/a.png" } }))
      .mockResolvedValueOnce(ok(new Uint8Array(png)));
    const out = await fetchImage("https://fotos.example.com/a.png");
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width!, meta.height!)).toBe(2400);
  });

  it("refuses an image/* body that is not an image", async () => {
    hosts["fotos.example.com"] = "93.184.216.34";
    fetchMock.mockResolvedValueOnce(ok("not really a png", "image/png"));
    await expect(fetchImage("https://fotos.example.com/a.png")).rejects.toThrow();
  });
});
