import { Document, Image, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

// A call's own format, plain and typographic: the call judges content, its rules are about order, naming and size.
export type PdfSection = { title: string; new_page: boolean } & (
  | { kind: "fields"; rows: [string, string][] }
  | { kind: "cv"; groups: { label: string; rows: string[] }[] }
  | { kind: "text"; text: string }
  | { kind: "works"; works: { src: Buffer | null; caption: string; link?: string | null; experiential?: boolean; memo: string | null }[] }
  | { kind: "links"; rows: [string, string][] }
);

const INK = "#1c1b18", MUTED = "#6b6962";
const st = StyleSheet.create({
  page: { padding: 56, fontFamily: "Helvetica", fontSize: 10.5, lineHeight: 1.5, color: INK },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 12, marginBottom: 10 },
  h3: { fontFamily: "Helvetica-Bold", fontSize: 10.5, marginBottom: 3 },
  row: { flexDirection: "row", marginBottom: 3 },
  label: { width: 190, color: MUTED },
  para: { marginBottom: 9 },
  caption: { fontSize: 9, marginTop: 8 },
  memo: { fontSize: 9, marginTop: 4, color: MUTED },
});
// "Carátula", "1.ª página", "3.ª página en adelante" tell where a section goes, not what to print as its heading
const isPlacement = (t: string) => /^(car[áa]tula|cover( page)?|portada)$|^(\d+\s*[.ºª°a]*\s*)?(p[áa]gina|page)\b/i.test(t.trim());

function Body({ s }: { s: PdfSection }) {
  switch (s.kind) {
    case "fields": return <View>{s.rows.map(([l, v], i) => <View key={i} style={st.row} wrap={false}><Text style={st.label}>{l}</Text><Text style={{ flex: 1 }}>{v}</Text></View>)}</View>;
    case "cv": return <View>{s.groups.map((g, i) => (
      <View key={i} style={{ marginBottom: 12 }}>
        <Text style={st.h3}>{g.label}</Text>
        {g.rows.length ? g.rows.map((r, j) => <Text key={j} style={{ marginBottom: 2 }}>{r}</Text>) : <Text style={{ color: MUTED }}>—</Text>}
      </View>
    ))}</View>;
    case "text": return <View>{s.text.split(/\n{2,}/).filter((p) => p.trim()).map((p, i) => <Text key={i} style={st.para}>{p.trim()}</Text>)}</View>;
    case "works": return <View>{s.works.map((w, i) => (
      <View key={i} wrap={false}>
        {w.src ? <Image src={w.src} style={{ objectFit: "contain", maxHeight: 500 }} /> : null}
        <Text style={st.caption}>{w.caption}</Text>
        {w.link ? <Text style={st.memo}>{w.experiential ? "Obra digital, se experimenta en: " : ""}<Link src={w.link} style={{ color: MUTED }}>{w.link}</Link></Text> : null}
        {w.memo ? <Text style={st.memo}>{w.memo}</Text> : null}
      </View>
    ))}</View>;
    case "links": return <View>{s.rows.map(([l, v], i) => <View key={i} style={st.row} wrap={false}><Text style={st.label}>{l}</Text><Text style={{ flex: 1 }}>{v}</Text></View>)}</View>;
  }
}

export function TemplateDocument({ title, author, sections }: { title: string; author: string; sections: PdfSection[] }) {
  // one <Page> per run of sections: a section with new_page opens the next one; long content flows onto more pages
  const pages: PdfSection[][] = [];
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
  const flat = shown.flatMap((s): PdfSection[] => (s.kind === "works" && s.works.length > 1
    ? s.works.map((w, i) => ({ ...s, title: i ? "" : s.title, new_page: i ? true : s.new_page, works: [w] }))
    : [s]));
  for (const s of flat) {
    if (s.new_page || !pages.length) pages.push([s]); else pages[pages.length - 1].push(s);
  }
  return (
    <Document title={title} author={author}>
      {pages.map((ss, i) => (
        <Page key={i} size="A4" style={st.page}>
          {ss.map((s, j) => (
            <View key={j} style={{ marginBottom: 18 }} wrap={s.kind !== "works"}>
              {s.title && !isPlacement(s.title) && <Text style={st.h2}>{s.title}</Text>}
              <Body s={s} />
            </View>
          ))}
        </Page>
      ))}
    </Document>
  );
}
