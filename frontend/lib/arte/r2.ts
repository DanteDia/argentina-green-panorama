import "server-only";
import { AwsClient } from "aws4fetch";

// The pipeline publishes the scene to the private R2 bucket `escena` (escena-arte/publicar_r2.py) so public pages stop
// querying the free-plan Supabase, whose 0.5 GB machine ran out of memory (2026-12-06, 2026-12-08). Read-only key.
const ACCOUNT = process.env.R2_ACCOUNT_ID;
const client = ACCOUNT && process.env.R2_READ_KEY_ID && process.env.R2_READ_SECRET
  ? new AwsClient({ accessKeyId: process.env.R2_READ_KEY_ID, secretAccessKey: process.env.R2_READ_SECRET, service: "s3", region: "auto", retries: 2 })   // the default 10 retries can hold a render ~50 s during an R2 incident
  : null;
// without the key every profile falls back to Supabase: the very load this exists to remove
if (!client && process.env.VERCEL_ENV === "production") console.warn("[arte/r2] R2_ACCOUNT_ID / R2_READ_KEY_ID / R2_READ_SECRET missing: scene profiles read Supabase");

/** A JSON file from the bucket: null when it does not exist, undefined when R2 is not configured here (previews, local). */
export async function readR2<T>(key: string): Promise<T | null | undefined> {
  // development only: a folder with the files publicar_r2.py would upload (indice.json, ficha/<id>.json)
  if (process.env.NODE_ENV === "development" && process.env.R2_LOCAL_DIR) {
    const { readFile } = await import("node:fs/promises");
    return readFile(`${process.env.R2_LOCAL_DIR}/${key}`, "utf8").then((s) => JSON.parse(s) as T, (e) => { if (e.code === "ENOENT") return null; throw e; });
  }
  if (!client) return undefined;
  const res = await client.fetch(`https://${ACCOUNT}.r2.cloudflarestorage.com/escena/${key}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`R2 ${key}: ${res.status}`);   // never cache a missing page for a day over a hiccup
  return (await res.json()) as T;
}
