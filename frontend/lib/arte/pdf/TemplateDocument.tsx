import { Document, Image, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { NEUTRAL_ACCENT } from "./palette";

// A call's own format: its order, page breaks and naming hold; inside them the pages are laid out like a portfolio,
// with the accent taken from the artist's recent work.
export type PdfSection = { title: string; new_page: boolean } & (
  | { kind: "fields"; rows: [string, string][] }
  | { kind: "cv"; groups: { label: string; rows: { text: string; when?: string; note?: string | null }[] }[] }
  | { kind: "text"; text: string }
  | { kind: "works"; works: { src: Buffer | null; title?: string; year?: string | null; caption: string; link?: string | null; experiential?: boolean; memo: string | null }[] }
  | { kind: "links"; rows: ([string, string] | [string, string, string | null])[] }
);
export interface PdfLook { accent: string; program?: string; name?: string; site?: string | null }

const INK = "#1c1b18", MUTED = "#77746c", RULE = "#e4e1da";
const st = StyleSheet.create({
  page: { paddingTop: 64, paddingBottom: 64, paddingHorizontal: 56, fontFamily: "Helvetica", fontSize: 9.5, lineHeight: 1.45, color: INK },
  head: { position: "absolute", top: 28, left: 56, right: 56, flexDirection: "row", justifyContent: "space-between", fontSize: 6.5, letterSpacing: 1.4, color: MUTED, textTransform: "uppercase" },
  // top, not bottom: react-pdf 4.9 drops a `render` Text positioned by `bottom` on a page with lineHeight (A4 is 841.89pt tall)
  foot: { position: "absolute", top: 805, left: 56, right: 56, flexDirection: "row", justifyContent: "space-between", fontSize: 6.5, letterSpacing: 1.4, color: MUTED, textTransform: "uppercase" },
  eyebrow: { fontFamily: "Helvetica-Bold", fontSize: 7, letterSpacing: 1.6, textTransform: "uppercase", marginBottom: 8 },
  name: { fontFamily: "Helvetica-Bold", fontSize: 30, lineHeight: 1.1, letterSpacing: -0.5 },
  label: { width: 168, fontSize: 7, letterSpacing: 1, textTransform: "uppercase", color: MUTED, paddingTop: 1.5 },
  row: { flexDirection: "row", paddingVertical: 3.2, borderBottomWidth: 0.5, borderBottomColor: RULE },
  workTitle: { fontFamily: "Helvetica-Bold", fontSize: 17, lineHeight: 1.15 },
  small: { fontSize: 8, color: MUTED, lineHeight: 1.45 },
});
// "Carátula", "1.ª página", "3.ª página en adelante" say where a section goes; what is left after them names it
const PLACEMENT = /^(car[áa]tula|cover( page)?|portada)$|^(\d+\s*[.ºª°a]*\s*)?(p[áa]gina|page)\b[^|]*\|?\s*/i;
const heading = (s: PdfSection) => {
  const rest = s.title.trim().replace(PLACEMENT, "").trim();
  if (rest) return rest;
  return { fields: "Datos personales", cv: "Trayectoria", text: "Texto", works: "Documentación de obra", links: "Enlaces" }[s.kind];
};

function Eyebrow({ children, accent }: { children: string; accent: string }) {
  return <Text style={[st.eyebrow, { color: accent }]}>{children}</Text>;
}

function Body({ s, look, index, of }: { s: PdfSection; look: PdfLook; index: number; of: number }) {
  const { accent } = look;
  switch (s.kind) {
    case "fields": return (
      <View>
        {look.name && <View style={{ marginBottom: 26 }}>
          <Text style={st.name}>{look.name}</Text>
          {look.site && <Text style={[st.small, { marginTop: 4 }]}>{look.site}</Text>}
          <View style={{ width: 36, height: 2, backgroundColor: accent, marginTop: 14 }} />
        </View>}
        <Eyebrow accent={accent}>{heading(s)}</Eyebrow>
        {s.rows.map(([l, v], i) => <View key={i} style={st.row} wrap={false}><Text style={st.label}>{l}</Text><Text style={{ flex: 1 }}>{v || "—"}</Text></View>)}
      </View>
    );
    case "cv": return <View>{s.groups.map((g, i) => (
      <View key={i} style={{ marginBottom: 11 }}>
        <Text style={[st.eyebrow, { color: accent }]} minPresenceAhead={24}>{g.label}</Text>
        {g.rows.length ? g.rows.map((r, j) => (
          <View key={j} style={{ flexDirection: "row", marginBottom: 2.5 }} wrap={false}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text>{r.text}</Text>
              {r.note ? <Text style={st.small}>{r.note}</Text> : null}
            </View>
            <Text style={{ width: 84, textAlign: "right", color: MUTED }}>{r.when ?? ""}</Text>
          </View>
        )) : <Text style={{ color: MUTED }}>—</Text>}
      </View>
    ))}</View>;
    case "text": return (
      <View style={{ maxWidth: 430 }}>
        <Eyebrow accent={accent}>{heading(s)}</Eyebrow>
        {s.text.split(/\n+/).filter((p) => p.trim()).map((p, i) => <Text key={i} style={{ fontSize: 10, lineHeight: 1.6, marginBottom: 8 }}>{p.trim()}</Text>)}
      </View>
    );
    case "works": return <View>{s.works.map((w, i) => (
      <View key={i} wrap={false}>
        <Eyebrow accent={accent}>{`Obra ${String(index + 1).padStart(2, "0")} / ${String(of).padStart(2, "0")}`}</Eyebrow>
        {w.title ? <Text style={st.workTitle}>{w.title}</Text> : null}
        {w.year ? <Text style={[st.small, { marginTop: 2 }]}>{w.year}</Text> : null}
        {w.src ? <View style={{ marginTop: 14, alignItems: "center" }}><Image src={w.src} style={{ objectFit: "contain", maxHeight: 455, maxWidth: "100%" }} /></View> : null}
        <View style={{ marginTop: 12, borderTopWidth: 0.5, borderTopColor: RULE, paddingTop: 8 }}>
          <Text style={{ fontSize: 8.5 }}>{w.caption}</Text>
          {w.link ? <Text style={[st.small, { marginTop: 3 }]}>{w.experiential ? "Obra digital, se experimenta en: " : ""}<Link src={w.link} style={{ color: accent, textDecoration: "none" }}>{w.link.replace(/^https?:\/\/(www\.)?/, "")}</Link></Text> : null}
          {w.memo ? <Text style={[st.small, { marginTop: 3, maxWidth: 430 }]}>{w.memo}</Text> : null}
        </View>
      </View>
    ))}</View>;
    case "links": return (
      <View>
        <Eyebrow accent={accent}>{heading(s)}</Eyebrow>
        {s.rows.map(([l, v, note], i) => (
          <View key={i} style={{ marginBottom: 9 }} wrap={false}>
            <Text style={st.small}>{l}</Text>
            <Link src={v} style={{ color: accent, textDecoration: "none", marginTop: 1 }}>{v.replace(/^https?:\/\/(www\.)?/, "")}</Link>
            {note ? <Text style={{ marginTop: 2, maxWidth: 430 }}>{note}</Text> : null}
          </View>
        ))}
      </View>
    );
  }
}

export function TemplateDocument({ title, author, sections, look }: { title: string; author: string; sections: PdfSection[]; look?: Partial<PdfLook> }) {
  const lk: PdfLook = { accent: NEUTRAL_ACCENT, ...look };
  // one <Page> per run of sections: a section with new_page opens the next one; long content flows onto more pages
  const pages: { s: PdfSection; index: number; of: number }[][] = [];
  // and each work gets its own page (react-pdf's `break` did not split a run of works)
  // an empty text or links section would only leave a blank page; the download warns about the missing text
  // a skipped section still opens a page for what follows it, so the call's page breaks hold
  let carry = false;
  const shown = sections.flatMap((s): PdfSection[] => {
    if ((s.kind === "links" && !s.rows.length) || (s.kind === "text" && !s.text.trim()) || (s.kind === "works" && !s.works.length)) { carry ||= s.new_page; return []; }
    const out = { ...s, new_page: s.new_page || carry };
    carry = false;
    return [out];
  });
  const flat = shown.flatMap((s) => (s.kind === "works" && s.works.length > 1
    ? s.works.map((w, i) => ({ s: { ...s, new_page: i ? true : s.new_page, works: [w] } as PdfSection, index: i, of: s.works.length }))
    : [{ s, index: 0, of: s.kind === "works" ? s.works.length : 0 }]));
  for (const x of flat) {
    if (x.s.new_page || !pages.length) pages.push([x]); else pages[pages.length - 1].push(x);
  }
  return (
    <Document title={title} author={author}>
      {pages.map((ss, i) => (
        <Page key={i} size="A4" style={st.page}>
          <View style={st.head} fixed><Text style={{ flex: 1, paddingRight: 16 }}>{lk.program ?? ""}</Text><Text>{lk.name ?? author}</Text></View>
          {ss.map(({ s, index, of }, j) => (
            <View key={j} style={{ marginBottom: 22 }} wrap={s.kind !== "works" && s.kind !== "links"}>
              <Body s={s} look={{ ...lk, name: s.kind === "fields" && i === 0 ? lk.name : undefined }} index={index} of={of} />
            </View>
          ))}
          <View style={st.foot} fixed><Text>{title}</Text><Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} /></View>
        </Page>
      ))}
    </Document>
  );
}
