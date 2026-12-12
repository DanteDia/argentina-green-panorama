// The part of the services evaluation that needs no database: who is in the sample, and how judged lists are totalled.

export interface Candidate { id: string; city: string; since: number }
/** `followed`: the artist already follows it on Instagram. `dated`: a CV line with its year. */
export interface Item { id: string; name: string; detail: string; followed?: boolean; dated?: boolean }
export const LISTS = ["calls", "venues", "artists", "cv"] as const;
export type List = (typeof LISTS)[number];
/** One artist's answers. `known`: career lines we could have drafted, the ceiling for the CV. */
export type Answer = Record<List, Item[]> & { id: string; known: number };
export interface Run { now: string; seed: number; artists: Answer[] }
/** ok null: the evidence does not settle it. Keyed `artist|list|item`. */
export type Verdicts = Record<string, { ok: boolean | null; why?: string }>;

export const TOP = 10;
export type Band = "recent" | "middle" | "long";
export const careerBand = (since: number): Band => (since >= 2022 ? "recent" : since >= 2014 ? "middle" : "long");
const PER_CITY_SIDE: [Band, number][] = [["recent", 4], ["middle", 3], ["long", 3]];   // twice: the city, and everywhere else

/** "Buenos Aires (Belgrano)" is the city; "Tigre, Buenos Aires" is the province. */
export const inCapital = (city: string) => /^(ciudad (autónoma )?de )?buenos aires\b|^caba\b/i.test(city.trim());

export interface CareerEntry { tipo: string; fecha: string | null; nombre: string; lugar: string | null; post?: string | null }
// readings' types that are CV lines: a book launch or "otro" is not something the import could have drafted
const CV_TYPES = new Set(["muestra_individual", "muestra_colectiva", "premio", "residencia", "feria", "coleccion", "formacion"]);
// words many different career lines share: on their own they do not make two lines the same
const GENERIC = new Set("artes visuales salón nacional provincial bienal premio museo muestra universidad escuela bellas galería residencia programa licenciatura argentina buenos aires".split(" "));
const words = (s: string): string[] => (s.toLowerCase().match(/\p{L}{5,}/gu) ?? []).filter((w) => !GENERIC.has(w));

/** Career lines a CV could hold, each once: an account read twice repeats its entries with slightly other names. */
export function distinctCareer(entries: CareerEntry[]): CareerEntry[] {
  const out: CareerEntry[] = [];
  for (const e of entries) {
    const same = (o: CareerEntry) => o.tipo === e.tipo && o.post === e.post && o.fecha?.slice(0, 4) === e.fecha?.slice(0, 4) && (o.nombre.toLowerCase() === e.nombre.toLowerCase() || words(o.nombre).some((w) => words(e.nombre).includes(w)));
    if (CV_TYPES.has(e.tipo) && !out.some(same)) out.push(e);
  }
  return out;
}

/** Small seeded generator (mulberry32), so the sample can be drawn again. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 20 artists: half from Buenos Aires city, half from elsewhere, each half spread over career lengths. */
export function pickSample(pool: Candidate[], seed: number): Candidate[] {
  const next = random(seed);
  const sorted = [...pool].sort((a, b) => (a.id < b.id ? -1 : 1));
  return [true, false].flatMap((inCity) => PER_CITY_SIDE.flatMap(([band, n]) => {
    const group = sorted.filter((c) => inCapital(c.city) === inCity && careerBand(c.since) === band);
    if (group.length < n) throw new Error(`only ${group.length} artists ${inCity ? "in" : "outside"} Buenos Aires with a ${band} career, ${n} needed`);
    return Array.from({ length: n }, () => group.splice(Math.floor(next() * group.length), 1)[0]);
  }));
}

export interface Total { shown: number; right: number; wrong: number; doubtful: number; places: number; empty: number }

/** Totals per list. `places` is what a perfect service would fill: ten per artist, or every known career line for the CV. */
export function summarize(run: Run, verdicts: Verdicts): Record<List, Total> {
  return Object.fromEntries(LISTS.map((list) => {
    const t: Total = { shown: 0, right: 0, wrong: 0, doubtful: 0, places: 0, empty: 0 };
    for (const a of run.artists) {
      t.places += list === "cv" ? a.known : TOP;
      if (!a[list].length) t.empty++;
      for (const i of a[list]) {
        const key = `${a.id}|${list}|${i.id}`, v = verdicts[key];
        if (!v) throw new Error(`not judged: ${key}`);
        t.shown++;
        t[v.ok === null ? "doubtful" : v.ok ? "right" : "wrong"]++;
      }
    }
    return [list, t];
  })) as Record<List, Total>;
}

const LABEL: Record<List, string> = { calls: "Calls", venues: "Venues", artists: "Artists", cv: "CV lines" };
const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : "-");

/** The scores in Markdown, naming nobody: this part can be published. */
export function scoreTable(run: Run, verdicts: Verdicts): string {
  const s = summarize(run, verdicts), all = (list: List) => run.artists.flatMap((a) => a[list].map((i) => ({ ...i, artist: a.id })));
  const times = new Map<string, number>();
  for (const c of all("calls")) times.set(c.id, (times.get(c.id) ?? 0) + 1);
  const followed = (list: List) => `${all(list).filter((i) => i.followed).length} of ${s[list].shown}`;
  const ready = all("cv").filter((l) => l.dated && verdicts[`${l.artist}|cv|${l.id}`].ok).length;
  return ["| List | Shown | Right | Wrong | Doubtful | Artists with an empty list |", "|---|---|---|---|---|---|",
    ...LISTS.map((l) => `| ${LABEL[l]} | ${s[l].shown} | ${s[l].right} (${pct(s[l].right, s[l].shown)}) | ${s[l].wrong} | ${s[l].doubtful} | ${s[l].empty} |`), "",
    `- ${times.size} different calls across ${run.artists.length} artists; ${[...times.values()].filter((n) => n === run.artists.length).length} of them in every list.`,
    `- Venues the artist already follows: ${followed("venues")}. Artists already followed: ${followed("artists")}.`,
    `- Right CV lines with a year: ${ready}, against ${s.cv.places} known career lines.`].join("\n");
}
