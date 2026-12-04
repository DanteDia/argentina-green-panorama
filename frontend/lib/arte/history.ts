// Who decides a call and who got in before: the juries of past editions and the artists they selected or awarded, read
// from the scene map. The pipeline (escena-arte/jurados.py) marks every node that stands for a programme with
// extra.programa = <program id>; its edges carry every edition (fecha "2024, 2025", description "Jurado (2024) · ...").

export type HistoryEdge = { source_id: string; target_id: string; relationship_type: string; fecha: string | null; description: string | null; source: string | null };
export type HistoryNode = { id: string; nombre: string; categoria: string | null };
export type Person = { id: string; name: string; linked: boolean; years: string[]; roles: string[]; context: string[]; yours: string[] };
export type Edition = { year: string; jury: Person[]; awarded: Person[]; selected: Person[] };
export interface History {
  editions: Edition[];
  /** People on the jury of two or more editions: the best clue to a jury not yet announced. */
  repeatJurors: Person[];
  /** Artists selected or awarded in two or more editions. */
  repeatAlumni: Person[];
  /** The galleries that represent the most past selected/awarded artists, with how many. */
  galleries: [string, number][];
  latestJuryYear: string | null;
  process: string | null;
  callNodeId: string | null;
  sources: string[];
}

const KINDS = { jurado_de: "jury", premiado_en: "awarded", participo_en: "selected" } as const;
export const HISTORY_TYPES = Object.keys(KINDS);
/** What a juror does elsewhere: tells an artist what they look at. */
export const CONTEXT_TYPES = ["jurado_de", "curo", "dirige", "trabaja_en", "fundo"];
const CONTEXT_LABEL: Record<string, string> = { jurado_de: "Jurado de", curo: "Curó", dirige: "Dirige", trabaja_en: "Trabaja en", fundo: "Fundó" };

const yearsOf = (fecha: string | null) => (fecha || "").split(",").map((y) => y.trim()).filter((y) => /^(19|20)\d\d$/.test(y));
/** "Jurado (2023) · Jurado de selección (2022)" -> the role for one year; "" when the edge does not say. */
function roleIn(description: string | null, year: string): string {
  const part = (description || "").split(" · ").map((p) => p.trim()).find((p) => p.endsWith(`(${year})`));
  return part ? part.slice(0, -`(${year})`.length).trim() : "";
}

export function buildHistory(input: {
  callNodeIds: Set<string>;
  edges: HistoryEdge[];            // into the call's nodes
  nodes: Map<string, HistoryNode>; // the people on those edges, plus the targets of `context`
  linked: Set<string>;             // ids with a public page
  context?: HistoryEdge[];         // what those people do elsewhere (jury, curating, directing) and who represents the artists
  mine?: Set<string>;              // the artist's own node and the spaces they are linked to
  callNodeId?: string | null;
  process?: string | null;
  callNames?: string[];           // the names of the call's nodes: a juror's line about this same call is left out
}): History {
  const { edges, nodes, linked, callNodeIds } = input;
  const editions = new Map<string, Edition>();
  const ed = (y: string) => editions.get(y) ?? editions.set(y, { year: y, jury: [], awarded: [], selected: [] }).get(y)!;
  const people = new Map<string, Person>();
  const juryYears = new Map<string, Set<string>>(), alumniYears = new Map<string, Set<string>>();
  const context = input.context || [];
  const callNames = new Set((input.callNames || []).map((x) => x.toLowerCase()));

  for (const e of edges) {
    const kind = KINDS[e.relationship_type as keyof typeof KINDS];
    const n = nodes.get(e.source_id);
    if (!kind || !n || !callNodeIds.has(e.target_id)) continue;
    const p = people.get(n.id) ?? people.set(n.id, {
      id: n.id, name: n.nombre, linked: linked.has(n.id), years: [], roles: [],
      context: context.filter((c) => c.source_id === n.id && c.relationship_type !== "representado_por" && !callNodeIds.has(c.target_id) && nodes.has(c.target_id))
        // the same call is often several nodes with one name (one per source): its own jury line and repeats say nothing
        .filter((c) => !callNames.has(nodes.get(c.target_id)!.nombre.toLowerCase()))
        .map((c) => `${CONTEXT_LABEL[c.relationship_type] ?? c.relationship_type} ${nodes.get(c.target_id)!.nombre}${yearsOf(c.fecha).length ? ` (${yearsOf(c.fecha).join(", ")})` : ""}`)
        .filter((x, i, all) => all.indexOf(x) === i).slice(0, 4),
      yours: input.mine ? [...new Set(context.filter((c) => c.source_id === n.id && input.mine!.has(c.target_id) && nodes.has(c.target_id)).map((c) => nodes.get(c.target_id)!.nombre))] : [],
    }).get(n.id)!;
    for (const y of yearsOf(e.fecha)) {
      const role = roleIn(e.description, y);
      const list = ed(y)[kind];
      // one entry per person and edition; the award wins over plain selection
      if (list.some((x) => x.id === n.id)) continue;   // the same person on two nodes of one call
      if (kind === "selected" && ed(y).awarded.some((x) => x.id === n.id)) continue;
      if (kind === "awarded") ed(y).selected = ed(y).selected.filter((x) => x.id !== n.id);
      list.push({ ...p, roles: role ? [role] : [] });
      const track = kind === "jury" ? juryYears : alumniYears;
      (track.get(n.id) ?? track.set(n.id, new Set()).get(n.id)!).add(y);
    }
  }
  const repeated = (track: Map<string, Set<string>>) => [...track].filter(([, ys]) => ys.size > 1)
    .map(([id, ys]) => ({ ...people.get(id)!, years: [...ys].sort().reverse() }))
    .sort((a, b) => b.years.length - a.years.length || a.name.localeCompare(b.name));

  const alumni = new Set(alumniYears.keys());
  const galleries = new Map<string, number>();
  for (const c of context) {
    const g = nodes.get(c.target_id);
    if (c.relationship_type === "representado_por" && alumni.has(c.source_id) && g) galleries.set(g.nombre, (galleries.get(g.nombre) || 0) + 1);
  }
  const list = [...editions.values()].sort((a, b) => b.year.localeCompare(a.year));
  for (const e of list) for (const k of ["jury", "awarded", "selected"] as const) e[k].sort((a, b) => a.name.localeCompare(b.name));
  return {
    editions: list,
    repeatJurors: repeated(juryYears),
    repeatAlumni: repeated(alumniYears),
    galleries: [...galleries].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 6),
    latestJuryYear: list.find((e) => e.jury.length)?.year ?? null,
    process: input.process ?? null,
    callNodeId: input.callNodeId ?? null,
    // a hand-read edge cites one source per edition, joined by " | "
    sources: [...new Set(edges.filter((e) => callNodeIds.has(e.target_id) && people.has(e.source_id)).flatMap((e) => (e.source || "").split(" | ")).filter((s) => /^https?:\/\/\S+$/.test(s)))],
  };
}
