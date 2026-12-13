import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { expect, it } from "vitest";
import { buildMatchContext } from "@/lib/arte/context";
import { loadStudio, upsertProfile } from "@/lib/arte/data";
import { discoverArtists, discoverVenues } from "@/lib/arte/discover";
import { loadDiscover } from "@/lib/arte/discover-data";
import { findGraphNode } from "@/lib/arte/graph-match";
import { mergeProfile } from "@/lib/arte/guards";
import { followRows, mapImport } from "@/lib/arte/import-map";
import { rankPrograms } from "@/lib/arte/match";
import { createAdminSupabase } from "@/lib/arte/supabase-server";
import type { Program } from "@/lib/arte/types";
import { distinctCareer, pickSample, scoreTable, TOP, type Answer, type Candidate, type CareerEntry, type Run } from "./core";

// Runs the services as if each sampled artist had just finished onboarding. By hand, on the local database only:
// docs/arte/evaluacion/README.md has the command. The output names real artists: it never goes into this repo, which is public.
const OUT = process.env.EVAL_OUT, DB = process.env.EVAL_DB;
// the day of the first run, kept on later ones so the same calls are open
const NOW = new Date(`${process.env.EVAL_DAY ?? "2026-12-12"}T15:00:00Z`);
const SEED = 20261212;
const REPO = path.resolve(import.meta.dirname, "../../..");
const EMAIL = "evaluacion@example.invalid";

type Reading = { base?: { ciudad?: string | null; pais?: string | null } | null; disciplinas?: string[]; trayectoria?: CareerEntry[] };
type Read = { id: string; nombre: string; extra: { lectura: Reading }; contact_info: { instagram?: string } };

async function must<T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as T;
}

type Db = ReturnType<typeof createAdminSupabase>;

async function readArtists(db: Db): Promise<Map<string, Read>> {
  const out = new Map<string, Read>();
  for (let from = 0; ; from += 500) {
    const page = await must(db.from("nodes").select("id, nombre, extra, contact_info").eq("categoria", "artista").not("extra->lectura", "is", null).order("id").range(from, from + 499)) as unknown as Read[];
    for (const n of page) out.set(n.id, n);
    if (page.length < 500) return out;
  }
}

/** Artists who could be users: their own account, based in Argentina, a practice in the visual arts and a dated career of
 *  their own. Without CV lines it is a museum read as a person; with dates before 1975, the account of someone who died. */
function candidate(n: Read): Candidate | null {
  const l = n.extra.lectura, dated = distinctCareer(l.trayectoria ?? []).map((t) => Number(t.fecha?.slice(0, 4))).filter((y) => y > 0);
  if (!n.contact_info.instagram || l.base?.pais !== "AR" || !l.base.ciudad || dated.length < 3 || Math.min(...dated) < 1975 || !l.disciplinas?.some((d) => d !== "otra")) return null;
  return { id: n.id, city: l.base.ciudad, since: Math.min(...dated) };
}

/** Deletes the user; their rows go with them. */
async function forget(db: Db, id: string) {
  const { error } = await db.auth.admin.deleteUser(id);
  if (error) throw error;
}

async function localUser(db: Db): Promise<string> {
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const old = data.users.find((u) => u.email === EMAIL);
  if (old) await forget(db, old.id);
  const { data: made, error } = await db.auth.admin.createUser({ email: EMAIL, email_confirm: true });
  if (error) throw error;
  return made.user.id;
}

/** What onboarding stores today, from what is free to read: the map entry and the follows. No website, no Instagram posts. */
async function onboard(db: Db, userId: string, n: Read, following: string[]) {
  const handle = n.contact_info.instagram!;
  const draft = mapImport({ ig: { username: handle, full_name: n.nombre }, graphNode: await findGraphNode(db, handle, n.nombre) });
  const merged = mergeProfile(null, { ...draft.profile, node_id: draft.graphNodeId });
  await upsertProfile(db, { ...merged, user_id: userId, name: merged.name ?? "", slug: null });
  const ticked = draft.cv.filter((c) => !c.unsure);   // the rest is offered unticked: nobody is assumed to accept it
  if (ticked.length) await must(db.from("arte_cv_items").insert(ticked.map((c) => ({ user_id: userId, kind: c.kind, title: c.title, org: c.org, year: c.year, source: c.source, confirmed: true }))));
  const byHandle = new Map<string, string>();
  for (let i = 0; i < following.length; i += 100) {
    const found = await must(db.from("nodes").select("id, contact_info").contains("industries", ["arte"]).in("contact_info->>instagram", following.slice(i, i + 100))
      .order("scene_degree", { ascending: true, nullsFirst: true })) as unknown as Read[];   // two entries with one handle: the one with more ties, as the import route does
    for (const m of found) byHandle.set(m.contact_info.instagram!.toLowerCase(), m.id);
  }
  const rows = followRows(userId, following.map((username) => ({ username })), byHandle);
  for (let i = 0; i < rows.length; i += 200) await must(db.from("arte_follows").insert(rows.slice(i, i + 200)));
  return { cv: ticked, unticked: draft.cv.length - ticked.length, inMap: byHandle.size };
}

