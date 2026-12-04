import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LangProvider, LangToggle } from "@/components/arte/LangProvider";
import { isLang, LANGS } from "@/lib/arte/i18n";

export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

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
