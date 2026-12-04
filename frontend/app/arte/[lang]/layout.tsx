import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LangProvider, LangToggle } from "@/components/arte/LangProvider";
import type { Metadata } from "next";
import { asLang, isLang, LANGS, tr } from "@/lib/arte/i18n";

export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = tr(asLang((await params).lang));
  return {
    title: "Escena · IndustriesVerified",
    description: t("Una herramienta que acompaña tu carrera artística: research de convocatorias, ayuda con cada postulación y todo el seguimiento en un lugar.",
      "A tool that accompanies your art career: open call research, help with each application and all the follow-up in one place."),
  };
}

export default async function LangLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <LangProvider lang={lang}>
      <div lang={lang}>{children}</div>
      <Suspense fallback={null}><LangToggle /></Suspense>
    </LangProvider>
  );
}
