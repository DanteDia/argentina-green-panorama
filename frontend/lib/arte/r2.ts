import "server-only";
import { AwsClient } from "aws4fetch";

// The pipeline publishes the scene to the private R2 bucket `escena` (escena-arte/publicar_r2.py) so public pages stop
// querying the free-plan Supabase, whose 0.5 GB machine ran out of memory (2026-12-06, 2026-12-08). Read-only key.
const ACCOUNT = process.env.R2_ACCOUNT_ID;
const client = ACCOUNT && process.env.R2_READ_KEY_ID && process.env.R2_READ_SECRET
  ? new AwsClient({ accessKeyId: process.env.R2_READ_KEY_ID, secretAccessKey: process.env.R2_READ_SECRET, service: "s3", region: "auto" })
  : null;

/** A JSON file from the bucket: null when it does not exist, undefined when R2 is not configured here (previews, local). */
export async function readR2<T>(key: string): Promise<T | null | undefined> {
  if (!client) return undefined;
  const res = await client.fetch(`https://${ACCOUNT}.r2.cloudflarestorage.com/escena/${key}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`R2 ${key}: ${res.status}`);   // never cache a missing page for a day over a hiccup
  return (await res.json()) as T;
}
