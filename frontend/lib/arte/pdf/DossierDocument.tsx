import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { CvItem, Program } from "../types";
import { cvKinds } from "../cv";
import { tr, type Lang } from "../i18n";

export type Template = "editorial" | "minimal";
export interface PdfWork { title: string; year: string | null; technique: string | null; dimensions: string | null; src: Buffer | null }
export interface PdfData { name: string; city: string | null; contact: string; program: Program; letter: string; bio: string; statement: string; cv: CvItem[]; works: PdfWork[]; template: Template; worksPerPage: 1 | 2; lang?: Lang }

const INK = "#1c1b18", MUTED = "#76746c";

const styles = (t: Template) => {
  const serif = t === "editorial";
  return StyleSheet.create({
    page: { padding: 56, fontFamily: serif ? "Times-Roman" : "Helvetica", fontSize: 10.5, lineHeight: 1.5, color: INK, backgroundColor: serif ? "#fbfaf6" : "#ffffff" },
    eyebrow: { fontFamily: "Helvetica", fontSize: 7.5, letterSpacing: 1.6, textTransform: "uppercase", color: MUTED },
    h1: { fontFamily: serif ? "Times-Roman" : "Helvetica-Bold", fontSize: serif ? 40 : 28, lineHeight: 1.1, marginTop: 10 },
    h2: { fontFamily: serif ? "Times-Roman" : "Helvetica-Bold", fontSize: serif ? 20 : 14, marginBottom: 12 },
    para: { marginBottom: 9 },
    muted: { color: MUTED },
    caption: { fontSize: 8.5, marginTop: 6, color: MUTED },
    // anchored from the top: with `bottom`, react-pdf drops an absolute View that holds a render-prop Text (the footer never appeared). A4 is 842pt tall
    footer: { position: "absolute", top: 806, left: 56, right: 56, lineHeight: 1, flexDirection: "row", justifyContent: "space-between", fontFamily: "Helvetica", fontSize: 7, color: MUTED },
  });
};

const paras = (s: string, st: ReturnType<typeof styles>) => s.split(/\n{2,}/).filter((p) => p.trim()).map((p, i) => <Text key={i} style={st.para}>{p.trim()}</Text>);

export function DossierDocument(d: PdfData) {
  const st = styles(d.template);
  const t = tr(d.lang ?? "es");
  const letter = d.letter.trim();   // a letter box left with only spaces is no letter
  const footer = <View style={st.footer} fixed><Text>{d.name} · {d.program.name}</Text><Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} /></View>;
  const grupos = cvKinds(d.lang ?? "es").map(([k, l]) => [l, d.cv.filter((c) => c.kind === k)] as const).filter(([, xs]) => xs.length);
  const textos = (
    <View>
      {d.statement ? <View><Text style={st.h2}>Statement</Text>{paras(d.statement, st)}</View> : null}
      {d.bio ? <View style={{ marginTop: d.statement ? 20 : 0 }}><Text style={st.h2}>{t("Biografía", "Biography")}</Text>{paras(d.bio, st)}</View> : null}
    </View>
  );
  const pages: PdfWork[][] = [];
  for (let i = 0; i < d.works.length; i += d.worksPerPage) pages.push(d.works.slice(i, i + d.worksPerPage));

  return (
    <Document title={`${d.name} - ${d.program.name}`} author={d.name}>
      <Page size="A4" style={st.page}>
        <Text style={st.eyebrow}>{t("Postulación a", "Application to")} {d.program.name}</Text>
        <Text style={st.h1}>{d.name}</Text>
        <Text style={[st.muted, { marginTop: 6 }]}>{[d.city, d.contact].filter(Boolean).join(" · ")}</Text>
        {letter ? <View style={{ marginTop: 36 }}>{paras(letter, st)}</View> : null}
        {/* without a letter the first page would be a name on an empty sheet: the texts open the dossier instead */}
        {!letter && (d.statement || d.bio) ? <View style={{ marginTop: 36 }}>{textos}</View> : null}
        {footer}
      </Page>
      {letter && (d.statement || d.bio) ? <Page size="A4" style={st.page}>{textos}{footer}</Page> : null}
      {grupos.length > 0 && (
        <Page size="A4" style={st.page}>
          <Text style={st.h2}>CV</Text>
          {grupos.map(([l, xs]) => (
            <View key={l} style={{ marginBottom: 12 }} wrap={false}>
              <Text style={st.eyebrow}>{l}</Text>
              {xs.map((c) => <Text key={c.id} style={{ marginTop: 3 }}><Text style={st.muted}>{c.year ?? "—"}  </Text>{c.title}{c.org && c.org !== c.title ? `, ${c.org}` : ""}{c.city ? `, ${c.city}` : ""}</Text>)}
            </View>
          ))}
          {footer}
        </Page>
      )}
      {pages.map((ws, i) => (
        <Page key={i} size="A4" style={st.page}>
          {ws.map((w, j) => (
            <View key={j} style={{ flexGrow: 1, marginBottom: d.worksPerPage === 2 ? 16 : 0 }}>
              {w.src ? <Image src={w.src} style={{ objectFit: "contain", maxHeight: d.worksPerPage === 2 ? 320 : 640 }} /> : null}
              <Text style={st.caption}>{[w.title, w.year, w.technique, w.dimensions].filter(Boolean).join(", ")}</Text>
            </View>
          ))}
          {footer}
        </Page>
      ))}
    </Document>
  );
}