it.skipIf(OUT && existsSync(`${OUT}.json`))("answers for 20 artists", async () => {
  if (!OUT || !DB) throw new Error("set EVAL_OUT and EVAL_DB");
  expect(path.relative(REPO, path.resolve(OUT)).startsWith(".."), "EVAL_OUT names real people: keep it outside this public repo").toBe(true);
  expect(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "http://unset").host, "Escena's local database only").toBe("127.0.0.1:54421");
  const db = createAdminSupabase();
  const follows = new DatabaseSync(DB, { readOnly: true }).prepare("SELECT otro FROM ig_relaciones WHERE handle = lower(?) AND tipo = 'sigue' ORDER BY otro");
  const everyone = await readArtists(db);
  // a later run measures the same people: their ids are kept beside the output
  const list = path.join(path.dirname(OUT), "muestra.json");
  mkdirSync(path.dirname(OUT), { recursive: true });
  if (!existsSync(list)) writeFileSync(list, JSON.stringify(pickSample([...everyone.values()].map(candidate).filter((c) => c !== null), SEED), null, 1));
  const sample = JSON.parse(readFileSync(list, "utf8")) as Candidate[];
  const programs = await must(db.from("arte_programs").select("*").limit(2000)) as Program[];

  const run: Run & { people: Record<string, unknown> } = { now: NOW.toISOString().slice(0, 10), seed: SEED, artists: [], people: {} };
  for (const c of sample) {
    const n = everyone.get(c.id);
    if (!n) throw new Error(`${c.id} is no longer published or read`);
    const userId = await localUser(db);
    try {
      const following = (follows.all(n.contact_info.instagram!) as { otro: string }[]).map((r) => r.otro.toLowerCase());
      const { cv, unticked, inMap } = await onboard(db, userId, n, following);
      const studio = await loadStudio(db, userId);
      const calls = rankPrograms(await buildMatchContext(db, userId, studio, NOW), programs).slice(0, TOP);
      const ctx = await loadDiscover(db, userId, studio.profile!, studio.cv, true);
      const seen = new Set(ctx.follows);
      const near = (xs: ReturnType<typeof discoverVenues>) => xs.slice(0, TOP).map((a) => ({ id: a.nodeId, name: a.name, detail: `${a.kind} · ${a.score} · ${a.reasons.join(" / ")}`, followed: seen.has(a.nodeId) }));
      const answer: Answer = {
        id: c.id, known: distinctCareer(n.extra.lectura.trayectoria ?? []).length,
        calls: calls.map((r) => ({ id: r.program.id, name: r.program.name, detail: `${r.score} · ${r.state.label} ${r.program.closes_at ?? ""} · ${r.reasons.join(" / ")}` })),
        venues: near(discoverVenues(ctx)), artists: near(discoverArtists(ctx)),
        cv: cv.map((l) => ({ id: `${l.kind}:${l.title}:${l.year ?? ""}`, name: l.title, detail: `${l.kind} ${l.year ?? "no year"}`, dated: !!l.year })),
      };
      run.artists.push(answer);
      run.people[c.id] = { nombre: n.nombre, instagram: n.contact_info.instagram, city: c.city, since: c.since, follows: following.length, followsInMap: inMap, unticked, reading: n.extra.lectura };
    } finally {
      await forget(db, userId);
    }
  }
  writeFileSync(`${OUT}.json`, JSON.stringify(run, null, 1));
  expect(run.artists).toHaveLength(sample.length);
}, 30 * 60_000);

// after someone judged every item in <EVAL_OUT>-veredictos.json ({ "artist|list|item": { ok, why } })
it.skipIf(!OUT || !existsSync(`${OUT}-veredictos.json`))("totals the judged lists", () => {
  const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));
  const table = scoreTable(read(`${OUT}.json`), read(`${OUT}-veredictos.json`));
  writeFileSync(`${OUT}-puntajes.md`, `${table}\n`);
  console.log(table);
});
