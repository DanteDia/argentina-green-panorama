import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Studio } from "./data";
import type { MatchContext } from "./match";
import { loadSimilar, NOBODY, SPACES } from "./similar-data";
import type { ArteProfile, Program } from "./types";

const EMPTY_PROFILE = (userId: string): ArteProfile => ({
  user_id: userId, node_id: null, name: "", slug: null, birth_year: null, birth_place: null, base_city: null, nationality: "AR",
  residence: "AR", website: null, instagram: null, email_public: null, mediums: [], themes: [], career_stage: "emerging",
  monthly_budget: 2, portfolio_public: false, onboarded_at: null,
});

// The whole table is ~1 MB and every page that scores a call needs it: keep it in the server's memory for 10 minutes
// instead of downloading it on every click. Programs are public (RLS "public read"), so one copy serves every user.
// ponytail: per-instance memo; a cold instance still fetches once. Move to a shared cache if that start is still slow.
let memo: { at: number; rows: Promise<Program[]> } | null = null;
const TTL = 10 * 60_000;

/** `fresh` skips the memo: the weekly mail must see the calls the sync added minutes ago, or it never mails them. */
export function loadPrograms(supabase: SupabaseClient, { fresh = false } = {}): Promise<Program[]> {
  if (!fresh && memo && Date.now() - memo.at < TTL) return memo.rows;
  const rows = (async () => {
    const { data, error } = await supabase.from("arte_programs").select("*").limit(2000);
    if (error) throw error;
    return (data as Program[]) || [];
  })();
  memo = { at: Date.now(), rows };
  rows.catch(() => { if (memo?.rows === rows) memo = null; });   // a failed read is not kept
  return rows;
}

/** The names of the spaces the artist is linked to in the scene map or follows. */
async function spacesOf(supabase: SupabaseClient, userId: string, nodeId: string | null): Promise<Set<string>> {
  const [{ data: mine }, { data: follows }] = await Promise.all([
    nodeId ? supabase.from("edges").select("target_id").eq("source_id", nodeId).limit(200) : Promise.resolve({ data: [] as { target_id: string }[] }),
    // the join spares a list of hundreds of ids in the URL
    supabase.from("arte_follows").select("nodes(nombre, categoria)").eq("user_id", userId).not("node_id", "is", null).order("node_id").limit(600),
  ]);
  const targets = (mine || []).map((e) => e.target_id);   // at most 200: the size the rest of this module sends in one .in()
  type N = { nombre: string; categoria: string };
  const { data: linked } = targets.length ? await supabase.from("nodes").select("nombre, categoria").in("id", targets) : { data: [] as N[] };
  const followed = ((follows || []) as unknown as { nodes: N | N[] | null }[]).flatMap((f) => f.nodes ?? []);
  return new Set([...followed, ...((linked || []) as N[])].filter((n) => n.nombre && SPACES.includes(n.categoria)).map((n) => n.nombre));
}

export async function buildMatchContext(supabase: SupabaseClient, userId: string, studio: Studio, now = new Date()): Promise<MatchContext> {
  const [{ data: apps }, sceneNames, near] = await Promise.all([
    supabase.from("arte_applications").select("program_id").eq("user_id", userId),
    spacesOf(supabase, userId, studio.profile?.node_id ?? null),
    loadSimilar(studio.profile).catch((e) => { console.error("[arte/similar]", e); return NOBODY; }),   // calls still rank without it
  ]);
  return {
    profile: studio.profile ?? EMPTY_PROFILE(userId),
    works: studio.works,
    cv: studio.cv,
    // what the work is about, in both languages (calls are often in English). Bios list where you studied, not your themes
    statement: [studio.texts.statement?.es, studio.texts.statement?.en].filter(Boolean).join(" "),
    appliedProgramIds: new Set((apps || []).map((a) => a.program_id)),
    disciplines: near.disciplines, disciplinesSure: near.sure, similar: near.similar, read: near.read,
    sceneNames,
    now,
  };
}
