import "server-only";
import { safeFetch } from "../safe-fetch";

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_SIDE = 2400;

/** Fetch an image a chat assistant points at, as a JPEG ready for storage. safeFetch does the SSRF part: http(s) only,
 *  every address of every hop (at most 3 redirects) must be public, body capped at 15 MB. Then the content type must be
 *  image/*, and sharp must decode it: what is stored is always a freshly encoded JPEG, never the bytes as fetched. */
export async function fetchImage(url: string): Promise<Buffer> {
  const got = await safeFetch(url, {
    // per hop, and up to 4 hops: 12 s keeps the worst case (48 s) inside the route's 60 s, so it ends with an error, not a kill
    maxBytes: MAX_IMAGE_BYTES, timeoutMs: 12_000,
    headers: { accept: "image/*", "user-agent": "Escena/1.0 (+https://industriesverified.com/arte)" },
    accept: (type) => /^image\//i.test(type.trim()),
  });
  if (!got) throw new Error("Could not fetch an image from that URL (it must be a public http(s) link to an image under 15 MB)");
  // loaded here, not at the top: pages that only import the MCP tools (the connect page's action) never load the native module
  const { default: sharp } = await import("sharp");
  try {
    return await sharp(got.body, { limitInputPixels: 100_000_000 })
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new Error("That URL did not return a readable image");
  }
}
