// An in-memory stand-in for the Supabase client, enough for the MCP handlers: from(table) with select/insert/update/upsert,
// the filters they use, and storage uploads. Every call is recorded so a test can check how a handler scoped its queries.
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
export interface Call { table: string; op: string; filters: [string, string, unknown][]; values?: unknown }

let seq = 0;

export function stubDb(tables: Record<string, Row[]> = {}) {
  const calls: Call[] = [];
  const uploads: { bucket: string; path: string; size: number }[] = [];

  function from(table: string) {
    const rows = (tables[table] ||= []);
    const call: Call = { table, op: "select", filters: [] };
    calls.push(call);
    let single: "one" | "maybe" | null = null;
    let limit = Infinity;
    let order: { col: string; asc: boolean } | null = null;
    let returning = false;

    const match = (r: Row) => call.filters.every(([op, col, v]) => {
      const x = r[col];
      if (op === "eq") return x === v;
      if (op === "neq") return x !== v;
      if (op === "is") return (x ?? null) === v;
      if (op === "in") return (v as unknown[]).includes(x);
      if (op === "gte") return x != null && (x as string) >= (v as string);
      if (op === "gt") return x != null && (x as string) > (v as string);
      if (op === "lte") return x != null && (x as string) <= (v as string);
      return true;   // not, overlaps...: ignored
    });

    function run(): { data: unknown; error: { message: string; code?: string } | null; count?: number } {
      let out: Row[];
      if (call.op === "insert") {
        const list = (Array.isArray(call.values) ? call.values : [call.values]) as Row[];
        out = list.map((v) => ({ id: `id-${++seq}`, ...v }));
        rows.push(...out);
      } else if (call.op === "update") {
        out = rows.filter(match);
        for (const r of out) Object.assign(r, call.values as Row);
      } else if (call.op === "upsert") {
        const v = call.values as Row;
        const have = rows.find((r) => r.user_id === v.user_id);
        if (have) Object.assign(have, v); else rows.push({ ...v });
        out = [v];
      } else {
        out = rows.filter(match);
        if (order) { const { col, asc } = order; out = [...out].sort((a, b) => (String(a[col] ?? "") < String(b[col] ?? "") ? -1 : 1) * (asc ? 1 : -1)); }
        out = out.slice(0, limit);
      }
      if (call.op !== "select" && !returning && !single) return { data: null, error: null };
      if (single === "one") return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { message: "not one row", code: "PGRST116" } };
      if (single === "maybe") return { data: out[0] ?? null, error: null };
      return { data: out, error: null };
    }

    const q = {
      select() { if (call.op !== "select") returning = true; return q; },
      insert(values: unknown) { call.op = "insert"; call.values = values; return q; },
      update(values: unknown) { call.op = "update"; call.values = values; return q; },
      upsert(values: unknown) { call.op = "upsert"; call.values = values; return q; },
      eq(c: string, v: unknown) { call.filters.push(["eq", c, v]); return q; },
      neq(c: string, v: unknown) { call.filters.push(["neq", c, v]); return q; },
      is(c: string, v: unknown) { call.filters.push(["is", c, v]); return q; },
      in(c: string, v: unknown[]) { call.filters.push(["in", c, v]); return q; },
      gte(c: string, v: unknown) { call.filters.push(["gte", c, v]); return q; },
      gt(c: string, v: unknown) { call.filters.push(["gt", c, v]); return q; },
      lte(c: string, v: unknown) { call.filters.push(["lte", c, v]); return q; },
      not(c: string, o: string, v: unknown) { call.filters.push(["not", c, [o, v]]); return q; },
      overlaps(c: string, v: unknown) { call.filters.push(["overlaps", c, v]); return q; },
      order(col: string, o?: { ascending?: boolean }) { order = { col, asc: o?.ascending !== false }; return q; },
      limit(n: number) { limit = n; return q; },
      single() { single = "one"; return q; },
      maybeSingle() { single = "maybe"; return q; },
      then<T>(ok: (v: ReturnType<typeof run>) => T, bad?: (e: unknown) => T) { try { return Promise.resolve(ok(run())); } catch (e) { return bad ? Promise.resolve(bad(e)) : Promise.reject(e); } },
    };
    return q;
  }

  const storage = {
    from(bucket: string) {
      return {
        async upload(path: string, body: Buffer | Uint8Array | Blob) {
          const size = body instanceof Blob ? body.size : body.length;
          uploads.push({ bucket, path, size });
          return { data: { path }, error: null };
        },
        async createSignedUploadUrl(path: string) { return { data: { path, token: `upload-token-${path}`, signedUrl: `https://signed-upload/${path}` }, error: null }; },
        async createSignedUrls(paths: string[]) { return { data: paths.map((p) => ({ path: p, signedUrl: `https://signed/${p}` })), error: null }; },
      };
    },
  };

  const db = { from, storage, rpc: async () => ({ data: null, error: null }) } as unknown as SupabaseClient;
  return { db, calls, uploads, tables };
}
