"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext } from "react";
import { tr, type Lang } from "@/lib/arte/i18n";

const Ctx = createContext<Lang>("es");
export const LangProvider = ({ lang, children }: { lang: Lang; children: React.ReactNode }) => <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
export const useLang = () => useContext(Ctx);
/** Client components: `const t = useTr(); t("Guardar", "Save")`. */
export const useTr = () => tr(useContext(Ctx));

export function LangToggle() {
  const lang = useLang();
  const path = usePathname();
  const qs = useSearchParams().toString();
  return (
    <div className="fixed bottom-4 right-4 z-50 flex rounded-full border border-[var(--line)] bg-white/90 p-0.5 text-xs shadow-sm backdrop-blur" role="group" aria-label="Idioma / Language">
      {(["es", "en"] as const).map((l) => (
        // /arte/<lang>/... makes the proxy remember the language and come back to the same page; a full load, so every
        // cached page is read again in that language
        <a key={l} href={`/arte/${l}${path.replace(/^\/arte/, "")}${qs ? `?${qs}` : ""}`} aria-current={l === lang ? "true" : undefined}
          className={`rounded-full px-2.5 py-1 uppercase ${l === lang ? "bg-[var(--ink)] font-medium text-[#f1f7f2]" : "text-[var(--ink-2)]"}`}>{l}</a>
      ))}
    </div>
  );
}
